# Agent Workflow

## Mandatory project instructions

Read `LEGAL_OS_CONSTITUTION.md`, `AI_DEVELOPMENT_GUIDE.md`, and `NAVIGATION_BLUEPRINT.md` before implementation. Preserve the existing UI, route, and data ownership boundaries.

## Development tools

- Use `deslop-please --lang ts` for TypeScript/JavaScript architecture checks.
- Use Graphify for precise codebase navigation: `graphify def`, `graphify callers`, `graphify callees`, `graphify chain`, `graphify outline`, `graphify tests`, and `graphify query`.
- Use RTK for compact command output: `rtk git`, `rtk diff`, `rtk test`, `rtk lint`, `rtk log`, `rtk grep`, `rtk rg`, `rtk read`, and `rtk json`.
- Use Superpowers skills for brainstorming, planning, TDD, code review, debugging, and verification.
- Context Mode runs locally; do not add its hosted Gateway unless explicitly requested.

## Required verification

After a substantive edit:

1. Run the narrowest behavior test or typecheck.
2. Run `npm run lint` if source types changed.
3. Run `npm run build` for shared frontend/API changes.
4. Run `npm run deslop:ts` for architectural review; explain findings before mechanical suppression.

## Repository safety

Do not reset, clean, checkout, or revert unrelated working-tree changes. Keep generated native/build assets separate from source edits. Account deletion and AI consent paths must have server-side enforcement and tests.
