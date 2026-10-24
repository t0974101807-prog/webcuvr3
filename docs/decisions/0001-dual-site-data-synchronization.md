# ADR-0001: Dual-site Legal OS data synchronization

## Status

Accepted target direction; implementation and production rollout are blocked.

## Date

2026-10-11

## Context

The target is one Legal OS for four offices, reachable through a company-owned
domain, with an on-premises server and a company-controlled VPS. Both sites
must be able to accept writes while keeping local data copies. The VPS may
hold an encrypted synchronization copy. If both sites change the same item,
the requested policy is last-write-wins; the owner accepts that this can
replace an earlier edit.

The current application is not built for this topology:

- `better-sqlite3` is used directly by the application, with one main database
  and additional domain databases.
- Uploads and record files live on local filesystems.
- Existing Firestore synchronization is disabled by default, covers only
  selected paths/tables, physically deletes some remote records, and does not
  replicate uploaded file bytes. It is not a supported two-site sync protocol.
- The code does not establish a consistent, trusted version clock across all
  data stores. Merely enabling the existing Firestore flags would not provide
  complete or safe active-active replication.

## Decision

The target direction is two active application sites with site-local
persistent data and a company-controlled VPS synchronization hub. The
conflict policy is last-write-wins by each writer's UTC timestamp. The owner
accepts that clock skew or clock rollback may cause an earlier physical edit
to win. Every superseded version must be retained in recoverable history.
Equal timestamps are ordered by a stable site identifier. This policy must not
be described as causal or as proof of physical chronology.

The canonical domain must terminate at a controlled, health-aware ingress.
DNS is only routing: it does not synchronize data, prove a site is healthy, or
prevent two divergent sites from serving stale state. Site-to-site transport
must be private and authenticated. All database files, domain databases,
attachments, metadata, and relevant audit history must participate in a
versioned and observable synchronization protocol. Each record needs an
immutable globally unique ID; independent SQLite auto-increment IDs are not
safe identities across sites. A logical change spanning several tables and
files must be committed as one recoverable sync unit, and file content must be
verified by digest before a database reference becomes active. Audit events
must be append-only with collision-resistant IDs, rather than ordinary
last-write-wins rows.

Tombstone acknowledgements must identify a site membership epoch. A retired or
restored site cannot serve or upload its old state until it has reconciled
against a current checkpoint. HTTP process health alone is insufficient for
traffic eligibility; the ingress needs a freshness gate and a controlled
fencing/promotion protocol. The VPS sync hub must not silently become a second
public writer authority during a network partition.

Synchronization payloads must be encrypted in transit and at rest. The design
must specify whether the hub can decrypt records, how application-level
encryption keys are distributed and rotated, and how recovery works if a key
is lost. Key material must not be stored beside the encrypted copy.

The proposed public application name is `app.anhduonglaw.vn`; the domain is
only a recommendation and its registration has not been checked. The root
domain may host the public website, while `portal` or `api` subdomains are
optional and do not require separate machines. DNS, Caddy TLS termination,
health-aware routing, and the private tunnel are target components, not
deployed resources.

```mermaid
flowchart LR
  Offices["Four offices, computers, phones"] --> DNS["Company domain"]
  DNS --> Ingress["Health-aware ingress and HTTPS (target)"]
  Ingress --> OnPremApp["On-prem Legal OS"]
  Ingress --> VpsApp["VPS Legal OS"]
  OnPremApp --> OnPremStore["Local database and attachments"]
  VpsApp --> VpsStore["Local database and attachments"]
  OnPremApp <-->|"Authenticated private sync; LWW"| SyncHub["Company-controlled VPS sync hub"]
  VpsApp <-->|"Authenticated private sync; LWW"| SyncHub
  SyncHub --> HubCopy["Encrypted synchronization copy"]
```

This ADR records the requested target behavior, not an implementation or a
production approval. No two-site deployment may be enabled until the sync
protocol, encryption/key ownership, retention, initial reconciliation,
interruption recovery, failover/fencing, and restore procedures are
implemented and tested with representative sanitized data.

## Alternatives considered

### One shared database with two application sites

This avoids independent database conflict resolution, but does not meet the
requirement to keep independently writable local data stores. It remains a
possible safer alternative if active-active local writes are reconsidered.

### On-premises primary with a read-only VPS standby

This is simpler and fits the existing SQLite deployment, but the VPS cannot
continue accepting writes during an on-premises outage without a controlled
promotion and later reconciliation. It does not meet the selected
simultaneous-write requirement.

### Enable the existing Firestore sync flags

Rejected as a deployment shortcut. Current sync is partial, cloud-mediated,
not a complete file replica, and has no proven cross-site conflict and
recovery guarantees. The existing flags must remain disabled unless a
separate, approved Firestore design is completed.

## Consequences

- The present SQLite deployment remains single-site and single-writer per
  database. Do not point the same hostname at two unsynchronized instances.
- A synchronization service and protocol are new implementation work; neither
  the existing Compose files nor the existing Firestore integration provide
  it.
- Last-write-wins may select an earlier physical edit when site clocks disagree.
  Recoverable version history, clock-drift/rollback monitoring, a deterministic
  tie-breaker, and an operator-visible synchronization status are required
  safeguards.
- A formal data migration is required to replace colliding site-local IDs
  before replication is enabled; schema-specific foreign keys and file
  references must be remapped consistently.
- Backups, restore drills, site failover, domain routing, TLS, and staging E2E
  remain independent production gates. This decision does not change the
  release status from NOT APPROVED.
