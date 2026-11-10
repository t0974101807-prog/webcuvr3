# Platform API Route and Data-Scope Inventory

Status: source inventory completed; this is not a security approval or a claim
that every unresolved route is exploitable. The observations below are based on
route registrations, handler code, and the listed automated tests. No live
database, staging environment, cloud AI provider, or telephony system was used.
The requester approved the current source implementation as the authorization
policy baseline for this review; production grants and runtime behavior are not
validated by that approval.

Related inventory: [platform-role-matrix.md](./platform-role-matrix.md).

## Scope and interpretation

- Route paths below are router-relative unless prefixed explicitly.
- Mount prefixes are from `src/server.ts`. Routers mounted at `/api` expose the
  relative path at `/api/...`; routers mounted at another prefix expose it
  there. Some routers are mounted more than once, as noted below.
- `auth` establishes an authenticated request. It does not, by itself, establish
  a resource owner check or an operation-specific permission.
- `role` / `permission` means a route middleware or handler applies an explicit
  role/permission check. Actual database grants and environment policy still
  need runtime verification; see the role matrix.
- `owner/scope` means the handler constrains access to the current user's
  account, assigned records, channel membership, or an explicitly authorized
  resource.
- `Unresolved` means source inspection alone does not establish the intended
  policy or there is not a focused test for the relevant boundary. It is not a
  confirmed vulnerability.
- Public routes are identified as public-by-design candidates; product owner
  confirmation of intended publication remains separate.

## Router mounts and shared middleware

| Router | Mount(s) | Route families | Evidence |
|---|---|---|---|
| Auth | `/api/auth`, `/api` | Login/session/authentication endpoints | `src/server.ts` lines 312-313 |
| Users, clients, cases, documents, payroll, contact | `/api` | Main ERP and portal endpoints | `src/server.ts` lines 314-322 |
| CMS | `/api`, `/api/cms` | Public content, authoring, approval; both prefixes are active | `src/server.ts` lines 318-319 |
| AI | `/api/ai`, `/public-ai` | Gateway/provider/admin endpoints and alternate `/public-ai/...` prefix | `src/server.ts` lines 311, 323 |
| Permissions | `/api` | Permission read/update | `src/server.ts` line 324 |
| Legal documents, system, finance, calls, payment, HRM, telephony, meetings | `/api/legal_documents`, `/api/system`, `/api/finance`, `/api/calls`, `/api/payment`, `/api/hr`, `/api/telephony`, `/api/meetings` | Specialized API groups | `src/server.ts` lines 325-334 |
| Payment router (additional mount) | `/api/financial` | Same payment router is reachable under a second prefix | `src/server.ts` line 330 |
| Gateway | Router-defined absolute `/api/v1/...` paths | Gateway and integration endpoints | `src/server.ts` line 337 |

Global API/session/rate-limit middleware is installed in `src/server.ts`
(including session at `/api`); this does not replace route-level checks for
ownership or operation authorization.

## Route inventory

### Authentication, accounts, roles, and permissions

