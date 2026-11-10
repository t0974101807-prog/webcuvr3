# Hermes Agent integration

Legal OS can optionally run [Hermes Agent](https://github.com/NousResearch/hermes-agent) as an isolated service and expose its chat through the existing internal AI assistant.

## Enable

1. Add a unique shared API key to the deployment `.env`:

   ```bash
   HERMES_API_KEY=$(openssl rand -hex 32)
   ```

2. Configure the provider credentials used by Hermes (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, or `GEMINI_API_KEY`). Set `HERMES_PROVIDER` and `HERMES_MODEL` to a provider/model supported by Hermes.
3. Start the optional service:

   ```bash
   docker compose --profile hermes up -d --build
   ```

The backend talks to Hermes over the private Compose network. The Hermes port is not published to the host or internet. The app forwards the user's authenticated request; provider credentials and the Hermes API key remain server-side.

## Safety and workflows

The API server is configured with `platform_toolsets.api_server: []`. Hermes therefore has no shell, file, browser, cron, or MCP tools in this integration. Legal OS supplies only case data the signed-in user can access, and the backend re-checks access on approval.

The Hermes panel supports case research, document drafts, case-status proposals, and recurring in-app case reports. Status changes and report schedules are stored as pending proposals; a user must explicitly approve them. Status changes are limited to the case's `status` field and fail if that status changed after the proposal was created. Scheduled reports are admin/director-only, run daily, weekly, or monthly, and are visible only to admin/director users. No report is sent by email.

Case summaries and matching document excerpts are sent to the model provider configured for Hermes. Do not enable this integration unless that provider is approved to process the firm's data. Hermes is pinned to an upstream source revision in `docker-compose.yml`; update that revision only after reviewing upstream changes and rechecking the API/toolset behavior.

If Hermes is not configured or its API toolsets are not empty, the app reports the agent as unavailable and refuses to send the request.
