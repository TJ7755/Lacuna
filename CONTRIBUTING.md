# Contributing

Hi! Welcome to Lacuna. Agent written PRs welcome.

## Local checks

Use the Bun revision pinned in `.bun-version`. Run `bun run setup` to verify it and install dependencies.

- `bun run typecheck` reuses incremental results across runs.
- `bun run lint:staged` checks staged files. Use `bun run lint` for the full source and import cycle checks.
- `bun run test:logic` runs scheduling, course and question generator tests in Bun. Use `bun run test` for the full Vitest suite, including browser storage tests.
