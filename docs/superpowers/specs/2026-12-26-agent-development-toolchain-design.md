# Agent Development Toolchain Design

## Goal

Make the repository's agent and architecture tooling reproducible, explicitly checked, and independent from application runtime behavior.

## Architecture

- `scripts/agent-tools.mjs` owns tool detection and supported install/update behavior.
- npm scripts expose `agent-tools:check`, `agent-tools:install`, and `agent-tools:update`.
- QA preflight verifies that required development tools are available.
- Project-local files retain repository workflow rules: `.github/copilot-instructions.md`, `.github/skills/**`, and VS Code settings.
- Global tool setup may configure VS Code/Copilot hooks, MCP, or shell integration, but it must not be copied into application navigation or runtime state.

## Tools

- Deslop Please: architecture review with `npm run deslop:ts`.
- RTK: compact command output and agent shell integration.
- Graphify: persistent codebase graph and scoped code questions.
- Context Mode: local MCP/context indexing and hook setup for VS Code.
- Superpowers: project-local process skills for brainstorming, planning, TDD, review, and verification.

## Verification

- `npm run agent-tools:check` is the only tool-health contract.
- `npm run qa:preflight` includes tool-health before other local checks.
- Architecture changes run `npm run deslop:ts`, `npm run lint`, relevant tests, and `npm run build` for shared UI/API changes.
