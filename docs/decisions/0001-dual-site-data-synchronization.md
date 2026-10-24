# ADR-0001: Dual-site data synchronization

- **Status:** Target accepted in principle; implementation and production use are
  blocked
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
recovery rules below remain unspecified and must be resolved before
implementation can safely claim to satisfy the target.

## Decisions required before implementation

1. Define “last” under concurrent/offline writes. Client wall clocks alone are
   not a reliable total order because clocks can drift or be changed.
2. Define whether a site may continue writes while disconnected from the hub,
   and how accepted offline writes are ordered when connectivity returns.
3. Define delete/tombstone retention and how a deleted row is prevented from
   being resurrected by stale replicas.
4. Define atomicity and conflict policy for uploaded files and their database
   records.
5. Define bootstrap reconciliation, schema migration compatibility, idempotent
   replay, and recovery after interrupted transfers.
6. Define hub outage, site promotion, fencing of the former active site, and
   split-brain recovery.
7. Approve encryption, peer authentication, key custody, audit retention, and
   measurable RPO/RTO for legal data.

## Consequences and release gate

- Keep Firestore import, outbound writes, listeners, and remote reset disabled
  unless separately authorized for a controlled operation.
- Do not operate two writable production sites or deploy multiple independent
  SQLite API replicas.
- Implement and test synchronization for every database and attachment,
  including deletes, replay, clock behavior, initial reconciliation, and
  interrupted transfer recovery.
- Rehearse site promotion, fencing, failback, and restore with representative
  sanitized data before production approval.

Until these gates pass, use a single active production data set and an isolated
recovery target. Production remains **NOT APPROVED** for dual-site operation.
