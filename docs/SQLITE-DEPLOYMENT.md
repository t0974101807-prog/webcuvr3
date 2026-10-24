# SQLite deployment

The application currently uses SQLite as its authoritative database. Run one
backend instance against the persistent data volume; do not scale the backend
or run the worker as a second copy of the server. PostgreSQL and Redis variables
in `.env.example` are legacy and are not connected to the application.

The main database and domain databases now resolve their storage location from
`SQLITE_DATA_DIR`; the main database also honors `SQLITE_DB_PATH`. Database
open failures are fail-closed and do not delete or recreate existing files.

> **Existing deployment migration gate:** older production code ignored
> `SQLITE_DATA_DIR` for the main database and used `/tmp/lawfirm.db`; domain
> databases used `/tmp/data`. Before deploying the corrected path behavior,
> stop writes, take a verified backup, and reconcile/migrate every database and
> uploaded file into the durable volume. There is no automatic migration from
> those legacy paths. Do not approve a deployment that starts against an empty
> `/app/data` volume in place of existing business data.

`MULTISITE_SYNC_IDENTITY_MIGRATION=true` runs a transactional validation/index
migration for the current Firestore-synced tables only. It does not enable
replication. Run it only on a verified backup and staging copy; it aborts on
missing or duplicate identities without rewriting rows.

## Dual-site target: not implemented

The requested target is an on-premises server and a company-controlled VPS,
both able to accept writes, with the VPS acting as a synchronization hub.
Selected policies are VPS hub-assigned sequence order, local queued writes
while disconnected, and manual fenced hub promotion. An offline change received
later can replace a newer edit already accepted by the hub. This target is
documented in
[ADR-0001](./decisions/0001-dual-site-data-synchronization.md); it is not
available in the current application and is not production-approved.

The current Firestore integration is not a substitute: synchronization is
disabled by default, only selected tables and write paths participate, some
deletes are physical, domain databases are separate, and attachment bytes are
stored locally rather than replicated. Do not enable the Firestore sync flags
or run two writable SQLite deployments as a workaround. They can diverge or
lose data, and a shared DNS name alone cannot make them consistent.

Until a complete sync protocol is implemented and rehearsed, deploy only one
active Legal OS data set. Configure the other site as an isolated test or
recovery target; do not send production traffic to it. A two-site rollout must
cover every SQLite database, uploaded file, tombstone, audit record, initial
reconciliation, interrupted transfer, clock drift, and controlled failover.
The release gate must remain NOT APPROVED until those checks and live
domain/TLS, backup/restore, rollback, and representative staging E2E are
verified.

For the GHCR build/publish workflow, protected VPS deployment environments,
required secret names, and the staging acceptance gate, see
[VPS CI/CD](./VPS-CI-CD.md).

## Docker Compose

1. Copy `.env.example` to `.env`.
2. Replace `SESSION_SECRET` with a unique random value of at least 32 characters,
   set a unique `GF_SECURITY_ADMIN_PASSWORD`, and (for a new SQLite database)
   generate a unique `ADMIN_INITIAL_PASSWORD` with `openssl rand -hex 32`. Set `APP_URL` and
   `CORS_ORIGIN` to the public HTTPS origin for this deployment.
3. Create the protected Prometheus bearer-token file referenced by
   `PROMETHEUS_METRICS_TOKEN_FILE` (at least 32 random characters; mode `0600`).
   Before starting Compose, make it readable only by root and group `10001`
   (`root:10001`, mode `0440`) so the non-root backend and Prometheus
   supplemental group can read the bind-mounted secret. Prefer materializing
   it from the deployment secret manager on production hosts; never commit the
   file.
4. Start the stack with `docker compose --env-file .env up -d --build`.

Compose keeps SQLite data and uploads in named volumes. Only the NGINX HTTP
port is published; terminate public TLS at a trusted edge proxy/load balancer.
Prometheus and Grafana are deliberately not published on host ports.
Prometheus reads the authenticated process exporter and requires its own
bearer-token secret mount.

## VPS profile: one active site

`docker-compose.vps.yml` is a separate, single-site VPS profile. It runs the
existing backend behind Caddy, persists application data under
`/srv/legalos/{data,uploads}`, and persists Caddy's certificate state in
named volumes. Prometheus data persists separately and its UI is bound only to
host loopback on port 9090 for access through an SSH tunnel. It does not
implement dual-site synchronization, failover, or automated production
restore. Alert rules are not delivered to an on-call receiver until an
Alertmanager or external alert route is configured.
Do not use `docker compose down --volumes` for this profile: it deletes Caddy's
persisted certificate/account state. Back up the Compose configuration and
retain the domain's DNS/ACME access needed to reissue certificates.

The supported host assumptions are a Linux VPS with Docker Engine and the
Compose plugin, GNU userland, a public DNS name, and inbound TCP ports 80/443
(UDP 443 is optional HTTP/3). Point the domain's A record to the VPS before
deployment; remove or correctly configure any AAAA record. Keep a verified
out-of-band copy of the repository and its deployment configuration. Do not
expose the backend port directly.

On the VPS, from the repository directory:

```sh
bash scripts/legalos-vps.sh init legalos.example.vn
```

