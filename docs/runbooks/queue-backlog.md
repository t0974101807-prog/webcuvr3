# Queue Backlog

There is no deployed queue or background-worker service in the current
configuration. Do not scale a `legal-os-worker` deployment or purge records
expecting a queue consumer to recover them. If the application reports queued
work, capture the affected operation IDs and escalate; queue processing is not
implemented as a separate deployment. See [SQLite deployment](../SQLITE-DEPLOYMENT.md).
