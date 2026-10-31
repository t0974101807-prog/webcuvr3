# Production Release Checklist

**Status:** NOT APPROVED for production deployment; staging and operational gates are blocked

**Last hosted validation:** 2026-10-24 (GitHub Actions run 24 and native desktop run 6 passed on upstream `main` commit `a57fe10e`; run 24 published immutable image `ghcr.io/t0974101807-prog/webcuvr3@sha256:469af50087e5d68cbfdd9dd2f5466c11435ac92af5e74a7605f392f91d3799f6`. The current local merge has not been pushed or run in hosted CI. Live staging/production operations remain unverified.)

This checklist records verified repository checks and the remaining production gates. A passing automated suite does not prove that every ERP workflow works for every role or production dataset.

## Validation evidence

| Check | Result | Evidence / notes |
|---|---|---|
| TypeScript check | Pass on integration branch and hosted run 24 | `npm run lint` passed in the integration worktree (`tsc --noEmit`) |
| Production build and source-server startup | Pass on integration branch and hosted run 24, with bundle-size warnings | `npm run build` produced the frontend and server bundles. The freshly built server ran against isolated temporary SQLite storage; `/health/live`, `/health/ready`, `/`, admin login, and `/api/trash/stats` passed. Firestore, AI, MQTT, and LiveKit were disabled. Build-generated `dist` changes remain local and must not be included in a source-only merge without separate review. The DOCX-parser chunk warning remains |
| Full automated test suite | Pass on integration branch and hosted run 24 | `npm test` exited successfully: 45/45 acceptance checks and 686 TypeScript tests passed. Hosted run 24 passed the repository test runner, deployment/backup checks, and SQLite backup archive/integrity checks |
| SQLite persistence path and corruption handling | Pass, local regression coverage | Main and domain SQLite databases honor `SQLITE_DATA_DIR`; the main database honors `SQLITE_DB_PATH`; malformed databases are preserved and cause startup to fail instead of being deleted. The opt-in sync-identity migration succeeds on the complete seeded schema and aborts on ambiguous fixture rows. Migration of any existing production files from legacy `/tmp` paths is not verified |
| Production dependency audit | Pass locally and hosted run 24 | Full local `npm audit` and hosted npm audit reported zero vulnerabilities; hosted Trivy filesystem scan passed. The CI workflow now gates publication on an image-specific Trivy scan, but this revision's hosted result and runtime configuration review remain outstanding |
| DOCX parser compatibility after dependency update | Pass, local regression coverage | The `officeparser` tests cover DOCX buffers, browser-compatible `ArrayBuffer` input, and rejection of invalid DOCX data; the frontend production bundle builds |
| VPS deploy script checks | Pass locally and hosted run 24 | `bash -n` and `scripts/legalos-vps.test.sh` pass, including rejection of mutable/non-GHCR image references; no target VPS deployment was performed |
| Backup script checks | Pass for isolated automated checks; live rehearsal blocked | Local and hosted checks cover archive paths and SQLite integrity using test fixtures. No age-key-based live backup, independently stored digest, off-host copy, or restore rehearsal against staging was performed |
| GitHub CI container publish | Pass, hosted run 24 on `a57fe10e` | Quality, tests, deploy/backup checks, SQLite backup checks, app build, npm audit, Trivy filesystem scan, Docker build, and GHCR publication passed. Published image: `ghcr.io/t0974101807-prog/webcuvr3@sha256:469af50087e5d68cbfdd9dd2f5466c11435ac92af5e74a7605f392f91d3799f6`. This proves the artifact was built and published, not deployed or validated on a VPS |
| Native desktop packaging | Pass, native run 6 on `a57fe10e` | Windows and macOS packages built and uploaded as unsigned artifacts; this validates packaging, not installation/signing on end-user hardware |
| Protected VPS deployment workflow | Committed and pushed; blocked pending environment setup | Manual workflow requires protected `staging`/`production` GitHub environments, SSH host pinning/credentials, a GHCR read token, `/opt/legalos/.env.vps`, TLS/DNS, and encrypted backup storage. No VPS host, domain, environment variables, or SSH credentials are available from this local session |
| Live staging and production checks | Blocked | No staging URL or deployment host was supplied; local Docker/Podman is unavailable. Do not claim live TLS, persistence, monitoring, third-party connectivity, staging E2E, or backup/restore verification |
| Browser DOCX parse runtime | Pass, synthetic input | Loaded the Vite browser helper and parsed a synthetic DOCX in the shared localhost browser; extracted the expected text without calling AI or persisting app data. The temporary fixture was removed |
| CMS public approval visibility | Fixed and verified | Unapproved CMS content is hidden from public requests while remaining visible to authorized reviewers; all eight public lists and precedents cursor pagination covered by 10 isolated regression tests |
| TypeScript check after CMS approval fix | Pass | `npm run lint` (`tsc --noEmit`) |
| Production build after client-isolation fix | Pass | Latest `npm run build` |
| Module test groups | Pass | The current integration-branch full suite passed 686 TypeScript tests and 45/45 acceptance checks. The 173 passes across the 16 individually run module groups below are earlier separate runs, not the current full-suite total |
| Local server health | Pass using the freshly built source server with isolated temporary SQLite | `/health/live`, `/health/ready`, `/`, admin login, and `/api/trash/stats` succeeded. Firestore, AI, MQTT, and LiveKit were disabled. The generated `dist` output is modified by the local build and remains uncommitted. An earlier smoke attempt changed the tracked repo's `lawfirm.db-wal` and `lawfirm.db-shm`; those files remain preserved without rollback, deletion, or further SQLite access. Owner review is required before using that local DB |
| Firestore sync safety | Fixed locally; cloud review and emulator validation outstanding | Startup import, outbound writes, realtime listeners, outbox retries, and remote reset honor explicit opt-in flags; startup import additionally requires an explicit allowlist, and empty cloud collections no longer trigger automatic seed uploads. Realtime listeners additionally require `FIRESTORE_STARTUP_SYNC_DIRECTION=firestore_to_sqlite`, `FIRESTORE_REALTIME_SYNC=true`, and an explicit supported `FIRESTORE_STARTUP_SYNC_TABLES` allowlist; an unset/empty list enables no listeners. Policy tests passed in the current suite; Firestore emulator tests were not run because Firebase CLI and Docker were unavailable. Recruitment teaser reads and client-portal activity writes use the SQLite API instead of direct browser Firestore calls. Historical local logs include Firestore write acknowledgements; they are not evidence of this integration smoke, where Firestore was disabled. The active Google Cloud identity cannot access this Firebase project's audit logs; its owner must review them before further deployment or sync |
| Client portal activity API | Pass, isolated HTTP regression | Authenticated clients can log document-access events; server derives client identity from the verified token and ignores spoofed names/IDs/timestamps. Unauthenticated requests and unsupported activity types are rejected |
| First-run memory diagnostics | Fixed and verified locally and in hosted run 23 | A first startup with no persisted state or shutdown marker is no longer misreported as an abnormal crash or as a prior graceful shutdown. Focused MemoryMonitor checks passed 45/45; hosted run 23 passed the full suite |
| Admin account recovery | Previously verified; rotation reported | User-approved reset was applied to the repository-local database; the user later reported signing in and changing the temporary password, but that rotation was not reverified in this pass |
| Browser sign-in against the repository-local database | Verified locally; staging pending | The current localhost browser session is authenticated on `/erp`; this is not a fresh-login test against staging or evidence for representative roles/data |
| ERP browser smoke / data state | Partial | Case list rendered successfully with an empty state. Read-only local DB counts showed 22 users and zero clients, cases, ERP records, finance transactions, payments, payroll rows, and portal activities; this proves the current local data is empty, not that populated workflows pass |
| Portal dashboard widget authorization | Fixed and verified | The optional portal-activity widget now treats HTTP 403 as unavailable optional data instead of reporting a dashboard error; `npm test`, `npm run lint`, and `npm run build` pass after the change |
| Client portal appointment/document isolation | Pass, isolated API E2E | Four authenticated HTTP integration tests verify account-owned appointment listing/creation, fail-closed legacy ownership, and signed-document query isolation |
| Document direct-access safety | Pass, isolated API E2E | Eight route tests cover active file read/download, deny users outside case scope, reject soft-deleted files, and return generic missing-file errors without exposing filesystem paths |
| Call-log deletion authorization | Pass, isolated API E2E | Staff deletion is denied without changing the synthetic call or events; management deletion removes both the call and linked event history |
| Telephony gateway callback boundaries | Pass, isolated API E2E | Tests verify callbacks fail closed without `TELEPHONY_WEBHOOK_SECRET` and cannot overwrite trusted call owner, staff, phone, or direction fields; no real telephony provider or call was used |
| Call Center assignment and meeting route authorization | Pass, isolated API E2E | Regression tests deny similar-name cross-staff list/detail/update access; meeting route tests deny unauthenticated/customer invite creation and verify signed guest room binding. Synthetic SQLite fixtures and synthetic LiveKit credentials only; no real provider connection was made |
| ERP case isolation for same-name customers | Fixed and verified, isolated API E2E | Reproduced cross-client case leakage through both `/api/erp-records/all` and `/api/erp-records/detail`; server authorization now prefers case/phone/tax/ID-card identifiers, permits legacy name-only matching only for a unique customer name, and denies ambiguous name-only records. Test includes a unique-name legacy fallback control |
| CMS/client synthetic API E2E | Pass | Re-ran the CMS approval/publication and client-isolation HTTP integration tests on isolated SQLite fixtures: 15 passed, 0 failed |
| Authenticated browser/staging E2E | Blocked: staging unavailable | User confirmed only localhost is available. No authenticated staging session or populated representative data/roles were supplied, so staging E2E cannot be run or claimed |
| AI provider runtime and cloud-data approval | Synthetic NVIDIA inference verified; production data approval and staging remain blocked | After restarting localhost to load the change, one authenticated provider check used only the synthetic prompt `Reply with exactly: NVIDIA_DEEPSEEK_OK` against `https://integrate.api.nvidia.com/v1/chat/completions` with `deepseek-ai/deepseek-v4.1-flash`; the UI reported success, backend latency was 1,936 ms, and `finish_reason=stop`. `/api/ai/status` then reported `lastRunStatus=success`. No case/client data was sent and no provider key/model setting was changed. NVIDIA's [LLM API catalog](https://docs.api.nvidia.com/nim/reference/llm-apis) lists DeepSeek V4 Flash/Pro IDs but not this configured V4.1 ID; the account accepted the configured ID in this probe. This confirms the synthetic provider-check path, not RAG, legal-workflow correctness, staging, or production performance. Cloud-data DPA and scope approval remain required before sending real legal content |
| Live LiveKit/telephony connectivity | Not verified | No real provider connection or call was attempted in this pass. The current validation process has no LiveKit, telephony gateway, or staging URL environment variables available; configure approved test endpoints and credentials through the deployment secret manager before testing |
| AI model-routing and timeout regression checks | Pass, local tests and one synthetic live check | Focused AI provider suite passes 11/11. It verifies exact NVIDIA URL/model/prompt/token limit/`stream:false`, body-read latency, response text-block handling and credential non-disclosure; classifies HTTP 400/401/403/422/429/5xx, timeout, malformed JSON/schema, unexpected SSE, refusal, filtered and empty completions. It also verifies successful probes leave `lastError` empty. One live synthetic NVIDIA completion succeeded with `finish_reason=stop`; it used no case/client data |
| AI health dashboard status | Fixed and verified locally; latest server loaded | The authenticated provider check succeeded and the public status endpoint returned `READY`, `lastRunStatus=success`, and `consecutiveFailures=0`; Ollama remains offline (optional). The final one-line telemetry cleanup was loaded by a second localhost restart; isolated regression tests confirm successful probes now leave `lastError=null`. No second live probe was run, so the persisted status still reflects the earlier successful probe's `finish_reason=stop` metadata. This is local synthetic-probe evidence only; it does not establish successful authorized-data RAG or end-to-end legal workflows |
| Production dependency/security audit | Full local npm audit clean; CI enforces a full npm audit | Hosted run 24 passed npm audit and Trivy filesystem scanning and published image `ghcr.io/t0974101807-prog/webcuvr3@sha256:469af50087e5d68cbfdd9dd2f5466c11435ac92af5e74a7605f392f91d3799f6` from the current lockfile. The full local audit was re-run after clean `npm ci` and reports zero vulnerabilities. CI runs `npm audit` without a severity threshold; the Bun lockfile is removed so Trivy scans the authoritative npm lockfile |
| Node.js runtime compatibility | Pass for checked local/CI targets | Rechecked: local Node.js is `v24.16.0`; GitHub Actions uses Node.js `22.x`; `package.json` and `package-lock.json` both declare `>=22.13.0`, satisfying `officeparser`. `npm ci --ignore-scripts --dry-run` passed. The deployed runtime still needs verification |
| VPS/Caddy deployment profile | Added; image build hosted, live runtime blocked | `docker-compose.vps.yml`, `deploy/Caddyfile`, and `scripts/legalos-vps.sh` provide a single-site backend+Caddy setup with durable bind mounts and Caddy state. Focused domain/profile tests, Bash syntax checks, and YAML syntax parsing pass; hosted run 24 built and published the Docker image. Docker/Compose is unavailable locally; actual Compose startup/interpolation, TLS issuance, host permissions, and live startup are unverified |
| Encrypted VPS backup and isolated restore | Added; automated fixture tests pass, live restore blocked | `scripts/legalos-vps-backup.sh` requires a separate mounted backup filesystem and organization-managed age recipient, stops the backend for coordinated SQLite+upload capture, encrypts the archive, emits a SHA-256 that must be recorded independently, verifies that digest before restore, extracts only into isolated staging, and runs read-only SQLite `integrity_check` on each restored DB. Hosted run 24 passed backup archive and SQLite validation tests. No age-key-based live backup, off-host copy, decryption, staging restore, or application validation was available; this is not production restore/rollback automation |
| Secret handling | Partial; local scan only | Secret values were not displayed or read. Root `.env` exists and is ignored by git; no `.env.production` or `.env.staging` file exists locally. Deployment secret-manager values, permissions, and rotation were not verifiable |
| Dual-site writable data synchronization | Not implemented; production blocked | The requested on-premises + company-controlled VPS topology requires both sites to accept writes with last-write-wins. Current SQLite/Firestore code does not replicate all databases and attachment bytes or provide complete conflict, tombstone, and recovery guarantees. See [ADR-0001](docs/decisions/0001-dual-site-data-synchronization.md); do not run two unsynchronized writable instances |
| TLS, durable volumes, and database backup/restore | Implemented as a single-site profile; not verified in an environment | VPS+Caddy and encrypted backup/isolated-restore scripts are present, but there is no live domain/DNS/TLS endpoint, verified durable production mount, staging backup/restore, or rollback rehearsal. The profile is not a two-site deployment or synchronization protocol |
| Production deployment / rollback rehearsal | Blocked: no staging/cluster authorization | No staging or production deployment was performed; live TLS/PVC state, database backup/restore, and rollback were not rehearsed |

