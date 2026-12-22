# Contributing

Hi! Welcome to Lacuna. Agent written PRs welcome.

Read [the motion guidelines](docs/spec/motion.md) before adding or changing an animation.

## Local checks

Use the Bun revision pinned in `.bun-version`. Run `bun run setup` to verify it and install dependencies.

- `bun run typecheck` reuses incremental results across runs.
- The pre-commit hook formats staged files and runs `bun run lint:staged`. Use `bun run lint` for the full source and import cycle checks.
- `bun run test:fast` runs logic, server and browser storage tests in parallel. Run `test:logic`, `test:server` or `test:storage` individually with `bun run` to narrow the output.
- `bun run test:changed` runs affected root Vitest tests for local edits. Use `bun run test:changed origin/master` to include branch changes. Vitest follows workspace imports that Bun 1.5 misses.
- `bun run test` runs the full root unit suite under Bun in parallel. Use `bun run test:vitest` to run the same suite under Vitest, and `bun run --cwd apps/relay test` for the separate relay suite.
