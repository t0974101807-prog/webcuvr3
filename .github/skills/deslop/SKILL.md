# Deslop Architecture Review

Use `deslop-please` for architecture and code-depth review.

## Workflow

1. Run `npm run deslop:ts`.
2. Group findings by module cycle, tangle, field leak, shallow module, long file, and timing in tests.
3. Fix root ownership and interface boundaries first.
4. Do not add allow entries just to hide findings.
5. Re-run after each architectural edit.

## Commands

- `npm run deslop:ts`
- `deslop-please --lang ts`
- `deslop-please --ignore <lint>` only for an explicitly justified false positive
- `deslop-please --update-allow .deslop-please.allow` only after human review
