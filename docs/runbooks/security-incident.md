# Security Incident Response

Treat provider/WAF alerts as unverified until confirmed in the actual hosting
environment. Preserve relevant application and ingress logs using the
organization's access-controlled incident process. Restrict traffic only through
an authorized provider control plane.

Rotate compromised credentials through the approved secret manager; never put
secret values in shell commands, tickets, or this runbook. Coordinate any
`SESSION_SECRET` change with the cluster owner because it invalidates existing
sessions. Do not modify production SQLite records directly during containment;
use the approved application incident procedure and preserve audit evidence.
