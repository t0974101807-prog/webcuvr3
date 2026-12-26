# Architecture Debt Completion Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Remove the 84 TypeScript architecture findings reported by Deslop Please without allow-list suppression.

**Architecture:** Work in independent ownership slices: deterministic test time, dependency-cycle boundaries, long-file decomposition, and directory ownership. Preserve route and module contracts at each boundary.

**Tech Stack:** TypeScript, Node test runner, Express, React, Deslop Please, Graphify, npm.

**Spec:** `docs/superpowers/specs/2026-12-26-architecture-debt-design.md`

## Global Constraints

- Preserve the 11-module Legal OS navigation and one-owner capability rules.
- Keep server-side authorization and database ownership unchanged unless an interface must move.
- Do not delete or reset dirty files outside the touched ownership slice.
- Do not suppress Deslop findings with allow entries.
- Run the narrowest test before each broader verification.

## Review Focus

- Module cycles: common contracts must have no runtime import back to route/service implementations.
- Long React files: split components by actual capability, not by arbitrary line count.
- Long route/database files: split at ownership boundaries and preserve registered endpoints.
- Deterministic tests: injected/system clocks must not leak fake values into production APIs.
- Wide directories: preserve existing imports or add unambiguous public barrels with one owner.

---

### Task 1: Deterministic Test Time

**Files:**
- Modify: `src/**/*.test.ts` files reported as `time-in-test`
- Test: affected test files and Deslop JSON count

- [ ] **Step 1:** Inventory all `time-in-test` files and classify `Date.now`, `setTimeout`, and clock helpers.
- [ ] **Step 2:** Replace real clock use in test setup with fixed values or test clock injection.
- [ ] **Step 3:** Run the affected test files and verify they pass without wall-clock dependence.
- [ ] **Step 4:** Run Deslop and verify `time-in-test` count is 0.

### Task 2: Break Module Cycles

**Files:**
- Modify: `src/components/shared/ActivityLog.tsx`
- Modify: `src/modules/ai/ai.routes.ts`
- Modify: `src/modules/iot/mcp.server.ts`
- Modify: `src/modules/mcp/unified.registry.ts`
- Modify: `src/utils/brandProductSizing.ts`
- Modify: `src/utils/brandProducts.ts`
- Modify: cycle owners reported by Graphify

- [ ] **Step 1:** Add failing dependency-boundary tests or use existing narrow tests to pin expected imports/behaviors.
- [ ] **Step 2:** Move shared contracts and event/audit helpers below route/service ownership.
- [ ] **Step 3:** Replace direct cross-module calls with explicit service contracts or dependency direction.
- [ ] **Step 4:** Run affected tests and Deslop, requiring 0 `module-cycle` findings.

### Task 3: Split Long Files

**Files:**
- Modify: `src/components/AdminDashboard.tsx`
- Modify: `src/components/ERP.tsx`
- Modify: `src/components/ExecutiveDashboard.tsx`
- Modify: `src/components/HrDashboard.tsx`
- Modify: `src/components/LegalDocumentsManager.tsx`
- Modify: `src/components/SecurityView.tsx`
- Modify: `src/components/SupervisionDashboard.tsx`
- Modify: `src/components/ToolsPage.tsx`
- Modify: `src/components/VideoMeetingModal.tsx`
- Modify: `src/db/database.ts`
- Modify: `src/modules/Records/RecordsView.tsx`
- Modify: `src/modules/ai/ai.routes.ts`
- Modify: `src/modules/cases/cases.routes.ts`
- Modify: `src/modules/system/system.routes.ts`

- [ ] **Step 1:** For each file, identify responsibility boundaries and existing tests.
- [ ] **Step 2:** Extract components/services/helpers in ownership-sized units below 2,000 lines.
- [ ] **Step 3:** Preserve exported interfaces and route registration behavior.
- [ ] **Step 4:** Run narrow tests for each ownership slice and verify 0 `long-file` findings.

### Task 4: Reduce Wide Directories and Shallow Modules

**Files:**
- Modify: `src/components/**`, `src/modules/**`, `src/services/**`, `src/utils/**`, `src/db/**`, `scripts/**`
- Modify: affected barrels and imports

- [ ] **Step 1:** Group directories by existing module ownership and create subdirectories only where real capability boundaries exist.
- [ ] **Step 2:** Move implementation behind meaningful public services, remove forwarding-only barrels, and reduce export breadth.
- [ ] **Step 3:** Run `deslop-please --lang ts --json` and require 0 `wide-directory` and `shallow-module` findings.

### Task 5: Repository and Final Verification

**Files:**
- No generated/native/database files unless explicitly needed by source verification

- [x] **Step 1:** Run Deslop JSON; debt reduced from 84 to 33 findings with no allow-list suppression.
- [x] **Step 2:** Run `npm run lint` and the narrowest relevant tests after each slice.
- [x] **Step 3:** Run `npm test` (975/975 pass), `npm run build`, and `npm run qa:preflight` (6/6 pass).
- [x] **Step 4:** Review the final diff and do not commit unrelated dirty files.

## Final Remaining Debt

- 1 module-cycle finding
- 6 shallow-module findings
- 17 wide-directory findings
- 9 long-file findings
