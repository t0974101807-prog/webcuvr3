# Migrate local accounts to production Firestore

Use this only when local SQLite is the approved source of the accounts missing from production. The migration copies complete user records, including password hashes; it never prints account data. It does not delete Firestore documents and refuses to overwrite conflicting accounts.

## 1. Confirm the target and source

Confirm that the Cloud Run revision uses project `digital-pillar-88gvj` and Firestore database `ai-studio-e98108dc-2ed1-466e-8d19-bcdd3b5bdb03`. Check any `FIRESTORE_STAGING_PROJECT_ID` or `FIRESTORE_STAGING_DATABASE_ID` overrides before continuing. The migration refuses to target a different project/database or a Firestore emulator.

The command reads the SQLite database selected by `SQLITE_DB_PATH` / `SQLITE_DATA_DIR` (or the application's local default). Verify that it is the intended source database. The source database is opened read-only.

## 2. Dry run

Use an authenticated Google Application Default Credentials identity with permission to read the Firestore users collection:

```sh
USERS_MIGRATION_PROJECT_ID=digital-pillar-88gvj \
USERS_MIGRATION_DATABASE_ID=ai-studio-e98108dc-2ed1-466e-8d19-bcdd3b5bdb03 \
npm run migrate:local-users-to-firestore
```

Review only the counts and target identifiers printed by the tool. A conflict stops the migration without writing any records.

## 3. Back up and apply

Create a private backup directory, then run the exact dry-run command with these additional settings:

```sh
install -d -m 700 secure-backups
USERS_MIGRATION_PROJECT_ID=digital-pillar-88gvj \
USERS_MIGRATION_DATABASE_ID=ai-studio-e98108dc-2ed1-466e-8d19-bcdd3b5bdb03 \
USERS_MIGRATION_ACK=I_VERIFIED_TARGET_AND_BACKUP \
USERS_MIGRATION_BACKUP_PATH=secure-backups/firestore-users-before-migration.json \
npm run migrate:local-users-to-firestore -- --apply
```

The tool creates a new mode-`0600` backup containing the existing Firestore `users` collection before writing. It creates missing records only; identical records are skipped, while conflicting IDs/usernames stop the run. Protect the backup as credential material and securely remove it after the migration is verified.

## 4. Enable Cloud Run import

After the upload succeeds, configure the Cloud Run service's Firestore project/database and service-account access to match the confirmed target. Set these environment variables on the service:

```text
FIRESTORE_STARTUP_SYNC_DIRECTION=firestore_to_sqlite
FIRESTORE_STARTUP_SYNC_TABLES=users
FIRESTORE_REALTIME_SYNC=true
```

Deploy a new revision and check startup logs for a successful users import before testing login. Cloud Run's `/tmp` SQLite is not durable; Firestore must remain the source of user records and be imported after every fresh instance/revision. Do not enable outbound sync or remote reset for this recovery.

When an inbound Firestore update changes a user's role or account type, the application revokes that user's active login sessions. The user must sign in again; this also disconnects sockets tied to the revoked session.
