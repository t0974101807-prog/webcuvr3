# Protected VPS deployment

This workflow deploys a **single active SQLite site**. It does not provide
on-premises/VPS replication or multi-writer failover. Do not point production
traffic at a second writable instance.

## CI and artifact flow

`.github/workflows/ci-cd.yml` runs the test suite, TypeScript validation,
deployment-script checks, production dependency scan, and application build on
pull requests and pushes to `main`/`master`. It builds a container for every
successful run and publishes it to GHCR only for a branch push. The workflow
summary records the image's `sha256` digest; deployments use that digest rather
than a mutable tag.

`.github/workflows/deploy-vps.yml` is manual and accepts only an image digest.
It can run only from `main`, targets a protected GitHub environment, deploys
the selected image, requires an encrypted pre-deployment backup, and verifies
the public HTTPS readiness endpoint. Configure required reviewers and restrict
deployment branches for both GitHub environments, `staging` and `production`.
Deploy to staging first, complete the smoke checks below, and only then request
the separately approved production deployment.

## GitHub environment configuration

Create separate `staging` and `production` GitHub Actions environments. For
each environment, configure these variables:

| Variable | Purpose |
|---|---|
| `VPS_HOST` | Public DNS name or IPv4 address of the environment's VPS |
| `VPS_PORT` | SSH port |
| `VPS_USER` | Dedicated SSH deployment account |
| `VPS_APP_URL` | Public HTTPS origin, for example `https://staging.example.vn` |

Configure these environment secrets:

| Secret | Purpose |
|---|---|
| `VPS_SSH_PRIVATE_KEY` | Dedicated deployment SSH private key |
| `VPS_SSH_KNOWN_HOSTS` | Independently verified host-key line(s); do not use runtime `ssh-keyscan` |
| `GHCR_PULL_TOKEN` | Read-only GitHub Container Registry token for the private image |

Restrict the token to package-read access and the deployment account to the
required deployment operation. Keep environment secrets distinct between
staging and production, rotate them through GitHub's secret manager, and never
put them in repository files or workflow output. Configure a required human
reviewer on the `production` environment.

## VPS preparation

Prepare a Linux host with Docker Engine and the Compose plugin. Install the
repository at `/opt/legalos`, point the environment's public DNS record to that
host, and allow inbound TCP ports 80 and 443. Verify SSH host keys through an
independent trusted channel before adding them to `VPS_SSH_KNOWN_HOSTS`.

Initialize the host configuration as root:

```sh
cd /opt/legalos
sudo bash scripts/legalos-vps.sh init staging.example.vn
```

For production, use its own host and domain. The initialization command creates
`/opt/legalos/.env.vps` with mode `0600` and unique bootstrap/session/encryption
values. Save the one-time admin password securely, rotate it after first login,
and remove the bootstrap password as the deployment script does. Set an
organization-managed `age` public recipient in `BACKUP_RECIPIENT`, mount a
separate backup filesystem at `LEGALOS_BACKUP_DIR`, install `age`, GNU tar,
`sqlite3`, and the Compose plugin, and arrange an independently administered
off-host copy of encrypted backups. Do not commit `.env.vps` or the private
`age` identity.

The SSH deployment account must be able to invoke the root-owned deploy script
non-interactively with `sudo -n`; protect `/opt/legalos`, its scripts, the
Docker socket, and `.env.vps` from modification by untrusted users. Membership
in the Docker group is effectively root access. The workflow pins SSH host
keys and deletes its temporary SSH key files at the end of the runner step.

The deploy script logs into GHCR using the read token supplied on standard
input, stores Docker credentials temporarily under `/run`, pulls the selected
digest, creates an encrypted backup before replacing the backend, and removes
the temporary Docker credentials on exit. A missing/invalid backup recipient,
unmounted backup volume, failed image pull, failed readiness check, or failed
public TLS check stops the deployment.

## Monitoring

The VPS profile runs Prometheus with 15-day persistent storage. The backend
exports process uptime and memory over a bearer-token-protected Prometheus
endpoint; the token is generated into
`/opt/legalos/.prometheus-metrics-token` during VPS initialization. Root-owned
deployment changes it to mode `0440` and group `10001`, so only root and the
backend/Prometheus container group can read it; it is mounted read-only into
both containers. Prometheus is
bound only to `127.0.0.1:9090`; inspect its targets and alert state through an
SSH tunnel:

```sh
ssh -L 9090:127.0.0.1:9090 deploy-user@staging.example.vn
```

The checked-in rules flag a backend scrape outage, failed SQLite readiness,
and sustained high process memory. There is no Alertmanager or email/SMS/paging receiver configured, so
these rules are visible in Prometheus but do not notify an on-call responder.
Configure and test an organization-approved alert receiver before treating
monitoring as operationally complete. Container healthchecks and GitHub's
post-deploy HTTPS readiness probe are additional checks, not a substitute for
external uptime monitoring.

## Staging release verification

Use synthetic records and dedicated accounts for each supported role. Never
use real client data for acceptance tests or send it to an AI provider unless
the organization's data-processing and privacy approvals explicitly allow it.
Before production, record evidence for each item:

- [ ] CI passed and the exact published image digest is recorded.
- [ ] Staging deploy completed through the protected GitHub environment;
      `/health/ready` is healthy over a publicly trusted HTTPS certificate.
- [ ] New user/admin sign-in, role-scoped access, session expiry/revocation,
      and logout work as expected.
- [ ] Create, view, and update synthetic cases; verify cross-client access is
      denied for each relevant role.
- [ ] Create a document-register entry with a summary, assign its number,
      upload the matching Word document, and verify Word/PDF downloads and QR
      verification. Upload a deliberately mismatched summary and confirm the
      QC warning without changing the registered number.
- [ ] Verify edit/cancel authorization and audit history with authorized and
      unauthorized accounts.
- [ ] Exercise finance/payment only against an approved provider sandbox;
      verify signed webhook rejection and success paths without moving funds.
- [ ] Exercise CMS draft/review/publish visibility and client-portal isolation.
- [ ] Confirm optional integrations explicitly report disabled/unconfigured
      state when no sandbox credentials are provisioned; test each enabled
      sandbox separately (AI, Firestore, MQTT, LiveKit, telephony).
- [ ] Run the encrypted backup procedure, independently record its SHA-256,
      restore to an isolated staging directory, and verify every SQLite
      database plus representative documents before any cutover.
- [ ] Confirm persistent SQLite/uploads and Caddy certificate state survive a
      controlled container restart; inspect logs, readiness, disk capacity,
      and configured alert delivery.
- [ ] Record a rollback owner and exercise the reviewed image/database
      recovery procedure without overwriting live records.

The deployment workflow verifies only a public readiness response; it does
not perform these role-based business-flow checks or prove third-party
integrations. Until staging, backup/restore, monitoring, and rollback evidence
is recorded, production remains **NOT APPROVED**.
