# Runtime Validation Report

**Generated**: 2026-11-01T16:08:58+07:00
**Target**: Ánh Dương Law Firm application

## Automated Test Rerun (2026-11-09)

**Updated**: 2026-11-09

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Acceptance gate + canonical suite | PASS | 0 | `npm test`: 18/18 acceptance checks and 834/834 Node tests passed before the runner change. Test runner used an isolated temporary SQLite database. |
| IoT component tests | PASS | 0 | Ran the 11 `*.test.tsx` files separately before the runner change; 20/20 tests passed. |
| Unified canonical suite | PASS | 0 | Updated `scripts/run-tests.mjs` to discover both `.test.ts` and `.test.tsx`, then reran `npm test`: 18/18 acceptance checks and 854/854 Node tests passed, with 0 failed. |
| Deployment/backup script tests | PASS | 0 | `legalos-backup.test.sh` and `legalos-vps.test.sh` passed, using temporary test files/directories. |
| Type check | PASS | 0 | `npm run lint` (`tsc --noEmit`). |

## Build and Isolated Runtime Smoke (2026-11-09)

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Production frontend/server build | PASS | 0 | Vite transformed 4,993 modules; the server bundle completed. Output was written to a temporary directory to preserve the already-modified `dist/` tree. |
| Application startup | PASS | 0 | `node --import tsx scripts/runtime-validation-server.mjs` started listeners on isolated ports 4319/4320 with temporary SQLite and Firestore synchronization disabled. |
| Readiness and route smoke | PASS | 0 | `/health/ready`, `/`, `/erp`, `/cms`, and `/client-portal` returned HTTP 200 on the configured canonical host `localhost:4319`. Requests made to `127.0.0.1` redirected (308) to the canonical host. |
| Browser UI smoke | PARTIAL | 0 | The homepage rendered with its title, navigation, hero heading, and login control. With a fresh unauthenticated test database, page data requests received 401 responses; authenticated and data-backed flows were not verified. |
| Protected API behavior | PASS | 0 | `/api/auth/me` and `/api/system/health` returned 401 without a session, as expected for unauthenticated requests. |
| Docker infrastructure | UNAVAILABLE | 1 | Docker CLI is not installed; container-backed integration checks were not run. |
| Repeatable browser E2E | UNVERIFIED | 1 | The existing report records that Playwright Chromium installation is unsupported on macOS 12. Browser inspection here was a smoke check, not a Playwright E2E suite. |
| Android unit tests | PASS | 0 | Replaced the corrupt committed `gradle-wrapper.jar` with the verified upstream Gradle 8.14.3 wrapper JAR (SHA-256 `7d3a4ac4de1c32b59bc6a4eb8ecb8e612ccd0cf1ae1e99f66902da64df296172`). Forced execution with `cd android && ./gradlew testDebugUnitTest --no-daemon --rerun-tasks`: 1 test passed, 0 failed. |
| Android debug APK | PASS | 0 | `cd android && ./gradlew assembleDebug --no-daemon` completed successfully. Gradle emitted existing `flatDir` repository warnings. |

The isolated runtime was stopped after testing. No business records were created or changed.

**Automated test verdict**: PASS. Build, isolated startup/readiness/routes, type-check, canonical tests (including TSX), deployment/backup script tests, Android unit tests, and Android debug APK build passed. Authenticated browser E2E and Docker-backed infrastructure remain unverified.

## Latest Follow-up (2026-11-08)

**Updated**: 2026-11-08T21:19:01+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Readiness | PASS | 0 | Existing `https://localhost:3000/health/ready` returned `ready`; SQLite connected. |
| Build | PASS | 0 | `npm run build` after the legal-document startup safeguard; Vite transformed 4,992 modules and the server bundle completed. |
| Type check | PASS | 0 | `npm run lint`. |
| Canonical test suite | PASS | 0 | `npm test` after auth-session handling change: 824 passed, 0 failed; acceptance gate 18/18. |
| Auth API regressions | PASS | 0 | Focused `src/utils/api.auth.test.ts`: 9 passed, including route-specific protected 401 and preserving cached identity during failed login/device verification. |
| Post-change type check | PASS | 0 | `npm run lint` (`tsc --noEmit`). |
| Chat runtime smoke | PARTIAL | 0 | Kênh chat and channel switching rendered; composer is present. No messages appeared in checked channels. One WebSocket connection closed before establishment; live delivery remains unverified. |
| Call-center runtime smoke | PARTIAL | 0 | Call-center analytics rendered, but the header reports `PBX Gateway: Chưa cấu hình`; displayed call metrics are zero and the branch table is empty. Telephony integration is not operationally verified. |
| Consultation-center runtime smoke | PARTIAL | 0 | Reloaded `/erp`, opened the consultation center, and confirmed the UI reports the API-backed `Chưa cấu hình` status, shows empty states instead of sample client/case/attorney data, and opens the server-backed softphone. No call was placed and no business data was changed; the PBX remains unconfigured. |
| Consultation-center type check | PASS | 0 | `npm run lint` (`tsc --noEmit`) after the consultation-center fixes. |
| Canonical test suite after consultation-center fixes | PASS | 0 | `npm test`: 824 passed, 0 failed; production acceptance gate 18/18. |
| Digital-signature persistence regression | PASS | 0 | Full `npm test`: the API rejects attempts to create or overwrite signed-document records with 503 while no signature-verification provider is configured; existing owner data remains unchanged. |
| Digital-signing UI smoke | PASS | 0 | Opened the existing authenticated `/client-portal` browser session and selected “Ký hồ sơ số”; the draft warning rendered and the signing action was disabled. No document was submitted or created. |
| Type check after signing safeguards | PASS | 0 | `npm run lint` (`tsc --noEmit`). |
| Production build after signing safeguards | PASS | 0 | `npm run build`; Vite and the server bundle completed. |
| Full canonical test suite after signing safeguards | PASS | 0 | `npm test`: 825 passed, 0 failed; production acceptance gate 18/18. |
| Changed-file whitespace check | PASS | 0 | `git diff --check` passed for the document signing UI, signed-document route, and regression tests. |
| Client portal chat disclosure smoke | PASS | 0 | Reopened the existing signed-in portal and confirmed the chat tab says end-to-end encryption is unavailable and warns that message contents are processed/stored server-side. No chat message was sent. |
| Appointment-form smoke | PASS | 0 | Opened the appointment form, inspected available fields, then cancelled without submission; no appointment was created. |
| Type check after chat disclosure | PASS | 0 | `npm run lint` (`tsc --noEmit`). |
| Production build after chat disclosure | PASS | 0 | `npm run build`; Vite and the server bundle completed. |
| Full canonical test suite after chat disclosure | PASS | 0 | `npm test`: 825 passed, 0 failed; production acceptance gate 18/18. |
| Chat disclosure whitespace check | PASS | 0 | `git diff --check -- src/components/ClientPortal.tsx` passed. |
| Consultation-center diff check | PASS | 0 | `git diff --check -- src/components/ConsultationCenter.tsx` passed. |
| Scoped whitespace check | PASS | 0 | `git diff --check -- src/utils/api.ts src/utils/api.auth.test.ts` passed. A whole-worktree check still reports trailing whitespace in existing generated `dist/server.cjs`; left build artifacts untouched. |
| Focused HR regression tests | PASS | 0 | 7 passed, 0 failed. |
| Restarted app | PASS | 0 | Restarted the existing local development server with approval; readiness returned HTTP 200 on ports 3000, 3001, and 5173. |
| HR runtime check | PASS | 0 | After reload, live HR dashboard showed total staff 0, matching the “Hồ sơ 360°” count 0. |
| Finance runtime check | PARTIAL | 0 | Finance view rendered: posted income/expenses 0; outstanding installments 5,177,345,452₫ across 49 payment plans. No financial records were changed. |
| Case-management runtime check | PARTIAL | 0 | Litigation case list rendered and reported 0 cases. The relationship between these records and the 49 finance payment plans remains unverified. |
| Calendar/events runtime check | PARTIAL | 0 | Annual calendar and litigation-events view rendered for 2026; the week 02–08/11/2026 showed 0 events on each day. No event was added. |
| Notifications runtime check | PARTIAL | 0 | Notifications page rendered and reported “Chưa có thông báo nào.” No notification was created or marked read. |
| Legal-documents runtime check | PARTIAL | 0 | Search view rendered 12 entries; several 2026 documents in the UI correspond to hard-coded startup seed records and have not been verified against authoritative legal sources. |
| QR case lookup runtime check | PARTIAL | 0 | QR lookup view rendered and reported 0 cases. No QR code or case record was created. |
| Legal-document startup regression | PASS | 0 | New isolated SQLite startup test confirms pre-existing legal-document rows are preserved, including a religious-category row. |
| Expired-session UI handling | PASS | 0 | Protected API 401 responses now clear cached identity regardless of route-specific error text; login and device-verification failures preserve an existing session. |
| Post-fix lint | PASS | 0 | `npm run lint` after adding the startup safeguard and test. |
| Security-monitor runtime check | PARTIAL | 0 | Security and audit screen loaded after reload; SQLite active, Firestore sync explicitly disabled, backup not configured, and no WAF blocks reported. |
| Host-resource cross-check | WARNING | 0 | Security UI sampled CPU at 37.9–82.7%, RAM at 93.8–94.8% (15.3–15.5 GB / 16 GB), and disk at 96.1%. macOS `top` showed 15 GB used and CPU 68.6% busy at one sample; `df -h /` reported 9.2 GiB available on the 233 GiB APFS volume. No cleanup or process changes were made. |
| Lazy-module retry | PARTIAL | 0 | One security-view navigation produced `net::ERR_NETWORK_IO_SUSPENDED` for dynamic imports. After page reload, the view loaded; direct requests for `ERPAdminModule.tsx` and `FaceRecognitionView.tsx` both returned HTTP 200. Not reproduced after reload. |
| Browser E2E | UNVERIFIED | 1 | `npx playwright install --with-deps chromium` failed: Playwright does not support Chromium on macOS 12. |
| UI layout smoke | PASS | 0 | Finance and HR views rendered; at 390px, 768px, and 1280px, document width matched viewport width. This is not a substitute for E2E. |

**Current Overall**: NEEDS_SIGNOFF — full canonical suite (825/825), acceptance gate (18/18), type check, production build, and the digital-signing UI smoke passed. Electronic signing remains intentionally unavailable because no verified signing provider is configured; the browser smoke confirmed preview-only copy and a disabled submit action. Repeatable browser E2E remains unverified. Consultation-center PBX is unconfigured; finance/case records need owner reconciliation; legal-library records need authoritative source verification; and host memory/disk availability warrants operational review. Docker is unavailable, Node.js v24.16.0 and npm registry access are available. No approved runtime testing strategy or runtime-validation config was found, so no mutating browser journey was invented.

