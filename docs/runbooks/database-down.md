# SQLite Storage Unavailable (P1)

The current application stores SQLite files under `SQLITE_DATA_DIR`; there is
no PostgreSQL StatefulSet. An authorized cluster operator may inspect the
`legal-os-api` pod and its `legal-os-sqlite` PVC in namespace `legal-os-prod`.
Do not delete SQLite journal/WAL files, copy a live database ad hoc, or run
PostgreSQL recovery steps.

This repository does not currently include verified automated backup/restore
scripts. Do not attempt production restoration until a consistent backup has
been independently verified and the cluster owner has approved the procedure.
See [SQLite deployment](../SQLITE-DEPLOYMENT.md).
