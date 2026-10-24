# Backend Down (P1)

The current Kubernetes API Deployment is `legal-os-api` in namespace
`legal-os-prod` and uses one SQLite-backed pod. An authorized operator can
inspect pod status and logs with read-only `kubectl get pods`, `kubectl describe`,
and `kubectl logs` commands scoped to that Deployment. Do not scale the API or
assume a PostgreSQL connection pool exists.

Production rollout and rollback are not automated or verified. Coordinate
recovery with the cluster owner and verify SQLite persistence before restarting
or replacing the pod. See [SQLite deployment](../SQLITE-DEPLOYMENT.md).
