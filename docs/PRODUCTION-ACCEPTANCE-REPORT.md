# Production acceptance report

> **Current verdict: NOT APPROVED for production.** This report replaces the
> unsupported production-readiness claims in the historical version. Repository
> manifests and local tests are not evidence of a live or highly available
> deployment.

**Evidence date:** 2026-10-24
**Authoritative release status:** [Release checklist](../RELEASE_CHECKLIST.md)
**Current deployment model:** one SQLite-backed VPS profile; dual-site
replication and failover are not implemented.

## Verified locally

| Gate | Evidence | Status |
|---|---|---|
| TypeScript and regression tests | `npm run lint`; 72 TypeScript tests passed | Pass |
| Dependency audit | Clean `npm ci`, `npm audit --audit-level=high`, and full `npm audit` | Pass locally |
| Application build | Frontend and server bundles built to a temporary directory | Pass locally |
| SQLite persistence path and corruption handling | Main and domain databases use configured durable paths; opening invalid database files fails without deleting them; opt-in identity migration passes against a clean seeded schema and rejects ambiguous identity fixtures | Regression tests; production data migration not verified |
| Deployment/backup scripts | Shell syntax, VPS checks, and SQLite/archive checks passed | Script checks only |
| Firestore safety | Import, outbound writes, listeners, and remote reset require explicit opt-in; cloud incident review remains outstanding | Local code changes verified; cloud unverified |

## Blocking production gates

| Gate | Current evidence | Required before approval |
|---|---|---|
| Container artifact | `Dockerfile` uses Node 22 Debian slim and UID 10001. No local Docker/Podman is available; the previously published image predates current changes | Build and scan the current commit in CI; validate the exact immutable digest |
| Kubernetes | Manifests exist, but the API manifest runs three replicas with no durable SQLite database/upload mounts. The application uses SQLite; PostgreSQL environment/manifests do not make it PostgreSQL-backed | Do not deploy these manifests. Choose and implement a supported single-writer or distributed data architecture; validate manifests against that architecture |
| Staging and public TLS | No authorized staging host/URL or configured GitHub `staging` environment is available | Configure protected environment variables/secrets, pinned SSH host keys, DNS/TLS, and an approved host; deploy and run authenticated smoke tests |
| Backup/restore | Script tests pass; no live encrypted backup, off-host copy, decryption, isolated restore, or recovery-time rehearsal was performed | Rehearse and record the complete restore procedure against an isolated staging copy |
| Existing SQLite data migration | Earlier code used `/tmp/lawfirm.db` for the main database and `/tmp/data` for domain databases, ignoring the configured persistent data directory | Before deploying the path fix, stop writes, back up and reconcile/migrate existing databases and uploads; never start on an empty volume as a substitute for existing business data |
| Dual-site writes/failover | SQLite/Firestore paths do not replicate all databases, attachments, deletes, or recovery state; no fencing or conflict protocol is implemented | Approve a complete synchronization and failover design, then implement and rehearse it before operating two writable sites |
| Firestore incident | A prior local log recorded 311 successful write acknowledgements. The active Google Cloud identity cannot access the Firebase project configured by the application | A project owner must review Firestore Data Access audit logs and reconcile affected records. No rollback or deletion was attempted |
| Route/data assurance | Focused regression coverage exists; no exhaustive role-by-role review against representative production data was performed | Complete the authorization, privacy, and business-workflow acceptance suite in staging |

## Verdict

**Production deployment is blocked.** Passing local checks establish only the
tested local behavior. They do not establish production security, availability,
data recovery, cloud reconciliation, or successful deployment. See
[SQLite deployment](SQLITE-DEPLOYMENT.md) and the
[production gap report](PRODUCTION-GAP-REPORT.md) for operational constraints.
