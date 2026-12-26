# Architecture Debt Completion Design

## Goal

Reduce all 84 Deslop findings to a clean or justified baseline without hiding errors with allow-list entries.

## Scope

The work owns source architecture in these categories:

1. Replace real-clock dependencies in tests with deterministic clocks or injected time sources.
2. Break module cycles by moving shared contracts and AI/IoT/MCP dependencies behind explicit boundaries.
3. Split the 14 files exceeding 2,000 lines into responsibility-owned modules.
4. Reorganize the 17 wide directories into feature-owned subdirectories and establish import boundaries.
5. Improve shallow modules by removing forwarding barrels or consolidating ownership around real services.

## Constraints

- Preserve existing UI, routes, authentication, and data ownership boundaries.
- Do not reset, clean, or revert user changes outside touched files.
- Do not add Deslop allow entries to hide debt.
- Keep 970 tests passing and preserve a successful production build.
- Runtime and database state remain separate from source changes.

## Verification

- `deslop-please --lang ts --json` reaches `count: 0` or a reviewer-approved baseline with no hidden findings.
- `npm test` remains green.
- `npm run lint` remains green.
- `npm run build` remains green.
- `npm run qa:preflight` remains green.