| Route family | Gate / boundary observed | Existing evidence | Inventory status |
|---|---|---|---|
| `POST /login`, `/auth/login` | The same router is mounted at `/api` and `/api/auth`, so effective paths include `/api/login`, `/api/auth/login` (registered twice), and `/api/auth/auth/login`; login is public, rate-limited to 30 attempts/IP per 15 minutes with successful requests skipped, checks lockout/password, updates failure counts transactionally from current database state, rotates session, claims one active session, and issues token | `auth.routes.session.test.ts` covers valid and malformed login through all effective paths, username/phone/email identifiers, uniform unknown-user/invalid-password responses, shared alias rate limits, normal/admin lockout thresholds, competing sessions, same-account browser-session rotation/socket handling, malformed/blank/new/known device identifiers, missing user details, audit failures, claim failures, and session-rotation/persistence failures; auth service tests verify repeated failed-login updates from a stale user snapshot accumulate; the isolated test database creates its own one-run admin secret | Login aliases and listed failure branches verified in isolated SQLite |
| `POST /logout`, `/auth/logout` | Effective paths include `/api/logout`, `/api/auth/logout` (registered twice), and `/api/auth/auth/logout`; authenticated, revokes current login session and destroys matching browser session | Session tests verify all effective aliases revoke only the authenticated session; browser-session logout removes the server session, stale browser sessions and unclaimed signed tokens are rejected, release/destruction failures are surfaced, and socket disconnection is scoped to the intended user/session | Session-scoped; aliases and active-session lifecycle verified in isolated SQLite |
| `POST /logout-all`, `/auth/logout-all` | Effective paths include `/api/logout-all`, `/api/auth/logout-all` (registered twice), and `/api/auth/auth/logout-all`; public credential re-check with login limiter, revokes all account sessions and disconnects sockets | `auth.routes.session.test.ts` verifies all effective aliases reject incomplete credentials, unknown users, and wrong passwords, record failed attempts without locking prematurely, preserve sessions when locked, clear counters after successful confirmation, surface revocation-service failures, write audit, permit subsequent login, and disconnect only the target account's sockets | Password-confirmed self-service; aliases and rejection branches verified in isolated SQLite |
| `GET /me`, `/auth/me`; `POST /change-password` | Effective paths include `/api/me`, `/api/auth/me` (registered twice), `/api/auth/auth/me`, `/api/change-password`, `/api/auth/change-password`, and `/api/auth/auth/change-password`; authenticated, `me` returns refreshed current account and password change uses current session user ID | `auth.routes.session.test.ts` verifies all identity aliases return only the authenticated user, identity fallback when account detail refresh returns no row, password-change aliases reject unauthenticated, malformed, invalid-current-password and weak-password requests, update only the authenticated account even when a different `userId` is supplied, preserve required-reset sessions, and surface service failures without changing credentials | Self-scoped; aliases and validation boundaries verified in isolated SQLite |
| `POST /auth/sessions/:userId/revoke` | Effective paths include `/api/auth/sessions/:userId/revoke` and `/api/auth/auth/sessions/:userId/revoke`; `requireAdmin` verifies the current database role/account type, validates target ID, atomically revokes the active login session and writes audit, then disconnects sockets | `auth.routes.session.test.ts` exercises both aliases: admin/director/deputyDirector succeed; staff, customer-admin, stale admin tokens after demotion/account-type change, and anonymous requests are denied; malformed IDs are rejected, missing sessions return not found, injected audit-write failure rolls back revocation, and successful revocation disconnects only target-account sockets | Route authorization, current-role checks, input boundaries, and alias parity verified in isolated SQLite; production role grants remain unverified |
| `GET /api/users`, `/api/users/admins`, bulk-add, create, delete | `canManageUsers` or `canCreateUserAccounts` | No focused route authorization test located in the reviewed set | Role-gated; validate grants against runtime DB before policy conclusions |
| `GET /api/users/:id` | Authenticated; handler permits self or `manageUsers` / admin / director | No focused self-vs-other test located | Resource-scoped in handler; director/deputy grant behavior depends on actual permission table |
| `PUT /api/users/:id` | Authenticated; handler checks `manageUsers`/admin/director/deputy or self, restricts self-edit fields, and protects the system admin account | No focused matrix test located | Role/field-gated; test field allowlist and account-type transitions |
| `POST /api/users/:id/reset_account` | Authenticated; explicit account-management check; refuses forced reset of system admin; invalidates sessions | No focused route test located | Role-gated; ensure returned temporary credential is handled only in approved workflows |
| `GET /api/employees` | Authenticated; returns employee rows including salary and dependent counts | `users.routes.access.test.ts` verifies anonymous denial and authenticated customer access to salary data | User selected access for every authenticated account; no unauthenticated access |
| `GET /api/users/employees` | Authenticated and explicitly `INTERNAL` account type; optional branch filter | `users.routes.access.test.ts` covers authenticated internal access and stale-session denial after a role change | Internal-account-gated; branch policy/runtime grants need validation |
| `/api/permissions` GET/PUT | Admin/director roles | No focused route test located | Role-gated; mutation and least-privilege behavior need tests |
| `/api/permissions/me` | Authenticated; returns current user's permissions | No focused route test located | Self-scoped |
| Client directory/presence routes | `canViewClientDirectory` / `canManageClients`; presence POST is authenticated | No focused route test located | Role-gated; POST ownership and allowed presence data remain unresolved |

