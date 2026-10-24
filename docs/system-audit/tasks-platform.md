# Tasks: Legal OS Platform Foundation

## Phase 1: Evidence and Baseline

- [x] Task 1: Inventory platform roles, aliases, and permission rules.
  - Acceptance: Every canonical role and alias is source-traced; account types are distinguished; no policy changes.
  - Verify: Review the role matrix against auth/RBAC code and existing tests.
  - Files: `platform-role-matrix.md`
  - Dependencies: None

- [x] Task 2: Map protected API routes and resource ownership/data-scope checks.
  - Acceptance: Sensitive routes are classified by auth, role, ownership, and unresolved policy; suspected gaps are not called confirmed until reproduced.
  - Verify: Cross-check route registrations and middleware with existing integration tests.
  - Files: `platform-route-matrix.md`
  - Dependencies: Task 1

## Checkpoint: Inventory

- [x] User review of the role matrix and route inventory before source changes.
- [x] Document unresolved policy and test questions; request approval if schema or permission semantics need to change.

## Phase 2: Regression Coverage and Focused Fixes

- [ ] Task 3: Add isolated regression tests for confirmed authorization and isolation gaps.
  - Verified slices: chat search/case-channel isolation (6 tests); call ownership/write/delete controls (11 tests); API gateway/MQTT/webhook safeguards (10 tests).
  - Additional focused verification: CMS approval/publication (11 tests) and AI authorization/provider/document paths (26 tests).
  - ERP recycle-bin focused suite passes (13 tests); global authenticated list/restore policy remains unchanged per user decision.
  - Legacy database startup regression passes (3 tests); the appointment ownership migration preserves existing rows and creates its index before the server starts.
  - Telephony gateway callback regression passes (2 tests): missing webhook secrets fail closed, and an authenticated provider payload cannot overwrite trusted call ownership, caller, direction, or staff attribution.
  - Call Center assignment regression rejects substring name collisions across list, detail, and update routes; assignment checks now require an exact staff-name or employee-id match. Meeting route tests cover unauthenticated/customer invite denial, internal invite creation, and signed guest room binding; telephony route tests cover cross-user denial and owner-only simulated call control.
  - AI provider diagnostic: the prior two NVIDIA synthetic probes timed out and then returned HTTP success without model content. The provider test route now sends the approved NVIDIA payload (`deepseek-ai/deepseek-v4.1-flash`, prompt `Reply with exactly: NVIDIA_DEEPSEEK_OK`, `max_tokens: 64`, `stream: false`), parses text-block content, measures latency through body parsing, and safely classifies HTTP status, timeout, invalid JSON/schema/content type, refusal, filtering, and empty output. Upstream response bodies and credentials are not returned or logged; request IDs are included only when they match a conservative character allowlist. HTTP provider failures become sanitized HTTP 502 diagnostics, and provider timeouts become sanitized HTTP 504 diagnostics.
  - NVIDIA's current [LLM API catalog](https://docs.api.nvidia.com/nim/reference/llm-apis) documents the OpenAI-compatible LLM endpoint and lists `deepseek-ai/deepseek-v4-flash` and `deepseek-ai/deepseek-v4-pro`, but not the configured `deepseek-ai/deepseek-v4.1-flash`. The configured model was deliberately preserved; this catalog mismatch is evidence to investigate, not proof of the live failure cause. No provider setting was changed.
  - Live provider status: after explicitly restarting localhost and signing in through the normal UI, one synthetic NVIDIA provider check succeeded against the configured `deepseek-ai/deepseek-v4.1-flash` model. The UI showed success and 2,107 ms end-to-end; the backend-reported provider latency was 1,936 ms, with `finish_reason=stop`. `/api/ai/status` then reported `READY`, `lastRunStatus=success`, and `consecutiveFailures=0`; Ollama remains offline. No key was displayed, no provider setting was changed, and no case/client content was sent. This verifies the configured provider's synthetic smoke path only; cloud-data DPA/scope approval, staging, and legal-workflow/RAG E2E remain outstanding.
  - AI regression verification: focused provider suite passes 11/11, including exact NVIDIA request shape, HTTP 400/401/403/422/429/5xx classification, timeout, malformed JSON/schema, refusal, filtered/empty completion, unexpected SSE, body-read latency, and secret/body non-disclosure. A regression test also ensures successful probe metadata is not written as an error (`lastError=null`). The final telemetry-only cleanup was loaded by restarting localhost; no second live probe was issued, so the persisted status still contains metadata from the earlier successful probe.
  - Local verification for the current Call Center/meeting slice: `npm test` (432/432), `npm run lint`, `npm run build`, `npm audit --audit-level=low` (0 vulnerabilities), production acceptance gate 18/18, and startup diagnostics 22/22. The build completed with Vite chunk-size warnings; it does not substitute for staging E2E or deployment verification. Authenticated staging E2E remains unverified.
  - Build warning: `docxText` chunk is approximately 5.5 MB minified and Vite reports chunks above 2.5 MB; the server bundle is approximately 1.3 MB. Build output was restored to preserve the existing worktree.
  - Remaining coverage: other route families, timestamped provider signature/replay behavior, real telephony/LiveKit provider interoperability, AI RAG/legal-workflow behavior with synthetic representative permissions/data, and production/staging verification are still in scope. No provider or staging endpoint is configured in the current validation process; do not claim live integration coverage.
  - Acceptance: Affected routes prove allowed behavior, expected denials, cross-client read/write isolation, and fail-closed ownership where applicable.
  - Verify: Focused test fails before the related fix and passes after it.
  - Files: At most five directly related source/test files per defect slice; SQLite fixtures are temporary.
  - Dependencies: Tasks 1 and 2

- [ ] Task 4: Fix confirmed platform defects in small, test-backed slices.
  - Fixed slices: chat private-content/cross-client access; call ownership, attribution, event, and QC write boundaries; gateway HMAC access, replay defense, fail-closed secret handling, secret redaction, and rule allowlisting; telephony callback payload field allowlisting; 30-second AI provider connectivity-test timeout with regression coverage; startup ordering for the legacy appointment ownership migration; document download/text now deny soft-deleted files and do not disclose missing filesystem paths.
  - Recycle-bin read/restore policy is intentionally unchanged per user decision; the global authenticated access risk is recorded in `platform-route-matrix.md`.
  - Remaining: continue through unresolved route families; no production readiness claim.
  - Acceptance: Each confirmed defect has a surgical fix and regression test; no unauthorized role/schema/session changes.
  - Verify: Re-run affected tests after each slice.
  - Files: At most five source/test files per slice.
  - Dependencies: Task 3

## Checkpoint: Security Behavior

- [ ] Confirm cross-client reads and writes are denied server-side.
- [ ] Confirm test data is isolated or explicitly marked `TEST`; no real record is deleted.
- [ ] Confirm no cloud AI inference or real call was initiated.

## Phase 3: Full Verification

- [ ] Task 5: Run full local quality/security verification and record remaining environment gates.
  - Acceptance: Full tests, type check, build, and dependency audit pass; local evidence is distinguished from staging/production evidence.
  - Verify: `npm run lint`; `npm test`; `npm run build`; `npm audit --audit-level=low`.
  - Files: `RELEASE_CHECKLIST.md` and directly related verification artifacts.
  - Dependencies: Task 4

## Checkpoint: Platform Foundation Complete

- [ ] All approved platform acceptance criteria pass.
- [ ] Remaining staging/production blockers are documented, not marked passed.
- [ ] Obtain user review before proceeding to the `erp-core` specification and plan.
