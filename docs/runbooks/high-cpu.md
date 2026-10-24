# High CPU Saturation (P2)

The current HPA is intentionally capped at one API pod because the application
uses SQLite. An authorized operator may inspect pod metrics and application
logs, but must not scale the API horizontally. Coordinate capacity changes with
the system owner; no safe multi-writer SQLite configuration is provided.