Sources: `src/modules/users/users.routes.ts`,
`src/modules/clients/clients.routes.ts`, `src/modules/permissions/permissions.routes.ts`.
Authentication sources: `src/modules/auth/auth.routes.ts` and
`src/modules/auth/auth.service.ts`.

### ERP, cases, recycle bin, events, and audit

| Route family | Gate / boundary observed | Existing evidence | Inventory status |
|---|---|---|---|
| `GET /api/cases` | Authenticated; customers are filtered by `cases.client = user.id`; non-admin staff are filtered to assigned/related ERP records; management roles bypass this filter | `client-data-isolation.test.ts` exercises cross-client case list/detail isolation | Data-scoped for tested client flow; internal role variants and legacy link ambiguity need coverage |
| `GET /api/erp-records/detail` | Authenticated; customer account receives a record only after `checkResourceAccess`; other account types are not restricted by that customer-specific branch | Same client isolation test covers ERP detail | Customer-scoped; policy for other external account types is unresolved |
| `POST /api/case`, `/api/cases` | Authenticated; handler checks create permissions/role and writes case plus ERP representation | No focused authorization/data-integrity test located | Role-gated; client identity binding on create is not fully specified |
| `POST /api/erp-records` | Authenticated; checks create/edit permissions and assignee relationship for edits; validates identity collisions and completion checklist | No focused route test located in reviewed set | Permission/assignee-gated; verify atomic cross-table writes and client ownership policy |
| `DELETE /api/erp-records/:id`, `DELETE /api/cases/:id`, `DELETE /api/case/:id` | Authenticated; handler checks `deleteRecords`/`editAllRecords` or privileged role, then soft-deletes | `cases.routes.trash.test.ts` checks permission retention on a bulk-delete route | Operation-gated; item ownership and every alias need focused tests |
| `GET /api/recycle-bin`, `/api/trash`, `/api/trash/records`, `/api/trash/items` | Authenticated; route returns the global trash list without an additional role/scope check | Source inspection confirms the global list path; no focused visibility test located | **Known policy risk:** user chose to retain current access for now; not a production security approval |
| Restore routes (`/api/trash/restore`, `.../:id/restore`, `/api/erp-records/:id/restore`) | Authenticated; route delegates to `TrashService.restore` without a role or item-owner check | Source inspection confirms the global restore path; no focused authorization test located | **Known policy risk:** user chose to retain current access for now; not a production security approval |
| Permanent delete / empty trash routes | Authenticated; explicit `deleteRecords` plus privileged-role check on reviewed bulk/single handlers | Trash tests cover route selection/permission on selected endpoints | Role-gated; verify all aliases and failure/partial-delete behavior |
| ERP audit/activity logs and system activity logs | `requireAuditLogAccess` requires authentication; audit writes remain internal-only; system monitor status has a separate role gate | `auditLogAccess.test.ts` verifies customer/internal access to logs, monitor denial for external/ordinary internal roles, and the authenticated socket room | User selected organization-wide log visibility for all authenticated accounts; system monitoring and audit writes remain role/account-type gated |
| Notifications | Authenticated reads; all configured notification audiences are visible; read/dismiss state remains per user | `notificationAudience.test.ts` and `client-data-isolation.test.ts` verify internal-targeted notices are visible to authenticated customer and partner accounts | User selected global visibility for authenticated accounts; anonymous users remain blocked |
| `GET /api/sync/looker-studio-analytics` | No session auth middleware; requires `LOOKER_SYNC_SECRET` supplied via `x-looker-token` or query token | No focused route test located | Secret-gated integration; query-string secret exposure and output scope require owner/security review |
| Finance routes, including transactions, assets/debts, tax/budget, salary orders, credit accounts and commissions | Auth plus `checkFinancePermission` | No focused route tests located | Permission-gated; validate individual mutation rules and data scope |
| Case revenue/split routes | `checkFinancePermission` | No focused route tests located | Permission-gated |

Sources: `src/modules/cases/cases.routes.ts`,
`src/modules/finance/finance.routes.ts`, `src/services/trash.service.ts`.

### Documents and legal-document records

