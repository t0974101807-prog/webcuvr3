# EMQX Community broker

This standalone deployment is separate from the application Compose files. It
does not include credentials, private keys, or certificates. It fails closed
until a valid broker certificate and key are supplied.

## Internal-network deployment

The broker is intended to run on an always-on server on the same private LAN as
the application backend and devices. It does not require a public VPS, public
DNS name, or public inbound ports.

1. Assign the broker host a stable private LAN IPv4 address. Create a local DNS
   name if available, or use the IP address as the broker endpoint.
2. Set `EMQX_LAN_BIND_ADDRESS` in the deployment environment to that exact LAN
   address. Compose publishes MQTT only on that interface; it does not bind the
   MQTT port on every public interface.
3. Create a TLS certificate whose SAN matches the endpoint clients will use
   (private DNS name or IP address). A private organizational CA is suitable;
   install its CA certificate in both the application runtime and device
   firmware. TLS verification must remain enabled.
4. Put the certificate chain at `certs/fullchain.pem` and its private key at
   `certs/privkey.pem`. The `certs/` directory is ignored by Git.
5. Allow inbound TCP ports `8883` (MQTT over TLS) and `18083` (Dashboard) from
   the trusted private LAN only. Do not forward either port from the internet
   or expose port `1883`. The Dashboard binds to the broker's LAN IP, not to
   loopback or a public interface.
6. Start the broker from this directory:

   ```sh
   docker compose config --quiet
   docker compose up -d
   docker compose ps
   ```

7. From a computer on the private LAN, open
   `http://<broker-lan-host-or-ip>:18083` and sign in with the documented
   first-run credentials (`admin` / `public`). EMQX requires changing the
   password on first login; do so immediately. Keep port `18083` restricted
   to trusted administrator devices on the LAN.

## Provision MQTT users

Create MQTT users under **Access Control → Authentication** in the Dashboard.
Use the built-in database and bcrypt password hashing.

- Create one backend user named `legalos-backend`. Set `MQTT_USERNAME` and
  `MQTT_PASSWORD` for the application from a secret store or protected
  environment file; never add them to source control.
- Create one user for each device, with its username exactly equal to that
  device's `deviceId`. Give every device a unique, random password. Device IDs
  must match `^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$`.
- The ACL grants the backend publish access only to device commands and the
  two documented event topics, and subscribe access only to device ACKs.
  Device users can publish only their own ACK topic and subscribe only to their
  own command topic. Unmatched operations are denied.
- If `MQTT_TOPIC_PREFIX` is changed from `legalos/v1`, update `acl.conf` to
  match before restarting the broker.

Set the application environment to `MQTT_URL=mqtts://<broker-lan-host-or-ip>:8883`,
`MQTT_USERNAME=legalos-backend`, and the provisioned backend password. Keep
TLS verification enabled and add the private CA through `MQTT_CA_CERT_PATH` if
it is not already trusted by the application runtime. Provision the same CA
trust and per-device credentials in the device firmware.

Verify the broker certificate from a client on the private LAN before connecting
devices:

```sh
openssl s_client -connect <broker-lan-host-or-ip>:8883 \
  -servername <broker-lan-dns-name> -verify_return_error \
  -CAfile <private-ca-certificate.pem>
```

Then verify backend authentication, per-device ACLs, the device ACK flow, and
physical relay state against the actual firmware. A successful TLS connection
or broker publish alone does not prove a device executed a command.

## MCP and devices

MCP is not the device transport. The application's authenticated MCP tool registry runs in the backend and
invokes IoT operations there; the backend then uses MQTT to communicate with
the devices. Devices do not need an MCP client or public internet access. This
LAN-only restriction applies to IoT and the EMQX broker; it does not require
changing how other Legal OS services are hosted. Restrict MQTT firewall access
to the backend and device LANs.

## References

- [EMQX Docker installation](https://docs.emqx.com/en/emqx/latest/get-started/deploy/install-docker-ce.html)
- [EMQX built-in database authentication](https://docs.emqx.com/en/emqx/latest/access-control/authn/mnesia.html)
- [EMQX file-based authorization](https://docs.emqx.com/en/emqx/latest/access-control/authz/file.html)
- [EMQX Dashboard security](https://docs.emqx.com/en/emqx/latest/dashboard/security.html)
- [Legal OS MQTT device contract](../../docs/IOT_MQTT_CONTRACT.md)
