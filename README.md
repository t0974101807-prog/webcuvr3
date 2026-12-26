<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

## License

This repository is proprietary and all rights are reserved. No license to use,
modify, or distribute its source code is granted except under a separate written
agreement. Third-party components remain subject to their own licenses and
notices.

View your app in AI Studio: https://ai.studio/apps/318bd8b3-e2fd-4fbe-9eaa-460933984da7

## Run Locally

**Prerequisites:**  Node.js

For the document registry's uploaded DOCX-to-PDF export, install LibreOffice on the server so `soffice` is available (or set `LIBREOFFICE_PATH`). Production deployments must also set `DOCUMENT_REGISTRY_VERIFY_BASE_URL` to the public ERP origin so the PDF verification QR points to the authenticated registry endpoint.

The document registry editor previews authored content with selectable font size, paper size, orientation, and margins. It can download preview DOCX/PDF files before registration; registered documents can download the authored Word/PDF, and uploaded source DOCX/PDF files remain separately available. New numbers use `<sequence>/<year>/<document-type>-ADL` (for example, `0001/2026/BBGHI-ADL`); ADL stands for Ánh Dương Law. Saving a document refreshes the list. Cancelled entries retain their number and audit history, and are hidden from the default list. Authorized staff can open an entry to request an edit or apply an approved edit; staff with cancellation permission can cancel it with a required reason.

1. Install dependencies:
   `npm install`
2. Run the app:
   `npm run dev`

The local development command uses the canonical host `localhost` over HTTPS
and listens on ports `3000`, `3001`, and `5173` by default. These ports serve the same app
process, database, session store, and Socket.IO instance, so an Admin login
works across ports in the same browser. Use `https://localhost:<port>` for each
configured port; loopback IP URLs are redirected to the matching localhost port
so session cookies remain on one host. The first run creates a private local CA
and localhost certificate under the ignored `.local-data/` directory. On macOS,
trust the CA once with
`security add-trusted-cert -r trustRoot -k "$HOME/Library/Keychains/login.keychain-db" .local-data/localhost-ca.pem`,
then restart the browser. The private CA key stays local and must not be shared.
The local session secret is kept in the ignored `.local-data/session.secret`
file when `SESSION_SECRET` is not configured; this does not change the existing
Admin password. Set `DEV_PORTS` to override the local listener list, for example
`DEV_PORTS=3000,3001 npm run dev` when running the standalone Vite server on 5173.
`PORT` selects the primary port and is also included in the listener list.
If any configured port is already in use, startup reports the port and exits.
If the project-root `lawfirm.db` already exists and there
is no `.local-data/local.env`, the command reuses that database and the
module databases in `data/`, preserving their existing accounts and data.
Otherwise, a new local profile uses the ignored `.local-data/` directory and
private first-run credentials. The first run prints the `admin` password once;
subsequent runs reuse the same database and password. Keep the selected data
directory if you want to retain local accounts and data.
This local profile enables AI and disables Firestore synchronization and MQTT
by default. It binds to loopback and is not reachable from other devices on the
LAN; use the approved deployment profile with a fixed DNS/IP, TLS, CORS, and
network controls for multi-device access.

### Isolated Simulation Profile

Run a separate HTTPS simulation profile with its own SQLite database, TLS
certificate, uploads, NAS files, memory logs, and desktop support state:

```sh
APP_MODE=simulation \
SIMULATION_DATA_DIR="$HOME/Library/Application Support/vn.anhduonglaw.simulation" \
PORT=32123 DEV_PORTS=32123 \
npm run dev
```

Simulation mode rejects production configuration, keeps storage under
`SIMULATION_DATA_DIR`, and disables cloud, mail, agent, telephony, and hardware
connectors. It does not seed representative business records; do not treat an
empty simulation profile as workflow acceptance. Open `https://localhost:32123/erp`.

The reusable QA commands are `npm run qa:preflight`, `qa:unit`,
`qa:integration`, `qa:simulation`, `qa:security`, `qa:build`, `qa:platform`, and
`qa:all`. Development agents should be provisioned with `npm run agent-tools:install`; use
`npm run agent-tools:check` to verify Deslop Please, RTK, Graphify, Context Mode, and the
project-local Superpowers skill bundle. `npm run agent-tools:check:json` provides the same
health state for automation, and `npm run agent-tools:test` verifies that JSON contract.
`npm run agent-tools:update` updates supported tools. Use `npm run deslop:ts:json` for
machine-readable architecture diagnostics, `npm run context-mode:doctor` for VS Code hook
validation, `npm run rtk:gain` for command savings, and `npm run graphify:update` for
incremental codebase graph refresh. Reports and per-command logs are written as TXT/JSON under the ignored
`logs/qa/` directory. Missing platform tools and unavailable live services are
reported as `SKIP`, not `PASS`.

On macOS, start the local app once with `npm run dev` before opening the desktop
app. The local process publishes its selected SQLite database, uploads folder,
and AI encryption key to the desktop app's private Application Support
configuration, so both apps use the same local data. If the desktop app is
opened before local development has been started, it creates its own initial
profile under `~/Library/Application Support/vn.anhduonglaw.desktop/`.

To run the Vite frontend separately on `https://localhost:5173`, use
`DEV_PORTS=3000,3001 npm run dev`, then run `npm run dev:ui` in another
terminal. If the API uses a non-default port, set the same `API_PORT` for the
Vite process, for example `API_PORT=4319 npm run dev:ui`. The development and
preview ports proxy API, uploads, health checks, and Socket.IO traffic to the
same API, so they share its database and accounts.

To preview a production frontend on Vite's default `https://localhost:4173`,
keep the local API running with `npm run dev`, then build and preview the
frontend in a separate terminal:

```sh
npx vite build --outDir /tmp/anh-duong-law-preview
API_PORT=4319 npx vite preview --outDir /tmp/anh-duong-law-preview --host localhost --port 4173 --strictPort
```

The preview proxies API, uploads, health checks, and Socket.IO traffic to the
local API. Set `API_PORT` to the backend port when it is not 3000. Session cookies work
across ports on `localhost`; browser-local preferences remain specific to
each origin.

The standard production Compose profile uses Caddy to redirect HTTP to HTTPS
and obtain/renew a Let's Encrypt certificate automatically. Point the domain's
DNS records at the server, set `LEGALOS_DOMAIN` to that hostname, and set
`APP_URL` and `CORS_ORIGIN` to `https://<domain>` before starting Compose.
Keep inbound ports 80 and 443 available for certificate issuance and HTTPS.

## OpenMausBot MCP integration

The AI Operations screen can connect to an existing OpenMausBot instance using
its stdio MCP command. Install the upstream `openmausbot` MCP command on the ERP
host, start the desktop app for local use, then set the server-side environment
variables and restart ERP:

```env
OPENMAUSBOT_MCP_COMMAND=openmausbot
OPENMAUSBOT_MCP_ARGS=["mcp"]
# For local desktop discovery, leave OPENMAUSBOT_URL and OMB_PORT empty.
# To pin a local desktop port, use OMB_PORT=8799 (or the port shown in Settings).
# For a remote server, set OPENMAUSBOT_URL=https://<existing-openmausbot-host>.
# If using a token, set OPENMAUSBOT_URL or OMB_PORT explicitly.
OPENMAUSBOT_URL=
OMB_PORT=
OPENMAUSBOT_TOKEN=
```

The MCP command runs as a child process over stdio; ERP does not expose a new
listener. Plain HTTP is accepted only for loopback endpoints; remote connections
require HTTPS. Keep the token out of browser storage and source control. The
OpenMausBot MCP panel is restricted to Admin and Director roles, requires a
one-time confirmation for every tool call, and writes execution outcomes to the
MCP audit log. A successful MCP connection does not necessarily mean the
desktop session is paired: if a tool reports that pairing is required, pair
the desktop app from **Settings → Phone → Set up a phone**. Reveal the
one-time pairing code, remove its spaces, then exchange it with the local
OpenMausBot API on the port shown in Settings (normally `8799`):

```sh
read -rs "PAIRING_CODE?Paste the one-time pairing code: "
printf '\n'
PAIRING_CODE="${PAIRING_CODE// /}"
curl --fail-with-body --silent --show-error \
  -X POST http://127.0.0.1:8799/api/auth/pair \
  -H 'content-type: application/json' \
  --data "{\"code\":\"$PAIRING_CODE\",\"label\":\"LegalOS ERP\"}"
unset PAIRING_CODE
```

The local response contains a session token. Store that token only in the
server-side `.env` as `OPENMAUSBOT_TOKEN`, set `OMB_PORT` to the same port, set
the file permissions to owner-only (`chmod 600 .env`), and restart ERP. Do not
paste the pairing code or token into chat, browser storage, logs, or source
control. Revoke the paired client under **Settings → Phone** if needed. See the upstream
[MCP server guide](https://github.com/milind-soni/OpenMausBot/blob/main/docs/mcp-server.md)
for command installation and pairing.

## Firestore validation

Run `npm run test:firestore-rules` to check Firestore Security Rules and the SQLite synchronization integration against the local Firestore Emulator. The integration test uses a temporary SQLite directory and a demo project ID; it requires Java and does not use production credentials.

For staging, set both `FIRESTORE_STAGING_PROJECT_ID` and `FIRESTORE_STAGING_DATABASE_ID` and authenticate Application Default Credentials as a staging-only service identity. The app refuses partial staging configuration and refuses to target the configured primary project unless `FIRESTORE_STAGING_ALLOW_PRIMARY_PROJECT=true` is explicitly set after independent confirmation. Staging configuration cannot be combined with `FIRESTORE_EMULATOR_HOST`. Run `npm run verify:firestore-staging` for a read-only connectivity check. Never use production credentials for staging validation.

## Repository Guides

- [Production release gate](RELEASE_CHECKLIST.md) — verified checks and blocked staging/production requirements.
- [VPS CI/CD deployment](docs/VPS-CI-CD.md) — GHCR publishing, protected deployment environments, secret configuration, and staging acceptance.
- [SQLite deployment](docs/SQLITE-DEPLOYMENT.md) — single-writer deployment, persistence, backups, and restore rehearsal.
- [Developer tooling](docs/DEVELOPER_TOOLING.md) — code review, security audit, project skills, and monitoring.
- [Release management and data analysis](docs/RELEASE-MANAGEMENT-AND-DATA-ANALYSIS.md) — protected administrator deploy flow and browser-local CSV/XLSX chart/FFT limitations.
- [Case assignment](docs/CASE-ASSIGNMENT.md) — fair round-robin assignment of selected cases to lawyers and legal specialists.
- [Case receipt](docs/CASE-RECEIPT.md) — create, edit, print, and export an A4 client receipt after a legal-service contract is signed.
- [Company culture](docs/COMPANY-CULTURE.md) — administrator-managed public company principles and culture page.
- [Beszel monitoring setup](docs/BESZEL_MONITORING.md) — optional local/host monitoring deployment.
- [LAN topology monitoring](docs/LAN-TOPOLOGY-MONITORING.md) — configure read-only SNMP device polling and local setup.
- [AI ecosystem integration fit](docs/AI-ECOSYSTEM-INTEGRATION.md) — integration boundaries and delivery safeguards.
- [AI agent integrations](docs/AI-AGENTS-INTEGRATION.md) — optional agent runtimes, Compose profiles, and isolation limits.