### Fixes made

- HR headcount now uses the same staff directory population as the HR profiles view, excluding accounts that the directory excludes.
- Stale attendance devices are reported as offline during reads without updating IoT inventory in the HR dashboard GET handler.
- An isolated regression test verifies the headcount source, stale-device display status, and that stored device status is not changed.
- Database startup no longer removes legal documents by category or deletes the full legal-documents table when its count is low. Hard-coded demo legal-document insertion now requires an explicit `SEED_DEMO_LEGAL_DOCUMENTS=true` opt-in and an empty table.
- Protected API 401 responses now clear stale browser identity except for public login, device-verification, and session-revocation credential attempts; regression tests cover route-specific `Unauthorized` responses and preservation of an existing session during failed login/device verification.
- Consultation Center now displays telephony status from `/api/telephony/status`, removes unsaved sample gateway controls and fabricated PBX/AI/client/case states, and mounts the existing server-backed softphone when requested.
- Removed the fabricated AI-summary content. A dedicated safe call-note summary endpoint is not available, so the control is now clearly unavailable and notes are not sent to the general tool-enabled AI assistant.
- Call recordings now use the provided recording URL through native audio controls; the simulated progress-bar playback was removed. No live business records were modified.
- Client-portal presence heartbeats are now sent only for external accounts, avoiding repeated 403 responses for internal staff accounts.
- The document-signing page now identifies its fixed templates and signature area as an unverified preview, removes fabricated representative/seal/OTP/SHA256 claims, and disables the submit control. The signed-document write API returns 503 until verified electronic-signature integration exists; existing records remain untouched.
- The client chat no longer claims E2EE: Socket.IO messages are handled by the server and read from server-side `live_messages` storage. The UI now discloses that limitation and advises against sending passwords, verification codes, or sensitive legal documents.

### Data and process notes

- The focused regression tests use an isolated temporary SQLite database; they did not write to the live business database.
- Before the GET side-effect fix, the browser inspection of the HR dashboard invoked a handler that could mark stale IoT devices offline. The UI showed the registered attendance devices as offline. No case, payment, receipt, or HR records were created.
- Before restart, the old server process continued to show the old HR headcount of 1 while the directory tab showed 0. After the approved restart and browser reload, the live HR headcount now shows 0, matching the directory.
- The finance screen shows 49 payment plans totaling 5,177,345,452₫ in receivables while the litigation list shows 0 cases. The available UI evidence does not establish whether these plans should map to active cases; preserve all records pending owner reconciliation.
- The calendar and litigation-events surfaces rendered for November 2026, with zero events shown for each day of the displayed week (02–08 November). Notifications rendered an empty state. No sample data was created, so the calendar and notification flows were not write-tested against the live database.
- The legal-document library displayed 12 entries. Source inspection found hard-coded 2025/2026 legal-document examples, some shown as “Sắp có hiệu lực” despite listed effective dates before the current date; none were checked against an authoritative legal source. These records were not modified. The startup deletion behavior was removed and covered by an isolated SQLite regression test.
- QR case lookup rendered an empty state with 0 cases; no QR code or case record was generated.
- The security dashboard reports high host memory usage and 96.1% disk usage. A contemporaneous macOS sample showed 15 GB of 16 GB memory used and 9.2 GiB available on the APFS volume. CPU readings varied between samples. These observations were recorded without cleanup, restarts, or other host changes.
- Security-view lazy imports briefly failed with `net::ERR_NETWORK_IO_SUSPENDED`; reloading the page made the view render, and direct requests for the affected entry module and an IoT module both returned HTTP 200. Treat this as a transient browser/runtime event, not a confirmed application defect.
- The internal chat channel list and channel switching rendered in the browser, but the inspected channels showed no messages. A WebSocket connection reported that it closed before establishment; do not treat live chat delivery as verified.
- Call-center analytics rendered with zero metrics and an empty branch table, while explicitly reporting that the PBX gateway is not configured. This is an external integration/configuration gap, not evidence that the underlying telephony service works.
- The latest complete canonical run finished with exit code 0 after 7m14s: 824 tests passed, 0 failed, and the acceptance gate passed all 18 checks. Focused auth tests passed 9/9 and TypeScript checking passed. The broad `git diff --check` continues to flag trailing whitespace in generated `dist/server.cjs`; the edited auth source/test files pass the scoped check.
- The restarted server is left running as it was before the restart. SQLite remains connected; Firestore inbound and outbound sync are disabled.
- `npm run build` regenerated tracked `dist/` output. It was left in place rather than restoring files because the workspace was already dirty and no pre-build snapshot of those artifacts was available.

## Previous Full Runtime Validation (2026-11-01) — Summary

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Startup | PASS | 0 | Existing HTTPS development server ready on ports 3000, 3001, and 5173; `/health/ready` returned 200 on all three. |
| Acceptance gate | PASS | 0 | 18 passed, 0 failed, 0 critical failures. |
| Canonical test suite | PASS | 0 | `npm test`: 698 passed, 0 failed, 0 skipped. |
| Type check | PASS | 0 | `npm run lint` (`tsc --noEmit`). |
| Production build | PASS | 0 | Vite frontend (4,987 modules) and bundled server built to a temporary directory, then removed. |
| Firestore emulator | PASS | 0 | Rules and Firebase Admin/SQLite import, outbox, real-time sync, update, and delete integration checks passed against the local demo emulator. |
| AI live smoke | PASS | 0 | Admin UI's synthetic `/api/ai/ask` request returned a response from `NVIDIA-deepseek-ai`; all three listeners reported `READY` and latest run `success`. |
| Website | PASS | 0 | Home, contact, about, services, practice areas, legal tools, recruitment, and culture routes returned 200 and rendered content. Contact form required fields were present. |
| CMS | PASS | 0 | Dashboard and all 18 CMS navigation sections rendered, including news, services, team, recruitment, users, offices, contact settings, brand, culture, and AI configuration. |
| ERP | PARTIAL | 0 | Authenticated Admin session revalidated; 30 ERP navigation targets opened with no 5xx responses in the follow-up sweep. LAN topology and device-list APIs returned 200. One earlier browser console entry reported an uncorrelated 500 and was not reproduced, so the ERP is not marked fully clear. |
| Client portal | PARTIAL | 0 | Client-management view rendered; external-client case/messages/appointment flows were not browser-tested because no client test account was available. Server-side client-isolation tests passed in the full suite. |
| HTTPS/API smoke | PASS | 0 | `/`, `/erp`, `/cms`, `/client-portal`, and `/health/ready` returned 200 on ports 3000, 3001, and 5173. Protected APIs returned 401 without a valid session. |
| Browser assets/session | FAIL | 0 | Two chat-upload image URLs returned `200 text/html` instead of image content. After server restart, the UI continued rendering cached Admin/CMS state while `/api/auth/me` returned 401. |

**Overall**: NEEDS_SIGNOFF — the canonical test suite and type check pass, the website/CMS render, and 30 ERP navigation targets were revisited under a valid Admin session. Remaining gaps include the uncorrelated transient 500, missing chat-upload assets, and the external-client portal flow without a dedicated client test account.

## Environment and test tiers

- **Node.js**: AVAILABLE — v24.16.0.
- **Docker**: UNAVAILABLE — no working Docker runtime; Compose/Caddy production deployment was not started.
- **Browser**: Existing browser loaded public, CMS, ERP, and client-management surfaces. It does not have a dedicated external-client test account.
- **Playwright Chromium install**: UNAVAILABLE — `npx playwright install --with-deps chromium` reports that Playwright does not support Chromium on macOS 12. The interactive browser smoke is not a substitute for a repeatable browser E2E suite.
- **Infra tier**: Local SQLite plus Firestore Emulator. Emulator testing is isolated from cloud projects and does not verify production credentials, IAM, or network access.
- The HTTPS development server was restarted to clear a stale Vite dependency optimizer cache. This invalidated the existing server-side login session; the local database was preserved and cloud Firestore sync remained disabled.

## Test evidence

- `npm test` with a temporary, cryptographically generated `ADMIN_INITIAL_PASSWORD` — exit 0; acceptance gate **18/18**, Node test runner **698/698**.
- `npm run lint` — exit 0.
- Production frontend and server build to temporary output — exit 0; generated files removed.
- AI provider and document route tests — **22 passed, 0 failed**.
- Isolated authentication session tests — **3 passed, 0 failed**.
- `npm run test:firestore-rules` with a temporary admin secret — exit 0; rules, SQLite import, direct/outbox writes, real-time updates, and deletion exercised against the Firestore Emulator.
- Browser route checks on ports 3000, 3001, and 5173 — website `/`, `/erp`, `/cms`, `/client-portal`, and `/health/ready` returned HTTP 200.
- Public website routes `/gioi-thieu`, `/linh-vuc-hoat-dong`, `/dich-vu`, `/cong-cu`, `/tuyen-dung`, `/van-hoa-doanh-nghiep`, and `/lien-he` returned HTTP 200. The contact form rendered required name, phone, message, and consent fields; no real form submission was sent.
- CMS browser navigation exercised all 18 sections without creating, editing, approving, or deleting content.
- ERP browser navigation visited 30 navigation targets under an authenticated Admin session; the follow-up sweep observed no HTTP 5xx responses. LAN topology and device-list APIs returned 200 with an unconfigured/empty state. A prior browser console entry recorded one 500 whose request could not be correlated; it was not reproduced during the follow-up.
- The browser-rendered client-management surface was inspected. External-client case and messaging UX was not tested without a dedicated client test login.
- Full suite contains client/case authorization, external-account permission, appointment ownership, and CMS approval tests; all passed as part of the 698/698 run.
- Live AI smoke prompt contained no client or case data; it returned `AI hoạt động thực tế qua NVIDIA-deepseek-ai.`. AI status on ports 3000, 3001, and 5173 reported `READY`, with latest run `success`.
- HTTPS health checks on ports 3000, 3001, and 5173 — HTTP 200.
- Protected API checks without credentials — HTTP 401, as expected.
- Two persisted chat attachment URLs returned HTTP 200 with `Content-Type: text/html`, so the browser cannot render those images.
- After the dev-server restart, `/api/auth/me` returned 401 while the frontend still displayed the cached Admin/CMS dashboard and Admin identity from local storage.

## AI provider notes

