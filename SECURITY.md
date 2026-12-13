# Security policy

We support current master and the latest published beta. Report vulnerabilities privately
through GitHub Security Advisories or a trusted maintainer channel. If neither is available,
request private reporting in a public issue without disclosing details.

Include affected version, platform, prerequisites, reproduction, impact and data exposure.
Redact credentials and personal data. Allow time for triage and coordinated disclosure.
We acknowledge privately without promising a deadline or bounty.

## Dependencies and releases

Review the root lockfile and run `bun audit`. Before a temporary tooling exception, check
production dependencies and release artefacts. Require maintainer approval for the exact
advisory and locked version, visible audit output, rationale, owner and CI-enforced expiry.
Review scheduled findings before beta releases.

See [TLS rollout](docs/maintenance/tls-trust.md) and [release gates](docs/maintenance/release.md).