Save the one-time administrator password through the organization's approved
secret channel. Before deployment, mount a separate backup filesystem at
`/mnt/legalos-backups` (or edit `LEGALOS_BACKUP_DIR` in `.env.vps` to the
actual mount point). Set `BACKUP_RECIPIENT` to the organization's **age public
recipient**. Keep the matching private identity outside the VPS and repository,
with access restricted to authorized recovery staff. Never put a private age
identity in `.env.vps`.

After DNS and firewall configuration, run:

```sh
sudo bash scripts/legalos-vps.sh deploy
bash scripts/legalos-vps.sh status
```

The deploy script validates the local Compose configuration, builds and starts
the containers, waits for backend health, removes the bootstrap password from
`.env.vps`, recreates the backend, and checks HTTPS through the local Caddy
listener. Caddy can issue a trusted certificate only when public DNS resolves
to this host and the required inbound ports are reachable. A failed final
HTTPS check is a failed deployment even if the backend container is healthy.
Rotate the initial administrator password immediately after first login.

The separate protected GitHub workflow deploys a published GHCR image by its
SHA-256 digest. It requires a GitHub environment with pinned SSH host keys and
credentials, an existing `/opt/legalos` checkout, registry read access, and a
working encrypted backup destination. The workflow creates a pre-deployment
backup, pulls the selected digest, waits for backend health, and checks the
public HTTPS readiness route. It does not run the role-based staging smoke
tests or perform an automatic database rollback; keep production deployment
blocked until those steps have been rehearsed.

### Encrypted backup and isolated restore rehearsal

Install `age` and GNU tar on the VPS. Ensure the configured backup path is a
mounted filesystem separate from `/srv/legalos`; the script deliberately
refuses to write backups to the application volume. A separate partition on
the same VPS is not an off-host disaster-recovery copy; replicate encrypted
archives to independently administered storage and test access to that copy.
Then create a coordinated backup (the backend is stopped briefly so SQLite
files and uploaded files are captured together):

```sh
sudo bash scripts/legalos-vps-backup.sh backup
```

The resulting `.tar.gz.age` file contains SQLite data, uploads, and a manifest.
The script attempts to restart the backend on both success and failure and
reports explicitly if restart or temporary-file cleanup fails. Keep private
decryption identities off the VPS. Age encryption does not prove who created a
backup: record the printed SHA-256 through a separate trusted channel and
verify that value before restoration. A digest stored only beside the archive
does not provide independent authenticity. For a restore rehearsal, copy a
chosen backup and its age identity into approved locations, ensure the backup
filesystem is mounted, then run:

```sh
sudo bash scripts/legalos-vps-backup.sh restore-stage \
  /mnt/legalos-backups/legalos-YYYYMMDDTHHMMSSZ.tar.gz.age \
  /secure/recovery/legalos-age-identity.txt \
  <trusted-lowercase-sha256>
```

Restore only extracts to a new `/srv/legalos/restore-staging.*` directory and
does not replace live data. It then runs SQLite `PRAGMA integrity_check` on
every restored `.db`, `.sqlite`, and `.sqlite3` file and requires the primary
`lawfirm.db`. Review the staged uploads and validate application behavior
against this isolated copy, record the rehearsal, and use a separately reviewed
cutover/rollback procedure. `verify-stage <restore-staging-dir>` can rerun the
SQLite checks after review. This script is not a live restore or rollback
automation. Until restore, rollback, DNS/TLS, and representative staging E2E
are actually rehearsed, keep the release checklist NOT APPROVED for production.

## Kubernetes

The checked-in deployment is a single-replica SQLite configuration with
`Recreate` updates and persistent volume claims. Before applying it, provision
the namespace, storage, and a production image in an organization-controlled
registry. The CI workflow publishes GHCR images for branch pushes, but does not
apply Kubernetes manifests; the VPS deployment workflow does not target
Kubernetes.

Create `legal-os-secrets` out-of-band using the cluster's approved secret
manager, with a unique `SESSION_SECRET` of at least 32 characters. For a new
database, provide a randomly generated `ADMIN_INITIAL_PASSWORD` as well. No Secret
manifest containing placeholder or reusable credentials is checked in. Update
`APP_URL` and `CORS_ORIGIN` in the ConfigMap for the target site, then update
the deployment image reference before applying the manifests.

Do not increase the replica count or attach the SQLite volume to concurrent
writers. Plan database backups and restore using [BACKUP-RESTORE.md](./BACKUP-RESTORE.md).

On first startup with a new database, provide a unique 64-character hexadecimal
`ADMIN_INITIAL_PASSWORD` generated with `openssl rand -hex 32` through the approved secret manager. The application
fails closed instead of creating an admin with a built-in password. Remove this
bootstrap secret from the runtime environment after provisioning. Existing
accounts that may have used a prior built-in password must be reset through the
admin flow; removing the source default does not revoke credentials already in
an existing database. Rotate any credentials that were previously used or
committed separately.

On the first startup after the password-reset migration, existing administrator
accounts are required to change their password. Existing plaintext passwords
are upgraded to bcrypt and also require a change at next login. Temporary
passwords issued by an administrator require a password change: the user can
only inspect their account, change the password, or log out until the change
succeeds.

Startup does not provision external email accounts or credentials. If a prior
application version populated external-account credentials in an existing
database, treat them as compromised: rotate them with the provider and remove
the records through the approved account-management process. Removing seed
values from source does not change existing database rows or erase Git history.
