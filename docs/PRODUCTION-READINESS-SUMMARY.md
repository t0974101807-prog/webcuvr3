# Production readiness summary

> **NOT PRODUCTION READY.** This page replaces earlier claims of verified
> Kubernetes HA, PostgreSQL, multi-region storage, and disaster-recovery
> objectives that are not supported by the current runtime or deployment
> evidence. Use the [production acceptance report](PRODUCTION-ACCEPTANCE-REPORT.md)
> as the evidence matrix.

## What is verified

- Local TypeScript check, 72 TypeScript tests, and frontend/server builds pass.
- Clean dependency installation and complete npm audit report zero known
  vulnerabilities at the time of the local check.
- The supported VPS profile is a single backend using durable local SQLite and
  upload volumes, behind Caddy. Deployment and backup scripts have focused
  automated checks.
- SQLite path resolution now honors the configured persistent volume, and a
  failed database open no longer deletes or recreates the existing file.
- A separate opt-in migration validates identities in the current Firestore
  sync table set and creates unique indexes only when existing rows are
  unambiguous; it does not enable replication.
- Firestore synchronization operations are opt-in and disabled by default.

## What is not verified or not implemented

- No authorized staging or production deployment, public TLS check, or
  representative-data end-to-end run has been completed.
- No current container image was built or published for the pending changes.
- The Kubernetes API manifest specifies three replicas without shared durable
  SQLite/upload storage. It is not a supported deployment topology for this
  SQLite application. PostgreSQL manifests do not connect the application to
  PostgreSQL.
- No live backup, off-host copy, restore rehearsal, or measured RPO/RTO exists.
- Existing production database files must be reconciled and migrated from the
  legacy `/tmp` locations before deploying the corrected SQLite path behavior.
- Two-site writable synchronization, attachment replication, conflict
  reconciliation, and safe failover/fencing are not implemented.
- Google Cloud audit logs for the configured Firebase project could not be
  accessed. The previously observed Firestore writes require owner review.

## Governance

Keep production approval **blocked** until all operational, data-recovery, and
security gates in the
[release checklist](../RELEASE_CHECKLIST.md) have evidence from an authorized
staging environment. Repository files and local validation alone are not
production approval.
