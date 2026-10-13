#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY_SCRIPT="$ROOT_DIR/scripts/legalos-vps.sh"

for valid_domain in app.anhduonglaw.vn legalos.vn legal-os.example.com; do
  bash "$DEPLOY_SCRIPT" validate-domain "$valid_domain" >/dev/null
done

for invalid_domain in "" localhost 127.0.0.1 "-bad.example" "bad-.example" "bad..example" "example.com:443" "*.example.com" "bad/path.example"; do
  if bash "$DEPLOY_SCRIPT" validate-domain "$invalid_domain" >/dev/null 2>&1; then
    echo "FAIL: accepted invalid domain: ${invalid_domain:-<empty>}" >&2
    exit 1
  fi
done

for valid_image in \
  ghcr.io/t0974101807-prog/webcuvr3@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef \
  ghcr.io/example-org/legal-os@sha256:abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789; do
  bash "$DEPLOY_SCRIPT" validate-image-ref "$valid_image" >/dev/null
done

for invalid_image in \
  ghcr.io/t0974101807-prog/webcuvr3:latest \
  ghcr.io/t0974101807-prog/webcuvr3@sha256:0123456789abcdef \
  ghcr.io/t0974101807-prog/webcuvr3@sha256:ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789 \
  docker.io/example/legal-os@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef \
  ghcr.io/example-org/legal-os@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef/extra; do
  if bash "$DEPLOY_SCRIPT" validate-image-ref "$invalid_image" >/dev/null 2>&1; then
    echo "FAIL: accepted unpinned or invalid image reference: $invalid_image" >&2
    exit 1
  fi
done

compose_file="$ROOT_DIR/docker-compose.vps.yml"
backend_section="$(sed -n '/^  backend:/,/^  caddy:/p' "$compose_file")"
if grep -q '^    ports:' <<< "$backend_section"; then
  echo "FAIL: backend must not publish a host port" >&2
  exit 1
fi
grep -q 'reverse_proxy backend:3000' "$ROOT_DIR/deploy/Caddyfile"
grep -q 'caddy_data:/data' "$compose_file"
grep -q 'caddy_config:/config' "$compose_file"
grep -Fq 'image: ${LEGALOS_IMAGE:-legalos-backend:local}' "$compose_file"
grep -Fq '"127.0.0.1:9090:9090"' "$compose_file"
grep -Fq 'PROMETHEUS_METRICS_TOKEN_FILE=' "$ROOT_DIR/scripts/legalos-vps.sh"
grep -q 'compose pull backend' "$DEPLOY_SCRIPT"
grep -q 'legalos-vps-backup.sh" backup' "$DEPLOY_SCRIPT"
grep -q 'metrics_path:.*api/system/prometheus' "$ROOT_DIR/docker/prometheus/prometheus.yml"
grep -Fxq '.env.*' "$ROOT_DIR/.dockerignore"
grep -Fxq '!.env.example' "$ROOT_DIR/.dockerignore"
grep -Fxq '.prometheus-metrics-token*' "$ROOT_DIR/.dockerignore"

test_root="$(mktemp -d)"
trap 'rm -rf "$test_root"' EXIT
mkdir "$test_root/scripts"
cp "$DEPLOY_SCRIPT" "$test_root/scripts/legalos-vps.sh"
init_output="$(bash "$test_root/scripts/legalos-vps.sh" init legalos.example.vn)"
env_file="$test_root/.env.vps"
env_mode="$(stat -c '%a' "$env_file" 2>/dev/null || stat -f '%Lp' "$env_file")"
[[ "$env_mode" == 600 ]]
metrics_token_file="$test_root/.prometheus-metrics-token"
metrics_token_mode="$(stat -c '%a' "$metrics_token_file" 2>/dev/null || stat -f '%Lp' "$metrics_token_file")"
[[ "$metrics_token_mode" == 600 ]]
[[ "$(wc -c < "$metrics_token_file" | tr -d ' ')" == 65 ]]
grep -Fxq 'LEGALOS_BACKUP_DIR=/mnt/legalos-backups' "$env_file"
grep -Fxq "PROMETHEUS_METRICS_TOKEN_FILE=$metrics_token_file" "$env_file"
grep -Fxq 'BACKUP_RECIPIENT=SET_ORG_AGE_PUBLIC_KEY' "$env_file"
grep -q 'Initial admin password (save securely; shown once):' <<< "$init_output"
if bash "$test_root/scripts/legalos-vps.sh" init legalos.example.vn >/dev/null 2>&1; then
  echo "FAIL: init overwrote an existing secrets file" >&2
  exit 1
fi

mkdir -p "$test_root/symlink-case/scripts"
cp "$DEPLOY_SCRIPT" "$test_root/symlink-case/scripts/legalos-vps.sh"
ln -s "$test_root/symlink-target" "$test_root/symlink-case/.env.vps"
if bash "$test_root/symlink-case/scripts/legalos-vps.sh" init legalos.example.vn >/dev/null 2>&1; then
  echo "FAIL: init accepted a dangling secrets-file symlink" >&2
  exit 1
fi
[[ ! -e "$test_root/symlink-target" ]]

echo "PASS: domain validation accepts public hostnames and rejects unsafe input"
echo "PASS: VPS profile keeps the backend private and persists Caddy state"
echo "PASS: VPS initialization creates protected secrets and backup configuration without overwriting"
echo "PASS: VPS initialization refuses a dangling secrets-file symlink"