- The configured NVIDIA DeepSeek provider successfully served an actual synthetic chat request. Ollama remains offline; no model was downloaded.
- The dedicated provider connection button previously timed out at its 30-second limit even though the actual AI request completed. The NVIDIA-specific smoke timeout is now 90 seconds; other providers remain capped at 30 seconds. A regression test verifies the timeout selection.
- The dev server has since been restarted, so the 90-second NVIDIA provider timeout is active.
- The UI intentionally labels a prior successful AI inference as “connection unverified” until a dedicated provider connection check succeeds; that label is not evidence that the actual AI request failed.

## External service and deployment gaps

- Docker is unavailable, so Compose startup, production reverse-proxy behavior, and container networking remain unverified.
- Public DNS, inbound ports 80/443, and Let's Encrypt issuance/renewal were not tested.
- Firestore rules and sync passed only on the local emulator. The local development profile intentionally disables cloud sync. No live project/database, sync direction, or backup approval was provided, so production synchronization was not enabled.
- Ollama is offline and its configured model was not pulled.
- The full Playwright Chromium installation is unsupported on this macOS 12 host; browser smoke passed through the available browser session, but automated E2E coverage remains a gap.
- `npm ci` reported 30 dependency audit advisories (2 low, 23 moderate, 5 high). They were not assessed or changed as part of runtime validation.
- The dedicated external-client UI journey was not exercised; only the backend isolation/authorization tests were run.

## Issues and follow-up

| # | Severity | Description |
|---|---|---|
| 1 | Resolved | Protected API 401 responses clear cached identity and notify the app; failed login, device verification, and logout-all credential attempts do not clear a valid local session. |
| 2 | Low | Two persisted chat image URLs return `200 text/html`, not image bytes; affected chat images render broken. Identify and repair/remove the stale attachment references. |
| 3 | Environment constraint | Docker runtime is unavailable; production Compose/Caddy deployment remains unverified. |
| 4 | Environment constraint | Chromium cannot be installed by Playwright on macOS 12; repeatable browser E2E remains unverified. |
| 5 | Awaiting authorization | Live Firestore sync requires the target project/database, desired sync direction, backup confirmation, and explicit authorization. |
| 6 | Follow-up | Review the 30 dependency advisories reported by `npm ci` separately before deciding whether to upgrade packages. |
| 7 | Follow-up | Complete client-specific browser checks with a dedicated test client account. The Admin-authenticated ERP navigation sweep is complete; investigate the single uncorrelated 500 if it recurs. |

## Latest Follow-up (2026-11-10)

**Updated**: 2026-11-10T16:01:44+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Existing canonical suite | PASS | 0 | Latest completed run: `npm test`, 18/18 acceptance checks and 865/865 Node tests passed. `npm run lint` also passed. No source code was changed during this follow-up, so these commands were not rerun. |
| Approved-port readiness | PASS | 0 | Existing HTTPS listeners on ports 3000, 3001, and 5173 returned HTTP 200 on `/healthz`; the authenticated runtime check on port 3001 also returned `/health/ready` with SQLite connected. No additional application listener was started. |
| Socket.IO | PASS | 0 | Direct Socket.IO handshakes connected on all three approved ports; the browser later showed active connections receiving frames. Earlier close-before-establishment warnings were not reproduced as a persistent failure. |
| HR API and UI | PARTIAL | 0 | Fifteen sampled HR API routes returned 200 for Admin; anonymous payroll access returned 401. HR submodules rendered, but the live database has zero staff, so attendance, leave, and payroll user journeys could not be exercised with real staff records. Contracts, training, and equipment have read-only API routes. |
| AI external call | FAIL | 0 | One synthetic, stateless prompt returned HTTP 429; the response reported NVIDIA DeepSeek provider error 504. The dashboard marked AI degraded and reported Ollama offline. No client, case, or employee data was sent. |
| Firestore/cloud sync | UNVERIFIED | 0 | `/health/ready` reported inbound import, realtime sync, and outbound sync disabled. No remote project was contacted and no sync was enabled. |
| Email/Gmail | UNVERIFIED | 0 | The Gmail sandbox UI returns hard-coded simulated responses and is not an actual Gmail API call. No SMTP email was sent because the available device-verification flow would address the account's stored email rather than a designated test inbox. |
| Payments | PARTIAL | 0 | Finance dashboard and receipts APIs returned 200. A malformed synthetic bank webhook returned the expected 400 before any transaction processing. The code exposes an inbound signature-checked webhook and a local simulation route; no external payment-provider sandbox is configured or verified. |
| IoT | UNVERIFIED | 0 | MQTT status returned 200 with `not_configured`; the live dashboard showed both attendance devices offline. No device command or broker connection was attempted. |
| VoIP/meeting | UNVERIFIED | 0 | Creating an internal meeting invite returned 503, “LiveKit service is not configured.” No room or participant token was created. |
| Browser coverage | PARTIAL | 0 | Existing browser session exercised all 39 ERP menu modules and HR subsections; APIs and selected data flows were sampled. This does not establish that every button and every CRUD workflow works. Playwright CLI is available, but a repeatable Playwright Chromium E2E suite remains unavailable on this macOS 12 host per the earlier install attempt. |

**Overall**: NEEDS_SIGNOFF — canonical tests, lint, local readiness, and sampled protected APIs pass, but the AI provider is failing, external email/cloud/payment/IoT/LiveKit integrations are not verifiably sandbox-connected, and zero HR staff prevent operational HR workflow coverage. No source-level bug was confirmed, so no production code was changed.

### Verdict

```text
environment:
  docker: UNAVAILABLE — Docker CLI is not installed
  node: AVAILABLE — v24.16.0
  playwright: PARTIAL — CLI v1.65.0 available; Chromium installation is unsupported on this macOS 12 host
  infra-tier: FALLBACK(embedded/local) — isolated SQLite tests; live runtime uses existing SQLite
  browser-tier: PARTIAL — integrated browser smoke; repeatable Playwright E2E unavailable
startup: PASS — existing app; /healthz returned 200 on 3000, 3001, and 5173
integration: PASS — exit_code: 0, passed: 865, failed: 0, skipped: 0, canonical suite from latest completed run; external integrations remain unverified
e2e: PARTIAL — exit_code: 0, browser/API checks on existing port 3001; not every button/CRUD flow or external integration was exercised
overall: NEEDS_SIGNOFF — automated and local checks pass; configured external services and data-backed HR workflows remain blocked
```

### Findings and follow-up

- HRM is already present; do not add a duplicate HR system. Employee, attendance, leave, payroll, KPI, recruitment, and related sections are wired into the application.
- Extend HR CRUD for contracts, training, and equipment only if those write workflows are required.
- Retry the AI synthetic smoke only after the configured provider is healthy; do not retry against live business data.
- For external end-to-end testing, configure explicit sandbox endpoints and a designated test mailbox. Keep Firestore outbound/realtime sync disabled until a test project and approved test data are available.
- Existing dirty worktree changes predate this follow-up; no source files were modified or reverted.

## Verification Rerun (2026-11-10)

**Updated**: 2026-11-10T16:20:30+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Canonical acceptance and test suite | PASS | 0 | `npm test` completed in 231.2 seconds: 18/18 acceptance checks and 865/865 Node tests passed; 0 failed. The runner used a temporary SQLite database and removed it; no application business records were created or deleted. |
| Type check | PASS | 0 | `npm run lint` (`tsc --noEmit`) exited 0. |
| Existing app readiness | PASS | 0 | Browser fetch to `/healthz` returned HTTP 200 on existing ports 3000, 3001, and 5173. No new application server was started. Route-level tests bind OS-assigned loopback-only ephemeral ports and close them; these are not user-facing app listeners. |
| Source changes | NONE | 0 | No implementation defect was confirmed during this rerun; no source code or pre-existing source changes were modified. |

This rerun strengthens the automated result but does not prove that every visible button or every module workflow works end-to-end. Existing tests exercise broad unit/API/database behaviors, while the live browser checks cover selected navigation and data-backed screens. Mutating CRUD flows against the shared live database and real external services remain unverified where test-only accounts, synthetic fixtures, or verified sandbox endpoints are unavailable.

## Live TEST-Only Document Registry Flow (2026-11-10)

Using the existing authenticated Admin browser session on port 3001 and only synthetic `TEST` content:

1. Opened **Sổ đăng ký văn bản** and confirmed the **Lưu và cấp số** action is disabled until required fields are populated.
2. Used the UI to enter a document type, date, `TEST E2E UI ...` summary, and synthetic body text; saved it and received `0002/2026/CVDI-ADL`.
3. Read the new record back through the UI/API; the title, full text, creator, and `REGISTERED` status persisted.
4. Used the UI cancellation action with an explicit TEST-only reason. Read-back confirmed `CANCELLED`, cancellation actor/time/reason, and history events for draft creation → registration → cancellation. The issued number remains reserved, as designed.
5. Confirmed the earlier `TEST - Kiểm tra cấp số và lưu hồ sơ` entry remains `REGISTERED` with its original number `0001/2026/CVDI-ADL`; it was not changed or deleted.
6. Confirmed anonymous access to the registry list returns 401; the authenticated Admin list/read paths return 200.

No client/case information was used. The canceled synthetic record is retained for audit rather than physically deleted. This validates one representative create/read/cancel UI flow and does not establish that every button, role-specific UI, upload format, or external integration works.

## API Connection Audit and Meeting Route Fix (2026-11-10)

**Updated**: 2026-11-10T17:18:00+07:00

