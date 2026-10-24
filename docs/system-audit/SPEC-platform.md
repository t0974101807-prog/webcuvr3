# Spec: Legal OS Platform Foundation

## Objective

Strengthen the shared foundation for ERP, CMS/client, Call Center, and AI: authentication, authorization, role/data scopes, cross-client isolation, audit behavior, and health behavior. Fix reproducible defects and preserve existing business behavior outside an explicitly approved change.

Users include internal legal staff and administrators, partners, and client-portal users. Success means server-side access decisions are tested for every role supported by the existing RBAC policy, including denied cross-client access.

## Tech Stack

- React, TypeScript, and Vite frontend
- Express and TypeScript API
- SQLite persistence
- Existing authentication middleware, RBAC, data-access modules, and Node test runner

Authorization is enforced by server-side route/middleware/data-access logic. Frontend visibility is not a security boundary.

## Commands

- Type check: `npm run lint`
- Full test suite: `npm test`
- Production build: `npm run build`
- Dependency audit: `npm audit --audit-level=low`
- Local development server for approved smoke checks: `npm run dev`

## Project Structure

- `src/middleware/` — authentication, roles, permission and data-scope enforcement
- `src/domain/shared/` — shared contracts and account-role types
- `src/modules/` — API and domain modules
- `src/components/` — React application and presentation
- `src/**/*.test.ts` — Node test-runner unit and API integration tests
- `scripts/run-tests.mjs` — isolated full-suite runner and temporary SQLite lifecycle
- `docs/system-audit/` — this initiative's capability map and specifications

## Code Style

Follow the existing TypeScript and Express route conventions; keep authorization at the API boundary, parameterize SQLite queries, and validate untrusted request input before use.

```ts
router.get("/resource/:id", auth, async (req, res) => {
  // Authorize the caller's data scope before returning the resource.
});
```

## Testing Strategy

1. Unit tests cover role normalization, permission mapping, and data-scope decisions, including role aliases.
2. API integration tests use an isolated temporary SQLite database and synthetic records. Cover every role supported by the actual RBAC policy, successful in-scope access, 401/403 denials, cross-client read/write denial, and fail-closed behavior for missing or ambiguous ownership.
3. Browser smoke checks use localhost and synthetic or explicitly `TEST`-marked records. They do not call cloud AI inference, make real calls, or delete existing business records.
4. Run the full test suite, type check, production build, and dependency audit after implementation.
5. Staging/production behavior is reported as unverified until tested in those environments.

## Boundaries

- **Always:** Prefer isolated synthetic fixtures; enforce permissions server-side; parameterize database access; preserve secrets and never print their values; add regression coverage for reproduced defects; fail closed when ownership is ambiguous.
- **Ask first:** Schema/migration changes; authentication/session, CORS, role, or permission changes; provider configuration changes; writes to the active localhost business database beyond explicitly approved `TEST` records.
- **Never:** Delete existing business records; send case/client data to cloud AI without approval; run cloud inference without explicit approval; initiate real calls; claim staging/production validation without evidence.

## Success Criteria

- Every role represented by the existing RBAC policy is included in the authorization test matrix; aliases are normalized and tested.
- Sensitive API paths enforce authorization on the server; automated tests demonstrate both allowed and denied decisions, including cross-client read/write denials.
- Missing or ambiguous resource ownership fails closed.
- Every reproduced regression has a targeted test; the existing suite shows no regressions.
- `npm run lint`, `npm test`, `npm run build`, and `npm audit --audit-level=low` pass.
- Local browser verification records only flows actually executed; cloud inference, real calls, and production readiness are not inferred from local checks.
- The remaining capability specifications follow the approved `docs/system-audit/CAPABILITY-MAP.md` dependency order.

## Out of Scope

- New legal/business workflows without an approved module specification
- Unapproved schema, authentication, role, permission, or provider-policy changes
- Cloud inference, real telephony, or production deployment
- Staging/production claims without access and verifiable evidence

## Open Questions

- Which environments and representative non-production role accounts will be available for authenticated E2E beyond localhost?
- What documented data-processing approval and provider DPA govern any future cloud AI inference?
- Which staging/production owner can validate secrets, TLS, persistent volumes, backup/restore, and rollback?
