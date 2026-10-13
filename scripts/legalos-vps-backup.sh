#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env.vps"
COMPOSE_FILE="$ROOT_DIR/docker-compose.vps.yml"
STATE_DIR=/srv/legalos

read_env_value() {
  local key="$1"
  sed -n "s/^${key}=//p" "$ENV_FILE" | head -n 1
}

validate_archive_entry() {
  local entry="${1%/}"
  [[ -n "$entry" && "$entry" != /* && "$entry" != *\\* ]] || return 1
  case "$entry" in
    manifest.json|data|uploads|data/*|uploads/*) ;;
    *) return 1 ;;
  esac
  case "/$entry/" in
    */../*|*/./*) return 1 ;;
  esac
}

check_configuration() {
  local key count
  [[ "$EUID" -eq 0 ]] || { echo "Run this operation as root." >&2; return 1; }
  [[ -f "$ENV_FILE" && ! -L "$ENV_FILE" ]] || { echo "Missing or unsafe $ENV_FILE." >&2; return 1; }
  [[ "$(stat -c '%a' "$ENV_FILE")" == "600" ]] || { echo "$ENV_FILE must have mode 0600." >&2; return 1; }
  [[ "$(read_env_value LEGALOS_STATE_DIR)" == "$STATE_DIR" ]] || { echo "Unexpected application state directory." >&2; return 1; }
  [[ -d "$STATE_DIR" && ! -L "$STATE_DIR" ]] || { echo "Application state directory is missing or unsafe." >&2; return 1; }
  for key in LEGALOS_STATE_DIR LEGALOS_BACKUP_DIR BACKUP_RECIPIENT LEGALOS_DOMAIN; do
    count="$(grep -c "^${key}=" "$ENV_FILE" || true)"
    [[ "$count" == 1 ]] || { echo "$key must appear exactly once in $ENV_FILE." >&2; return 1; }
  done
}

check_gnu_tar() {
  local tar_version
  tar_version="$(tar --version 2>&1)" || { echo "GNU tar is required." >&2; return 1; }
  [[ "$tar_version" == *"GNU tar"* ]] || { echo "GNU tar is required for safe archive validation." >&2; return 1; }
}

verify_sqlite_file() {
  local database="${1:-}" integrity_result
  [[ -f "$database" && ! -L "$database" ]] || {
    echo "SQLite database must be an existing regular, non-symlink file: $database" >&2
    return 1
  }
  command -v sqlite3 >/dev/null || { echo "Install sqlite3 to verify restored database integrity." >&2; return 1; }
  if ! integrity_result="$(sqlite3 -readonly "$database" 'PRAGMA integrity_check;' 2>&1)" ||
    [[ "$integrity_result" != ok ]]; then
    echo "SQLite integrity check failed for $database: $integrity_result" >&2
    return 1
  fi
}

verify_stage_databases() {
  local requested_stage="${1:-}" stage data_dir database found=0
  [[ -n "$requested_stage" && -d "$requested_stage" && ! -L "$requested_stage" ]] || {
    echo "Restore staging path must be an existing directory, not a symlink." >&2
    return 1
  }
  stage="$(realpath -e "$requested_stage")"
  case "$stage" in
    "$STATE_DIR"/restore-staging.*) ;;
    *) echo "Refusing to inspect a path outside $STATE_DIR/restore-staging.*." >&2; return 1 ;;
  esac
  data_dir="$stage/data"
  [[ -d "$data_dir" && ! -L "$data_dir" ]] || { echo "Staging data directory is missing or unsafe." >&2; return 1; }
  [[ -f "$data_dir/lawfirm.db" && ! -L "$data_dir/lawfirm.db" ]] || {
    echo "Staging data does not contain the required lawfirm.db." >&2
    return 1
  }

  while IFS= read -r -d '' database; do
    found=1
    verify_sqlite_file "$database" || return 1
  done < <(find "$data_dir" -type f \( -name '*.db' -o -name '*.sqlite' -o -name '*.sqlite3' \) -print0)
  [[ "$found" -eq 1 ]] || { echo "No SQLite databases were found in staging data." >&2; return 1; }
  printf 'SQLite integrity checks passed for all database files under %s\n' "$data_dir"
}

get_backup_dir() {
  local backup_dir
  backup_dir="$(read_env_value LEGALOS_BACKUP_DIR)"
  [[ "$backup_dir" == /* && "$backup_dir" != / && "$backup_dir" != "$STATE_DIR" && "$backup_dir" != "$STATE_DIR/"* ]] || {
    echo "LEGALOS_BACKUP_DIR must be an absolute path outside $STATE_DIR." >&2
    return 1
  }
  printf '%s\n' "$backup_dir"
}

backup() {
  check_configuration
  check_gnu_tar
  command -v age >/dev/null || { echo "Install age on this host before creating encrypted backups." >&2; return 1; }
  command -v mountpoint >/dev/null || { echo "mountpoint is required to verify off-volume backup storage." >&2; return 1; }
  command -v sha256sum >/dev/null || { echo "sha256sum is required to identify the encrypted backup." >&2; return 1; }
  local backup_dir recipient domain timestamp temp_dir output
  backup_dir="$(get_backup_dir)"
  recipient="$(read_env_value BACKUP_RECIPIENT)"
  domain="$(read_env_value LEGALOS_DOMAIN)"
  [[ "$recipient" =~ ^age1[0-9a-z]+$ ]] || { echo "Set an organization-managed age recipient in BACKUP_RECIPIENT." >&2; return 1; }
  [[ -d "$backup_dir" ]] && mountpoint -q "$backup_dir" || {
    echo "Backup path must be an existing, separately mounted filesystem: $backup_dir" >&2
    return 1
  }
  [[ -d "$STATE_DIR/data" && ! -L "$STATE_DIR/data" && -d "$STATE_DIR/uploads" && ! -L "$STATE_DIR/uploads" ]] || {
    echo "Persistent application data or uploads are missing or unsafe." >&2
    return 1
  }
  [[ "$domain" =~ ^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$ ]] || {
    echo "LEGALOS_DOMAIN is invalid." >&2
    return 1
  }

  (
    timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
    temp_dir="$(mktemp -d "$backup_dir/.legalos-backup.XXXXXX")"
    backend_stopped=0
    cleanup_backup() {
      local exit_status=$?
      trap - EXIT
      if [[ "$backend_stopped" -eq 1 ]] && ! compose start backend; then
        echo "Failed to restart the backend after backup; investigate service health immediately." >&2
        exit_status=1
      fi
      if [[ -d "$temp_dir" ]] && ! rm -rf -- "$temp_dir"; then
        echo "Failed to remove temporary backup data: $temp_dir" >&2
        exit_status=1
      fi
      exit "$exit_status"
    }
    trap cleanup_backup EXIT

    chmod 700 "$temp_dir"
    output="$backup_dir/legalos-$timestamp.tar.gz.age"
    printf '{"formatVersion":1,"createdAt":"%s","domain":"%s"}\n' \
      "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$domain" > "$temp_dir/manifest.json"
    chmod 600 "$temp_dir/manifest.json"

    running_services="$(compose ps --status running --services)"
    if ! grep -Fxq backend <<< "$running_services"; then
      echo "Backend must be running for a coordinated backup." >&2
      exit 1
    fi

    backend_stopped=1
    compose stop backend

    unsupported_entry="$(find "$STATE_DIR/data" "$STATE_DIR/uploads" \
      \( -type l -o \( ! -type d ! -type f \) \) -print -quit)"
    if [[ -n "$unsupported_entry" ]]; then
      echo "Refusing backup because application data contains a link or special file: $unsupported_entry" >&2
      exit 1
    fi

    tar -C "$STATE_DIR" -czf - data uploads -C "$temp_dir" manifest.json \
      | age --recipient "$recipient" --output "$temp_dir/backup.tar.gz.age" -
    [[ -s "$temp_dir/backup.tar.gz.age" ]] || { echo "Encrypted backup is empty." >&2; exit 1; }
    [[ ! -e "$output" ]] || { echo "Backup already exists; refusing to overwrite $output." >&2; exit 1; }
    chmod 600 "$temp_dir/backup.tar.gz.age"
    mv "$temp_dir/backup.tar.gz.age" "$output"
    if ! compose start backend; then
      echo "Encrypted backup was created, but the backend did not restart; investigate service health immediately." >&2
      exit 1
    fi
    backend_stopped=0
    digest_line="$(sha256sum "$output")"
    printf 'Encrypted backup created: %s\n' "$output"
    printf 'Record this SHA-256 through an independent trusted channel: %s\n' "${digest_line%% *}"
  )
}

restore_stage_impl() (
  check_configuration
  check_gnu_tar
  command -v age >/dev/null || { echo "Install age before restoring encrypted backups." >&2; return 1; }
  command -v runuser >/dev/null || { echo "runuser is required to safely unpack into an isolated staging directory." >&2; return 1; }
  command -v sqlite3 >/dev/null || { echo "Install sqlite3 to verify restored database integrity." >&2; return 1; }
  command -v sha256sum >/dev/null || { echo "sha256sum is required to authenticate the backup against its trusted digest." >&2; return 1; }
  local backup_file="${1:-}" identity="${2:-}" expected_digest="${3:-}" backup_dir canonical_backup actual_digest scratch stage="" stage_owner="" preserve_stage=0
  backup_dir="$(get_backup_dir)"
  [[ -d "$backup_dir" ]] && mountpoint -q "$backup_dir" || { echo "Backup filesystem is not mounted." >&2; return 1; }
  [[ -f "$backup_file" && ! -L "$backup_file" ]] || { echo "Backup must be a regular, non-symlink file." >&2; return 1; }
  canonical_backup="$(realpath -e "$backup_file")"
  [[ "$canonical_backup" == "$backup_dir/"* && "$canonical_backup" == *.tar.gz.age ]] || {
    echo "Restore input must be an encrypted backup under $backup_dir." >&2
    return 1
  }
  [[ "$expected_digest" =~ ^[0-9a-f]{64}$ ]] || {
    echo "Provide the expected lowercase SHA-256 digest obtained through an independent trusted channel." >&2
    return 1
  }
  actual_digest="$(sha256sum "$canonical_backup")"
  actual_digest="${actual_digest%% *}"
  [[ "$actual_digest" == "$expected_digest" ]] || {
    echo "Backup SHA-256 does not match the independently recorded digest." >&2
    return 1
  }
  [[ -f "$identity" && ! -L "$identity" && "$(stat -c '%a' "$identity")" == "600" ]] || {
    echo "Provide a regular age identity file with mode 0600." >&2
    return 1
  }

  scratch="$(mktemp -d)"
  cleanup_restore() {
    local exit_status=$? canonical_stage stage_current_owner
    trap - EXIT
    if [[ -n "$stage" && "$preserve_stage" -eq 0 && -d "$stage" && ! -L "$stage" ]]; then
      canonical_stage="$(realpath -e "$stage" 2>/dev/null || true)"
      stage_current_owner="$(stat -c '%u' "$stage" 2>/dev/null || true)"
      if [[ "$canonical_stage" == "$STATE_DIR"/restore-staging.* &&
        "$(dirname "$canonical_stage")" == "$STATE_DIR" &&
        "$stage_current_owner" == "$stage_owner" && "$stage_owner" =~ ^(0|10001)$ ]]; then
        if ! rm -rf -- "$canonical_stage"; then
          echo "Failed to remove incomplete restore staging data: $canonical_stage" >&2
          exit_status=1
        fi
      else
        echo "Refusing to remove restore staging path without matching ownership evidence: $stage" >&2
        exit_status=1
      fi
    fi
    if [[ -n "$scratch" && -d "$scratch" && ! -L "$scratch" ]] && ! rm -rf -- "$scratch"; then
      echo "Failed to remove decrypted temporary backup data: $scratch" >&2
      exit_status=1
    fi
    exit "$exit_status"
  }
  trap cleanup_restore EXIT
  chmod 700 "$scratch"
  if ! age --decrypt --identity "$identity" --output "$scratch/backup.tar.gz" "$canonical_backup"; then
    echo "Backup decryption/authentication failed." >&2
    return 1
  fi
  if ! tar -tzf "$scratch/backup.tar.gz" --quoting-style=escape > "$scratch/entries"; then
    echo "Backup archive is corrupt." >&2
    return 1
  fi
  while IFS= read -r entry; do
    if ! validate_archive_entry "$entry"; then
      echo "Backup contains an unsupported or unsafe path." >&2
      return 1
    fi
  done < "$scratch/entries"
  if ! tar -tvzf "$scratch/backup.tar.gz" --quoting-style=escape > "$scratch/verbose-entries"; then
    echo "Backup archive metadata is corrupt." >&2
    return 1
  fi
  if grep -qvE '^[-d]' "$scratch/verbose-entries"; then
    echo "Backup contains a link or special file; refusing extraction." >&2
    return 1
  fi

  stage="$(mktemp -d "$STATE_DIR/restore-staging.XXXXXX")"
  stage_owner="$(stat -c '%u' "$stage")"
  chown 10001:10001 "$stage"
  stage_owner=10001
  chmod 700 "$stage"
  install -o 10001 -g 10001 -m 600 "$scratch/backup.tar.gz" "$stage/backup.tar.gz"
  if ! runuser -u '#10001' -- tar --extract --gzip --file "$stage/backup.tar.gz" \
    --directory "$stage" --no-same-owner --no-same-permissions --no-overwrite-dir; then
    echo "Archive extraction failed; staging data was discarded." >&2
    return 1
  fi
  rm -f "$stage/backup.tar.gz"
  [[ -d "$stage/data" && -d "$stage/uploads" && -f "$stage/manifest.json" ]] || {
    echo "Backup is incomplete; staging data was discarded." >&2
    return 1
  }
  printf 'Restored to isolated staging directory: %s\n' "$stage"
  verify_stage_databases "$stage" || return 1
  preserve_stage=1
  printf 'Do not switch production traffic until application and representative E2E checks pass.\n'
)

restore_stage() {
  restore_stage_impl "$@"
}

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

case "${1:-}" in
  validate-archive-entry)
    validate_archive_entry "${2:-}" || { echo "Unsafe archive path." >&2; exit 2; }
    ;;
  verify-sqlite)
    verify_sqlite_file "${2:-}"
    ;;
  verify-stage)
    verify_stage_databases "${2:-}"
    ;;
  backup)
    backup
    ;;
  restore-stage)
    restore_stage "${2:-}" "${3:-}" "${4:-}"
    ;;
  *)
    echo "Usage: scripts/legalos-vps-backup.sh {backup|restore-stage <encrypted-file> <age-identity> <trusted-sha256>|verify-stage <restore-staging-dir>|verify-sqlite <database-file>|validate-archive-entry <path>}" >&2
    exit 2
    ;;
esac
