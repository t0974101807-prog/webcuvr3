# LAN topology monitoring

The admin system-monitoring area can poll up to 32 configured LAN devices over
SNMP v2c. It reads system identity, uptime, interface status, and 64-bit
interface byte counters; it does not issue SNMP SET requests. Device
relationships are configured with `parentId`, so the topology is explicit
rather than inferred from potentially unavailable or misleading discovery data.

Monitoring is disabled when no devices are configured. To enable it, set these
variables in the server environment (for example, `.env.local`) and restart the
server:

```dotenv
SNMP_COMMUNITY=<unique-read-only-community>
SNMP_DEVICES_JSON=[{"id":"core-switch","name":"Core switch","host":"192.168.1.2"},{"id":"access-switch","name":"Access switch","host":"192.168.1.3","parentId":"core-switch"}]
SNMP_POLL_INTERVAL_MS=15000
SNMP_REQUEST_TIMEOUT_MS=2500
```

Device IDs must be unique. Hosts must be RFC 1918 private IPv4 addresses;
loopback is also allowed for local testing, but public and link-local addresses
are rejected. Ports default to UDP 161, and parent relationships must reference
a configured device without forming a cycle. The parser rejects malformed or
unsupported configuration instead of silently ignoring it. The dashboard does
not expose the community string and requires an authorized system-monitoring
role.

SNMP v2c communities are transmitted without encryption. Use a unique
read-only community, restrict UDP 161 to the application host and management
devices with network ACLs, and isolate management traffic on a trusted network.
Do not reuse a default community or grant write access. This feature currently
does not support SNMPv3.

The first counter sample establishes a baseline; interface traffic rates become
available on the next successful poll. A device that answers system queries but
does not provide the standard interface tables is reported as online with an
interface warning. If no real device is configured, the dashboard displays
setup instructions and makes no SNMP requests.

For local development, leave `SNMP_COMMUNITY` and `SNMP_DEVICES_JSON` unset to
check the unconfigured state. To exercise an offline device locally, configure
one loopback host on a UDP port with no SNMP agent. The test command bootstraps its own test-only
credentials and isolated SQLite directory, so it does not require a manually
exported production secret:

```sh
npm test
npm run lint
npm run dev
```
