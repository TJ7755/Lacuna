# TLS trust maintenance

Keep the [Bun distrust](https://github.com/oven-sh/bun/pull/46159) and
[Brotli](https://github.com/oven-sh/bun/pull/46392) fixes. Update all platform checksums and
use the [verified installer](../../CONTRIBUTING.md) with patched Node for lockfile changes.

## Check protection

Test the [original and cross-signed chains](https://emudhra.we-have-a-problem.com/) and a
working HTTPS control in each runtime. DNS errors and timeouts are inconclusive. Never disable
verification or restore distrusted roots. Check [Certifi](https://github.com/advisories/GHSA-6q48-6c7w-9gw2)
and [Node](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases).
Run `uv sync --frozen` and `uv run --frozen pytest` for Python.

On macOS check stale PEM overrides in `CURL_CA_BUNDLE`, `SSL_CERT_FILE`, `REQUESTS_CA_BUNDLE`
and `GIT_SSL_CAINFO` against patched Homebrew `ca-certificates`. Adding CAs cannot remove roots.

## Roll out

Redeploy affected projects and verify actual outbound TLS. Distribute a patched
[desktop release](release.md). These checks cannot rule out previous interception.