### Module test groups run individually

Each available module test group was run with `NODE_ENV=test` and an isolated temporary SQLite database.

| Module | Passed | Failed |
|---|---:|---:|
| VideoMeeting | 7 | 0 |
| AI | 25 | 0 |
| API gateway | 5 | 0 |
| Authentication | 14 | 0 |
| Calls | 6 | 0 |
| Cases | 17 | 0 |
| Clients | 3 | 0 |
| Contact | 4 | 0 |
| Documents | 8 | 0 |
| Finance | 4 | 0 |
| HRM | 10 | 0 |
| IoT | 38 | 0 |
| MCP | 9 | 0 |
| Payment | 3 | 0 |
| Payroll | 3 | 0 |
| System | 17 | 0 |
| **Total** | **173** | **0** |

The module-group table is a previously recorded grouped run and does not include
all newer route-level regression files. The latest full `npm test` run passed
604 tests with 0 failures, including the Call Center, meeting-route, build
artifact, and Windows installer metadata regression tests.

### ERP coverage gaps to close before claiming complete functional coverage

These module directories had no `.test.ts` files at the time of validation:

- `Notifications`, `RecordTypes`, `Records`, `SpecializedRecords`
- `arbitration`, `compliance`, `consultation`
- `legal_documents`, `litigation`, `permissions`, `representation`, `users`

