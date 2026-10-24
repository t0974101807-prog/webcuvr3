# NGINX edge architecture for Legal OS

## Current application boundary

The current application is one Node.js/Express process. It listens on `PORT`
(default `3000`), serves the React/Vite application, mounts the `/api/*` routes,
and hosts Socket.IO on the same HTTP server. In production the Express process
serves the built frontend; NGINX does not need a second frontend service.

AI routes currently live under `/api/ai` in the Legal OS backend. They are not a
separate AI-server API. Keep this route on the existing backend unless a separate
AI service is deployed with a compatible API contract. NGINX must not make AI a
dependency for serving the frontend, authentication, case work, or other core
routes.

## Headquarters topology

```text
Internet ── Firewall/Router ── NGINX :443 (HQ edge)
                                     │
                                     └── Legal OS Core :3000
                                         ├── Frontend (served by Express)
                                         ├── /api/* (Auth/RBAC/Data Scope)
                                         ├── /socket.io/* (Socket.IO)
                                         ├── /api/ai/* (current AI routes)
                                         └── SQLite / domain databases

Office LANs ── Site-to-site VPN ── HQ Firewall ── approved HQ services
NAS ── private storage mount / storage service ── authorized backend only
Yeastar/PBX ── voice network / approved telephony integration
```

The HQ is the central location for the Legal OS server and, when installed,
central storage, AI hardware, network services, and call-center equipment.
Additional offices join through the VPN/network layer; NGINX is not a VPN,
firewall, NAS, PBX, or database service. The topology has no fixed office-count
limit. Network address plans, VLANs, VPN peers, NAS exports, and PBX signaling
must be assigned to the actual site/network equipment and are intentionally not
invented in application configuration.

Keep only the approved ingress reachable from the WAN. Restrict direct access
to the application port (`3000`) and all database, NAS, AI, monitoring, and
management ports using the host firewall and network ACLs. Office access policy
(VPN-only or approved public HTTPS) is a firewall decision; NGINX does not
establish device identity or grant application permissions.

For a host-level NGINX deployment, set `HOST=127.0.0.1` in the backend
environment so Express and Socket.IO bind only to loopback; the NGINX upstream
already targets `127.0.0.1:3000`. The production `.env.example` uses this
binding. If NGINX and Express run in separate containers, the backend must bind
to the container interface instead (typically `HOST=0.0.0.0`), but port `3000`
must not be published to the host/WAN and the proxy/backend must use a private
container network. Binding to loopback on the host is the strongest prevention
of direct remote access; firewall denial of TCP `3000` remains a required
defense-in-depth check.

For the currently selected policy, remote users must first connect through an
IT-managed VPN. HQ LAN and VPN client address ranges must be allowlisted at both
the firewall and NGINX; public Internet addresses must not be allowlisted.
`nginx.hq.conf.example` denies HTTPS clients by default and includes the
deployment-owned `/etc/nginx/legal-os/trusted-networks.conf`. Install
[`../docker/nginx/trusted-networks.conf.example`](../docker/nginx/trusted-networks.conf.example)
at that path, replace its documentation-only address with the exact HQ LAN,
site-to-site VPN, and remote VPN client CIDRs, and keep the loopback entries
only if local health probes require them. The documentation-only range is not a
real office network and must not be used as such. Do not infer a trusted device
from a browser fingerprint, client-supplied device ID, or a cookie.

Independently of network access, each account may have one active application
session. A second device login is rejected until the first device logs out or an
administrator revokes that account's session with
`POST /api/auth/sessions/:userId/revoke`. Revocation also invalidates the
session-bound bearer token and disconnects the user's active Socket.IO session.
Password changes, administrator password resets, and account deletion revoke
the account's active session. Administrator session revocation is written to
the existing audit log. Existing sessions issued before this policy is enabled
have no server-side device binding and must sign in again after deployment.

The backend must access storage through its existing document/storage code.
Do not publish NAS shares to browsers or expose a NAS path through NGINX. A NAS
mount, backup policy, and restore test are infrastructure deployment tasks;
setting `NAS_STORAGE_DIR` alone does not configure or verify a NAS.

## NGINX configuration

[`../docker/nginx/nginx.hq.conf.example`](../docker/nginx/nginx.hq.conf.example)
is an opt-in host NGINX configuration for the current single-backend
architecture. It:

- Terminates HTTPS and redirects the known application hostname from HTTP.
- Routes the existing frontend, `/api/*`, `/uploads/*`, `/healthz`, and
  `/socket.io/*` paths to the existing Express process on `127.0.0.1:3000`.
- Allows application access only from the explicitly configured HQ/VPN source
  networks; the sample denies all sources until the deployment allowlist is
  installed and configured.
- Preserves the existing URL paths and sends the request's actual edge IP to
  Express instead of trusting a client-supplied `X-Forwarded-For` chain.
- Applies edge request/connection limits and does not cache document uploads.
- Logs request paths without query strings, which can contain sensitive values.

Before enabling it, replace `legalos.vn` and the certificate paths with the
verified production hostname and its provisioned TLS certificate. Keep the
private key outside the repository with restrictive filesystem permissions.
Validate the configuration and certificate with `nginx -t` before reload. The
sample is separate from the existing Compose NGINX configuration and is not
automatically enabled by the application.

After provisioning, verify on the host that the backend listener is bound only
to `127.0.0.1:3000` (`ss -ltnp` or the platform equivalent), that external
connections to TCP `3000` are denied by the host/network firewall, and that
the NGINX HTTPS endpoint serves the application from an HQ/VPN client while an
untrusted network receives no application content. A successful localhost
preview or `nginx -t` alone does not prove VPN routing, public firewall policy,
certificate renewal, or remote access controls.

The existing Compose file has uncommitted changes and is deliberately not
modified by this architecture addition. Do not expose its HTTP-only NGINX
listener directly to the public Internet as a substitute for the TLS edge.

## Legal OS core and scaling boundary

NGINX routes requests; the existing Legal OS controllers, services,
`SystemDataAccess`, authorization middleware, and repositories remain the
authorities for business rules, RBAC, data scope, audit, and persistence. Keep
the legal domains as modules of this shared core rather than creating
domain-specific proxy backends or databases.

The sample upstream intentionally has one backend. The current default
persistence and session-store paths use SQLite, so do not increase backend
replicas or put a live SQLite database on a NAS merely to enable NGINX load
balancing. Horizontal application scaling requires a separately planned shared
database and session store, a Socket.IO shared adapter or equivalent delivery
design, and singleton/idempotent background jobs. Until those prerequisites
are implemented and tested, scale the HQ host vertically and keep one backend
instance.

## Verification boundary

The repository does not provision a production hostname, TLS certificate,
firewall/VPN, NAS, independent AI server, or PBX network. Those cannot be
claimed operational from an application build. On the deployment host, verify
the configuration with `nginx -t`, then test HTTPS, API authentication,
Socket.IO polling and WebSocket upgrade, firewall isolation of port `3000`,
VPN reachability, NAS backup/restore, and core operation with AI unavailable.
