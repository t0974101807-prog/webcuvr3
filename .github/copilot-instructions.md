# Project AI Workflow

This repository uses these tools for engineering work:

- Before implementation, inspect `LEGAL_OS_CONSTITUTION.md`, `AI_DEVELOPMENT_GUIDE.md`, and `NAVIGATION_BLUEPRINT.md`.
- Use Graphify for scoped codebase questions. Prefer `graphify def`, `callers`, `callees`, `chain`, `outline`, `tests`, or `query` over broad source searches when the graph is available.
- Use RTK command forms for repetitive shell output when appropriate: `rtk git`, `rtk diff`, `rtk test`, `rtk lint`, `rtk log`, `rtk grep`, `rtk rg`, or `rtk read`.
- For substantial changes, follow brainstorming, writing-plans, test-driven-development, code review, and verification skills. Do not write implementation code before the requirements and test surface are clear.
- Run `npm run deslop:ts` before finalizing architectural changes. Treat `deslop-please` findings as design findings, not mechanical lint to suppress.
- Run `npm run lint` and the narrowest relevant tests after each substantive edit. Run `npm run build` for shared UI/API changes.
- Preserve existing UI contracts and local user changes. Do not reset, clean, or revert unrelated work.
- Keep privacy, authorization, account deletion, AI consent, and store compliance grounded in runtime code and tests.

## graphify

For any question about this repo's architecture, structure, components, or how to add/modify/find
code, your first action should be `graphify query "<question>"` when `graphify-out/graph.json`
exists. Use `graphify path "<A>" "<B>"` for relationship questions and `graphify explain "<concept>"`
for focused-concept questions. These return a scoped subgraph, usually much smaller than the full
report or raw grep output.

Triggers: "how do I…", "where is…", "what does … do", "add/modify a <component>",
"explain the architecture", or anything that depends on how files or classes relate.

If `graphify-out/wiki/index.md` exists, use it for broad navigation. Read `graphify-out/GRAPH_REPORT.md`
only for broad architecture review or when query/path/explain do not surface enough context. Only read
source files when (a) modifying/debugging specific code, (b) the graph lacks the needed detail, or
(c) the graph is missing or stale.

Type `/graphify` in Copilot Chat to build or update the graph.