| Route family | Gate / boundary observed | Existing evidence | Inventory status |
|---|---|---|---|
| Signed-document GET/POST | Authenticated; external accounts are forced to their own username-derived `client_id`; internal users need `manageLegalDocs` or privileged role | `client-data-isolation.test.ts` proves a client cannot redirect list lookup to another client ID | Client list scope tested; POST payload/client ownership and duplicate-ID behavior need tests |
| `POST /api/upload` with `caseId` | Authenticated; `checkResourceAccess` runs before case-file persistence; upload without case ID requires web-management permission | No focused upload boundary test located | Scope check present; file size/type, cleanup, and external upload intent unresolved |
| `GET /api/files/:caseId` | Authenticated plus `requireResourceAccess("record", "caseId")` | `documents.routes.test.ts` covers AI summary denial, not this route directly | Resource-gated; add route-specific coverage |
| `GET /api/files/download/:id`, `/api/files/text/:id` | Authenticated; handlers resolve file → case then apply record-resource check; soft-deleted files return 404 and missing disk files do not disclose paths | `documents.routes.test.ts` verifies active-file read/download, unauthorized case denial, deleted-file text denial, and generic missing-file response | Active/deleted handling and route-level scope denial tested; upload, deletion permission, and restore lifecycle still need route tests |
| `DELETE /api/files/:id` | Authenticated plus `manageLegalDocs`; soft-deletes and audits file | No focused route test located | Permission-gated; test cross-case delete denial and restore behavior |
| `/api/documents/ai/ask`, `/api/ai/summary` | Authenticated; explicit `checkResourceAccess` for supplied case ID before extracting its documents; invokes configured Gemini | `documents.routes.test.ts` covers missing/unauthorized summary case IDs | Case scope tested for summary; cloud data-processing consent/provider approval remains an external production gate |
| `POST /api/scan-file` | Authenticated; extracts uploaded file content and returns it; no case/resource scope | No focused route test located | **Unresolved:** confirm whether all authenticated account types may upload arbitrary documents for extraction |
| `/api/legal_documents` read/history | Authenticated; create/update/delete and parse-file require `manageLegalDocs` | No focused route tests located | Role-gated on writes; read data scope unresolved |

Sources: `src/modules/documents/documents.routes.ts`,
`src/modules/legal_documents/legal_documents.routes.ts`.

### CMS, public site, client portal, and contact

| Route family | Gate / boundary observed | Existing evidence | Inventory status |
|---|---|---|---|
| Public CMS content reads (services, team, news, forms, judgments, precedents, testimonials, land/pricing content and similar collections) | Public or optional-auth; reviewed list handlers filter unapproved entries for public requests | `cms.routes.approval.test.ts` covers public approval filtering and reviewer visibility | Public-by-design candidate; approval filters tested for covered collections |
| CMS content create/update/delete | `canEditWeb` on reviewed authoring routes | Approval E2E test covers draft creation, approval, publication | Role-gated for covered flow; other content families need equivalent tests |
| CMS pending approvals and approve/reject | Admin/director/controller/prosecutor role middleware | Approval E2E test covers publication flow | Role-gated; confirm route coverage for reject and each content family |
| `GET /api/contact/settings`, `/api/settings` | Public read | No focused test located | Public-by-design candidate; verify the response never includes secret values |
| Contact/CMS settings writes | `canEditWeb`; reviewed contact settings handler separately restricts `ai_*` keys to admin/director/deputy/controller and encrypts submitted AI key | No focused settings authorization test located | Role-gated; duplicate route implementations/mount aliases require parity tests |
| Public contact message create, visitor/page-view counters | No auth middleware | No focused abuse/rate-limit tests located | Public-by-design candidate; validation, anti-abuse limits, retention and upload linkage unresolved |
| Contact message reads/updates, portal activity, appointment administration | Explicit management roles on reviewed routes; appointment reads scope customers by `client_user_id` | `client-data-isolation.test.ts` covers same-name client isolation and authenticated client-owned creation | Client appointment scope tested; internal visibility and appointment update/delete policy need tests |
| Live chat visitor messages | `requireLiveChatAccess`; visitor capability is matched to visitor ID or authenticated account ownership | No route-specific test identified in this inventory | Capability/owner-gated; test forged visitor IDs and expiration |
| Live-upload/secure-upload and secure-file retrieval | `requireLiveChatAccess` on live upload; `auth` on secure upload; download uses filename constraints and signed private token | No focused upload-token lifecycle test located | Capability/token-gated; ensure authorization, expiry, revocation, and file lifecycle align |
| Chat channel messages/member operations, pin/reactions | Authenticated; handlers call `canAccessChannel`, `canManageChannel`, or `canAccessMessage` | `chatSocketAccess.test.ts` tests socket identity, private channel and message visibility; it is not an HTTP-route test | HTTP checks present; add route tests for channel membership and mutation |
| Chat search | Authenticated; private channels/messages are filtered to members or creators, with existing privileged-role exceptions | `client-data-isolation.test.ts` verifies private content is excluded for a non-member | HTTP search boundary tested for the client isolation case |
| Case-channel lookup/creation | Authenticated; `checkResourceAccess` runs before case-channel lookup or creation | `client-data-isolation.test.ts` verifies cross-client denial and no channel creation | Cross-client case scope tested |
| Direct-message history | Authenticated; SQL restricts messages to the authenticated user and target user as the two participants | No HTTP route test located | Participant-scoped in query; test forged target IDs and read-state effects |

