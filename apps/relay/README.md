# Lacuna relay

Deploy the relay and web client together when service resumes.

Production is available at `https://relay.getlacuna.app`, attached to the existing
`lacuna-relay` Vercel project and its private Blob store. The legacy
`https://lacuna-relay.vercel.app` endpoint remains an alias, without a redirect,
for saved sync pairings, older app versions and stored share write credentials.

Name.com DNS (configured 27 September 2026, TTL 300):

| Host | Type | Answer | Vercel destination |
| --- | --- | --- | --- |
| apex (blank host) | A | `216.150.1.1` | `lacuna` production |
| `www` | CNAME | `1569694c36fe1c59.vercel-dns-017.com` | 308 redirect to `getlacuna.app` |
| `relay` | CNAME | `da5705de4c43a022.vercel-dns-017.com` | `lacuna-relay` production |

Confirm DNS against current Domains settings. Use [workspace settings](../../docs/maintenance/workspaces.md),
private Blob in lhr1 and Node Fluid Compute with the Other preset.

## Environment

Configure lacuna-relay Production and redeploy after changes.

- Append https://preview.getlacuna.app to `RELAY_ALLOWED_ORIGINS`. Test both aliases.
- Set independent `openssl rand -hex 32` values for scheduled `CRON_SECRET` and optional
  operator bypass `RELAY_MINT_SECRET`. Keep secrets and terminal pairing codes private.
- Off Vercel supply `BLOB_READ_WRITE_TOKEN`. For [Gaps](../../docs/gaps-trial-operations.md)
  set `RELAY_INSIGHTS_ENABLED=1`.

## Usage analytics rollout

Before rollout, record the assessment for the UK
[PECR statistical purposes exception](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-the-exceptions/).
Confirm hosting request-log access and retention, the lawful basis for any
personal data processed by the hosting service, and the assessment where the service is likely to be accessed by children
under the [Children's Code](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/).

Generate an independent secret with `openssl rand -hex 32` and set it as
`USAGE_ANALYTICS_ADMIN_SECRET` in the Production environment of `lacuna-relay`.
Deploy the relay and check `/usage/dashboard` using HTTP Basic username
`analytics` and the secret as the password. Check that the existing daily
maintenance schedule is running. Then deploy the learner app. To suspend the
feature, deploy the relay with `USAGE_ANALYTICS_ENABLED=false` and the learner
build with `VITE_USAGE_ANALYTICS_ENABLED=false`.

Deploy relay and learner releases together when the learner minor version changes. Check relay
429 and 422 response rates before increasing analytics capacity.

## Verify

On the production host use a disposable channel. Mint, write with If-Match "0", read back,
overwrite with the returned ETag and delete with the owner token. Keep credentials private.
Check [official publication retention](../../docs/library.md#official-publication-retention).

## Concurrency measurement provenance

On 15 August 2026, 25 production relay trials in `lhr1` found exactly one winning
first write per channel: ten trials with two writers and fifteen with three.
Every subsequent read returned the winner's body. This measured atomic creation;
it is not a documented Blob guarantee or proof of atomicity. Remeasure after
relevant Blob changes or before expanding multi-writer use.
