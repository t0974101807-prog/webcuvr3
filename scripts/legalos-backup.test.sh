#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_SCRIPT="$ROOT_DIR/scripts/legalos-vps-backup.sh"

for valid_path in manifest.json data/lawfirm.db data/litigation.db uploads/case-1/document.pdf; do
  bash "$BACKUP_SCRIPT" validate-archive-entry "$valid_path" >/dev/null
done

for invalid_path in ../etc/passwd /etc/passwd data/../../etc/passwd uploads/../data/lawfirm.db \
  data/./lawfirm.db uploads//../data/lawfirm.db 'data\lawfirm.db' secrets/key.txt; do
  if bash "$BACKUP_SCRIPT" validate-archive-entry "$invalid_path" >/dev/null 2>&1; then
    echo "FAIL: accepted unsafe archive path: $invalid_path" >&2
    exit 1
  fi
done

echo "PASS: backup archive path validation confines restores to data, uploads, and manifest"

valid_db="$(mktemp)"
invalid_db="$(mktemp)"
link_db="${valid_db}-link"
trap 'rm -f "$valid_db" "$invalid_db" "$link_db"' EXIT
sqlite3 "$valid_db" 'CREATE TABLE recovery_check (id INTEGER PRIMARY KEY);'
printf 'not a SQLite database\n' > "$invalid_db"
ln -s "$valid_db" "$link_db"
bash "$BACKUP_SCRIPT" verify-sqlite "$valid_db"
if bash "$BACKUP_SCRIPT" verify-sqlite "$invalid_db" >/dev/null 2>&1; then
  echo "FAIL: SQLite integrity check accepted a corrupt database" >&2
  exit 1
fi
if bash "$BACKUP_SCRIPT" verify-sqlite "$link_db" >/dev/null 2>&1; then
  echo "FAIL: SQLite integrity check accepted a symbolic link" >&2
  exit 1
fi

echo "PASS: SQLite verification accepts a valid database and rejects corrupt or missing files"
