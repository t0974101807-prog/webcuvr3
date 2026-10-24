# Runbook: Release Rollback Execution (P1/P2)

> **Status:** Production deployment/rollback is not automated or verified. The
> current Kubernetes API Deployment is `legal-os-api` in `legal-os-prod`; only
> the cluster owner should roll it back after verifying the prior image and SQLite
> backup.

## Triggers
- Core API error rate > 1%.
- Unrecoverable regression in case management or financial billing.

## Rollback Execution Steps
1. Rollback Kubernetes deployment revision:
   ```bash
   kubectl rollout undo deployment/legal-os-api -n legal-os-prod
   ```
2. Monitor rolling replacement:
   ```bash
   kubectl rollout status deployment/legal-os-api -n legal-os-prod
   ```
3. Verify `/health/live` and `/health/ready` on all pods.
