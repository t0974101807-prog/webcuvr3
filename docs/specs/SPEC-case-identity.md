# Spec: Litigation Case Identity

## Objective

Make litigation case codes correct and consistent across Tranh tụng and the connected QR and finance views. Calendar/event and meeting-facing identity links are deferred. Codes use a case-type prefix, year, and a sequence shared across the whole litigation module for that year (for example, `HS-2026-001`, `DS-2026-002`). The same record must resolve through its canonical case code or system ID without creating a duplicate or displaying a different identifier.

The case code (`code`/`caseCode`) is the user-facing identifier and may be corrected or changed. Links may be resolved by either case code or system ID, with an exact system-ID match taking priority if the same input collides across the two namespaces. The stable system ID remains the preferred internal record/update/link key; changing the display code must not create a new record or break attached information. Existing database record keys, system IDs, QR tokens, payment references, transaction IDs, and event IDs remain stable and must not be replaced by a case code. For legacy records without an explicit case-code field, a strictly valid code-shaped `id` may be displayed as a compatibility fallback; it is not rewritten or treated as a new system ID.

## Tech Stack

- TypeScript, React, Express 5, SQLite (`better-sqlite3`)
- Existing case lookup and record storage: `src/modules/cases/cases.routes.ts`, `src/modules/cases/litigationCode.ts`, `src/system/data-access/SystemDataAccess.ts`
- In-scope consumers include `src/components/QRProfileManager.tsx`, `src/modules/payment/payment.qr.ts`, and `src/modules/finance/finance.routes.ts`; calendar and meeting-facing views are deferred
- Existing automated tests: Node.js test runner and `tsx`

## Commands

- Focused test: `node --import tsx --test src/modules/cases/litigationCode.test.ts`
- Full test suite: `npm test`
- Type check: `npm run lint -- --pretty false`
- Build: `npm run build`
- Local development server: `npm run dev`

## Project Structure

- `src/modules/cases/` — litigation code rules, API routes, and focused tests
- `src/components/erp/` — shared ERP record display and form components
- `src/modules/Records/` — record creation and litigation UI
- `src/db/` — SQLite schema and migrations, only if a persistent sequence is required
- `docs/specs/` — approved feature specifications

## Code Style

Follow nearby TypeScript conventions; use parameterized SQL and narrow typed inputs. Code generation must use the shared helper rather than UI-local counters:

```ts
const code = formatLitigationCode({
  prefix: getLitigationPrefix(caseType),
  year,
  sequence,
});
```

The exact helper shape may follow existing project conventions; callers must not independently invent fallback IDs or renumber unrelated records.

## Testing Strategy

- Unit tests for prefix normalization, year selection, next-sequence behavior, malformed legacy IDs, and shared module-wide sequencing.
- Unit tests for resolving a record by either case code or system ID and refusing ambiguous matches.
- SQLite-backed regression tests confirm optional case-code persistence never alters an existing schema and preserves the stable record key.
- Regression coverage so Tranh tụng, QR, and finance views show the authoritative case code rather than formatting an internal/system ID as a case code.
- Confirm QR tokens, payment references, and transaction IDs remain unchanged while their case-facing labels use the canonical code.
- Run focused tests, then the full suite, type check, and build. Do not use production records as test fixtures.

## Boundaries

- Always: use one authoritative case-identity lookup; preserve existing database keys and `systemId` identity during edits; store/display case codes separately from internal IDs for new records; accept either identifier for lookup, prefer a system-ID match on cross-namespace collisions, and reject remaining ambiguity instead of linking arbitrarily.
- Ask first: any migration that changes existing persisted case codes or reserves sequence numbers in the operational database; any live-data repair.
- Never: silently regenerate or rewrite an existing valid code on a read/lookup request; derive a new case code from `records.length`; silently fall back to a plausible but unverified case ID; read or expose unrelated personal/client data.

## Success Criteria

1. Codes follow `<type-prefix>-<YYYY>-<NNN>` with a sequence shared across all litigation types in a year.
2. New codes remain unique under repeated and concurrent generation attempts, subject to an approved allocation design.
3. Resolving by case code or system ID returns the same unique litigation record; system ID wins cross-namespace collisions; missing and ambiguous identifiers are reported explicitly.
4. Existing valid case codes are not silently renumbered by lookup or display.
5. Tranh tụng, QR, and finance views display or resolve the canonical case code consistently. Calendar/event and meeting-facing links are not part of this phase.
6. Correcting/changing a case code leaves the existing system ID, record key, attachments, QR token, and payment/transaction links intact; new case codes and system IDs occupy separate fields.
7. Focused tests, full tests, type check, and build pass.

## Open Questions

- Existing records may already have malformed, duplicated, or inconsistent codes. This specification does not authorize rewriting live codes; a later data repair must be separately reviewed and backed up.
- Should an already-issued case code ever be reused after a case is deleted? Default assumption: no; sequence numbers are never reused.
- Cross-process uniqueness is not established by the current single-process synchronous allocator. If the deployment needs that guarantee, approve and design a schema-backed allocator before modifying the operational database.
