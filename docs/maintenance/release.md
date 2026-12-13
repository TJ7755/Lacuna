# Release maintenance

Merging a version bump and notes into master authorises publication (14 October 2026).

## Routine release

Check published tags. Choose the next numbered patch ignoring nightlies. Run
`bun run release:prepare <version>` on a branch and write learner-facing changes and
limitations in `docs/releases/<version>.md`. Require exact-commit CI, Security, native
upgrade evidence and [review](../../CONTRIBUTING.md). Never move tags or replace releases.
After fixing a failed build, rerun `gh workflow run release.yml --ref v<version>`.

Restrict the release environment to master. Enable auto-merge. Provision `RELEASE_APP_ID`
and `RELEASE_APP_PRIVATE_KEY` with Contents, Pull requests and Actions write access, or
`RELEASE_TOKEN` with Contents and Actions write access. Recheck permissions after changes.

## Inspect and publish

With authenticated `gh`, run `bun run release draft <version>`. Verify Windows/Linux with
`bun run release verify <version>`. Append `--all-platforms` to include macOS.
Publish only verified drafts with `bun run release publish <version> --all-platforms --notes path/to/notes.md`.
Use `--windows-linux-only` instead when publishing just Windows and Linux.
Keep `artifacts/releases/`.
Publish only [attested workflow assets](../../.github/workflows/release.yml).
Verify upstream action pins against peeled commits when updating.

## Native evidence

Run `gh workflow run electron-e2e.yml --ref <branch>` and the [device checklist](../WEBSITE_TEST_CHECKLIST.md).
For persistence, packaging and updater changes retain historical-profile upgrades and real
updater downloads. Check Windows companion relaunch. Keep the Electron AI port free.

On Apple Silicon at the release commit, run `bun run test:e2e:electron-ai`,
`CSC_IDENTITY_AUTO_DISCOVERY=false bun run electron:build:mac` and
`bun run test:e2e:electron-package`. Check ZIP and DMG with `unzip -t` and `hdiutil verify`.
Keep local SHA-256s for packages, blockmaps and update metadata with the evidence.

## Signing and rollout policy

Limited unsigned betas are authorised (6 September 2026). Test clean and historical profiles.
Pupil trials need backups, diagnostics and named support. Wider rollout requires Windows and
macOS signing, macOS notarisation, evidence from those signed builds and two weeks without
unresolved data-loss, startup or installation P0s. Identify manual updates and supported platforms.

## Nightly desktop updates

Retain nightly commits and results. Dispatch `gh workflow run nightly-release.yml --ref master`
if needed. Verify public feed discovery and silent installation after publication on a disposable install.