- The initial route-auth scanner counted 494 registrations because it omitted `HEAD` and `OPTIONS`; the corrected TypeScript AST inventory counts 496 declarations across 28 route files: 197 GET, 197 POST, 46 PUT, 50 DELETE, 4 PATCH, 1 HEAD, and 1 OPTIONS. This is an inventory, not evidence that every declared handler has been invoked.
- Probed 34 distinct, representative read/status endpoints on the authenticated port 3001 across auth, AI, agent services, API gateway, meetings, calls, case assignment/case management, clients, CMS, contact, CRM, document registry, documents, finance, HRM/payroll, IoT, legal documents, payments, permissions, trash, and users. Before the fix, 33 returned HTTP 200 and one failed with HTTP 500. After restarting the existing dev process on its original ports, all 34 returned HTTP 200, including the formerly failing meeting-candidate endpoint.
- **Confirmed defect**: `GET /api/meetings/reviews/candidate-groups` selected `users.status`, but the application’s actual users schema has no such column. Replaced that invalid filter with a schema-supported `locked_until` check that excludes currently locked internal users and fails closed for invalid non-null lock timestamps.
- Added an integration regression in `meeting.routes.test.ts` covering internal-user filtering, expired locks, and exclusion of active locks. Targeted meeting route tests: **14/14 passed**. `npm run lint` passed. `npm run build` passed.
- Readiness returned 200 with the database connected on 3000, 3001, and 5173. One existing process owns all three listeners; no additional application port was opened. The authenticated request to `candidate-groups` now returns 200 with zero candidate groups in the current data, so a populated cross-user case review was not verified.
- Anonymous requests to `/api/auth/me`, meeting candidates, HR employees, document-registry policy, and finance transactions all returned 401, confirming those sampled routes require authentication.
- Telephony reports `unconfigured`; IoT MQTT reports `not_configured`; Firestore readiness says the service is available but inbound, realtime, and outbound sync are disabled. HTTP 200 means the API responded, not that these external systems are connected.
- AI is responding at the API boundary, but its provider is degraded (the prior synthetic request returned HTTP 429 after upstream 504). LiveKit is not configured. Payment routes are local/bank-webhook based rather than a verified external payment sandbox. No email was sent, payment transferred, cloud sync enabled, or physical-device command issued.

**Conclusion**: the confirmed meeting API defect is fixed and verified on the live server after restart; all 34 sampled read/status APIs responded successfully, and sampled protected APIs rejected anonymous requests. This does not establish that all 496 declarations, mutation paths, role combinations, WebSocket flows, uploads, or integrations work end-to-end. Several external integrations are unconfigured or degraded, and additional populated, role-specific test accounts plus verified external sandboxes are needed for broader verification. Overall remains **NEEDS_SIGNOFF**.

## Route, Permission, WebSocket, and Build Follow-up (2026-11-10)

**Updated**: 2026-11-11T07:00:47+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Full route declaration and authorization inventory | PASS | 0 | Scanner now includes all 496 handler declarations across 28 route files (197 GET, 197 POST, 46 PUT, 50 DELETE, 4 PATCH, 1 HEAD, 1 OPTIONS). 459 are guarded directly or by inherited middleware; 37 have explicit public/capability policies. |
| Role/permission matrix | PASS | 0 | `routeAuthorizationMatrix.test.ts`: 4/4 tests. Every permission key and literal role policy is evaluated against all persisted internal roles and external account types; 37 unguarded/public cases are explicitly classified. |
| API Gateway HEAD/OPTIONS regression | PASS | 0 | `gateway.mqtt.test.ts`: 11/11. Anonymous OPTIONS is denied by the route guard, director OPTIONS is 204, authorized HEAD returns metadata, and the same HEAD request is denied without exposing count metadata when the director's case-read permission is revoked. |
| Full acceptance + canonical regression suite | PASS | 0 | `npm test`: acceptance 18/18 and Node tests 866/866, zero failures. |
| Type check and production build | PASS | 0 | `npm run lint` passed. Vite transformed 4,997 modules; frontend and server bundles built into a temporary directory to preserve the existing `dist/` contents. |
| Existing app restart/readiness | PASS | 0 | The fixed app runs on the same listeners (3000, 3001, 5173); `/health/ready` returned 200 on all three, and SQLite reported connected. No additional application port was opened. |
| Post-Firestore-fix app reload | PASS | 0 | Restarted the verified dev process so the snapshot suppression fix is loaded. The same process owns 3000/3001/5173; all return readiness 200, SQLite is connected, and startup/realtime/outbound Firestore sync remain disabled. |
| Live API Gateway HEAD | PASS | 0 | Authenticated HEAD returned 200 with numeric `X-Total-Count` and `REST-HEAD-v1`; anonymous HEAD returned 401. Live database contents were not included in the report. |
| Socket.IO transport/namespace | PASS | 0 | Authenticated browser completed Engine.IO WebSocket upgrade and Socket.IO namespace connection on each existing port. This does not verify each event, room-membership policy, message delivery, or anonymous capability flow. |
| Live-chat Socket.IO capabilities | PASS | 0 | Added four isolated regression tests for anonymous visitor-token binding/tampering, customer and partner self-room isolation, approved internal operator/overview roles, and filename-bound private-upload tokens. This verifies capability helpers, not every live socket event handler. |
| Live unauthenticated Socket.IO event denial | PASS | 0 | On the existing server at `https://localhost:3001`, emitted 11 join/message/read events with synthetic TEST identifiers from a socket without a session; all 11 returned `socket_authorization_error`. No message or business record was created. This verifies unauthenticated denial only, not authorized room access or delivery. |
| Live authenticated Socket.IO room authorization | PASS | 0 | In the existing signed-in internal-admin browser session on port 3001, `join_erp` and `join_chat_user` for the current user completed without authorization errors; requesting another user's chat room returned exactly one `socket_authorization_error`. No message/read event or database write was issued. This does not cover private channels, case rooms, or message delivery. |
| Live authenticated live-chat room authorization | PASS | 0 | From the same internal-admin browser session on port 3001, `join_admin` was allowed; joining a synthetic visitor room and a nonexistent chat channel were denied with `socket_authorization_error` (2 denials). No message/read event or database write was issued. |
| Live anonymous visitor capability authorization | PASS | 0 | Created an ephemeral visitor capability through `/api/live-chat/session` and connected to the existing Socket.IO service on port 3001. `join_visitor` for its issued visitor ID was allowed; a different visitor ID was denied with `socket_authorization_error`. No chat message was sent and no case data was touched. |
| Existing app readiness recheck | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. No additional application port was opened. |
| Firestore emulator rules + sync integration | PASS | 0 | `npm run test:firestore-rules` passed using project `demo-anh-duong-rbac` and a temporary SQLite database: security rules, Firestore-to-SQLite startup import, outbound sync/outbox, realtime import, and remote delete all ran against the local emulator. The test exposed and verified a fix for SQLite echo writes during realtime imports. Emulator shut down after the run. |
| Canonical suite after Firestore fix | PASS | 0 | `npm test`: acceptance 18/18 and Node tests 870/870, zero failures. |
| Production build after Firestore fix | PASS | 0 | Vite transformed 4,997 modules; client and server bundles completed in a temporary directory, preserving existing `dist/`. |
| External services | UNCONFIGURED / UNVERIFIED | n/a | Configuration-only preflight (presence booleans only; no secrets or endpoint values printed) found LiveKit, MQTT, Telephony, and SMTP settings absent; no Firestore staging project/database or emulator configured; bank webhook secret absent. The AI API reports one active stored provider, but its endpoint is not explicitly sandbox-marked; its latest recorded run is an error. Readiness reports Firestore sync disabled and MQTT not configured. No external provider request, payment, email, cloud sync, or device command was initiated. |

The local Firestore Emulator is now verified as a sandbox for rules and sync mechanics. The deployed/runtime Firestore project is still not verified: no staging project/database or emulator was configured for the running app, so synchronization remains disabled. The other six selected integrations (AI, LiveKit, MQTT, Telephony, payment, and email) remain **not eligible for live sandbox calls** until their endpoint is confirmed as a sandbox and the required configuration is present locally. The existing AI provider was not contacted because its endpoint could not be verified as non-production.

### Confirmed fix

The API Gateway declared `HEAD /api/v1/cases` after `GET /api/v1/cases`. Express matched HEAD through the earlier GET handler, so the intended metadata handler and `X-Total-Count` response were not reached. The metadata handler is now registered before GET and requires the same case-read permission. Regression tests cover the allowed and revoked-permission cases. `HEAD` and `OPTIONS` were also added to the route authorization inventory so future route registrations cannot silently evade the policy scan.

The Firestore Emulator integration test exposed a sync echo race: applying an incoming Firestore snapshot to SQLite fired local change triggers and queued a write back to Firestore. A queued snapshot write could race a later delete and recreate the document. Realtime snapshot mutations are now wrapped in the existing `isSyncingFromFirestore` suppression state, restoring the previous state in `finally`. The emulator test asserts imported changes do not enter the outbound outbox and verifies remote delete. Emulator rules intentionally log `PERMISSION_DENIED` for deny-case assertions; the test completed with exit code 0.

### Coverage boundary

All 496 declarations are inventoried and their middleware/public-policy classification is checked; the complete automated suite exercises many read/write/delete and role-specific workflows. It does **not** make a live request to every handler or every request-body/resource/role combination. There are 297 write/delete registrations (POST, PUT, PATCH, DELETE); the shared production database and external effects are not safe fixtures for exhaustively invoking all of them. Full per-handler runtime coverage still requires isolated route fixtures/test accounts and fake or vendor-provided sandboxes. Socket transport, rejection of 11 unauthenticated events, and one authenticated internal user's own-room/ERP-room authorization are verified, but private channels, case-room access, other role combinations, and realtime message delivery are not comprehensively E2E-tested.

**Updated conclusion**: the route inventory and authorization-policy matrix now cover all 496 declarations, the API Gateway HEAD discrepancy is fixed, the canonical suite/build pass, and Socket.IO connects on the approved ports. Eleven unauthenticated sensitive events were denied. A live authenticated internal session could join its own chat room, the ERP room, and the live-chat operator room; another user's chat room, a synthetic visitor room, and a nonexistent channel were denied. A live anonymous visitor capability could join only its issued visitor room. It would be inaccurate to claim that every route's business behavior, every mutation/role/data combination, all authorized socket behavior, or every external integration is verified. Overall remains **NEEDS_SIGNOFF** until those test fixtures and external sandboxes are available.

## Final Verification Rerun (2026-11-11)

**Updated**: 2026-11-11T07:22:09+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Acceptance + canonical test suite | PASS | 0 | `npm test`: all acceptance gates passed and 870/870 Node tests passed. |
| Type check | PASS | 0 | `npm run lint` (`tsc --noEmit`). |
| Existing app readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |
| Scoped whitespace check | PASS | 0 | `git diff --check` passed for the report and implementation/test files in this validation scope. |

No application ports were added and no business mutation or external provider call was made in this rerun. These results confirm the automated suite and readiness, not exhaustive behavior of all 496 routes or every UI action, permission/data combination, realtime event, or external integration. Overall remains **NEEDS_SIGNOFF**.

## Primary-Port Read-Only UI Verification (2026-11-11)

**Updated**: 2026-11-11T07:33:22+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing HTTPS ports 3000, 3001, and 5173. |
| Primary port homepage | PASS | 0 | Read-only GET `/` returned HTTP 200 with `text/html` on ports 3000, 3001, and 5173. |
| ERP screen navigation | PASS | 0 | On the existing authenticated browser session at `https://localhost:3001/erp`, navigated read-only to Dashboard, Litigation, Chat, Document Registry, and HR/KPI. All five rendered their expected headings and settled without a loading state. No create/update/delete action was invoked. |
| Isolated runtime shutdown | PASS | 0 | Stopped the temporary runtime-validation server after the user requested primary-port-only testing. |

