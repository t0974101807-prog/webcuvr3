# Platform Role and Account-Type Matrix

**Status:** The requester approved the current source implementation as the authorization-policy baseline for this review. This is not a production permission snapshot or an independently authored policy document.
**Scope:** Role aliases, account types, permission persistence, middleware overrides, and record data scopes. Role grants were not changed. The requester-selected read scopes for employee data, audit/activity logs, and notifications were broadened to all authenticated accounts; anonymous access remains denied.

## Sources reviewed

- [`mapRoleToDb`](../../src/utils/role.ts#L1)
- [`AccountRole`, `UserAccount`, and `ClientAccount`](../../src/domain/shared/contracts.ts#L1)
- [`auth`, role/permission middleware, account type, and data scope](../../src/middleware/auth.ts#L50)
- [`requireRole`](../../src/middleware/role.ts#L1)
- [`role_permissions` schema and initial grants](../../src/db/database.ts#L160)
- [User creation and account-type inference](../../src/modules/users/users.routes.ts#L260)
- [Role mapping test](../../src/utils/role.test.ts)

## Role normalization

`mapRoleToDb` lowercases and trims the input, then matches the listed values exactly. It does not otherwise normalize accents, punctuation, or separators. An empty value becomes `""`; an unrecognized value is returned unchanged. Since `AccountRole` includes `string`, the type does not constrain persisted or accepted roles to this list.

| Canonical value | Mapped values |
|---|---|
| `admin` | `admin`; `quản trị viên`; `quan tri vien` |
| `director` | `director`; `giám đốc`; `giam doc`; `ban giám đốc`; `ban giam doc`; `board of directors`; `bgd`; `tổng giám đốc`; `tong giam doc`; `chủ tịch`; `chu tich`; `ceo`; `executive` |
| `deputyDirector` | `deputydirector`; `deputy_director`; `deputy director`; `phó giám đốc`; `pho giam doc` |
| `head_of_department` | `head_of_department`; `head of department`; `headofdept`; `trưởng phòng` |
| `manager` | `manager`; `manage`; `quản lý` |
| `controller` | `controller`; `kiểm soát viên`; `kiểm soát viên điều hành` |
| `prosecutor` | `prosecutor`; `qc`; `qc specialist`; `kiểm soát chất lượng`; `kiểm soát chất lượng văn bản pháp lý` |
| `lawyer` | `lawyer`; `luật sư` |
| `legal_associate` | `legal_associate`; `legal associate`; `trợ lý pháp lý` |
| `specialist` | `specialist`; `chuyên viên`; `chuyên viên pháp lý` |
| `accountant` | `accountant`; `kế toán` |
| `hr_admin` | `hr_admin`; `hr admin`; `hành chính nhân sự`; `hành chính - nhân sự`; `hành chính & nhân sự`; `hanh chinh nhan su`; `hanh chinh - nhan su` |
| `editor` | `editor`; `biên tập viên` |
| `traineeLawyer` | `traineelawyer`; `trainee_lawyer`; `trainee lawyer`; `luật sư tập sự` |
| `intern` | `intern`; `legal_intern`; `legal intern`; `thực tập sinh` |
| `uploader` | `uploader`; `nhân viên upload`; `quản trị hồ sơ` |
| `consultant` | `consultant`; `nhân viên tư vấn` |
| `user` | `user`; `người dùng`; `khách hàng`; `client` |

The `AccountRole` union separately names `deputy_director`, but runtime normalization returns `deputyDirector`. `partner` and `customer` are not aliases in `mapRoleToDb`; they remain unchanged. The displayed role labels in [`personnelConfig.ts`](../../src/components/adminDashboard/personnelConfig.ts) are UI labels, not an authorization allowlist.

## Account types and creation behavior

The shared contracts allow `account_type` values `INTERNAL`, `CUSTOMER`, and `PARTNER`, but also allow arbitrary strings. Runtime behavior is:

| Input to `getAccountType` | Result |
|---|---|
| Object with `account_type` equal to `INTERNAL`, `CUSTOMER`, or `PARTNER` (case-insensitive) | That explicit type takes precedence over role |
| Role `client`, `customer`, `user`, `người dùng`/`nguoi dung`, or `khách hàng`/`khach hang`, with no recognized explicit type | `CUSTOMER` |
| Role `partner`, `đối tác`, or `doi tac`, with no recognized explicit type | `PARTNER` |
| Other non-empty string role, with no recognized explicit type | `INTERNAL` |
| Missing/empty role, with no recognized explicit type | `CUSTOMER` |

`getAccountType` reads `account_type` from an object using the snake-case field. User creation in `users.routes.ts` uses a separate inference rule: `client`, `customer`, and Vietnamese customer labels become `CUSTOMER`; partner labels become `PARTNER`; all other roles, including `user`, default to `INTERNAL`. Thus, creation without an explicit account type and runtime fallback for a legacy row with no account type can classify role `user` differently. This is recorded as an inconsistency for review, not changed here.

The schema defaults `users.account_type` to `INTERNAL`; the shared `ClientAccount` interface permits `CUSTOMER` or `PARTNER`. Account type and role are distinct policy inputs and should not be treated as interchangeable.

## Permission persistence

`role_permissions` has a row keyed by role and 14 boolean-like integer columns: `manageUsers`, `viewAllRecords`, `editAllRecords`, `deleteRecords`, `viewReports`, `manageWeb`, `manageFinance`, `viewPersonalRecords`, `editPersonalRecords`, `manageEvents`, `manageLegalDocs`, `viewEventHistory`, `manageHR`, and `createUserAccounts`.

On a new database, the source seeds these roles and non-zero permissions:

| Stored role | Seeded grants |
|---|---|
| `admin` | All first 12 columns |
| `director` | All first 12 columns |
| `deputyDirector` | All first 12 except `manageFinance`; this is also explicitly enforced on initialization |
| `controller` | All first 12; initialization force-inserts or updates these 12 columns to `1` |
| `head_of_department`, `manager`, `prosecutor` | `viewAllRecords`, `editAllRecords`, `viewReports`, `viewPersonalRecords`, `editPersonalRecords`, `manageEvents`, `manageLegalDocs`, `viewEventHistory` |
| `lawyer` | `viewAllRecords`, `viewPersonalRecords`, `editPersonalRecords`, `manageLegalDocs`, `viewEventHistory` |
| `specialist` | `viewPersonalRecords`, `editPersonalRecords` |
| `accountant` | `viewReports`, `manageFinance` |
| `editor` | `manageWeb` |
| `traineeLawyer`, `intern`, `user` | `viewPersonalRecords`, `editPersonalRecords` |
| `legal_associate` | `viewAllRecords`, `viewPersonalRecords`, `editPersonalRecords`, `manageLegalDocs`, `viewEventHistory` |
| `consultant` | `viewAllRecords`, `viewPersonalRecords`, `editPersonalRecords` |
| `uploader` | `viewAllRecords`, `editAllRecords`, `viewPersonalRecords`, `editPersonalRecords` |
| `hr_admin` | `manageHR`, `createUserAccounts` |

Unlisted columns in the seed rows default to `0`. Initialization inserts most rows with `INSERT OR IGNORE`, so an existing database may retain grants that differ from these source defaults. Controller and deputy-director initialization have explicit update behavior. No live database was queried for this inventory; effective persisted grants remain environment-specific.

## Server-side policy behavior

| Mechanism | Source behavior |
|---|---|
| `auth` | Validates an active signed-in session and enforces required password reset before continuing; it does not itself authorize a role. |
| `requireRoles(...roles)` | Authenticates, requires an `INTERNAL` account, normalizes the actor and allowed roles, permits an exact match or `admin`, and otherwise returns 403. `director` has no implicit bypass here unless named in the allowed roles. |
| `requireAdmin` | Despite its name, permits `admin`, `director`, and `deputyDirector`. |
| `requirePermission(key)` | Requires an `INTERNAL` account. `admin` bypasses the table; all other roles, including `director`, require a truthy stored field. Lookup errors are logged and result in denial. |
| `requireRole(role)` | In `middleware/role.ts`, permits the requested role plus implicit `admin` and `director`. No call site was found in the source search; route coverage must be established from route registrations instead. |
| `requireAuditLogAccess` | Requires authentication but does not restrict reads by role/account type, per the requester's explicit choice. Audit writes and system-monitoring routes use separate guards. |

## Data-scope behavior

`getDataScope` applies these rules in order:

1. Missing user → `OWN`.
2. Account type `CUSTOMER` → `OWN`, regardless of role.
3. Account type `PARTNER` → `ASSIGNED`, regardless of role.
4. Internal role `admin` → `ALL`.
5. Otherwise, a truthy `viewAllRecords` permission row → `ALL`.
6. Otherwise, a truthy `viewPersonalRecords` permission row → `ASSIGNED`.
7. Missing permission or lookup failure → `OWN`.

There is no `BRANCH` result in `getDataScope`. Thus a manager/head-of-department with the seeded `viewAllRecords` grant gets `ALL`, while customer/partner account types take precedence over any role grant (including an external account carrying an internal role label). Resource-level access then applies additional customer ownership, partner assignment, or staff-assignment checks in `checkResourceAccess`; a computed `ALL` scope allows the record once it exists.

`checkResourceAccess` only accepts `case`, `record`, or `chat`; it loads the record and then applies customer ownership, partner-linked case/assignment checks, or assigned-staff matching as appropriate. Customer name fallback is enabled only when the normalized customer name is unique. There is no branch-scope handling in `getDataScope` or this resource check. `requireResourceAccess` wraps this check for a route parameter/body/query id. Whether sensitive routes consistently invoke the required ownership check remains route-specific.

## Existing test evidence and coverage boundaries

- [`routeAuthorizationMatrix.test.ts`](../../src/modules/authorization/routeAuthorizationMatrix.test.ts) inventories module route declarations, requires each to have recognized authorization middleware or an explicit public/capability policy, and evaluates discovered literal `requirePermission` and `requireRoles` policies plus shared authorization helpers across source-seeded roles and INTERNAL/CUSTOMER/PARTNER account types.
- [`role.test.ts`](../../src/utils/role.test.ts) checks selected HR aliases, not the complete alias table.
- [`auth.service.test.ts`](../../src/modules/auth/auth.service.test.ts) covers authentication/session behavior; it does not exhaustively test account-type inference or data-scope functions.
- [`client-data-isolation.test.ts`](../../src/modules/contact/client-data-isolation.test.ts), [`documents.routes.test.ts`](../../src/modules/documents/documents.routes.test.ts), and [`cms.routes.approval.test.ts`](../../src/modules/cms/cms.routes.approval.test.ts) cover selected resource and publication boundaries.

The route matrix test checks recognized middleware presence and exercises shared middleware, not the implementation of every custom route middleware or handler-level branch. It does not execute every route under every resource state and mounted alias. Its role rows come from an isolated test database initialized with source defaults, not a production database. Production grants and route-specific resource ownership therefore remain distinct verification topics. The requester approved this source baseline as the policy standard for the current review; no production conformance is claimed.

Production verification is available through `npm run verify:production-authorization`. It is read-only and requires explicit production acknowledgement, the confirmed Firebase project/database IDs, and local Application Default Credentials with Firestore read access. It reads only `role_permissions` grant fields and aggregate user counts by account type; it does not fetch user documents, write data, or print credentials. The first attempt in this environment was denied by Firestore IAM (`PERMISSION_DENIED`), so production grants remain unverified until the command is rerun in an authorized environment.
