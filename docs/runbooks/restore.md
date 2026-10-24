# SQLite Restore

Production restoration is not automated or verified. Do not use old PostgreSQL
dump commands, static encryption keys, or scale the API to multiple replicas.

Before any restore, the authorized service owner must use an independently
verified SQLite backup, quiesce the single API through the approved deployment
process, restore and check the data in an isolated environment, and approve the
recovery. This repository does not currently provide executable restore scripts.

See [Backup and Restore Status](../BACKUP-RESTORE.md) and
[SQLite deployment](../SQLITE-DEPLOYMENT.md).