This pass validates readiness, homepage responses, and five navigation/rendering paths only. It does not validate all buttons, forms, writes/deletes, route/role/data combinations, realtime message delivery, or external providers. The primary runtime uses the existing SQLite database, so destructive or mutating flows remain intentionally untested there. Overall remains **NEEDS_SIGNOFF**.

## Primary-Port Navigation Follow-up (2026-11-11)

**Updated**: 2026-11-11T07:35:43+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Additional read-only module navigation | PARTIAL | 0 | Dashboard, Operations Center, SLA/Supervision, and Operations Reports rendered and produced expected headings. The Legal Consultation view did not produce a heading in the check. |
| Authenticated route navigation | BLOCKED | n/a | During navigation, the existing browser session expired and protected requests returned 401; the UI returned to the sign-in prompt. Testing stopped without attempting another login or making further protected requests. |
| Primary port readiness after session expiry | PASS | 0 | `/health/ready` continued returning HTTP 200 on ports 3000, 3001, and 5173. |

This session-expiry event prevents completion of the remaining authenticated UI navigation checks. The 401 responses occurred without a valid browser session and are not evidence that the underlying protected handlers are faulty. No account credentials were entered and no data mutation was attempted.

## Authenticated UI Retry (2026-11-11)

**Updated**: 2026-11-11T07:53:07+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Current identity endpoint | PASS | 0 | Existing browser session's `/api/auth/me` returned HTTP 200 and an authenticated user indicator. |
| Specialized Records navigation | PARTIAL | 0 | The Legal Consultation navigation opened “Phân loại hồ sơ chuyên sâu”. Component data requests for QA evaluations and attendance then returned 401, and the navigation items disappeared from the sidebar; the UI showed a sign-in prompt. |
| Additional primary-port navigation | BLOCKED | n/a | Stopped further protected UI actions after the 401 responses; no re-login was attempted. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

The identity endpoint succeeding while module data requests returned 401 indicates a session/authorization inconsistency that needs diagnosis with a known test account. It is not enough evidence to classify all sessions as expired or to attribute the failure to the underlying route handlers. No credentials were entered and no mutation was attempted.

## Primary-Port Read-Only Module Navigation (2026-11-11)

**Updated**: 2026-11-11T09:06:54+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Current identity | PASS | 0 | Existing browser session `/api/auth/me` returned HTTP 200 before the navigation batch. |
| Customer-service and document modules | PASS | 0 | Legal case classification, Call Center Analytics, Consultation Center, CRM, Business Tools, Data Analytics, Paperless Scanning, and QR Case Lookup each rendered the matching screen heading after sidebar navigation. |
| Calendar, notification, and HR modules | PASS | 0 | Legal Library, Work Calendar, Case Deadlines, Notifications, and HR/KPI each rendered the expected heading. |
| Administration/monitoring navigation | PARTIAL | 0 | Security/Audit, Record Types, Memory Monitor, LAN Monitor, and Activity Log rendered their parent administration heading. Record Types was rechecked after loading and rendered its category list. At least one security/audit view showed a loading indicator at the first one-second sample; its full data readiness is not asserted. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

This batch exercised navigation and view rendering only, not every control, form, or data operation within those screens. No create/update/delete/send/approval action was invoked. Screens not accessible from the current sidebar/session and all external integrations remain unverified. Overall remains **NEEDS_SIGNOFF**.

## Additional Primary-Port Read-Only Navigation (2026-11-11)

**Updated**: 2026-11-11T09:23:30+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Current browser session | PASS | 0 | `/api/auth/me` returned HTTP 200 before the navigation batch. |
| Document, finance, and recycle-bin views | PASS | 0 | Document Registry, Payroll, Finance, and System Trash rendered their expected headings. No item-level restore/delete or financial action was selected. |
| Meeting workspace | PASS | 0 | Meeting workspace opened and displayed its LiveKit information; closed the window without joining a room or issuing a token request. External media service was not contacted. |
| AI training and platform views | PASS | 0 | AI Training Studio and AI Platform rendered. Platform UI reported 0 enabled providers; no prompt was submitted and no AI provider was called. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

These are navigation/render checks only. Cloud synchronization, IoT/device operations, bulk Gmail, AI generation, LiveKit meeting join, and other external/provider actions remain intentionally untested. No business record was modified. Overall remains **NEEDS_SIGNOFF**.

## Additional Primary-Port Navigation Batch (2026-11-11)

**Updated**: 2026-11-11T09:30:38+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Current browser authentication | PASS | 0 | `/api/auth/me` returned HTTP 200 before navigation. |
| Litigation and specialized case screens | PASS | 0 | Litigation rendered “Quản lý hồ sơ pháp lý”; out-of-court representation, internal/legal, and arbitration tabs rendered the shared “Phân loại hồ sơ chuyên sâu” view; case distribution rendered “Phân chia hồ sơ”. |
| Global search | PASS | 0 | Opened “Tìm kiếm toàn cục” and waited for loading to settle. No query was submitted. |
| System monitoring views | PASS | 0 | Memory/OOM, LAN monitoring, and activity-log navigation each rendered the administration shell. This confirms navigation only, not the underlying live monitoring feeds or audit data. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

Cloud synchronization and IoT screens were deliberately not opened because doing so may initiate external or device-related activity. No create/update/delete, search submission, or external provider call was made. Navigation success does not prove that controls or associated APIs behave correctly. Overall remains **NEEDS_SIGNOFF**.

## Primary-Port Read-Only API and Data-State Check (2026-11-11)

**Updated**: 2026-11-11T09:32:42+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Authenticated API requests observed during UI navigation | PASS | 0 | Browser resource timing showed 61 API requests across 24 unique paths; every latest observed path returned HTTP 200, including auth/me, system overview, case records, events/notifications, HR, finance, legal documents, messages, AI status, call stats, and appointments. This is limited to requests naturally triggered by the visited screens. |
| Screen data state | PARTIAL | 0 | Pages settled without loading indicators. Litigation, notifications, HR/KPI, and finance included empty-state content in the visible UI; no data was changed and no inference is made that these empty states are defects. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

This is not an exhaustive route sweep: the 24 observed GET paths do not include all 496 declarations and do not exercise alternate roles, bodies, resources, or mutation methods. No mutating endpoint or external integration was invoked. Overall remains **NEEDS_SIGNOFF**.

## Calendar Interaction and System Monitor Follow-up (2026-11-11)

**Updated**: 2026-11-11T09:35:17+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Calendar “Today” control | PASS | 0 | Clicking “Hôm nay” kept the calendar rendered and did not open a dialog or change event data. |
| Calendar event history | PASS | 0 | Opened “Lịch sử”; the panel rendered “Chưa có lịch sử hoạt động nào” and closed normally. No event was created or edited. |
| System security/monitor view | PARTIAL | 0 | The dashboard rendered and reported host RAM around 98.4% (about 16.1 GB / 16.4 GB) and storage around 96.1% (224.27 GB / 233.44 GB) in its latest display. These are app-displayed host metrics and were not independently measured; further heavy testing was stopped to avoid adding load. |
| Primary port readiness | PASS | 0 | Lightweight `/health/ready` checks returned HTTP 200 on existing ports 3000, 3001, and 5173. |

Given the elevated resource readings, no further CPU/memory-intensive suite was run in this UI-only continuation. No business record was modified and no external integration was called. Overall remains **NEEDS_SIGNOFF**.

## Dashboard Read-Only Tabs and Service Indicators (2026-11-11)

**Updated**: 2026-11-11T09:37:33+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Dashboard read-only tabs | PASS | 0 | Navigated Dashboard tabs for HR/KPI overview, HR staffing, KPI/billable hours, Security/WAF audit, and QC feedback. The dashboard content updated and settled; no write/approval controls were invoked. |
| AI and Firestore status indicators | PARTIAL | 0 | Dashboard reports AI `DEGRADED` with the latest run failed/Ollama offline, and labels Firestore available while explicitly stating sync is disabled. No AI prompt or Firestore sync was attempted. |
| Primary port readiness | PASS | 0 | Lightweight `/health/ready` checks returned HTTP 200 on existing ports 3000, 3001, and 5173. |

These are displayed status indicators and read-only tab navigation, not live verification of AI or Firestore provider availability. Mutating dashboard actions and all third-party integrations remain untested. Overall remains **NEEDS_SIGNOFF**.

## Document Registry Search Filter Smoke (2026-11-11)

**Updated**: 2026-11-11T09:40:01+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Synthetic search filter | PASS | 0 | Entered a unique synthetic query in the registry search field; the UI showed its no-match state. Cleared the query and the prior list view returned. |
| Data integrity | PASS | 0 | Used only the search field; did not open a document, export, edit, cancel, or register anything. Existing entries were left unchanged and their contents are not reproduced here. |
| Primary port readiness | PASS | 0 | Lightweight `/health/ready` checks returned HTTP 200 on existing ports 3000, 3001, and 5173. |

This validates only the registry's client-side/search filter flow, not authorization or every document-registration action. Overall remains **NEEDS_SIGNOFF**.

## Document Registry Filter Combination Smoke (2026-11-11)

**Updated**: 2026-11-11T09:42:21+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Year filter | PASS | 0 | Filtered by synthetic year `2099`; the list displayed its no-match state, then returned to the original unfiltered view after clearing the year. |
| Type and status filters | PASS | 0 | Selected a non-matching document type and draft status one at a time; each showed no matching rows. Restored both original filter values and the prior list returned. |
| Data integrity | PASS | 0 | Filter interactions only; did not open, export, register, edit, or cancel any document. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

This validates only the tested registry filter combination behavior and does not establish server-side authorization or registration workflow correctness. Overall remains **NEEDS_SIGNOFF**.

## Document Registry Date Range Filter Smoke (2026-11-11)

**Updated**: 2026-11-11T09:55:10+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Date range filter | PASS | 0 | Applied the synthetic future interval 2099-01-01 through 2099-12-31; the UI showed no matching records. Cleared both dates and restored the original list. |
| Session and data integrity | PASS | 0 | Browser identity check returned HTTP 200. No record was opened or changed and no write endpoint was invoked. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

This validates only the registry date filter UI and does not verify server-side filter enforcement or document workflow operations. Overall remains **NEEDS_SIGNOFF**.

