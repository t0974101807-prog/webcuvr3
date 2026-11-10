# AI agent integrations

Legal OS remains the system of record. Only the authenticated backend may select
case context, and the built-in agent runtime has no database, filesystem, ERP, or
MCP tools. A model response is a draft, not legal advice or an authorized action.

## Framework agents connected to Legal OS

LangGraph, AutoGen, CrewAI, and smolagents are exposed through a small internal
Python runtime. The **Framework Agents** tab is restricted to internal staff;
the backend checks case permissions before retrieving or forwarding case data.
Matching document excerpts are included as untrusted reference data. Agent
responses cannot write case data, and users must have an approved provider for
the case data they submit.

AutoGen is labeled experimental because its upstream repository is archived.
The wrapper does not enable its tool/function calling. smolagents uses
`ToolCallingAgent` with a single no-side-effect response tool; it does not use
`CodeAgent`.

Set a random internal API key and an approved model-provider key in the local
deployment `.env` (never commit these secrets), then start the services:

```sh
docker compose -f docker-compose.yml -f docker-compose.agents.yml \
  --profile framework-agents up -d --build backend agent-runtime
```

The runtime has no published host port and communicates with the backend over
the private Compose network. Do not mount case files or databases into it. The
backend must be restarted after changing its environment. Its health endpoint
is used only to verify the fixed framework/tool capability list; execution
requires the separate internal API key.

## Standalone optional services

n8n and AutoGPT can be started for private evaluation. They are on an isolated
Compose network that is not shared with the Legal OS backend; they are not
connected to Legal OS case data or its authenticated APIs.

```sh
docker compose -f docker-compose.yml -f docker-compose.agents.yml \
  --profile n8n up -d n8n

docker compose -f docker-compose.yml -f docker-compose.agents.yml \
  --profile autogpt up -d autogpt
```

The n8n and AutoGPT web ports bind to host loopback only. Set a persistent,
random `N8N_ENCRYPTION_KEY` in the local `.env` before storing credentials.
Complete AutoGPT's own account and provider setup before use. Do not expose
either service directly to the internet or add them to the backend network
without a separate security review.

## Systems that remain separate

| System | Integration status | Boundary |
| --- | --- | --- |
| Dify | Not part of the Legal OS Compose overlay. Use Dify's official full Docker Compose deployment as a separate stack. | It includes multiple services and its own databases, queue, and storage. Bind its published web/API ports to loopback or a private reverse proxy, use the upstream security configuration, and do not connect its network to Legal OS. No Legal OS Dify API adapter is enabled. |
| Rasa Open Source | Not deployed by this project. Upstream describes OSS as maintenance mode. | Its legacy REST channel has no built-in authentication. Do not connect it to Legal OS data or expose it on a shared network. Treat any private evaluation as experimental and isolate it. |
| DeepSeek Harness | Not deployed or called by Legal OS. Upstream describes it as a developer preview; no stable callable API is established here. | Its documented capabilities include command execution, plugins, filesystem, and network access. Do not give it Legal OS data, credentials, shared volumes, or a reachable API port. Evaluate only in a disposable, isolated environment. |

These boundaries are intentional: a framework or self-hosted application is not
automatically a safe, authenticated Legal OS integration. Add an adapter only
after its API, authentication, data handling, and action model are verified.

## Validation and support

The framework runtime's API/auth tests and LangGraph, AutoGen, and smolagents
adapter tests run without external model credentials. CrewAI's dependency chain
includes native components that may require a compatible Linux build
environment. Docker image builds and Compose runtime checks must be performed on
a host with Docker before enabling these optional services. None of these
experimental integrations has a production guarantee.

For Hermes setup and its approval-gated workflows, see
[Hermes Agent integration](./HERMES-AGENT-INTEGRATION.md).
