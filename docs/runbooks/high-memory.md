# High Memory Saturation (P2)

The current API Deployment is `legal-os-api` in namespace `legal-os-prod`, with
one replica. An authorized operator may inspect pod metrics and logs using the
cluster's approved read-only diagnostics. Do not assume an AI or worker pod can
be restarted independently. Coordinate restarts with the cluster owner because
the SQLite database is persistent state attached to the API pod.
