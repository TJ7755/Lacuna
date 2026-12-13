# Live repository controls

Inspect GitHub before merging and after settings changes.

```sh
for path in branches/master/protection rulesets collaborators environments actions/permissions/workflow
do
  gh api "repos/TJ7755/Lacuna/$path"
done
```

Require current branches, resolved conversations, relevant aggregate checks and protection
against force pushes and deletion, including administrators. Compare required names with
actual workflows. Check CODEOWNERS separately from [review policy](../../CONTRIBUTING.md).

`GH_REPO=TJ7755/Lacuna RUN_ID=<id> node scripts/ci-recover-stale-jobs.mjs` can rerun jobs.
If results still disagree, inspect individual jobs before retrying.
