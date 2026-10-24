# Beszel Monitoring

Beszel runs as an optional monitoring stack. It does not change the Legal OS application compose stack unless its profile is explicitly started.

## Start the Hub

From the repository root:

```sh
docker compose -f docker-compose.yml -f docker-compose.beszel.yml --profile beszel-hub up -d beszel
```

Open `http://127.0.0.1:8090`, create the Beszel administrator account, then add a system. Copy the public key and universal token from the Beszel UI into the local `.env` file as `BESZEL_AGENT_KEY` and `BESZEL_AGENT_TOKEN`.

## Start a Linux Docker Host Agent

After setting the key and token:

```sh
docker compose -f docker-compose.yml -f docker-compose.beszel.yml --profile beszel-agent up -d beszel-agent
```

The agent uses host networking for host network statistics and mounts the Docker socket read-only to collect container metrics. A read-only socket mount does not restrict Docker API capabilities by itself; run this only on a trusted host. For stricter deployments, use a Docker socket proxy that exposes only the container read endpoints Beszel needs.

Do not commit the local `.env` file or Beszel tokens. The hub port binds to loopback by default; expose it remotely only behind an authenticated TLS reverse proxy.

## macOS Host Monitoring

Docker Desktop containers report the Linux VM, not the physical macOS host. To monitor the Mac itself, keep the hub in Docker and install the native Beszel agent with Homebrew:

```sh
brew tap henrygd/beszel
brew install beszel-agent
```

Configure the key, token, and hub URL in `~/.config/beszel/beszel-agent.env` using the Beszel system-creation dialog, then start the agent service as described in the [official agent guide](https://beszel.dev/guide/agent-installation).

Beszel collects CPU, memory, disk, network, sensor, and (when available) container metrics and retains history in its hub data volume. Alerts and additional systems are configured in the Beszel UI.