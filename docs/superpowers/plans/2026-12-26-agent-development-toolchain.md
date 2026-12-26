# Agent Development Toolchain Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Provision and verify the repository's complete agent development toolchain.

**Architecture:** Keep tool setup in a small Node checker/bootstrapper and expose it through package scripts and QA preflight. Use official project/setup mechanisms for global integrations and retain Superpowers skills locally.

**Tech Stack:** Node.js, npm, Homebrew/uv/cargo, VS Code Copilot, Graphify, Context Mode, RTK, Deslop Please.

**Spec:** `docs/superpowers/specs/2026-12-26-agent-development-toolchain-design.md`

## Global Constraints

- Do not add application menu entries or runtime modules for development tools.
- Preserve existing UI, route, and data ownership boundaries.
- Do not modify or reset unrelated dirty workspace files.
- Context Mode remains local; do not enable a hosted Gateway.

---

### Task 1: Add Tool Health Contract

**Files:**
- Create: `scripts/agent-tools.mjs`
- Modify: `package.json`
- Modify: `scripts/qa.mjs`
- Modify: `README.md`

- [x] **Step 1:** `node scripts/agent-tools.mjs check` reports each tool and the project Superpowers bundle.
- [x] **Step 2:** `npm run agent-tools:check` exposes the same check through npm.
- [x] **Step 3:** QA preflight invokes the tool-health contract and JSON negative test.
- [x] **Step 4:** `npm run agent-tools:check:json` exposes machine-readable PASS/FAIL output.

### Task 2: Provision Missing Tools

**Files:**
- External environment only, plus project-local Graphify/Context setup if supported.

- [x] **Step 1:** Install RTK and uv with the official installers.
- [x] **Step 2:** Install Graphify with `uv tool install graphifyy`.
- [x] **Step 3:** Install Context Mode globally and configure it for VS Code.
- [x] **Step 4:** Initialize RTK for GitHub Copilot with the supported hook setup.
- [x] **Step 5:** Cross-platform npm wrappers resolve user-level tool paths and setup exit codes.

### Task 3: Verify the Toolchain

**Files:**
- No source changes expected beyond docs/config already included.

- [x] **Step 1:** Run `npm run agent-tools:check` and require every required tool PASS.
- [x] **Step 2:** Run `npm run deslop:ts` and record findings: 84 existing architecture findings.
- [x] **Step 3:** Run `npm run lint`.
- [x] **Step 4:** Run `npm run qa:preflight`.
- [x] **Step 5:** Run Graphify incremental update: 7000 nodes, 15088 edges, 445 communities.
- [x] **Step 6:** Run Context Mode doctor and RTK gain wrappers successfully.