## Calendar Form Validation Smoke (2026-11-11)

**Updated**: 2026-11-11T10:14:52+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Empty event title validation | PASS | 0 | Opened the new-event dialog and activated “Thêm mới” with an empty title. The UI showed “Vui lòng nhập tên sự kiện hoặc tiêu đề công việc.” |
| No-write assertion | PASS | 0 | No additional API resource request was observed after the empty submit. Closed the dialog using “Hủy bỏ”; no event was created. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

This validates only the client-side missing-title guard. Valid event creation, date validation, case-link validation, permissions, persistence, and notifications remain untested. Overall remains **NEEDS_SIGNOFF**.

## Calendar Start-Date Validation Probe (2026-11-11)

**Updated**: 2026-11-11T10:17:57+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Empty start-date probe | INCONCLUSIVE | 0 | Entered a synthetic title, cleared the visible date-picker text input, and submitted. No API request was emitted and the dialog was canceled. The expected start-date validation message was not observed, so client-side missing-date behavior is not verified; the date picker may retain its selected value while its text input is edited. |
| Data integrity | PASS | 0 | No event was created or changed. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

No conclusion is drawn about a date-validation defect because the UI probe did not establish that the component's date state was actually empty. Overall remains **NEEDS_SIGNOFF**.

## Calendar Start-Date Validation Retest (2026-11-11)

**Updated**: 2026-11-11T10:29:42+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Empty start-date validation | PASS | 0 | Reopened the add-event form, confirmed the date input initially held the current date, cleared it, and submitted with a synthetic title. The exact expected message “Vui lòng chọn ngày bắt đầu.” and red validation styling appeared. |
| No-write assertion | PASS | 0 | No API request was emitted after the invalid submit. Canceled the dialog; no event was created. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

This confirms the calendar's client-side missing-start-date guard, but valid event creation, persistence, permissions, case linkage, and notifications remain unverified. Overall remains **NEEDS_SIGNOFF**.

## Anonymous Protected-API Read Denial Smoke (2026-11-11)

**Updated**: 2026-11-11T10:30:57+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Anonymous protected GET requests | PASS | 0 | Sent unauthenticated GETs with credentials omitted to `/api/system/qa-evaluations`, `/api/attendance`, `/api/cases`, `/api/hr/dashboard`, `/api/finance/transactions`, and `/api/audit-logs`. All six returned HTTP 401 with no protected data. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

This verifies anonymous denial on these six sampled read routes only. It does not cover authenticated role combinations or other routes. No mutation or external service call was made. Overall remains **NEEDS_SIGNOFF**.

## Legal Library Search Filter Smoke (2026-11-11)

**Updated**: 2026-11-11T10:32:08+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Synthetic legal-library query | PASS | 0 | Entered a unique non-matching query; the view showed the no-results state. Cleared the query and returned to the library list. |
| Data handling | PASS | 0 | No document was opened, downloaded, or exported. The test only changed the local search field. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

This confirms only a basic legal-library search UI interaction; search correctness, source freshness, and document access controls remain unverified. Overall remains **NEEDS_SIGNOFF**.

## Legal Library Scope Filter Smoke (2026-11-11)

**Updated**: 2026-11-11T10:33:31+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Search-scope controls | PASS | 0 | Switched the radio selection from title to document-number search scope and restored title scope. The existing list remained rendered; no query was submitted. |
| Jurisdiction-scope filter | PASS | 0 | Switched from “Tất cả” to “Trung ương”; the view rendered 14 title results. Restored “Tất cả” and confirmed the original result titles returned. |
| Data handling | PASS | 0 | No document opened or downloaded; only view filters were changed. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

This confirms only client-visible filter state and result rendering. It does not validate completeness or legal accuracy of the catalog, search semantics, or document access authorization. Overall remains **NEEDS_SIGNOFF**.

## Global Search and CRM Filter Smoke (2026-11-11)

**Updated**: 2026-11-11T09:44:16+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Global search | PASS | 0 | Submitted a synthetic non-matching query; the UI showed the initial/no-result state. Cleared the query and returned to the search-start view. No suggested sample identity or case was selected. |
| CRM pipeline filter | PASS | 0 | Entered the same synthetic query in the CRM pipeline search; the UI showed “Chưa có lead phù hợp”. Cleared the query and restored the prior pipeline view. |
| Data integrity | PASS | 0 | No lead was submitted, selected, edited, or deleted. |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |

This verifies two client-side read/filter interactions only; it does not exercise lead creation or server-side search authorization. Overall remains **NEEDS_SIGNOFF**.

## Session-Cookie Authorization Fix and Verification (2026-11-11)

**Updated**: 2026-11-11T08:05:45+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Root-cause analysis | PASS | 0 | `src/lib/api.ts` explicitly set `credentials: "omit"`; this component API client had no bearer token in localStorage, while the authenticated browser session was carried by its same-origin cookie. The shared `fetchApi` defaults to including cookies. |
| Focused regression test | PASS | 0 | Added `src/lib/api.test.ts`: confirms the API client includes session credentials when no bearer token is stored. 1/1 test passed. |
| Primary-port read-only API check | PASS | 0 | On existing port 3001, authenticated GET `/api/system/qa-evaluations` and `/api/attendance` both returned HTTP 200 when sent with the browser session cookie. No mutation was called. |
| Specialized Records UI after fix | PASS | 0 | Reopened “Phân loại hồ sơ chuyên sâu”; expected heading rendered, no sign-in prompt, and the attendance card loaded. |
| Canonical acceptance and test suite | PASS | 0 | `npm test`: all acceptance gates passed; 45/45 acceptance checks and 871/871 Node tests passed, zero failures. |
| Type check | PASS | 0 | `npm run lint` (`tsc --noEmit`). |
| Primary port readiness | PASS | 0 | `/health/ready` returned HTTP 200 on existing ports 3000, 3001, and 5173. |
| Scoped whitespace check | PASS | 0 | `git diff --check` passed for the API client fix, its regression test, and this report. |

The previously observed 401s from the Specialized Records component were caused by omitting the same-origin session cookie in that API client. This client now includes credentials, matching the shared API fetch behavior. This resolves the observed QA/attendance read-path issue but does not validate unrelated API routes, mutations, every role/data combination, all UI actions, realtime message delivery, or external providers. No business record was modified and no external integration was called. Overall remains **NEEDS_SIGNOFF**.

## Notification Filter Smoke (2026-11-11)

**Updated**: 2026-11-11T10:34:43+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Notification filters | PASS | 0 | Switched among “Chưa đọc”, “Quan trọng / Khẩn cấp”, and “Tất cả thông báo”; each view showed the empty state. Restored “Tất cả thông báo”. |
| Data handling | PASS | 0 | Did not use “Đánh dấu tất cả đã đọc” or “Thêm thông báo”; no notification was created or modified. |

This verifies only the filter controls and empty-state rendering while the notification list was empty. It does not validate notification delivery, filter behavior with records, or permission boundaries. Overall remains **NEEDS_SIGNOFF**.

## Document Registry and QR Case Lookup Smoke (2026-11-11)

**Updated**: 2026-11-11T10:36:28+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Document registry search | PASS | 0 | Submitted a synthetic non-matching query; the table showed “Không có văn bản phù hợp với bộ lọc.” Cleared the query and restored the original one-row table. |
| QR case lookup view | PASS | 0 | The page rendered its empty-state message and reported zero cases. No QR code was generated or opened. |
| Data handling | PASS | 0 | No document or case was created, edited, cancelled, exported, or modified. |

This confirms only a basic registry search/restore flow and the QR lookup empty state. It does not validate document registration, search correctness across the full dataset, QR authorization, or customer-facing case progress. Overall remains **NEEDS_SIGNOFF**.

## Operations Report and Analytics Input Smoke (2026-11-11)

**Updated**: 2026-11-11T10:38:12+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Operations report view | PASS | 0 | Opened “Tổng quát”; rendered the report summary with zero cases, zero in progress, 0% completion, zero cases and zero events. Returned to the report list. |
| Analytics file-input configuration | PASS | 0 | Inspected the upload control: it accepts one `.csv` or `.xlsx` file; the view states limits of 10 MiB, 10,000 rows, and 100 columns. No file was selected or uploaded. |
| Data handling | PASS | 0 | No report export or business-data upload was performed. |

This confirms only a report screen render and the client-side file-input constraints. It does not validate report data freshness/accuracy, analytics parsing, actual size limits, or file safety. Overall remains **NEEDS_SIGNOFF**.

## Paperless Scanner and Legal Precedent Search Smoke (2026-11-11)

**Updated**: 2026-11-11T10:39:19+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Paperless scanner empty state | PASS | 0 | Scanner rendered with zero pages and no selected page. File input accepts multiple `image/*` files. No image was selected, camera opened, or PDF generated. |
| Legal precedent search | PASS | 0 | Searched for a synthetic non-matching term; zero precedent cards rendered with the no-match message. Cleared the query and confirmed the initial three cards returned. |
| Data handling | PASS | 0 | No document image was uploaded, captured, or stored; no precedent detail was opened. |

This confirms only the scanner empty state/input declaration and a local precedent-search filter round trip. It does not validate image processing/PDF output, data persistence, or legal precedent content and completeness. Overall remains **NEEDS_SIGNOFF**.

## Legal Fee Calculators Read-Only Smoke (2026-11-11)

**Updated**: 2026-11-11T10:40:18+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Court-fee calculator | PARTIAL | 0 | The no-value mode rendered a local estimate. Switching to “Có giá ngạch” exposed the dispute-value input. With that input blank, the previous estimate remained visible after pressing calculate; this may be stale-result behavior and needs a focused review before relying on estimates. |
| Legal-cost worksheet | PASS | 0 | The prefilled worksheet displayed four lines; its displayed subtotal, 10% VAT, and total were arithmetically consistent. No line, rate, or deduction was edited. |
| Data handling | PASS | 0 | No worksheet was added, deleted, printed, exported, or saved. |

These are UI/calculation smoke observations only; no legal or financial correctness is certified. The court-fee stale-result observation is not yet confirmed as a defect. Overall remains **NEEDS_SIGNOFF**.

## Audit Filters and Trash Empty-State Smoke (2026-11-11)

