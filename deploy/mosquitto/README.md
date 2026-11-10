# Mosquitto MQTT broker

This standalone deployment runs Eclipse Mosquitto on a private LAN for the
Legal OS IoT MQTT contract. The official image uses Mosquitto, dual licensed
under EPL-2.0 or EDL-1.0 (SPDX: `EPL-2.0 OR BSD-3-Clause`). It replaces EMQX
6.3.1, whose BSL-1.1 terms do not grant production use when EMQX is offered to
third parties as a hosted or embedded service. This profile does not expose a
web dashboard; broker users and ACLs are managed through the password file and
configuration below.

The broker does not include credentials, private keys, or certificates. It
fails closed until the password file and TLS certificate/key are supplied.
Do not run `docker compose down -v` during migration: that could remove
persistent broker data.

## Internal-network deployment

1. Assign the broker host a stable private LAN IPv4 address. Create a local DNS
   name if available, or use the IP address as the broker endpoint.
2. Set `MQTT_LAN_BIND_ADDRESS` in the deployment environment to that exact LAN
   address. Compose publishes MQTT only on that interface.
3. Create a TLS certificate whose SAN matches the endpoint clients will use
   (private DNS name or IP address). A private organizational CA is suitable;
   install its CA certificate in both the application runtime and device
   firmware. TLS verification must remain enabled.
4. Put the certificate chain at `certs/fullchain.pem` and its private key at
   `certs/privkey.pem`. The `certs/` directory is ignored by Git.
5. Create the broker password file before starting Compose. From this directory,
   run the following command and enter a unique password when prompted:

   ```sh
   docker run --rm -it \
     --user 0:0 \
     --entrypoint /usr/bin/mosquitto_passwd \
     -v "$PWD:/mosquitto/config" \
     eclipse-mosquitto:2.1.2-alpine \
     -c /mosquitto/config/password_file legalos-backend
   ```

   Add further accounts by rerunning the command without `-c`; `-c` recreates
   the file and must only be used initially. The file contains password hashes,
   is ignored by Git, and must be kept private. Ensure the file is readable by
   the pinned image's runtime UID/GID without making it world-readable; verify
   the image's UID/GID before setting owner/group and permissions. Reapply the
   permissions after each password-file update.
6. Allow inbound TCP port `8883` (MQTT over TLS) from trusted backend/device
   networks only. Do not expose port `1883` or the loopback-only health-check
   listener.
7. Start the broker:

   ```sh
   docker compose config --quiet
   docker compose up -d
   docker compose ps
   ```

## Provision MQTT users and ACLs

- Create a backend user named `legalos-backend`. Set `MQTT_USERNAME` and
  `MQTT_PASSWORD` for the application from a secret store or protected
  environment file; never add credentials to source control.
- Create one password-file entry per registered device, with its username
  exactly equal to its `deviceId`. Give every device a unique, random password.
  Device IDs must match `^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$`.
- Mosquitto uses explicit per-user ACL entries in `acl.conf`. For each device,
  add a `user <deviceId>` block granting write access only to
  `legalos/v1/devices/<deviceId>/acks` and read access only to
  `legalos/v1/devices/<deviceId>/commands`. Do not use a `%u` ACL pattern:
  patterns apply to all users, including the backend account.
- The backend ACL grants publish access only to device commands and the two
  documented event topics, and subscribe access only to device ACKs. Unmatched
  topic operations are denied.
- If `MQTT_TOPIC_PREFIX` changes from `legalos/v1`, update every entry in
  `acl.conf` before recreating the broker container.
- After changing the ACL or password file, preserve its private permissions
  and apply the updates with `docker compose up -d --force-recreate mosquitto`.
- The loopback health-check listener is reachable only inside the broker
  container and is not published by Compose.

Set the application environment to
`MQTT_URL=mqtts://<broker-lan-host-or-ip>:8883`,
`MQTT_USERNAME=legalos-backend`, and the provisioned backend password. Keep
TLS verification enabled and add the private CA through `MQTT_CA_CERT_PATH` if
it is not already trusted by the application runtime. Provision the same CA
trust and per-device credentials in device firmware.

Verify the broker certificate from a client on the private LAN before
connecting devices:

```sh
openssl s_client -connect <broker-lan-host-or-ip>:8883 \
  -servername <broker-lan-dns-name> -verify_return_error \
  -CAfile <private-ca-certificate.pem>
```

Then verify backend authentication, per-device ACLs, the device ACK flow, and
physical relay state against actual firmware. A successful TLS connection or
broker publish alone does not prove a device executed a command.

## Migration from EMQX

EMQX users, passwords, ACLs, dashboard settings, and persisted broker state do
not migrate automatically. Recreate user passwords and explicit per-device
ACLs before switching the application to this broker. Keep the old EMQX data
volume until migration and device acceptance checks are complete; the new
Compose volume is `mosquitto-data`. Existing devices can keep the same MQTT/TLS
endpoint and topic contract after the new broker is provisioned.

## MCP and devices

MCP is not the device transport. The application's authenticated MCP tool
registry runs in the backend and invokes IoT operations there; the backend then
uses MQTT to communicate with devices. Devices do not need an MCP client or
public internet access. The LAN-only restriction applies to IoT and its broker;
it does not require changing how other Legal OS services are hosted. Restrict
MQTT firewall access to the backend and device LANs.

## References

- [Mosquitto licensing](https://github.com/eclipse-mosquitto/mosquitto/blob/v2.1.2/LICENSE.txt)
- [Mosquitto Docker image](https://hub.docker.com/_/eclipse-mosquitto)
- [Mosquitto authentication and ACL documentation](https://mosquitto.org/documentation/authentication-methods/)
- [Mosquitto configuration reference](https://mosquitto.org/man/mosquitto-conf-5.html)
- [Legal OS MQTT device contract](../../docs/IOT_MQTT_CONTRACT.md)
