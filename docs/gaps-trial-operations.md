# Gaps trial

One class of about 30. Use the [notice](gaps-school-notice.md) and [walkthrough](gaps-teacher-walkthrough.md).

## Migration

Verify team tj7755 and [workspace](maintenance/workspaces.md). Stage `lacuna-gaps` with
`bunx vercel deploy --prod --skip-domain`, check with `bunx vercel curl` and promote that exact
deployment. Keep generated URLs protected. Save old project, branch and ready rollback URL.
Move gaps.getlacuna.app and the teach redirect via the project-domain move endpoint with
`gitBranch: null`. Preserve other domains and gates.

Keep `/sw.js` on `no-store` to retire old workers. Test preview and production with fresh and
existing installs, old hashes, root, courses, sharing, missing assets and desktop study.
See the [original fallback record](https://github.com/TJ7755/Lacuna/blob/30d7e808f9b056afcfd61702c6de7d4ee204e759/docs/review-evidence/gaps-trial-activation/README.md).

## Rehearsal

Ask IT about logout wipes. Test synthetic profiles on school devices. Rehearse pupil backup
or sync and teacher recovery with the file and code outside the profile.

Use separate disposable author, pupil and teacher profiles. Disable video and tracing.
Check consent starts off, Send latest progress, Refresh results, same-day replacement
without duplication, unchanged and failed sends, automatic delivery after midnight, closing
and persistent opt-out. Delete the synthetic share and verify a 404.

## Operations

Confirm source and deployment. Inspect only bounded aggregate counts, route status and errors.
Keep pupil identities, reports and credentials out of logs. Confirm first manual and completed-day
delivery privately. Missing reports are inconclusive. Check consent, invitation, version and online use.
Refresh both apps after updates. Test a day without an earlier UTC report. Retry after relay rollout.

Check a genuine scheduled 200, deletion counts and backlog after day one and week one.
Investigate failures without weakening [authorisation](../apps/relay/README.md#environment)
or clearing shared storage. Record teacher observations and aggregate findings.

Record cycle, credit and service spend privately with `vercel usage --scope tj7755 --json`.
Allow for lag and other projects. Require owner approval for paid additions and account-wide pauses.

## Disable the trial

Save and deploy `RELAY_INSIGHTS_ENABLED=0` on lacuna-relay first, then
`VITE_GAPS_REPORTING_ENABLED=false` on lacuna. Alternatively roll back to compatible disabled
builds with `bunx vercel rollback` using verified team and URLs. Keep saved values disabled.
Preserve reports, keys, recovery material, teacher hostname, retirement worker and storage.