Some related utilities or UI components may be tested elsewhere, but the module-level suite does not establish end-to-end coverage for these areas. Add role-aware integration/browser tests for the critical ERP workflows before treating them as release-proven.

## Pre-deploy gates

### Code and behavior

- [x] Re-run production build after the latest provider diagnostics changes; it passes with the bundle-size warnings recorded above. Current type check and full test suite pass.
- [x] Client appointments, signed-document listing, ERP case listing, and ERP case detail isolation pass authenticated HTTP tests against synthetic clients and an isolated SQLite database.
- [ ] Add or run browser/integration smoke tests for the critical workflows: admin sign-in, record creation/editing, assignment and access scope, document upload/download, client portal isolation, finance/payment, CMS publish, and logout/session revocation.
- [ ] Staging is unavailable (user confirmed). Provision staging with synthetic representative records and dedicated accounts for supported roles; then run authenticated E2E and verify authorization boundaries.
- [ ] Review the final release diff and confirm generated build assets are intentionally included or excluded.

### Secrets and environment

- [ ] Set a unique production `SESSION_SECRET` (at least 32 characters) in the deployment secret manager and verify its rotation/expiry procedures.
- [ ] Set exact production `APP_URL` and `CORS_ORIGIN` values; do not use wildcard origins.
- [ ] Provision `ADMIN_INITIAL_PASSWORD` only when creating/resetting the initial administrator; remove it from the runtime environment after provisioning.
- [ ] Store AI provider keys, `AI_SECRETS_ENCRYPTION_KEY`, webhook secrets, and any LiveKit/MQTT credentials in the deployment secret manager. Verify target-environment values, access policies, and rotation without copying secrets into this workspace.
- [ ] Obtain documented cloud-data approval and provider DPA for NVIDIA (`integrate.api.nvidia.com`) before sending any case/client content; otherwise have an authorized administrator disable the active provider. One successful synthetic-only completion was previously verified; no case/client content was sent.
- [ ] Confirm `NODE_ENV=production`, `PORT`, and `HOST` match the selected network topology, and that Node.js is at least 22.13 for `officeparser`.

