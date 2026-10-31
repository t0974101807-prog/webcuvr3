# ADR-0001: Dual-site data synchronization

- **Status:** Target and conflict/failover policies selected; implementation
  and production use are blocked
- **Date:** 2026-10-24

## Context

The application uses multiple local SQLite databases and local upload storage.
The existing optional Firestore integration does not replicate every database,
attachment, delete, or recovery state. It is not a multi-site synchronization
protocol.

Running two independent writable SQLite instances without a complete protocol
can silently diverge and lose updates. The Kubernetes API manifest also
declares multiple replicas without shared durable application data and is not a
supported SQLite deployment.

## Accepted target

The requested target is an on-premises site and a company-controlled VPS, with
the VPS acting as a synchronization hub. Both sites are intended to accept
writes. Last-write-wins is the requested conflict policy: the later hub
sequence replaces the entire earlier row snapshot, and replacement of
concurrent field edits is an explicitly accepted risk.

This records the target and selected data-conflict policies, not approval to
deploy it. The protocol, security controls, recovery procedures, and
operational evidence below are not yet implemented or verified.

## Selected synchronization policies

- The VPS hub assigns a monotonically increasing sequence when it accepts each
  change. Each site preserves its own local event order while disconnected.
- Cross-site conflicts are resolved by hub acceptance order, not client wall
  clocks. A queued offline edit received later may replace an edit the hub
  already accepted, even if that offline edit was made earlier in real time.
- An accepted non-delete change is a complete row snapshot. The hub sequence
  determines which snapshot wins; the protocol must not merge fields.
- A site may continue accepting local writes while it cannot reach the hub;
  changes remain queued until the hub is reachable and acknowledged.
- Deletes create sequenced tombstones. A stale update based on a pre-delete
  revision must not recreate the row; restoring a deleted row requires an
  explicit restore operation. Tombstones may be collected only after both
  sites acknowledge the delete sequence and all older queued or in-flight
  batches are resolved. A site that has fallen behind that acknowledgement
  watermark must reconcile from the hub before it can submit changes.
- Tombstone acknowledgements must identify the current site-membership epoch.
  A retired, restored, or reimaged site must reconcile from a current hub
  checkpoint before it can serve synchronized data or submit queued writes.
- Attachment bytes are immutable blobs addressed by their SHA-256 digest.
  Records reference those blobs, with reference changes ordered by hub
  sequence. A blob may be collected only when no current or retained record
  references it and both sites have acknowledged the relevant sequence.
- Hub failover is manual and fenced. No site may self-promote or issue hub
  sequences until the previous hub is confirmed isolated from both sites.

## Implementation and operational gates

1. Define and backfill stable unique identities for every replicated row.
   Existing tables such as `employees`, `clients`, and `cases` do not declare
   primary-key constraints. The opt-in `MULTISITE_SYNC_IDENTITY_MIGRATION`
   validates the current Firestore-synced table identities and the five
   isolated domain case databases, adding unique indexes only when existing
   rows are unambiguous. It aborts without changing rows on missing or duplicate
   identities. Tables outside those lists still need an identity inventory
   before multi-site replication.
2. Implement the selected tombstone and attachment rules, including atomic
   record/blob reference changes, idempotent replay, and safe garbage
   collection.
3. Inventory every database, table, write path, and uploaded-file location;
   implement complete bootstrap reconciliation and schema-version
   compatibility.
4. Define and test batch manifests, acknowledgements, checksums, resumable
   transfer, and recovery from partial or interrupted transfer.
5. Define the manual fencing procedure, objective evidence of isolation,
   rejoin/reconciliation steps, and who is authorized to promote a site.
6. Approve peer authentication, encryption in transit and at rest, key custody,
   audit retention, and measurable RPO/RTO for legal data.
7. Define a maximum offline-queue age. A site that exceeds it must complete a
   full hub reconciliation before its old queue is eligible for submission.
8. Rehearse backup/restore, initial bootstrap, offline queues, deletion,
   attachment conflicts, hub failover, and failback using sanitized data on an
   approved staging environment.

## Consequences and release gate

- Keep Firestore import, outbound writes, listeners, and remote reset disabled
  unless separately authorized for a controlled operation.
- Do not operate two writable production sites or deploy multiple independent
  SQLite API replicas.
- Implement and test synchronization for every database and attachment,
  including stable identities, deletes, replay, initial reconciliation, and
  interrupted transfer recovery.
- Rehearse site promotion, fencing, failback, and restore with representative
  sanitized data before production approval.
- Do not enable multi-site writes merely by enabling the identity migration;
  that migration only validates keys and creates indexes.

Until these gates pass, use a single active production data set and an isolated
recovery target. Production remains **NOT APPROVED** for dual-site operation.
