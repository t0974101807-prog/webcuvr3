# Graphify Project Audit

## Scan result

- Tool: Graphify code-only AST extraction
- Date: 2026-12-19
- Scope: whole workspace source and infrastructure code
- Nodes: 8461
- Edges: 17056 after clustering
- Communities: 615
- Exact duplicate edges: 0
- Missing/dangling endpoints: 0
- External reference edges: 0
- Ambiguous graph type: undirected after cluster-only mode
- Inferred edges: 189
- Weakly connected nodes: 53
- Thin communities omitted: 229

## Graph integrity

The graph has no missing or dangling endpoints and no exact duplicate edges. Graphify reports 15 self-loops, 1122 relation-variant endpoint groups, and 53 weakly connected nodes. These require architectural review but are not confirmed defects by themselves.

## Highest-centrality symbols

- `fetchApi`
- `mapRoleToDb`
- `AdminDashboard`
- `RecordsView`
- `ERP`
- `db`
- `getAccountType`
- `HrDashboard`
- `DateInput`
- `auth`

## Integration decisions

- `homielab/giapha-os`: MIT license. Reused the graph-derived hierarchy concept, not family/genealogy terminology. The live company org chart is derived from employee `manager_id` relationships.
- `Graphify-Labs/graphify`: Apache-2.0. Used local code-only AST extraction and graph diagnostics; no semantic API key or external document upload was used.
- `ASCIT31/Dark-Moon`: AGPL-3.0 and offensive pentest-oriented. Not copied or executed against the production target. Only defensive posture concepts such as secret checks, session security, origin policy, Turnstile, R2, Firestore sync and metrics authentication were adapted.

## Recommended follow-up

- Review 53 weakly connected nodes and 229 thin communities for unused modules or missing edges.
- Review 15 self-loops for AST containment false positives.
- Keep offensive security scans explicit, isolated and operator-approved. Never run them against production as an automatic background task.