Sources: `src/modules/cms/cms.routes.ts`,
`src/modules/contact/contact.routes.ts`,
`src/modules/contact/liveChatCapability.ts`,
`src/modules/contact/chatSocketAccess.ts`.

### Call Center and telephony

| Route family | Gate / boundary observed | Existing evidence | Inventory status |
|---|---|---|---|
| Call list/statistics/realtime/analytics and single-call detail | Authenticated; list uses `buildCallAccessScope`; detail limits non-management users to exact staff-name or employee-id assignment and sanitizes their output | `calls.analytics.test.ts` covers exact access-scope construction; `calls.routes.access.test.ts` verifies a short staff name cannot list or view a similarly named employee's call | Exact-name collision denial verified with synthetic SQLite data; legacy assignment identity consistency remains a data-quality concern |
| `POST /api/calls/event` | Authenticated; event types are allowlisted; existing calls require management access or matching authenticated staff ownership; new calls use authenticated staff identity | `calls.routes.access.test.ts` covers own-call event success and cross-staff denial without event insertion | Tested event ownership boundary; telephony webhook/provider authentication remains separate |
| `POST /api/calls` | Authenticated; staff attribution is taken from the authenticated user; staff cannot upsert another employee's call or submit QC/violation fields; management users retain those fields | `calls.routes.access.test.ts` covers forged attribution, cross-staff upsert denial, staff QC-field denial, and management QC writes | Covered staff/management write boundaries pass in isolated SQLite tests; validate telephony integration separately |
| `PUT /api/calls/:id` | Authenticated; requires an existing call and permits non-management updates only to an exact staff-name or employee-id assignment; management users can also change QC fields | `calls.routes.access.test.ts` covers own-call update, cross-staff denial, and similar-name collision denial | Exact assignment checks pass in isolated SQLite tests; legacy assignment identity consistency remains a data-quality concern |
| `DELETE /api/calls/:id` | Authenticated plus `isManagementRole`; successful deletion removes the call and its event history | `calls.routes.access.test.ts` verifies staff denial with unchanged synthetic records and management deletion of a synthetic call plus its events | Role boundary and linked-row deletion tested in isolated SQLite; audit/retention expectations and telephony integration remain separate |
| Call AI summary | Authenticated; call access scope is used in the broader call module; sends call content to the configured AI path | No focused provider/data-processing test located | Scope/provider-specific behavior unresolved; no real call or cloud inference performed |
| Telephony gateway callback | Public callback route requires the configured `TELEPHONY_WEBHOOK_SECRET` in a constant-time header comparison; callback payload may update only status, event/answer/end times, and recording URL, not call ownership or caller/staff attribution | `src/controllers/telephony.controller.test.ts` verifies configured-secret acceptance, fail-closed missing-secret rejection, and rejects forged ownership/caller/staff fields against persisted synthetic call data | Callback secret and payload trust are covered locally; timestamped signature/replay protection and real provider interoperability remain unverified |
| Telephony controls and meeting token | Click-to-call, hangup, and call controls require authentication and check call ownership or management role; meeting invite creation requires an internal account and guest token issuance validates a signed room-bound invite | `src/controllers/telephony.controller.test.ts` covers authenticated cross-user control denial and owner simulation; `src/modules/VideoMeeting/meeting.routes.test.ts` covers unauthenticated/customer invite denial, internal invite creation, and guest room binding; `meetingCapability.test.ts` covers token tampering | Local route authorization and simulated controls are covered with synthetic data; real telephony/LiveKit connectivity and provider credentials remain unverified |

