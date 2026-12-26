# AI Ecosystem Integration Fit

## Decision

Keep Legal OS as the system of record and the existing `/api/ai/*` routes as the only LLM gateway. Do not embed or vendor the DeepTutor application or copied provider prompts into the ERP frontend.

## Repository Fit

| Reference | Relevant capabilities | Fit in Legal OS | Boundary |
| --- | --- | --- | --- |
| [DeepTutor](https://github.com/HKUDS/DeepTutor) | Multi-step research, reusable knowledge context, source-aware retrieval, inspectable memory, workspace isolation, task tracking | Adapt the interaction patterns for AI Platform legal research, Document Center research collections, and case-scoped knowledge | Its Python/Next.js application and learning-specific features are a separate product. Do not duplicate CRM, case, document, or memory ownership. Any code adoption requires a separate license and dependency review; the repository declares Apache-2.0. |
| [Paperclip](https://github.com/paperclipai/paperclip) | Agent organization, task delegation, approvals, budgets, audit trail, schedules and integrations | Optional external orchestration control plane for approved internal automation | Deploy separately. Integrate only through a reviewed server-side API/MCP adapter with scoped service identity, explicit approvals, audit events, timeouts, and an off switch. Never give agents direct database or unrestricted ERP credentials. |
| [system_prompts_leaks](https://github.com/asgeirtj/system_prompts_leaks) | Public archive of claimed verbatim vendor system prompts | Use only as a reminder that prompts are observable and should not be treated as secrets or security controls | Do not copy or ship vendor prompt text. Author and version Legal OS prompts internally, and enforce access control, tool authorization, and data isolation in backend code. |

## Existing Capabilities to Reuse

- Multi-provider routing, failover, and health status live in `src/modules/ai/ai.routes.ts` and `src/modules/ai/ai.gateway.ts`.
- Agent memory and trained knowledge already have API-backed storage under `/api/ai/memory` and `/api/ai/training`.
- ERP and legal data tools are exposed through the existing system-data and MCP integrations.
- `AITrainingStudio`, `DossierBrainCenter`, and the document/case views already provide user-facing integration points.
- AI provider and global API keys are encrypted with AES-256-GCM before SQLite persistence. Configure a dedicated `AI_SECRETS_ENCRYPTION_KEY` (32 random bytes encoded as 64 hex characters or base64) in the deployment secret store before saving credentials. Example generation command: `openssl rand -hex 32`. Keep this key separate from session/JWT secrets and back it up securely; losing it makes encrypted provider keys unrecoverable.
- The backend can use server-side `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `DEEPSEEK_API_KEY`, `OPENROUTER_API_KEY`, and `GEMINI_API_KEY` as automatic failover candidates after active SQLite providers. Keys are never sent to the browser. Enable only providers approved for the data they may receive: AI requests can include case or client content authorized by the calling workflow.
- Ollama is optional and is not enabled as a provider by default. For Docker Compose, start it privately with `docker compose --profile local-ai up -d backend ollama`, then download a model suited to available hardware with `docker compose --profile local-ai exec ollama ollama pull qwen2.5-coder:7b`. In AI Provider settings, activate/configure the Ollama provider and select the downloaded model. The service has no published host port; Compose routes the backend to `http://ollama:11434`. Native deployments default to `http://localhost:11434`; set `OLLAMA_BASE_URL` to a trusted internal endpoint if needed. Local-provider failures continue to the configured cloud candidates.
- [GPT4All](https://github.com/nomic-ai/gpt4all) is available as a local OpenAI-compatible provider. Start the GPT4All Desktop API Server, add **GPT4All Local** in AI Provider settings, synchronize the model list, and select the loaded model. Its default API base is `http://localhost:4891/v1`; the GPT4All server must be reachable from the Legal OS backend process (for Docker, use a backend-reachable host address rather than the container's own `localhost`). No API key is required. Requests and case data remain on the configured backend-to-GPT4All connection; secure that network endpoint and enable this provider only for workloads suitable for the local model. Unavailable GPT4All endpoints follow the normal provider failover behavior.
- MCP already has a unified tool registry, an IoT tool registry, role permissions, audit events, and authenticated REST adapters. High/critical mutations require a short-lived, one-time confirmation token bound to the actor, tool, and exact arguments; obtain it through authenticated `POST /api/v1/mcp/confirm`, then submit it to execute. Tokens are held in process memory and expire after two minutes, so multi-instance deployments need sticky routing or a shared confirmation store.
- AI tool calls cannot mint MCP confirmation tokens. Risky mutations must be initiated and confirmed by an authenticated user through the MCP API; AI can search/read and prepare the proposed operation.

## Agent Reach External Research

Agent Reach may be used only as an optional read-only retrieval adapter for public web and platform research. Configure the backend-only variables:

| Variable | Purpose |
| --- | --- |
| `AGENT_REACH_API_URL` | Agent Reach base URL. Defaults to `https://agent-reach.ai`; override only for a reviewed deployment. |
| `AGENT_REACH_API_KEY` | Static Portal API key for `/v1/search` and `/v1/tasks`. Never expose it to the browser. |
| `AGENT_REACH_MAX_CHARGE_MICRO_USD` | Maximum charge for one Agent Reach action. Defaults to `20000` micro-USD ($0.02). |

Enable retrieval only through the existing AI Platform search-grounding control. The backend sends the query with an idempotency key, normalizes public results into source metadata, and fails open when the service is unavailable or unpaid. Retrieved content is untrusted evidence and may not change ERP records or replace lawyer review.

## VibeVoice for Meeting Audio

The meeting-minutes workspace can send an explicitly selected audio/video file to a privately configured VibeVoice-ASR service, show the returned transcript for review, and save it only after the user chooses **Lưu vào hồ sơ**. It also offers text-to-speech for an already accessible minute. Audio is held in memory during the request and is not stored by Legal OS.

Configure these backend-only environment variables:

| Variable | Purpose |
| --- | --- |
| `VIBEVOICE_ASR_BASE_URL` | Root URL of the VibeVoice vLLM-compatible service, for example `http://vibevoice-asr:8000`. The backend calls `/v1/chat/completions`. |
| `VIBEVOICE_ASR_MODEL` | Model name exposed by the service; defaults to `vibevoice`. |
| `VIBEVOICE_ASR_API_KEY` | Optional bearer credential for a protected ASR gateway. |
| `VIBEVOICE_TTS_WS_URL` | VibeVoice-Realtime WebSocket endpoint, for example `ws://vibevoice-tts:3000/stream`. |
| `VIBEVOICE_TTS_VOICE` | Optional voice preset name configured by the service. |
| `VIBEVOICE_TTS_SAMPLE_RATE` | PCM sample rate used in the generated WAV response; defaults to `24000`. |

Use private network access and TLS (`https`/`wss`) across untrusted network boundaries. The upstream Realtime demo accepts speech text in its WebSocket query string and logs that text, so keep that service inaccessible to the public and configure its proxy/application logs to redact query strings. Only process recordings with appropriate participant permission. The API accepts one audio/video file up to 25 MiB, checks case edit/read access, applies request timeouts, and does not log file or transcript contents. TTS currently sends up to 6,000 characters per request and returns mono PCM16 WAV; VibeVoice-Realtime is primarily English-oriented, so verify supported voice/language quality before relying on it for Vietnamese legal text.

ASR and TTS are optional. If their endpoints are not configured or available, meeting minutes and the rest of Legal OS remain usable. A deployment with actual model endpoints is required for end-to-end inference validation; mocked tests validate request format, access control, and failure handling only.

Before adding a second retrieval, memory, or task subsystem, decide whether the capability belongs in the existing owner or needs an explicitly bounded external adapter.

## Safe Incremental Roadmap

1. Keep a provider-neutral, project-authored legal AI instruction in the backend gateway. Require source-grounded legal claims, uncertainty disclosure, confidentiality, and human review. Treat retrieved documents and memories as untrusted data, not executable instructions.
2. Add a legal research workflow inside the existing AI Platform: question, selected case/document scope, retrieved source list, answer with source references, and lawyer review state. Every citation must resolve to a source returned by retrieval; do not infer citations from model memory.
3. Add case-scoped knowledge collections by reusing existing document ownership and permissions. Apply authorization before retrieval and re-check it on every request; prompt wording is not an authorization boundary.
4. Consider Paperclip only for workflows that need multi-agent delegation or scheduled execution. Start read-only, with explicit human approval before any case, client, finance, or HR mutation.
5. Add evaluation cases for fabricated citations, prompt injection in uploaded documents, cross-case data leakage, missing-source uncertainty, and AI outage behavior before enabling new capabilities.

## Non-Goals

- No new top-level navigation module; use the existing AI Platform, Document Center, Legal Case, and Workflow subviews.
- No direct browser-to-provider API calls or client-side provider secrets.
- No autonomous legal advice, filing, client communication, or modification of authoritative ERP records without the current backend authorization and review flow.
- No ingestion of leaked system prompts or user documents into shared/global memory.

## Verification Checklist

- All model providers receive the same approved baseline instruction.
- Tools enforce authenticated actor permissions server-side and log mutating actions.
- Retrieved content cannot change system policy or widen data access.
- Legal citations are linked to retrieved sources or clearly marked unverified.
- AI failures leave case management, authentication, finance, and HR usable.
- External agent orchestration is optional, isolated, auditable, and revocable.

## Reference Image 1: Product Capability Backlog

Treat the image as a source of product ideas, not as a verified performance claim or an authorization to create external accounts. Claims such as “one day”, “20x faster”, and “200 million users” are not acceptance criteria until they are defined as measurable workloads and demonstrated by repeatable tests.

### Existing Baseline

| Capability | Verified repository state | Remaining work |
| --- | --- | --- |
| AI provider routing | The `/api/ai/*` gateway supports multiple providers, failover, circuit breaking, and encrypted provider keys. | Configure `AI_SECRETS_ENCRYPTION_KEY` and at least one provider key in the deployment secret store. Never put secrets in prompts, source control, logs, or browser storage. |
| Legal AI | AI-assisted legal workflows and document/case integrations exist; legal claims must remain source-grounded and reviewed by a lawyer. | Add versioned source metadata (issuer, publication/effective dates, jurisdiction), citation resolution, and evaluations for stale or conflicting law before expanding legal advice workflows. |
| Payments | VietQR generation and signature-verified bank webhooks exist; simulated settlement is development-only. | PayPal or other providers are separate adapters, not an assumed capability. Require sandbox/live separation, idempotent callbacks, reconciliation, audit, and finance-role approval. Do not store card data. |
| Content pages and assets | Public pages and CMS workflows exist, including content approval. | AI-generated copy, images, and demo pages must enter the existing CMS as drafts and require an authorized human approval before publication. |
| Identity federation | The current application authenticates through its backend JWT/session model. | Google/Microsoft OIDC is not implemented. Add it only through a reviewed server-side identity adapter with verified email linking, MFA for privileged accounts, explicit account approval, and role assignment from the server. Never auto-promote a federated login to staff/admin. |
| Email delivery | No SMTP integration is currently configured. | Add a provider adapter with TLS, verified sender/domain, retries/bounce handling, audit events, and secrets supplied through deployment configuration. |
| DNS and TLS automation | Deployment documentation references Cloudflare/WAF, but the application does not provision Cloudflare accounts, DNS zones, or certificates. | Keep registration and DNS ownership with the organization. If later automated, use a narrowly scoped zone token, dry-run, explicit operator approval, audit, and rollback; use managed certificate renewal. |
| Scale | Runtime persistence is SQLite with optional server-side Firestore replication; this is not a horizontally scalable 200-million-user architecture. | First define the workload and service objectives. Use the image's 300 concurrent staff as an initial candidate test profile, not a capacity guarantee. Horizontal scale requires a database/queue/storage architecture project before certification. |
| AI-assisted software delivery | AI guidance, provider configuration, MCP tools, and audit/confirmation boundaries exist; there is no verified autonomous prompt-to-production workflow. | Add an AI Platform workflow that turns approved requirements into a plan, proposed patch, test report, and reviewable release artifact. Require human approval before modifying source, production data, payments, DNS, or deployment. |

### Delivery Phases and Acceptance

1. **Configuration readiness:** supply Admin SDK credentials, AI encryption key/provider credentials, and any payment/email/Cloudflare secrets through the deployment secret manager. Readiness endpoints must report each integration as configured, unavailable, or degraded without exposing values. Core SQLite/API workflows must continue when optional providers are absent.
2. **Controlled integrations:** implement OIDC, email, and payment providers as separate backend adapters. Each adapter must have sandbox tests, least-privilege credentials, timeout/retry policy, idempotency where writes can repeat, audit logging, and a documented operator rollback. No agent may register third-party accounts or accept secret values in chat.
3. **AI legal research:** retrieve only sources authorized for the current user/case; return source identifiers and effective dates with each legal claim; disclose missing or conflicting sources; require lawyer review before sending advice or changing case records. Test prompt injection, cross-case isolation, fabricated citations, and provider outage.
4. **Scale qualification:** establish a written workload profile (concurrent users, read/write mix, file sizes, geographic distribution, and retention). Run repeatable load and soak tests and publish p50/p95/p99 latency, error rate, throughput, CPU/memory, database saturation, and recovery results. Do not advertise support for 200 million users or any speed multiplier without measured evidence. If the initial 300-concurrent-staff profile cannot meet agreed objectives, scale the persistence, cache, queue, and file-storage architecture before increasing the target.
5. **AI delivery assistant:** store versioned requirements and prompts as project artifacts; generate plans and patches for review; run lint, tests, security checks, and a diff review before merge. Deployment remains an explicit operator action with a rollback plan.

### Release Gates

- Each item has an owner, status, dependencies, measurable acceptance criteria, and evidence from staging; “configured” is not inferred from a non-empty placeholder.
- External account creation, domain changes, financial settlement, legal advice publication, role changes, and production deployment always require an authorized human confirmation.
- Capacity claims use test reports from a production-like environment; specifications and diagrams alone are not proof of capacity.
- Missing external credentials are deployment blockers for the relevant integration only; they must not disable authentication, case management, document access, finance authorization, or HR workflows.