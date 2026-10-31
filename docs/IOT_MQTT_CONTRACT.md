# Legal OS IoT MQTT Contract

This contract describes the backend-to-device command channel. It does not claim
that a broker or physical device is available, and it does not define MQTT
telemetry ingestion. Existing device telemetry continues to use the authenticated
HTTP endpoints until a separate telemetry contract is agreed.

## Broker configuration

Configure the backend with environment variables and restart it:

- `MQTT_URL`: broker URL. Production must use `mqtts://`.
- `MQTT_USERNAME` and `MQTT_PASSWORD`: optional, but must be set together.
- `MQTT_CLIENT_ID`: stable backend client ID.
- `MQTT_TOPIC_PREFIX`: topic namespace; defaults to `legalos/v1`.
- `MQTT_COMMAND_TIMEOUT_MS`: final-ACK deadline; defaults to 8 seconds.
- `MQTT_CA_CERT_PATH`: optional mounted broker CA file.
- `MQTT_CLIENT_CERT_PATH` and `MQTT_CLIENT_KEY_PATH`: optional mutual-TLS pair.

Do not put credentials in the URL, source control, MCP arguments, or browser
configuration. TLS certificate verification is enabled. Production refuses a
plain `mqtt://` URL.

The backend uses a clean MQTT session and does not retain commands or events.
Commands and application events publish with QoS 1. The broker may deliver QoS 1
messages more than once, so firmware must deduplicate commands by `commandId`.

## Topics and broker ACLs

With the default prefix:

| Direction | Topic | Purpose |
| --- | --- | --- |
| Backend publishes | `legalos/v1/devices/{deviceId}/commands` | Device commands |
| Backend subscribes | `legalos/v1/devices/+/acks` | Command acknowledgements |
| Backend publishes | `legalos/v1/events/{eventName}` | Application events |

Grant the backend identity publish permission only for its command and event
topics and subscribe permission only for the ACK topic. Each device should be
restricted to subscribing to its own command topic and publishing to its own
ACK topic. Do not grant a device wildcard access to other devices. Gateway
publishing is further restricted to the `system/heartbeat` and `system/alerts`
event names with validated payloads; the generic event route cannot publish
under `devices/`.

The gateway event payloads are intentionally small and contain only allowlisted
fields:

```json
{
  "topic": "system/alerts",
  "payload": {
    "level": "warning",
    "message": "Temperature threshold exceeded",
    "deviceId": "sensor-1"
  }
}
```

`system/heartbeat` accepts `service`, `status`, and optional parseable
`timestamp`. `system/alerts` accepts `level` (`info`, `warning`, or `critical`),
`message` (up to 500 characters), and optional `deviceId`. Do not include
credentials, personal data, or other sensitive content in event messages.

## Device command

The backend publishes JSON shaped as:

```json
{
  "commandId": "a-unique-uuid",
  "deviceId": "relay-1",
  "action": "RELAY_SET",
  "payload": {
    "pin": 4,
    "state": "ON"
  },
  "issuedAt": "2026-01-01T12:00:00.000Z"
}
```

Firmware must validate the target device, action, payload, GPIO configuration,
and command age. The payload contains exactly `pin` and `state`; `pin` is an
integer from 0 through 999, and `state` is exactly `ON` or `OFF`. `RELAY_SET` is
idempotent and must set, not toggle, the requested state. Never perform a
physical action for an expired command or a command addressed to another device.

The current server command API accepts only `RELAY_ON_<pin>` and
`RELAY_OFF_<pin>` for a GPIO configured as a writable relay, and translates
them to the `RELAY_SET` message above. Other actions are rejected before MQTT
publication; the digital-twin UI does not offer reboot or OTA controls.

## Acknowledgements

Publish acknowledgements to
`{prefix}/devices/{deviceId}/acks`, preserving the exact `commandId` and
`deviceId` from the command:

```json
{
  "commandId": "a-unique-uuid",
  "deviceId": "relay-1",
  "status": "completed",
  "completedAt": "2026-01-01T12:00:01.000Z",
  "result": {
    "state": "ON"
  }
}
```

Supported status values are:

- `accepted`: optional progress notification. It is not completion and does not
  resolve the backend command.
- `completed`: final success. For `RELAY_SET`, `result.state` must be exactly
  the resulting `ON` or `OFF` state.
- `failed`: final failure. Include a short, non-sensitive `message` if useful.

The backend matches both command and device IDs and resolves a command only on a
final acknowledgement. It updates the stored relay state only after a matching
`completed` ACK with the expected resulting state. A failed ACK, malformed or
mismatched ACK, or relay-state mismatch never updates the stored state.
Acknowledgements larger than 16 KiB are ignored.

If the final ACK does not arrive before the configured deadline, the API returns
`COMMAND_OUTCOME_UNKNOWN`: the device may have acted, but the backend cannot
prove it. The backend does not automatically retry a physical command. Query
fresh device telemetry or inspect the device before issuing a new command.

## Firmware OTA

Remote firmware update and rollback are intentionally unavailable. A URL in the
firmware catalog is not sufficient to establish that an image is authentic or
that the device booted it. OTA requires a signed manifest, image digest,
allowlisted HTTPS distribution, bootloader verification, rollback semantics,
and a final acknowledgement reporting the running version. Until that protocol
is implemented and tested with the target firmware, the server must not send an
OTA command or change the stored firmware version.
Device reboot is also not part of the current command contract and is not
published by the server.

## Readiness and verification

- `GET /health/ready` reports core database readiness and the independent MQTT
  transport status.
- `GET /api/iot/mqtt/status` reports backend broker transport state.
- `GET /api/v1/mqtt/topics` reports the broker state and supported event names.
- `POST /api/v1/mqtt/publish` requires an administrator or director, validates
  the event payload, and reports broker QoS 1 acceptance only. It does not prove
  that a device consumed the event.

Before enabling a real installation, provide the broker endpoint and CA
material, provisioning method for per-device credentials, device IDs, GPIO
mapping, and firmware implementing this contract. Then verify TLS, broker ACLs,
device connection, command final ACKs, error handling, and resulting physical
state on the actual hardware. Fake-client tests do not replace this acceptance
test.