### Data and persistence

- [ ] Mount durable storage for `SQLITE_DATA_DIR` and `UPLOAD_DIR`; verify mounted PVCs and runtime-user read/write behavior in staging.
- [ ] Take a pre-deploy SQLite backup and restore-verify it in staging, including a consistent WAL checkpoint/backup procedure.
- [ ] Confirm migration behavior against a sanitized production-data copy and rehearse database/artifact rollback before applying changes.
- [ ] Keep Firestore inbound/outbound synchronization disabled unless reconciliation, backup, and ownership are explicitly approved.
- [ ] Before enabling the requested two-site topology, implement and rehearse complete database and attachment synchronization, last-write-wins version history, delete tombstones, initial reconciliation, interrupted-transfer recovery, and controlled failover/fencing.
- [ ] Verify upload size limits, retention, and backup coverage for case documents.

### Security and operational readiness

- [x] Resolve reported dependency advisories and replace the legacy Mammoth integration with `officeparser`; update `follow-redirects`, `body-parser`, and `multer`, then verify clean `npm ci` and full npm audit. Hosted run 22 rebuilt, scanned, and published the updated image by immutable digest.
- [x] Confirm `bun.lock` deletion is intentional. User explicitly approved keeping its deletion; CI installs with `npm ci` from `package-lock.json`.
- [ ] Review authentication throttling, session cookies, CORS, security headers, and authorization for every exposed ERP route.
- [ ] Verify live TLS certificate/chain/expiry, termination, proxy trust settings, DNS, and firewall rules in the target environment; repository manifests alone are not deployment evidence.
- [ ] Confirm `/health/ready` is monitored and returns success only when the database is ready; alert on sustained readiness failures.
- [ ] Configure centralized logs and alerts for API errors, failed sign-ins/lockouts, database/storage capacity, memory pressure, and integration failures.
- [ ] Record expected latency/error-rate baselines and identify the release owner and rollback decision-maker.
- [ ] Verify container deployment uses the non-root runtime user and that its health check succeeds.

### Release and rollback

- [ ] Provision staging first and execute the authenticated browser smoke flows above; this is currently blocked because no staging environment exists.
- [ ] Verify health, logs, database writes, uploads, and background jobs after deployment.
- [ ] Release gradually where the hosting platform supports it; hold or roll back on data-integrity errors, auth failures, or material error/latency regressions.
- [ ] Keep the previous image/artifact and a tested database restore point available.
- [ ] After release, monitor errors, latency, memory, disk, and login failures for the agreed observation window.

## Local smoke-test safety

The localhost browser smoke check used a fresh temporary SQLite database and a temporary bootstrap credential; that server was stopped. The 2026-10-31 integration smoke also used isolated temporary SQLite storage and throwaway credentials; it did not access either project database, run migrations/imports, or connect to Firestore. Its four temporary directories were removed. After separate user confirmation, the repository-root `lawfirm.db` admin credential was reset, verified, and marked for forced rotation. A private temporary database backup is retained for rollback. No production database was accessed.
