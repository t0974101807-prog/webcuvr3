# Dedicated Worker Status

A dedicated asynchronous worker entrypoint and Kubernetes Deployment are not
implemented in the current configuration. Do not use worker restart or scaling
commands from older runbooks. If a UI reports work queued for a worker, capture
the affected operation IDs and escalate; restarting the API will not create a
queue consumer. See [SQLite deployment](../SQLITE-DEPLOYMENT.md).
