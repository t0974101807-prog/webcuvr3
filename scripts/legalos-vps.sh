#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env.vps"
COMPOSE_FILE="$ROOT_DIR/docker-compose.vps.yml"

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

validate_domain() {
  local domain="${1:-}"
  [[ ${#domain} -le 253 ]] || return 1
  [[ "$domain" =~ ^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$ ]]
}

validate_image_ref() {
  local image_ref="${1:-}"
  [[ "$image_ref" =~ ^ghcr\.io/[a-z0-9-]+/[a-z0-9._-]+@sha256:[0-9a-f]{64}$ ]]
}

wait_for_backend() {
  local deadline=$((SECONDS + 180))
  local container_id health
  while (( SECONDS < deadline )); do
    container_id="$(compose ps -q backend)"
    if [[ -n "$container_id" ]]; then
      health="$(docker inspect --format '{{.State.Health.Status}}' "$container_id" 2>/dev/null || true)"
      if [[ "$health" == "healthy" ]]; then
        return 0
      fi
      if [[ "$health" == "unhealthy" ]]; then
        compose logs --tail=80 backend >&2
        echo "Legal OS backend became unhealthy; bootstrap secret was not removed." >&2
        return 1
      fi
    fi
    sleep 5
  done
  compose logs --tail=80 backend >&2
  echo "Timed out waiting for Legal OS backend health." >&2
  return 1
}

wait_for_https() {
  local domain="$1"
  local deadline=$((SECONDS + 180))
  while (( SECONDS < deadline )); do
    if curl --silent --show-error --fail --max-time 10 \
      --resolve "$domain:443:127.0.0.1" "https://$domain/health/ready" >/dev/null 2>&1; then
      return 0
    fi
    sleep 5
  done
  compose logs --tail=80 caddy >&2
  echo "Timed out waiting for local HTTPS readiness at $domain." >&2
  return 1
}

initialize() {
  local domain="${1:-}"
  local metrics_token_file="$ROOT_DIR/.prometheus-metrics-token"
  if ! validate_domain "$domain"; then
    echo "Usage: scripts/legalos-vps.sh init <public-domain>" >&2
    return 2
  fi
  if [[ -e "$ENV_FILE" || -L "$ENV_FILE" ]]; then
    echo "$ENV_FILE already exists; refusing to overwrite deployment secrets." >&2
    return 1
  fi
  if [[ -e "$metrics_token_file" || -L "$metrics_token_file" ]]; then
    echo "$metrics_token_file already exists; refusing to overwrite monitoring credentials." >&2
    return 1
  fi

  local session_secret ai_key admin_password metrics_token temporary_env temporary_metrics_token
  session_secret="$(openssl rand -hex 32)"
  ai_key="$(openssl rand -hex 32)"
  admin_password="$(openssl rand -hex 32)"
  metrics_token="$(openssl rand -hex 32)"
  temporary_env="$(mktemp "$ROOT_DIR/.env.vps.init.XXXXXX")"
  temporary_metrics_token="$(mktemp "$ROOT_DIR/.prometheus-metrics-token.init.XXXXXX")"
  chmod 600 "$temporary_env"
  chmod 600 "$temporary_metrics_token"
  (
    umask 077
    created_metrics_token=0
    created_env=0
    cleanup_init() {
      local exit_status=$?
      trap - EXIT
      if [[ "$exit_status" -ne 0 ]]; then
        if [[ "$created_env" -eq 1 ]]; then
          rm -f -- "$ENV_FILE"
        fi
        if [[ "$created_metrics_token" -eq 1 ]]; then
          rm -f -- "$metrics_token_file"
        fi
      fi
      rm -f -- "$temporary_env" "$temporary_metrics_token"
      exit "$exit_status"
    }
    trap cleanup_init EXIT
    printf '%s\n' "$metrics_token" > "$temporary_metrics_token"
    cat > "$temporary_env" <<EOF
LEGALOS_DOMAIN=$domain
LEGALOS_STATE_DIR=/srv/legalos
LEGALOS_BACKUP_DIR=/mnt/legalos-backups
BACKUP_RECIPIENT=SET_ORG_AGE_PUBLIC_KEY
PROMETHEUS_METRICS_TOKEN_FILE=$metrics_token_file
APP_URL=https://$domain
CORS_ORIGIN=https://$domain
SESSION_SECRET=$session_secret
AI_SECRETS_ENCRYPTION_KEY=$ai_key
ADMIN_INITIAL_PASSWORD=$admin_password
EOF
    if ! ln "$temporary_metrics_token" "$metrics_token_file"; then
      echo "$metrics_token_file already exists; refusing to overwrite monitoring credentials." >&2
      exit 1
    fi
    created_metrics_token=1
    if ! ln "$temporary_env" "$ENV_FILE"; then
      echo "$ENV_FILE already exists; refusing to overwrite deployment secrets." >&2
      exit 1
    fi
    created_env=1
  )
  chmod 600 "$ENV_FILE"
  chmod 600 "$metrics_token_file"
  printf 'Created %s with mode 0600.\n' "$ENV_FILE"
  printf 'Created Prometheus bearer token at %s with mode 0600.\n' "$metrics_token_file"
  printf 'Initial admin username: admin\nInitial admin password (save securely; shown once): %s\n' "$admin_password"
  printf 'After initialization, run: sudo bash scripts/legalos-vps.sh deploy\n'
}

deploy() {
  local image_ref="${1:-}"
  if [[ -n "$image_ref" ]]; then
    validate_image_ref "$image_ref" || {
      echo "Image reference must be pinned to an immutable GHCR SHA-256 digest." >&2
      return 2
    }
    export LEGALOS_IMAGE="$image_ref"
  fi
  if [[ "$EUID" -ne 0 ]]; then
    echo "Run deployment as root (for example, with sudo) to provision protected state directories." >&2
    return 1
  fi
  command -v curl >/dev/null || { echo "curl is required for HTTPS readiness verification." >&2; return 1; }
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "Missing $ENV_FILE; initialize the deployment first." >&2
    return 1
  fi
  local mode
  mode="$(stat -c '%a' "$ENV_FILE")"
  if [[ "$mode" != "600" ]]; then
    echo "$ENV_FILE must have mode 0600 (current mode: $mode)." >&2
    return 1
  fi

  local state_dir domain app_url cors_origin session_secret ai_key bootstrap_password metrics_token_file metrics_token key count
  state_dir="$(sed -n 's/^LEGALOS_STATE_DIR=//p' "$ENV_FILE")"
  domain="$(sed -n 's/^LEGALOS_DOMAIN=//p' "$ENV_FILE")"
  app_url="$(sed -n 's/^APP_URL=//p' "$ENV_FILE")"
  cors_origin="$(sed -n 's/^CORS_ORIGIN=//p' "$ENV_FILE")"
  session_secret="$(sed -n 's/^SESSION_SECRET=//p' "$ENV_FILE")"
  ai_key="$(sed -n 's/^AI_SECRETS_ENCRYPTION_KEY=//p' "$ENV_FILE")"
  bootstrap_password="$(sed -n 's/^ADMIN_INITIAL_PASSWORD=//p' "$ENV_FILE")"
  metrics_token_file="$(sed -n 's/^PROMETHEUS_METRICS_TOKEN_FILE=//p' "$ENV_FILE")"
  for key in LEGALOS_STATE_DIR LEGALOS_DOMAIN APP_URL CORS_ORIGIN SESSION_SECRET AI_SECRETS_ENCRYPTION_KEY PROMETHEUS_METRICS_TOKEN_FILE; do
    count="$(grep -c "^${key}=" "$ENV_FILE" || true)"
    if [[ "$count" != 1 ]]; then
      echo "$key must appear exactly once in $ENV_FILE." >&2
      return 1
    fi
  done
  if [[ -n "$bootstrap_password" && "$(grep -c '^ADMIN_INITIAL_PASSWORD=' "$ENV_FILE")" -ne 1 ]]; then
    echo "ADMIN_INITIAL_PASSWORD must appear at most once in $ENV_FILE." >&2
    return 1
  fi
  if [[ "$state_dir" != /srv/legalos || "$app_url" != "https://$domain" ||
    "$cors_origin" != "https://$domain" || ! "$session_secret" =~ ^[[:xdigit:]]{64}$ ||
    ! "$ai_key" =~ ^[[:xdigit:]]{64}$ ||
    "$metrics_token_file" != "$ROOT_DIR/.prometheus-metrics-token" ||
    ( -n "$bootstrap_password" && ! "$bootstrap_password" =~ ^[[:xdigit:]]{64}$ ) ]] ||
    ! validate_domain "$domain"; then
    echo "Deployment configuration is invalid; reinitialize or correct the domain and fixed state path." >&2
    return 1
  fi

  install -d -o 10001 -g 10001 -m 0750 "$state_dir/data" "$state_dir/uploads"
  [[ -f "$metrics_token_file" && ! -L "$metrics_token_file" ]] || {
    echo "Prometheus token file is missing or unsafe: $metrics_token_file" >&2
    return 1
  }
  metrics_token="$(<"$metrics_token_file")"
  [[ ${#metrics_token} -ge 32 ]] || {
    echo "Prometheus token must contain at least 32 characters." >&2
    return 1
  }
  chown root:10001 "$metrics_token_file"
  chmod 0440 "$metrics_token_file"
  compose config --quiet
  if [[ -n "$image_ref" ]]; then
    compose pull backend
    bash "$ROOT_DIR/scripts/legalos-vps-backup.sh" backup
    compose up -d --no-build backend
  else
    compose up -d --build
  fi
  wait_for_backend

  if grep -q '^ADMIN_INITIAL_PASSWORD=.' "$ENV_FILE"; then
    local temporary_env
    temporary_env="$(mktemp "$ROOT_DIR/.env.vps.XXXXXX")"
    chmod 600 "$temporary_env"
    if ! grep -v '^ADMIN_INITIAL_PASSWORD=' "$ENV_FILE" > "$temporary_env"; then
      rm -f "$temporary_env"
      return 1
    fi
    mv "$temporary_env" "$ENV_FILE"
    compose up -d --no-deps --force-recreate backend
    wait_for_backend
    echo "Bootstrap credential removed from deployment config; rotate the admin password after first login."
  fi

  wait_for_https "$domain"
  printf 'Deployment is healthy at https://%s (TLS issuance requires public DNS and inbound ports 80/443).\n' "$domain"
}

deploy_image() {
  local image_ref="${1:-}" registry_user="${2:-}" pull_token docker_config
  validate_image_ref "$image_ref" || {
    echo "Image reference must be pinned to an immutable GHCR SHA-256 digest." >&2
    return 2
  }
  [[ "$registry_user" =~ ^[A-Za-z0-9-]+$ ]] || {
    echo "A valid GitHub Container Registry username is required." >&2
    return 2
  }
  [[ "$EUID" -eq 0 ]] || {
    echo "Run image deployment as root through the protected deployment account." >&2
    return 1
  }
  IFS= read -r pull_token || {
    echo "Provide a short-lived GHCR read token through standard input." >&2
    return 1
  }
  [[ -n "$pull_token" ]] || {
    echo "GHCR read token must not be empty." >&2
    return 1
  }

  docker_config="$(mktemp -d /run/legalos-docker-config.XXXXXX)"
  cleanup_docker_config() {
    local exit_status=$?
    trap - EXIT
    unset pull_token
    if ! rm -rf -- "$docker_config"; then
      echo "Failed to remove temporary Docker credentials: $docker_config" >&2
      exit_status=1
    fi
    exit "$exit_status"
  }
  trap cleanup_docker_config EXIT
  chmod 700 "$docker_config"
  export DOCKER_CONFIG="$docker_config"
  if ! printf '%s' "$pull_token" | docker login ghcr.io --username "$registry_user" --password-stdin; then
    echo "GHCR authentication failed; the image was not deployed." >&2
    return 1
  fi
  unset pull_token
  deploy "$image_ref"
  docker logout ghcr.io
}

main() {
  local command="${1:-}"
  case "$command" in
    validate-domain)
      validate_domain "${2:-}" || {
        echo "Invalid public DNS hostname." >&2
        return 2
      }
      ;;
    init)
      initialize "${2:-}"
      ;;
    deploy)
      deploy
      ;;
    deploy-image)
      deploy_image "${2:-}" "${3:-}"
      ;;
    validate-image-ref)
      validate_image_ref "${2:-}" || {
        echo "Invalid immutable GHCR image reference." >&2
        return 2
      }
      ;;
    status)
      [[ -f "$ENV_FILE" ]] || { echo "Missing $ENV_FILE." >&2; return 1; }
      compose ps
      ;;
    stop)
      [[ -f "$ENV_FILE" ]] || { echo "Missing $ENV_FILE." >&2; return 1; }
      compose stop
      ;;
    *)
      echo "Usage: scripts/legalos-vps.sh {init <public-domain>|deploy|deploy-image <ghcr-image@sha256:digest> <github-user>|status|stop|validate-domain <host>|validate-image-ref <reference>}" >&2
      return 2
      ;;
  esac
}

main "$@"
