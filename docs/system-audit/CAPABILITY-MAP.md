# Capability Map: Legal OS System Completion

| Module id | Responsibility | Depends on |
|---|---|---|
| `platform-foundation` | Authentication, role/permission enforcement, data scopes, cross-client isolation, audit, and health behavior shared across modules | — |
| `erp-core` | Existing legal case, document, assignment, finance, and other core ERP workflows | `platform-foundation` |
| `cms-client` | CMS authoring, review/publication, public website content, and client portal access | `platform-foundation`, `erp-core` |
| `call-center` | Call-center workflows, simulated call records, lead handling, and handoff into ERP | `platform-foundation`, `erp-core` |
| `ai-safety` | AI provider configuration, permission/data-scope enforcement, safe local/offline checks, and approved inference paths | `platform-foundation`, `erp-core` |

Build order: `platform-foundation` → `erp-core` → `cms-client` → `call-center` → `ai-safety`.

The sequence and capability boundaries were approved by the user. Each capability receives its own specification and gated plan before implementation. This map does not authorize production deployment, real calls, or cloud inference.

## Cross-cutting constraints

- Use isolated synthetic fixtures for automated tests; local browser checks may use records explicitly marked `TEST`.
- Do not delete existing business records.
- Do not initiate real calls or cloud AI inference without explicit approval.
- Verify staging and production controls only when those environments and evidence are available.