**Updated**: 2026-11-11T10:41:47+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Audit category filters | PASS | 0 | Switched among “Đăng nhập”, “Tải tài liệu”, “Xóa hồ sơ”, “Thay đổi quyền”, then restored “Tất cả”. The login filter rendered six rows, the other three categories rendered zero rows, and “Tất cả” rendered 50 rows. |
| Trash view | PASS | 0 | The system trash view showed its empty state. No selection, restore, permanent-delete, or clean-trash action was performed. |
| Resource caution | OBSERVED | 0 | The security dashboard displayed host RAM at 98.2% and SSD usage at 96.2%; a later browser snapshot showed RAM 97.2%. These are UI telemetry readings, not independently measured. Avoided further dashboard-heavy interaction. |

This confirms only audit category filter rendering and the trash empty state. Audit completeness, classification correctness, retention behavior, and authorization are unverified. Overall remains **NEEDS_SIGNOFF**.

## Case-Type Configuration Filter Smoke (2026-11-11)

**Updated**: 2026-11-11T10:43:31+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Case-type list | PASS | 0 | Read-only view rendered 10 case-type cards. |
| Category filters | PASS | 0 | “Đang hoạt động” rendered 10 cards, “Phân loại chính” rendered 9, and “Tất cả loại hồ sơ” restored the 10-card list. |
| Data handling | PASS | 0 | No category detail, edit, add, or delete action was performed. |

This confirms only list rendering and filter counts; it does not validate category correctness, editing permissions, or case assignment behavior. Overall remains **NEEDS_SIGNOFF**.

## Case Event and Deadline Overview Smoke (2026-11-11)

**Updated**: 2026-11-11T10:45:02+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Deadline overview page | PASS | 0 | The “Sự kiện & Hạn Tố tụng” / deadline overview view rendered without crashing; the page presented a summary / empty-state style layout and no data mutation controls. |
| Read-only scope | PASS | 0 | No event was created, edited, deleted, or imported. |

This confirms only the read-only render path for the deadline/event overview. It does not validate event data, deadline accuracy, or chronological sync logic. Overall remains **NEEDS_SIGNOFF**.

## Audit Contrast, Notification Alerts, and Court-Fee Formatting Follow-up (2026-11-11)

**Updated**: 2026-11-11T11:36:37+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Notification and fee formatter regressions | PASS | 0 | Focused Node tests: 6/6 passed, covering Vietnamese/legacy urgency labels, unread and deadline classification, stable reminder signatures, and `300.000 đ` formatting. |
| Type check | PASS | 0 | `npm run lint` (`tsc --noEmit`). |
| Canonical acceptance and test suite | PASS | 0 | `npm test` completed successfully, including the production acceptance gate and canonical Node tests. |
| Audit log UI smoke | PASS | 0 | Reloaded the existing authenticated `/erp` session, opened “Bảo mật & Nhật ký Audit”, and confirmed the audit panel rendered 50 rows with no empty-state or application error. The light-theme heading was visually inspected. |
| Notification UI smoke | PASS | 0 | “Thông báo & Cảnh báo” rendered the “Đến hạn / Nhắc việc” tab; current local data has 0 unread, 0 high-priority, and 0 due/reminder notifications. |
| Global reminder toast | UNVERIFIED | 0 | No real unread/unviewed item was present to trigger the toast. No synthetic notification or business record was created. The stable signature used by the dismissal guard is unit-tested, but the toast's appearance/dismissal was not browser-exercised. |
| Dark-theme audit visual check | UNVERIFIED | 0 | Theme-aware text/background classes are in place; only the light theme was visually inspected. Further dashboard interaction was stopped after the UI reported host RAM at 98.6% and volume usage at 224.78/233.44 GB; these are application telemetry readings, not independently measured. |
| Data handling | PASS | 0 | Browser checks were read-only; no notification, case, or financial data was created or changed. |

The audit table now uses readable foreground and control colors in light and dark themes. Notification filtering and badges normalize legacy/Vietnamese urgency values, unread-state variants, and due/reminder wording. Event reminders now persist normalized `important`/`urgent` levels. The global alert remains visible until dismissed or its underlying alert signature changes, rather than disappearing after a timer.

The empty notification state means the requested “có thông báo mới, bạn chưa đọc” toast could not be visually demonstrated against real unread data without mutating business state. Dark-theme visual verification and real due-event delivery remain open. Overall remains **NEEDS_SIGNOFF**.

## Event Urgency Classification Follow-up (2026-11-11)

**Updated**: 2026-11-11T12:14:21+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Event priority mapping regression | PASS | 0 | Shared mapping now preserves urgent notifications as “Khẩn cấp” in calendar events, maps important to “Cao”, and also retains low/normal levels. Regression coverage added to the notification utility tests. |
| Focused regressions | PASS | 0 | `node --import tsx --test src/utils/notifications.test.ts src/components/CourtFeeCalculator.test.ts`: 6 passed, 0 failed. |
| Type check | PASS | 0 | `npm run lint` (`tsc --noEmit`). |
| Canonical acceptance and test suite | PASS | 0 | `npm test` completed successfully after the priority-mapping change. |
| Browser verification of populated alerts | UNVERIFIED | 0 | Existing local dataset still had no unread notification to demonstrate the reminder toast; no business data was added or changed. |

Overall remains **NEEDS_SIGNOFF** until dark-theme visual verification, a real unread-notification toast flow, and real due-event delivery can be tested safely.

## Dark-Theme Audit Table Browser Check (2026-11-11)

**Updated**: 2026-11-11T12:16:56+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Dark-theme audit table | PASS | 0 | Switched the existing security dashboard to Dark Tech, verified the audit table rendered 50 rows, and checked computed foreground colors against its dark card background. Headings and primary values use light text; secondary timestamp/target text uses slate-500 on the dark surface. Captured a read-only browser view, then restored the original light theme. |
| Data handling | PASS | 0 | No audit filter, record, notification, or business data was modified. |

This closes the dark-theme visual check for the audit table. The unread reminder toast and delivery of a real due-event notification remain unverified because there were no real unread notices to exercise and no event was created for testing. Overall remains **NEEDS_SIGNOFF**.

## Notification Bell and Reminder Visibility Check (2026-11-11)

**Updated**: 2026-11-11T12:20:48+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Current-user notification API | PASS | 0 | Read-only `GET /api/notifications` returned HTTP 200 with an empty array: 0 visible notifications and 0 unread. |
| Header bell | PASS | 0 | Bell button is present and navigates to the notifications view. Its red numeric badge is intentionally conditional on a positive unread/chat count; no badge is shown for the current zero count. |
| Reminder toast | PASS | 0 | “Nhắc nhở”, unread count, “Xem ngay”, and close controls are implemented and rendered only while a matching unread/unviewed alert exists. No toast appeared because the current session has no alert items. |
| Screenshot comparison | CONTEXT DIFFERENCE | n/a | The supplied screenshot shows 3 unread alerts on a different hosted application origin. This local browser session is `https://localhost:3001/erp`, and its authenticated notification API currently returns 0 items. The screenshot's count cannot be assumed to exist in this local database. |
| Data handling | PASS | 0 | No notifications were created, read, deleted, or changed. |

No product-code change was needed for the absence of the alert in this session: it follows the current API data, not a missing bell/toast implementation. Reproduce the screenshot in this local environment only after real, authorized unread notifications are present. Overall remains **NEEDS_SIGNOFF** for the real-data toast flow.

## Notification Bell Badge Readability Follow-up (2026-11-11)

**Updated**: 2026-11-11T12:33:53+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Badge UI adjustment | PASS | 0 | Increased the unread badge to an 18px minimum pill with larger, accessible count text (capped visually at 99); the bell's accessible name now includes the unread item count. The badge remains hidden when the count is zero. |
| Type check | PASS | 0 | `npm run lint` (`tsc --noEmit`). |
| Focused regressions | PASS | 0 | 6/6 notification/fee formatter tests passed. |
| Canonical acceptance and test suite | PASS | 0 | `npm test` completed successfully. |
| Browser check | PASS | 0 | Reloaded `/erp`; the bell remained present, `GET /api/notifications` returned HTTP 200 with 0 items/0 unread, and no alert badge/toast was shown. |
| Data handling | PASS | 0 | No notifications were created or changed. |

Real unread-count rendering remains conditionally verified by source/type checks; the API currently has no unread items to display in this session. Overall remains **NEEDS_SIGNOFF** for a real-data screenshot-matching alert.

## Notification Filters Final Browser Smoke (2026-11-11)

**Updated**: 2026-11-11T12:39:39+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Notification view and due filter | PASS | 0 | Opened “Thông báo & Cảnh báo”, activated “Đến hạn / Nhắc việc”, and confirmed the selected-tab style and empty state render without errors. |
| Current notification data | PASS | 0 | Read-only `GET /api/notifications` returned HTTP 200 with 0 items. No alert badge or global toast is expected for this result. |
| Data handling | PASS | 0 | No notification or event was added or changed. |

Real-data unread and due notification display remains conditional on the API returning such items; none were available in this local session. Overall remains **NEEDS_SIGNOFF** for those data-backed alert flows.

## Alert Source Endpoint Verification (2026-11-11)

**Updated**: 2026-11-11T12:40:55+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Notification source | PASS | 0 | Read-only `GET /api/notifications`: HTTP 200, empty list. |
| Live-chat unread source | PASS | 0 | Read-only `GET /api/unread-chats`: HTTP 200, `unread: 0`. |
| Internal-chat unread source | PASS | 0 | Read-only `GET /api/internal-unread`: HTTP 200, `totalUnread: 0`, empty `unreadByRecord`. |
| Conclusion | PASS | 0 | All three sources consumed by the bell/toast return successfully with zero unread items; no source error or unread count is suppressing an alert in this local session. |

No mutation was performed. A populated screenshot-matching alert remains unverifiable until an authorized unread item exists in this environment.

## Final Production Build Validation (2026-11-11)

**Updated**: 2026-11-11T12:55:44+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Production frontend bundle | PASS | 0 | `vite build --outDir /tmp/lawfirm-notification-validation-20261111`: 5,382 modules transformed; generated files stayed outside the repository. |
| Production server bundle | PASS | 0 | `esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=/tmp/lawfirm-notification-validation-20261111/server.cjs`. |
| Type check | PASS | 0 | `npm run lint` (`tsc --noEmit`). |
| Focused regressions | PASS | 0 | Notification and fee formatter tests: 6 passed, 0 failed. |
| Worktree safety | PASS | 0 | Production outputs were directed to `/tmp`; tracked `dist/` and runtime data were not used as build outputs. |

This verifies the final application bundles and focused behavior tests. It does not change the remaining real-data notification limitation: the local authenticated APIs report zero unread items, so a populated screenshot-matching alert still cannot be shown without an authorized real unread notification.

## Reminder Toast Browser Flow With Non-Persistent API Stub (2026-11-11)

