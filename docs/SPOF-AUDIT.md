# Single point of failure (SPOF) status

> **No production infrastructure has been verified.** This table replaces
> previous “MITIGATED” claims that described a hypothetical GKE/PostgreSQL
> architecture rather than the deployed system.

| Component | Current repository/runtime evidence | Risk and status |
|---|---|---|
| Application instance | VPS Compose runs one SQLite-backed backend | Single-host failure interrupts service. No live host or failover is verified |
| SQLite and uploads | Durable bind mounts are configured by the VPS profile; backup/restore scripts have local tests | Host/storage failure can interrupt or lose service data until a verified off-host restore is available |
| Kubernetes API deployment | Manifest declares three replicas but mounts no shared durable SQLite or upload data | **Unsafe for this application; do not deploy as written** |
| PostgreSQL | A manifest exists, but application settings and data access use SQLite | PostgreSQL is not an application failover or HA mitigation |
| Caddy/TLS/DNS | VPS profile configures Caddy; no production domain or certificate was tested | Issuance, renewal, DNS, firewall, and public health are unverified |
| Firestore | Optional sync paths require explicit flags; sync is incomplete | Not a complete backup, replication, or failover mechanism; prior writes need owner audit |
| Monitoring/alerts | Local Prometheus configuration exists | No live target, alert receiver, or on-call delivery has been verified |
| AI and background work | Application integrations exist | Independent failure isolation, queue durability, and production failover are not established |

This inventory is not a mitigation plan or production approval. See the
[production acceptance report](PRODUCTION-ACCEPTANCE-REPORT.md) and
[SQLite deployment guide](SQLITE-DEPLOYMENT.md) for verified limits and release
gates.
