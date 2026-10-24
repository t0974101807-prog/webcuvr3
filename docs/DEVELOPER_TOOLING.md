# Developer Tooling

This repository includes project-scoped agent skills and optional code-review and host-monitoring tools. They are development/operations tools; they are not part of the Legal OS application runtime.

## Agent Skills

Project skills are stored under `.agents/skills/`. Their source repositories and pinned metadata are recorded in [`skills-lock.json`](../skills-lock.json).

- [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) supplies the engineering workflow skills.
- [alibaba/open-code-review](https://github.com/alibaba/open-code-review) supplies `open-code-review` and `open-code-review-delegate`.
- [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill) supplies the structured security-audit workflow.

Use the skills through a coding agent that supports project skills. The Cloudflare workflow distinguishes focused security guidance from a full audit; request a full audit explicitly before generating audit artifacts. Its sandbox requirements must be met before running target-controlled code. Never put credentials, production data, or audit artifacts in prompts or source control.

## OpenCodeReview CLI

The `open-code-review` skill is installed in the repository, but the `ocr` CLI and an LLM provider are separate prerequisites. Install the CLI only in the developer environment when needed:

```sh
npm install -g @alibaba-group/open-code-review
ocr config provider
ocr config model
```

Then, from the repository root, review the working tree:

```sh
ocr review --audience agent --background "Legal OS: review for regressions in authenticated legal, meeting, and ERP workflows"
```

For delegation mode, `ocr` selects files and rules while the coding agent performs the review; it does not require configuring an OCR LLM provider:

```sh
ocr delegate preview
```

Review only intentional diffs. Workspace review includes staged, unstaged, and untracked files, so inspect the target scope first. Keep API keys in the CLI's local provider configuration or a secret manager, never in this repository.

The CLI sends review context to the configured LLM provider. Confirm that the provider is approved for the source code in scope, and exclude secrets, client information, and production data.

## Beszel Monitoring

Beszel is an optional operations service, separate from the application and its normal Compose startup. Follow [Beszel Monitoring](BESZEL_MONITORING.md) to start the hub or a host agent.

The hub binds to loopback by default. Do not expose it publicly without authenticated TLS protection. A read-only Docker socket mount does not make Docker API access read-only; run the agent only on a trusted host or use a narrowly scoped Docker socket proxy. On macOS, Docker Desktop metrics describe its Linux VM, not the physical Mac; the Beszel guide documents the native-agent option.
