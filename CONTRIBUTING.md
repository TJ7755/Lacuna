# Contributing

## Required checks

From the root, run `node apps/relay/scripts/security-bun.mjs --install` and put the printed
directory first on `PATH`. Run `bun install --frozen-lockfile`. Stage new files before
`bun run verify -- --base origin/master`. Add `--plan` to inspect selection.

Use `--full` for releases, dependencies, persistence, sync, Electron, relay or AI.
Supply outstanding native evidence separately. For concurrent web checks use
`PLAYWRIGHT_WEB_PORT=4317 bun run verify:browser -- --project=chromium <spec>`.
Keep Electron builds separate. Use clean commits for releases.

## Review and delivery

- Scope each PR to one workflow. Give delegates the checkout, commits, permitted files,
  tests and verified evidence paths. Use `gh stack` for independent layers.
- Preserve coverage. Justify changes above 1,000 handwritten lines. Review cohesion above
  500 lines per file. Keep procedures and provenance in docs, behaviour in tests.
- Use the [template](.github/PULL_REQUEST_TEMPLATE.md). Risk-bearing changes, including data,
  sync, AI authority, Electron security and releases, require independent sol-loop approval.
  Human approval is optional unless repository controls require it.
- Resolve conversations and pass required checks. Block on concrete failures. Rebase only
  for conflicts. Trigger CI only for requested changes, failures, conflicts or required checks.
- Use imperative subjects. Explain compatibility and migration consequences.
  After merge delete merged topic branches and worktrees. During cleanup delete obsolete
  work, even dirty or unmerged, without backups. Preserve protected and default branches,
  active work and open PRs.

See [security policy](SECURITY.md), [live controls](docs/maintenance/governance.md)
and [operations](docs/README.md).
