# Resume Vercel deployments

## Prepare settings

Keep `VERCEL_DEPLOY_ENABLED=false` and Git deployments disabled. Apply [workspace settings](workspaces.md).
Set the Actions secret `VERCEL_TOKEN` for all four tj7755 projects. Confirm spend limits,
alerts, recipients, protection, domains and environment values before resuming projects.

## Validate master

1. Require #1043 and about a week of clean desktop nightlies. Record versions, commits and
   results. Restart affected tests after material changes.
2. On the exact master commit require full post-merge CI, Security and both jobs of
   `gh workflow run performance.yml --ref master`. Retain web and relay reports and
   compare [baseline workloads](../PERFORMANCE.md).
3. Rerun the schema-floor upgrade with the production DB/export fixture. Keep its report.
   Repeat final checks if master changes.
4. Save each project's last good deployment URL, ID and commit outside the workspace.
   Verify each can be promoted back to its production domain.

## Make one preview deployment

On a hosted runner at that commit select `lacuna` with its existing IDs. Use disposable data,
approved preview settings and protected logs. Keep automatic previews disabled.

```sh
vercel pull --yes --environment=preview
vercel build
vercel deploy --prebuilt
```

Record URL and commit. Test direct and refreshed routes, courses, CSP, headers, relay traffic,
sitemap, robots and canonical URLs. Keep the preview unindexed.

## Enable and deploy

Set `VERCEL_DEPLOY_ENABLED=true`. Dispatch Vercel production from master for `lacuna-relay`
first. Preserve storage and credentials. Verify sync, shares, insights and AI with existing
clients before deploying `lacuna`, `lacuna-gaps` and `lacuna-library`. Keep public access paused
until supported older clients and desktop rollout are verified.

Check commits, promotions, domains, TLS and headers. Test navigation, assets and worker refresh
in fresh and existing sessions on all sites. Exercise class codes and relay operations with
disposable data. Check scheduled maintenance, errors, spend and unexpected builds.
Submit the production sitemap in Search Console and verify retrieval.

On failure disable deployments, promote the saved versions and repeat validation.