**Updated**: 2026-11-11T12:57:51+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Unread badge and reminder toast | PASS | 0 | In the existing browser page only, temporarily intercepted GET `/api/notifications` with one synthetic unread response. Verified the bell accessible name reads “Mở thông báo, 1 mục chưa đọc”, the badge displays `1`, and the toast displays “Bạn có 1 thông báo chưa đọc!” with “Xem ngay”. |
| Dismiss control | PASS | 0 | In a separate stubbed browser pass, confirmed “Đóng nhắc nhở” was visible; clicking it removed the toast. |
| Stub cleanup | PASS | 0 | Removed the request interceptor and reloaded the page. A real authenticated GET `/api/notifications` then returned HTTP 200 with 0 items; no synthetic notification was written to the server/database. |

This confirms the screenshot-matching unread badge and reminder interaction using a browser-only, non-persistent stub. Production data remains empty in this local session; real notification delivery and unread-state persistence were not modified or claimed as tested.

## Reminder Navigation and Priority/Deadline Filter Browser Check (2026-11-11)

**Updated**: 2026-11-11T13:01:36+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| “Xem ngay” action | PASS | 0 | With two browser-only unread notices stubbed at GET `/api/notifications`, confirmed the toast showed “Bạn có 2 thông báo chưa đọc!” and “Xem ngay” navigated to the notifications view while dismissing the toast. |
| Due filter | PASS | 0 | Stubbed one urgent notice containing deadline wording and one important general notice. “Đến hạn / Nhắc việc (1)” selected correctly and showed only the deadline notice. |
| Priority filters and badges | PASS | 0 | The priority filter showed urgent and important entries with distinct “Khẩn cấp” and “Quan trọng” badges. |
| Stub cleanup | PASS | 0 | Removed the request interceptor and reloaded. Real `GET /api/notifications` returned HTTP 200 with 0 items; no synthetic notification was written to the API or database. |

This verifies the interaction and filtering presentation with an isolated browser response, not real notification delivery or persistence. No business data was changed.

## Reminder Toast Responsive Layout Check (2026-11-11)

**Updated**: 2026-11-11T13:06:39+07:00

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Desktop viewport | PASS | 0 | At 1230×800 with a browser-only unread stub, after the entry animation settled the alert measured approximately 324×108 px and remained within the viewport with its close button inside the alert. |
| Mobile viewport | PASS | 0 | At 390×844 with a browser-only unread stub, the alert measured approximately 341×113 px, remained fully within the viewport, and its close button remained inside the alert. |
| Stub cleanup | PASS | 0 | Restored the original viewport, removed the request interceptor, reloaded, and confirmed the real notification API returned HTTP 200 with 0 items. |

This validates alert placement at the tested sizes with a synthetic browser response; it does not create or persist notifications.

## Authenticated CMS Session Confirmation (2026-11-11)

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| CMS dashboard | PASS | 0 | Existing browser page at `https://localhost:3000/cms` rendered the CMS dashboard and Admin greeting. |
| Session verification | PASS | 0 | Read-only `fetch('/api/auth/me', { credentials: 'include' })` returned HTTP 200 with authenticated user `admin` (role `admin`). No credentials were exposed and no business data was changed. |

This confirms the current browser session is authenticated on the CMS origin; it does not imply other browser profiles or sessions share the same authentication state.

## Isolated Full-Application Validation (2026-11-11)

**Updated**: 2026-11-11T21:34:41+07:00

The user authorized synthetic data and requested validation at `https://localhost:3000/erp`. The existing local server was temporarily replaced by the current source on the same HTTPS port, with an OS-temporary SQLite database and a one-time test administrator. No mock rows were written to the project `lawfirm.db`; the temporary database and test credential are removed when the validation server exits.

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Isolated HTTPS startup | PASS | 0 | `https://localhost:3000/erp` returned HTTP 200; authenticated test session used the isolated database. |
| Report exports | PASS | 0 | Payment, call, KPI/attendance, and monthly payroll routes returned CSV with HTTP 200. Daily payment, week, month, and year ranges were exercised. A daily report after 17:00 Vietnam time was enabled and returned `text/csv`. |
| 17:00 boundary with fixture data | PASS | 0 | Daily payment and call reports included the pre-cutoff row and excluded the row at/after 17:00; week/month/year included both in-range rows. KPI day export included 8 hours and excluded the 9-hour after-cutoff entry. |
| Payroll period policy | PASS | 0 | Monthly export included the simulated finalized payroll; daily export was disabled in the UI and returned HTTP 422 rather than inventing a salary allocation. |
| CSV button request | PARTIAL | n/a | Clicking “Tải CSV” from the report view sent the authenticated request and received HTTP 200 with no UI error. The integrated browser did not surface a `download` event, so the downloaded file itself was not independently inspected. |
| Document registration | PASS | 0 | Created a simulated memorandum through the UI; the API returned HTTP 201, the entered summary appeared in preview and persisted in the list, and the system generated `0001/2026/BBGHI-ADL`. |
| ERP navigation | PASS | n/a | All 39 top-level ERP navigation entries were opened. No JavaScript exception or HTTP 5xx remained in the final sweep. One initial sweep was blocked by the meeting overlay; the overlay was dismissed and the menu sweep rerun with exact selectors. |
| Consultation center regression | PASS | 0 | A simulated call with null caller name/phone originally crashed the module at `log.name.toLowerCase()`. The call identity is now normalized on API load; the module loaded with the fixture and no JavaScript errors. |
| Canonical test suite | PASS | 0 | `npm test`: 884 passed, 0 failed; production acceptance gate 45 passed, 0 failed; duration 602.1s. Includes the two new call-identity regression tests. |
| Type check | PASS | 0 | `node node_modules/typescript/lib/tsc.js --noEmit`. |
| Frontend production build | PASS | 0 | Vite transformed 4,999 modules; output was written under `/tmp/lawfirm-erp-ui-validation-build`. |
| Server production bundle | PASS | 0 | esbuild bundle written to `/tmp/lawfirm-erp-ui-validation-server.cjs`. |
| Diff hygiene | PASS | 0 | `git diff --check` passed for the source and regression test changes. |

### Fix applied

API call records can have missing caller name or phone fields. The consultation UI now normalizes those optional values to strings before rendering/searching, preventing a null dereference while retaining phone-based search. Regression coverage is in `src/components/consultationCallLog.test.ts`.

### Validation boundaries

This run validated the navigation surface and representative end-to-end flows, not every destructive or externally side-effecting control. AI providers, mail/SMS, real telephony, WebRTC media, Firebase synchronization, and physical IoT integrations were disabled or unconfigured in the isolated runtime; their real external behavior remains unverified. The browser download event was not exposed even though the UI request returned HTTP 200, so a direct downloaded-file check remains open.

```text
environment:
  docker: UNAVAILABLE — Docker is not installed
  node: AVAILABLE — Node.js v24.16.0
  playwright: AVAILABLE — integrated browser used for authenticated UI flows
  infra-tier: PRIMARY(SQLite) — isolated temporary SQLite database
  browser-tier: PARTIAL(Playwright) — 39 navigation entries and report/document flows tested; file-download event not captured
startup: PASS — isolated current-source HTTPS app at https://localhost:3000/erp, HTTP 200
integration: PASS — exit_code: 0, passed: 884, failed: 0, skipped: 0; canonical suite and production acceptance checks
e2e: PARTIAL — 39 navigation entries, report CSV responses, cutoff behavior, and document registration; download artifact and external integrations not verified
overall: NEEDS_SIGNOFF — core tested paths pass; validate the CSV file event and external integrations in their configured environments
```

### Post-validation cleanup and restoration

- Stopped the isolated validation server and confirmed no `lawfirm-runtime-validation-*` temporary data directories remain.
- Restarted the normal application with `npm run dev`. Startup logs confirm it uses the existing project `lawfirm.db` and accounts; `https://localhost:3000/erp` returned HTTP 200.
- The server restart may require signing in again.
- The scoped source/report whitespace check passed. A whole-worktree `git diff --check` also reports pre-existing trailing whitespace under `node_modules`; those dependency files were not changed as part of this work.

## Reports Export and Notification Audience Verification (2026-11-11)

**Updated**: 2026-11-11

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Canonical test suite | PASS | 0 | `npm test`: 882 passed, 0 failed, 0 skipped; duration 221.6s. |
| Type check | PASS | 0 | `node node_modules/typescript/lib/tsc.js --noEmit`. |
| Frontend production build | PASS | 0 | Vite CLI build completed to `/tmp/webcuvr3-frontend-validation`; 4,998 modules transformed. |
| Server bundle | PASS | 0 | esbuild API bundled `server.ts` to `/tmp/webcuvr3-server-validation.cjs`. |
| Related diff hygiene | PASS | 0 | `git diff --check` on the report, export, notification, and related test files. |
| ERP reports UI | PASS | n/a | Authenticated Admin opened `/erp` → “Báo cáo Vận hành” → “Doanh thu”; the CSV export panel and 17:00 Vietnam-time guidance rendered, and the current-day export control was enabled after 17:00. |
| Live CSV download | FAIL | n/a | Clicking “Tải CSV” received `API route not found` from the currently running local server (HTTP 404); no download occurred. The current process does not appear to have the reports API mounted. It was not restarted to avoid disrupting the user's session. |

The source-level route tests and report-period tests pass in the canonical suite, including the 17:00 business-day boundary, CSV output, and refusal to fabricate daily payroll figures from monthly-only payroll data. Monthly/yearly payroll exports are supported; daily/weekly payroll exports remain intentionally unavailable until payroll is stored at that granularity.

Notification audience regression tests are included in the passing canonical suite: external accounts are excluded, selected recipients and roles are enforced, and case-scoped notices require access to a selected case.

```text
environment:
  docker: UNVERIFIED — not required by the SQLite-based test suite
  node: AVAILABLE — Node.js v24.16.0
  playwright: AVAILABLE — authenticated browser session used for ERP UI smoke
  infra-tier: PRIMARY(SQLite test database) — isolated report route tests
  browser-tier: PARTIAL(Playwright) — report screen rendered; live export blocked by the running server's 404
startup: PARTIAL — existing authenticated server rendered `/erp`; a fresh server process was not started
integration: PASS — exit_code: 0, passed: 882, failed: 0, skipped: 0; canonical suite includes report and notification regressions
e2e: FAIL — HTTP 404 (`API route not found`) on CSV export; no download was produced
overall: NEEDS_SIGNOFF — rebuild/restart the running application with the current source, then repeat the authenticated CSV download flow
```
