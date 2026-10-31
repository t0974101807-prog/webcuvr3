#!/usr/bin/env bash
set -euo pipefail

image="${1:-}"
if [[ -z "$image" ]]; then
  echo "Usage: scripts/legalos-container-smoke.sh <image-reference>" >&2
  exit 2
fi
command -v docker >/dev/null || { echo "Docker is required for the container smoke test." >&2; exit 2; }
command -v curl >/dev/null || { echo "curl is required for the container smoke test." >&2; exit 2; }
command -v node >/dev/null || { echo "Node.js is required for the container smoke test." >&2; exit 2; }

suffix="${GITHUB_RUN_ID:-local}-$$"
container="legalos-smoke-${suffix}"
data_volume="legalos-smoke-data-${suffix}"
uploads_volume="legalos-smoke-uploads-${suffix}"
work_dir="$(mktemp -d)"
admin_password="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')"
session_secret="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')"

cleanup() {
  local exit_status=$?
  trap - EXIT
  docker rm --force "$container" >/dev/null 2>&1 || true
  docker volume rm "$data_volume" "$uploads_volume" >/dev/null 2>&1 || true
  rm -rf -- "$work_dir"
  exit "$exit_status"
}
trap cleanup EXIT

start_container() {
  docker run --detach \
    --name "$container" \
    --publish 127.0.0.1::3000 \
    --mount "type=volume,source=$data_volume,target=/app/data" \
    --mount "type=volume,source=$uploads_volume,target=/app/uploads" \
    --env NODE_ENV=production \
    --env HOST=0.0.0.0 \
    --env PORT=3000 \
    --env APP_URL=http://127.0.0.1 \
    --env CORS_ORIGIN=http://127.0.0.1 \
    --env ADMIN_INITIAL_PASSWORD \
    --env SESSION_SECRET \
    --env AI_ENABLED=false \
    --env FIRESTORE_OUTBOUND_SYNC=false \
    --env FIRESTORE_STARTUP_SYNC_DIRECTION=disabled \
    --env FIRESTORE_REALTIME_SYNC=false \
    --env FIRESTORE_ALLOW_REMOTE_RESET=false \
    --env MQTT_URL= \
    --env LIVEKIT_URL= \
    "$image" >/dev/null
}

wait_until_healthy() {
  local attempt status
  for attempt in $(seq 1 45); do
    status="$(docker inspect --format '{{.State.Health.Status}}' "$container" 2>/dev/null || true)"
    if [[ "$status" == healthy ]]; then
      return 0
    fi
    if [[ "$status" == unhealthy ]] || [[ "$(docker inspect --format '{{.State.Status}}' "$container" 2>/dev/null || true)" == exited ]]; then
      docker logs "$container" >&2
      echo "Container did not become healthy." >&2
      return 1
    fi
    sleep 2
  done
  docker logs "$container" >&2
  echo "Timed out waiting for container health." >&2
  return 1
}

check_authenticated_endpoints() {
  local base_url="$1" endpoint
  for endpoint in \
    /api/auth/me \
    /api/cms/services \
    /api/clients \
    /api/calls/analytics \
    /api/ai/status; do
    curl --fail --silent --show-error \
      --config "$work_dir/session.curl" \
      "$base_url$endpoint" \
      --output /dev/null
  done
}

docker volume create "$data_volume" >/dev/null
docker volume create "$uploads_volume" >/dev/null
ADMIN_INITIAL_PASSWORD="$admin_password" SESSION_SECRET="$session_secret" start_container
wait_until_healthy

host_port="$(docker port "$container" 3000/tcp | sed -n '1s/.*://p')"
[[ "$host_port" =~ ^[0-9]+$ ]] || { echo "Could not resolve the published container port." >&2; exit 1; }
base_url="http://127.0.0.1:$host_port"

curl --fail --silent --show-error "$base_url/" --output "$work_dir/home.html"
grep -qi '<html' "$work_dir/home.html"
curl --fail --silent --show-error "$base_url/health/ready" --output /dev/null

LOGIN_PASSWORD="$admin_password" node - "$work_dir/login.json" <<'NODE'
const fs = require("node:fs");
const password = process.env.LOGIN_PASSWORD;
const payload = JSON.stringify({ username: "admin", password });
fs.writeFileSync(process.argv[2], payload, { mode: 0o600, flag: "wx" });
NODE

curl --fail --silent --show-error \
  --header 'Content-Type: application/json' \
  --header 'X-Forwarded-Proto: https' \
  --data-binary "@$work_dir/login.json" \
  "$base_url/api/auth/login" \
  --dump-header "$work_dir/login-headers.txt" \
  --output "$work_dir/login-response.json"
node - "$work_dir/login-response.json" <<'NODE'
const fs = require("node:fs");
const response = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
if (response.success !== true || response.user?.role !== "admin") {
  throw new Error("Container admin smoke login did not return an authenticated admin.");
}
NODE
node - "$work_dir/login-headers.txt" "$work_dir/session.curl" <<'NODE'
const fs = require("node:fs");
const headers = fs.readFileSync(process.argv[2], "utf8").split(/\r?\n/);
const setCookie = headers.find((header) => /^set-cookie:/i.test(header));
const cookie = setCookie?.replace(/^set-cookie:\s*/i, "").split(";", 1)[0];
if (!cookie?.startsWith("connect.sid=") || !/;\s*secure(?:;|$)/i.test(setCookie)) {
  throw new Error("Container smoke login did not issue a Secure session cookie.");
}
fs.writeFileSync(process.argv[3], `header = "Cookie: ${cookie}"\n`, { mode: 0o600, flag: "wx" });
NODE
check_authenticated_endpoints "$base_url"

docker stop --time 15 "$container" >/dev/null
docker rm "$container" >/dev/null
ADMIN_INITIAL_PASSWORD="$admin_password" SESSION_SECRET="$session_secret" start_container
wait_until_healthy
host_port="$(docker port "$container" 3000/tcp | sed -n '1s/.*://p')"
[[ "$host_port" =~ ^[0-9]+$ ]] || { echo "Could not resolve the restarted container port." >&2; exit 1; }
base_url="http://127.0.0.1:$host_port"

curl --fail --silent --show-error \
  --config "$work_dir/session.curl" \
  "$base_url/api/auth/me" \
  --output "$work_dir/session-response.json"
node - "$work_dir/session-response.json" <<'NODE'
const fs = require("node:fs");
const response = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
if (response.success !== true || response.user?.username !== "admin") {
  throw new Error("The authenticated session did not survive container replacement.");
}
NODE
check_authenticated_endpoints "$base_url"

echo "PASS: container health, public web, admin login, authenticated module APIs, and persistent SQLite session across container replacement"
