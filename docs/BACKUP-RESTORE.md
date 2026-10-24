# SQLite Backup and Restore Status

## Implemented tooling; not yet production-verified

The VPS profile now includes `scripts/legalos-vps-backup.sh`. It coordinates a
brief backend stop, archives all files below `SQLITE_DATA_DIR` and uploads,
encrypts the archive with an organization-managed `age` recipient, and prints
a SHA-256 digest that operators must record independently. It refuses to write
to an unmounted backup path inside the application state directory.

The `restore-stage` operation checks the independently recorded digest,
decrypts and validates archive members, rejects links and special files, and
extracts to a new isolated staging directory. It runs SQLite
`PRAGMA integrity_check` on each restored `.db`, `.sqlite`, or `.sqlite3` file
and requires `lawfirm.db`. It never replaces live data.

These scripts have focused path, bootstrap, and SQLite-file checks, but have
not run against a live Docker host, a real `age` key, a production backup, or
an actual restore rehearsal. No automated schedule, retention enforcement,
off-host archive replication, application-level restore validation, or
automated rollback is included. A separately mounted disk on the same VPS is
not a disaster-recovery copy; replicate encrypted archives to independently
administered storage.

## Restore safety

Do not restore over a live database. After `restore-stage` succeeds, review the
staging copy, validate required uploads and application behavior in an
isolated environment, and obtain owner approval before using a separately
reviewed cutover procedure. The current single-replica SQLite deployment has
no zero-downtime restore path.

See [SQLite deployment](./SQLITE-DEPLOYMENT.md) for commands, host
requirements, and replica constraints. Production backup scheduling,
off-host retention, restoration, and rollback remain operator-owned and
unverified; the production release gate remains NOT APPROVED.
