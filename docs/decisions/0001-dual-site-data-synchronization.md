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
writes. Last-write-wins is the requested conflict policy, and replacement of
an earlier edit is an explicitly accepted risk.

This records the target, not approval to deploy it. The exact ordering and
recovery rules below remain partially unspecified and must be resolved before
implementation can safely claim to satisfy the target.

## Selected synchronization policies

- The VPS hub assigns a monotonically increasing sequence when it accepts each
  change. Each site preserves its own local event order while disconnected.
- Cross-site conflicts are resolved by hub acceptance order, not client wall
  clocks. A queued offline edit received later may replace an edit the hub
  already accepted, even if that offline edit was made earlier in real time.
- A site may continue accepting local writes while it cannot reach the hub;
  changes remain queued until the hub is reachable and acknowledged.
- Hub failover is manual and fenced. No site may self-promote or issue hub
  sequences until the previous hub is confirmed isolated from both sites.

## Decisions required before implementation

1. Define and backfill stable unique identities for every replicated row.
   Existing tables such as `employees`, `clients`, and `cases` do not declare
   primary-key constraints. The opt-in `MULTISITE_SYNC_IDENTITY_MIGRATION`
   validates the current Firestore-synced table identities and adds unique
   indexes only when existing rows are unambiguous; it aborts without changing
   rows on missing or duplicate identities. Tables outside that list still need
   an identity inventory before multi-site replication.
2. Define delete/tombstone retention and how a deleted row is prevented from
   being resurrected by a stale replica.
3. Define atomicity and conflict policy for uploaded files and their database
   records.
4. Define bootstrap reconciliation, schema migration compatibility, idempotent
   replay, and recovery after interrupted transfers.
5. Define the manual fencing procedure, objective evidence of isolation,
   rejoin/reconciliation steps, and who is authorized to promote a site.
6. Approve encryption, peer authentication, key custody, audit retention, and
   measurable RPO/RTO for legal data.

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

Until these gates pass, use a single active production data set and an isolated
recovery target. Production remains **NOT APPROVED** for dual-site operation.