Sources: `src/modules/calls/calls.routes.ts`,
`src/modules/calls/calls.analytics.ts`, `src/controllers/telephony.controller.ts`,
`src/modules/VideoMeeting/meeting.routes.ts`.

### AI and external integrations

| Route family | Gate / boundary observed | Existing evidence | Inventory status |
|---|---|---|---|
| `GET /api/ai/status` (also available under `/public-ai/status`) | Authenticated; reports runtime/provider status and probes optional Ollama endpoint | `ai.routes.providers.test.ts` verifies anonymous denial | Authentication boundary tested; ensure no secrets or sensitive configuration appear in authenticated responses |
| AI providers, model sync/test, training, memory | Admin/director/controller roles on reviewed routes; provider serializer masks key and returns configured flag | `ai.routes.providers.test.ts` checks model migration, provider persistence, key redaction, URL-safe key transport and timeout error handling | Role-gated/key-redaction covered for selected flows; verify every provider's real connectivity and approved data handling separately |
| `POST /api/ai/ask` (also `/public-ai/ask`) | Authenticated; validates attachments and optional case ID; checks case access before permitted document retrieval; user-supplied key path does not receive managed case excerpts | `ai.routes.documents.test.ts` checks permitted excerpts, denied case scope, custom-key isolation and tool permission cases | Document scope covered for selected paths; provider-specific consent, all tools and failover paths remain unverified |
| `POST /api/ai/data-formulator/formulate` | Authenticated; accepts client-supplied dataset/instruction and optional custom API key, then calls Gemini | No focused route test located | **Unresolved:** verify permission to submit arbitrary dataset and prevent sensitive data/custom-key leakage |
| CMS land-document AI query | Authenticated on both `/api/query-land-document` and `/api/cms/query-land-document`; queries documents by province and sends their content to the configured AI path | `cms.routes.approval.test.ts` verifies anonymous denial on both mounts and authenticated access with an empty document set | User selected authenticated access (not public access). Authorization is verified locally; document publication status and provider/data-processing approval remain separate questions |
| API gateway `/api/v1/*` | `requireRoles("admin", "director", "controller")` plus gateway middleware protects the route families registered after the middleware; dashboard/toggle routes have explicit gates. The inbound webhook is registered before that role gate and instead requires configured `API_GATEWAY_WEBHOOK_SECRET`, timestamped HMAC validation, and replay rejection. Secret values are not returned or mutable through the protection-rule toggle | `gateway.mqtt.test.ts` covers role denial, MQTT topic/payload rules, signed inbound acceptance/replay rejection, missing-secret fail-closed behavior, secret redaction, and config-toggle allowlisting | Global gate and selected protocol behaviors tested; continue route-specific validation, role-grant checks, and real provider integration before enabling production traffic |
| `/api/system/reset-mock-data` | `manageUsers` permission | No focused test located | Role-gated; confirm endpoint cannot affect non-test or production data |
| System sync override/audit and Gmail account management | Explicit role or `manageUsers` permission on reviewed routes | No focused route tests located | Role-gated; test provider credentials, external calls, and audit completeness |

Sources: `src/modules/ai/ai.routes.ts`, `src/modules/cms/cms.routes.ts`,
`src/modules/api_gateway/gateway.routes.ts`, `src/modules/system/system.routes.ts`.

## Existing test evidence and remaining validation boundaries

Tests located and cross-checked:

