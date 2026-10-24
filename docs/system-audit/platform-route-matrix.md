# Platform API Route and Data-Scope Inventory

Status: source inventory completed; this is not a security approval or a claim
that every unresolved route is exploitable. The observations below are based on
route registrations, handler code, and the listed automated tests. No live
database, staging environment, cloud AI provider, or telephony system was used.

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
| `POST /login`, `/auth/login` | The same router is mounted at `/api` and `/api/auth`, so effective paths include `/api/login`, `/api/auth/login` (registered twice), and `/api/auth/auth/login`; login is public, rate-limited to 30 attempts/IP per 15 minutes with successful requests skipped, checks lockout/password, rotates session, claims one active session, and issues token | `auth.routes.session.test.ts` covers one active device and password-confirmed logout-all; `auth.service.test.ts` covers session revocation/reset behavior | Authentication path has service/route evidence; verify every duplicated mount alias behaves consistently |
| `POST /logout`, `/auth/logout` | Effective paths include `/api/logout`, `/api/auth/logout` (registered twice), and `/api/auth/auth/logout`; authenticated, revokes current login session and destroys matching browser session | Session tests cover logout/session revocation behavior | Session-scoped; verify alias parity |
| `POST /logout-all`, `/auth/logout-all` | Effective paths include `/api/logout-all`, `/api/auth/logout-all` (registered twice), and `/api/auth/auth/logout-all`; public credential re-check with login limiter, revokes all account sessions and disconnects sockets | `auth.routes.session.test.ts` covers password confirmation, revocation, audit, and subsequent login | Password-confirmed self-service; verify alias parity |
| `GET /me`, `/auth/me`; `POST /change-password` | Effective paths include `/api/me`, `/api/auth/me` (registered twice), `/api/auth/auth/me`, `/api/change-password`, and `/api/auth/change-password`; authenticated, `me` returns refreshed current account and password change uses current session user ID | `auth.service.test.ts` covers password reset enforcement and invalidation | Self-scoped; verify alias parity |
| `POST /auth/sessions/:userId/revoke` | Effective paths include `/api/auth/sessions/:userId/revoke` and `/api/auth/auth/sessions/:userId/revoke`; `requireAdmin`, validates target ID, revokes active login session, disconnects sockets, writes audit | Session service tests cover IT revocation; route-specific authorization/audit coverage not located | Role-gated; alias and admin boundary need route test |
| `GET /api/users`, `/api/users/admins`, bulk-add, create, delete | `canManageUsers` or `canCreateUserAccounts` | No focused route authorization test located in the reviewed set | Role-gated; validate grants against runtime DB before policy conclusions |
| `GET /api/users/:id` | Authenticated; handler permits self or `manageUsers` / admin / director | No focused self-vs-other test located | Resource-scoped in handler; director/deputy grant behavior depends on actual permission table |
| `PUT /api/users/:id` | Authenticated; handler checks `manageUsers`/admin/director/deputy or self, restricts self-edit fields, and protects the system admin account | No focused matrix test located | Role/field-gated; test field allowlist and account-type transitions |
| `POST /api/users/:id/reset_account` | Authenticated; explicit account-management check; refuses forced reset of system admin; invalidates sessions | No focused route test located | Role-gated; ensure returned temporary credential is handled only in approved workflows |
| `GET /api/employees` | Authenticated; returns employee rows without a visible account-type or per-person scope filter in the reviewed handler | No focused authorization/scope test located | **Unresolved:** clarify which authenticated roles may read staff/payroll-related data |
| `GET /api/users/employees` | Authenticated and explicitly `INTERNAL` account type; optional branch filter | No focused route test located | Account-type-gated; branch policy/runtime grants need validation |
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
| ERP audit/activity logs, system activity logs, events, notifications | Most reads are authenticated; event writes use `manageEvents`; several notification read/write routes are auth-only | No focused data-scope tests located | **Unresolved:** clarify user/branch scoping for logs, events, and notification mutations |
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
| `GET /api/ai/status` (also available under `/public-ai/status`) | Public; reports runtime/provider status and probes optional Ollama endpoint | No focused unauthenticated status test located | Public-by-design candidate; ensure no secrets or sensitive configuration appear |
| AI providers, model sync/test, training, memory | Admin/director/controller roles on reviewed routes; provider serializer masks key and returns configured flag | `ai.routes.providers.test.ts` checks model migration, provider persistence, key redaction, URL-safe key transport and timeout error handling | Role-gated/key-redaction covered for selected flows; verify every provider's real connectivity and approved data handling separately |
| `POST /api/ai/ask` (also `/public-ai/ask`) | Authenticated; validates attachments and optional case ID; checks case access before permitted document retrieval; user-supplied key path does not receive managed case excerpts | `ai.routes.documents.test.ts` checks permitted excerpts, denied case scope, custom-key isolation and tool permission cases | Document scope covered for selected paths; provider-specific consent, all tools and failover paths remain unverified |
| `POST /api/ai/data-formulator/formulate` | Authenticated; accepts client-supplied dataset/instruction and optional custom API key, then calls Gemini | No focused route test located | **Unresolved:** verify permission to submit arbitrary dataset and prevent sensitive data/custom-key leakage |
| CMS land-document AI query | Public route in CMS router in reviewed registration; rate-limited globally at `/api/cms/query-land-document` | No focused route test located | **Unresolved:** confirm permitted inputs, source handling, provider choice and disclosure before public use |
| API gateway `/api/v1/*` | `requireRoles("admin", "director", "controller")` plus gateway middleware protects the route families registered after the middleware; dashboard/toggle routes have explicit gates. The inbound webhook is registered before that role gate and instead requires configured `API_GATEWAY_WEBHOOK_SECRET`, timestamped HMAC validation, and replay rejection. Secret values are not returned or mutable through the protection-rule toggle | `gateway.mqtt.test.ts` covers role denial, MQTT topic/payload rules, signed inbound acceptance/replay rejection, missing-secret fail-closed behavior, secret redaction, and config-toggle allowlisting | Global gate and selected protocol behaviors tested; continue route-specific validation, role-grant checks, and real provider integration before enabling production traffic |
| `/api/system/reset-mock-data` | `manageUsers` permission | No focused test located | Role-gated; confirm endpoint cannot affect non-test or production data |
| System sync override/audit and Gmail account management | Explicit role or `manageUsers` permission on reviewed routes | No focused route tests located | Role-gated; test provider credentials, external calls, and audit completeness |

Sources: `src/modules/ai/ai.routes.ts`, `src/modules/cms/cms.routes.ts`,
`src/modules/api_gateway/gateway.routes.ts`, `src/modules/system/system.routes.ts`.

## Existing test evidence and uncovered policy questions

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

Highest-priority follow-up tests before source fixes:

1. Chat HTTP search must not disclose a private channel or its messages to a logged-in non-member; case-channel lookup/create must deny a caller without access to that case.
2. Call create/event/update must bind the submitted call to the authenticated staff identity or an approved management capability; cross-staff mutation must be denied.
3. Recycle-bin listing and restore must follow a reviewed role and resource-scope policy; current route registration alone does not establish that policy.
4. Gateway handlers must be individually classified as intentionally public, authenticated by a signature/token, or protected by session/RBAC; no security conclusion is made from route registration alone.
5. Confirm intended access for employee directory, scan-file, contact settings, portal activity, and arbitrary dataset-to-AI requests.
6. Add route-level (not helper-only) tests for document download/text, file upload/delete, direct messages, appointments administration, and all privileged aliases.

No code behavior, role grant, schema, test data outside isolated test fixtures,
AI provider setting, external call, or production/staging environment was
changed during this inventory.
