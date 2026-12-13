# Course library operations

## Publish a frozen artefact

Require independent sol-loop review of the exact build, import and update checks.
Keep the existing owner's `relayUrl` and `writeToken` in an owner-only JSON file outside
checkouts. Use HTTPS remotely. Disable tracing. Keep tokens and responses private.

```sh
bun scripts/library-publish.ts --artefact "$FROZEN_ARTEFACT" --course-id "$COURSE_ID" \
  --share "$STABLE_SHARE_URL" --credentials "$LACUNA_OWNER_FILE" --dry-run
```

Rehearse with a synthetic link. Review the actual plan and record approved SHA-256 privately.
Replace `--dry-run` with `--approved-sha256 "$APPROVED_SHA256"` and retain output privately.
Serialise per share. On failure stop publishers, repeat the dry run and inspect both slots.
Resolve revision conflicts before retrying.

## Hosting

Deploy the main domain before [library redirects](maintenance/workspaces.md) at library.getlacuna.app.
After catalogue changes run `python3 scripts/extract-topic-samples.py`. Record publication and
revision, inspect rendered samples and preserve URLs or permanently redirect. Build from frozen
original material. Publish specification codes and titles only. Exclude past papers and guidance.

## Official publication retention

The relay operator verifies ownership by private dry run and checks the approved payload hash.
Review individual public IDs in a relay PR and deploy before expiry. Never auto-enrol catalogue
entries or accept public requests. Verify manifests, payloads and hashes after deployment.
Monitor maintenance.

For withdrawal remove the listing and policy entry and issue authorised share DELETE.
For expiry verify retained objects and ownership before reviewed policy repair. Otherwise
recover from approved artefacts and private records. Check subscriber identity before replacing links.