- `src/modules/contact/client-data-isolation.test.ts`: authenticated client appointment list and creation ownership, signed-document client-ID override, and ERP case list/detail isolation using synthetic records.
- `src/modules/cms/cms.routes.approval.test.ts`: approval filtering for several public content types and a draft/review/publication flow.
- `src/modules/ai/ai.routes.documents.test.ts`: authorized document excerpts, denied case access, custom API-key isolation, and selected AI tool permissions.
- `src/modules/documents/documents.routes.test.ts`: missing/unauthorized AI-summary case IDs, document-index refresh, active-file read/download, soft-delete denial, path-error redaction, and unauthorized file-scope denial.
- `src/modules/contact/chatSocketAccess.test.ts`: socket identity, private-channel membership, and message visibility helpers; not the corresponding HTTP route integration tests.
- `src/modules/calls/calls.analytics.test.ts`: call analytics access scope; not call writes, detail, or deletion.
- `src/controllers/telephony.controller.test.ts`: gateway callback secret enforcement and protection of call ownership/caller/staff fields using synthetic SQLite data; not real provider signature/replay interoperability.
- `src/modules/VideoMeeting/meetingCapability.test.ts`: signed invitation tampering and room binding; not route authorization or LiveKit connectivity.
- `src/modules/cases/cases.routes.trash.test.ts`: selected recycle-bin route resolution and permission behavior.
- `src/modules/ai/ai.routes.providers.test.ts`: provider persistence/redaction, model synchronization, and timeout handling; not successful live inference for each provider.
- `src/modules/auth/auth.routes.session.test.ts` and `src/modules/auth/auth.service.test.ts`: selected session lifecycle, credential re-check, forced password change, revocation, and service-level password/session behavior.

`routeAuthorizationMatrix.test.ts` scans all 458 module route declarations, requires recognized authorization middleware or an explicit public/capability policy, and evaluates discovered literal `requirePermission` and `requireRoles` middleware plus shared authorization helpers against every source-seeded role under `INTERNAL`, `CUSTOMER`, and `PARTNER` account types in an isolated test database. `optionalAuth` is treated as public/optional rather than as an authentication gate. The latest run found 421 route declarations with recognized middleware and 37 declarations covered by explicit public/capability policies.

This is static route-classification and generic middleware testing, not exhaustive route-handler testing. Remaining boundaries include:

1. Custom middleware such as `canManage...` is recognized for route classification, but each route-specific implementation and all its handler/resource-state outcomes are not executed by the generic matrix test. Common internal-account, internal-role, admin, audit-read/write, system-monitor, permission, and literal-role middleware are covered across the seeded role/account-type combinations.
2. The matrix does not exercise every handler under every role, account type, ownership relationship, and resource state. The global recycle-bin list/restore behavior remains a documented policy risk that the requester chose to retain.
3. Router declarations are not equivalent to effective mounted URLs; duplicated mounts and aliases need route-level parity checks where behavior differs.
4. Gateway webhook and provider tests use local fixtures; they do not prove production secrets, database grants, external provider interoperability, or deployment configuration.
5. The requester approved source-derived behavior as the policy standard for this review. This resolves the baseline-selection question, but does not independently establish legal/business authorization for arbitrary document scanning, dataset-to-AI submissions, or portal activity visibility, nor does it validate deployed configuration.

No role grant, schema, test data outside isolated test fixtures, AI provider
setting, external call, or production/staging environment was changed during
this inventory. A read-only production authorization check was attempted on
2026-11-04, but Firestore denied access (gRPC code 7) before the role snapshot
could be read. No production data was written; production role grants remain
unverified. The CMS land-document query was changed from anonymous access to
authenticated access as recorded below.

## Requester decisions and implementation boundaries

- The requester approved the current source implementation as the authorization-policy baseline for this review. This approval is not a production permission snapshot and does not verify deployed configuration.
- The requester selected authenticated access for the CMS land-document AI query. Anonymous access is now rejected on both CMS mounts. The query still sends matching stored document content to the configured AI provider after authentication; provider/data-processing approval is separate.
- AI file/formulation routes remain authenticated and process caller-submitted content; this does not authorize access to another account's records.
- External ERP access remains limited by account type and record relationship; privileged role labels on external accounts do not grant internal scope.
- The requester explicitly selected all-authenticated visibility for employee salary/dependent data, audit/activity logs, and notifications. Those read routes now enforce authentication but not an internal role gate; writes to employee records/audit logs and system-monitoring endpoints retain their separate existing guards.
- A static source inventory and regression test cover all 458 route declarations for recognized middleware or explicit public/capability classification; generic literal permission/role middleware is exercised across source-seeded role rows. These checks do not provide runtime coverage of all handlers, custom middleware outcomes, mounted aliases, account types, resource states, or production grants, so they do not support a claim of exhaustive runtime route/role coverage.
