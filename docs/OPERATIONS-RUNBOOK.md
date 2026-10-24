# LEGAL OS – MASTER OPERATIONS RUNBOOK

> **Applicability:** This is a general target-state runbook. The current deployment
> is a single SQLite-backed API pod; it has no PostgreSQL, Redis, or dedicated
> worker deployment. Do not follow scaling or service-restart steps for components
> that are not installed. See [SQLite deployment](./SQLITE-DEPLOYMENT.md).

## 1. Incident Classification & Severity Levels
| Level | Criteria | Response Time | Action |
|---|---|---|---|
| **P1** | Core API down, DB unreachable, active data loss, security breach | < 15 minutes | Halt all non-essential deployments, notify Incident Commander, initiate immediate mitigation. |
| **P2** | Major feature degraded, elevated p99 latency (> 3s), API pod restarting | < 30 minutes | Review telemetry and coordinate with the cluster owner; SQLite deployment cannot be scaled horizontally. |
| **P3** | Third-party AI provider outage or non-critical background task failure | < 2 hours | Check the specific integration; a dedicated queue worker is not deployed. |
| **P4** | Informational metric alert, minor UI cosmetic issue | Next business day | Log ticket in sprint backlog. |

---

## 2. Directory of Specific Runbooks
- [Backend Outage](runbooks/backend-down.md)
- [Database Outage](runbooks/database-down.md)
- [Redis Outage](runbooks/redis-down.md)
- [Async Worker Outage](runbooks/worker-down.md)
- [AI Provider Down / Degraded](runbooks/ai-down.md)
- [Container OOM (Out of Memory)](runbooks/oom.md)
- [High CPU Saturation](runbooks/high-cpu.md)
- [High Memory Saturation](runbooks/high-memory.md)
- [Queue Backlog Spikes](runbooks/queue-backlog.md)
- [Object Storage Failure](runbooks/storage-failure.md)
- [TLS Certificate Expiration](runbooks/certificate-expiry.md)
- [Security Incident & Breach Containment](runbooks/security-incident.md)
- [Backup Failure](runbooks/backup-failure.md)
- [Database Restore](runbooks/restore.md)
- [Rollback Execution](runbooks/rollback.md)
