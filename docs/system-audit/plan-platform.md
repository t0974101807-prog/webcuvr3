# Implementation Plan: Legal OS Platform Foundation

## Overview

Implement the approved `platform-foundation` capability from `CAPABILITY-MAP.md` and `SPEC-platform.md`. Establish evidence for authentication, role normalization, server-side authorization, data scope, cross-client isolation, audit behavior, and health checks. Fix only reproducible defects with focused regression tests. The other capabilities require their own specifications and gated plans.

Tasks are recorded in `tasks-platform.md`. The repository's existing `tasks/plan.md` and session tracker belong to the separate `case-identity` initiative and must remain untouched.

## Architecture Decisions

- Preserve the Express/TypeScript and SQLite architecture; do not introduce another auth or persistence layer.
- Use isolated SQLite fixtures for automated API tests. Approved localhost smoke records must be explicitly marked `TEST`.
- Determine the role matrix from the actual normalization and permission policy, not UI labels or an assumed fixed list.
- Enforce authorization at the API/data-access boundary; frontend visibility is not a security boundary.
- Do not alter role semantics, schema, session policy, or provider settings without explicit approval.
- Keep cloud inference, real calls, and production deployment outside this capability.

## Task List

### Phase 1: Evidence and Baseline

- [x] Task 1: Inventory platform roles, aliases, and permission rules.
- [x] Task 2: Map protected API routes and resource ownership/data-scope checks.

### Checkpoint: Inventory

- [x] Role aliases and supported policy roles are traced to source.
- [x] Sensitive route families are classified by authentication, role, and resource ownership requirements; open policy questions are explicitly marked unresolved.
- [x] Suspected coverage gaps and unknowns are documented for test-first confirmation before implementation changes.

### Phase 2: Regression Coverage and Focused Fixes

- [ ] Task 3: Add isolated regression tests for confirmed authorization and isolation gaps.
- [ ] Task 4: Fix confirmed platform defects in small, test-backed slices.

### Checkpoint: Security Behavior

- [ ] In-scope requests succeed and unauthorized/cross-client requests fail closed.
- [ ] Tests use isolated synthetic records; no real record is deleted.
- [ ] No role, schema, session, or provider-policy change was made without approval.

### Phase 3: Full Verification

- [ ] Task 5: Run full local quality/security verification and record remaining environment gates.

### Checkpoint: Platform Foundation Complete

- [ ] `npm run lint`, `npm test`, `npm run build`, and `npm audit --audit-level=low` pass.
- [ ] Browser/runtime claims distinguish localhost from staging/production evidence.
- [ ] Remaining environment-dependent gates are explicitly documented.

## Task Details

### Task 1: Inventory platform roles, aliases, and permission rules

**Description:** Trace role types, canonicalization/alias mapping, account types, permission middleware, data-scope calculation, and role-permission persistence. Record the actual supported role matrix and ambiguous or conflicting mappings.

**Acceptance criteria:**
- [x] Every role alias and canonical role is linked to its source definition.
- [x] The matrix distinguishes internal, partner, and customer/client accounts where applicable.
- [x] No role policy is modified during the inventory.

**Verification:** Review source references and compare with existing auth/RBAC tests.  
**Dependencies:** None  
**Files likely touched:** `platform-role-matrix.md`  
**Estimated scope:** Small

### Task 2: Map protected API routes and resource ownership/data-scope checks

**Description:** Inspect API route registration and middleware across platform-dependent route groups. Identify sensitive reads/writes, inconsistent server-side gates, and whether resource ownership is checked before data access. Do not infer coverage from UI navigation.

**Acceptance criteria:**
- [x] The inventory covers auth, users/permissions, client/case/document data, CMS/client boundaries, calls, AI, finance/HR, and gateway route groups that rely on platform policy.
- [x] Sensitive route families are classified as authenticated, role-gated, ownership/data-scoped, public-by-design candidates, or unresolved.
- [x] Suspected gaps remain unverified until reproduced by a test.

**Verification:** Cross-check route registrations, middleware placement, and existing integration tests.  
**Dependencies:** Task 1  
**Files likely touched:** `platform-route-matrix.md`  
**Estimated scope:** Medium (read-only source inventory)

### Task 3: Add isolated regression tests for confirmed authorization and isolation gaps

**Description:** For each confirmed gap, add focused API tests against a temporary SQLite database with synthetic accounts and records. Split unrelated route groups into separate small changes; do not add a generic middleware-only test as a substitute for resource-boundary coverage.

**Acceptance criteria:**
- [ ] Tests cover allowed access and expected 401/403 denials for affected routes.
- [ ] Cross-client read and write denial is covered where routes operate on client-owned data.
- [ ] Missing or ambiguous ownership is tested as fail-closed where applicable.
- [ ] Tests do not use or mutate the live application database.

**Verification:** Run each affected test file; record a red result before the associated fix.  
**Dependencies:** Tasks 1 and 2  
**Files likely touched:** At most five directly related source/test files per focused slice  
**Estimated scope:** Medium per defect slice

### Task 4: Fix confirmed platform defects in small, test-backed slices

**Description:** Implement minimal fixes for defects reproduced in Task 3. Preserve documented behavior. Stop and request approval if a fix requires schema, login/session, role-semantics, or permission-grant changes.

**Acceptance criteria:**
- [ ] Every changed behavior has a focused regression test.
- [ ] Permission checks execute server-side before sensitive reads/writes.
- [ ] Denials are explicit and do not return protected data.
- [ ] Each fix slice changes no more than five source/test files.

**Verification:** Re-run focused tests after each fix and inspect affected route behavior.  
**Dependencies:** Task 3  
**Files likely touched:** Determined from confirmed defects; no more than five per slice  
**Estimated scope:** Small/medium per defect slice

### Task 5: Run full local quality/security verification and record remaining environment gates

**Description:** Validate platform changes with the full test, type-check, build, and dependency-audit commands. Record staging/production checks as blocked until verified in those environments.

**Acceptance criteria:**
- [ ] Full suite passes without newly introduced failures.
- [ ] Type check, production build, and dependency audit pass.
- [ ] `RELEASE_CHECKLIST.md` reflects verified local evidence and unresolved environment-dependent gates.

**Verification:**
- [ ] `npm run lint`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] `npm audit --audit-level=low`

**Dependencies:** Task 4  
**Files likely touched:** `RELEASE_CHECKLIST.md` and directly related verification artifacts  
**Estimated scope:** Small

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Role aliases or legacy records encode undocumented permissions | High | Inventory actual mappings first; ask before changing semantics |
| A route relies on frontend visibility instead of API authorization | High | Audit route middleware and resource ownership independently of UI |
| Local business database is modified during verification | High | Use the temporary SQLite test harness; separately approved smoke records must be marked `TEST` |
| Cloud AI or telephony side effects occur during tests | High | Do not invoke cloud inference or real call actions |
| No staging environment exists | High | Mark authenticated staging E2E, TLS, persistence, backup/restore, and rollback as blocked |
| Existing worktree contains unrelated changes | Medium | Limit edits to task files and directly related source/tests; do not clean or revert unrelated changes |

## Open Questions

- Exact API route coverage and policy gaps remain unknown until inventory is complete.
- Authenticated staging role accounts and representative staged data are unavailable.
- Provider-specific cloud inference and data-processing approval remain unapproved.
