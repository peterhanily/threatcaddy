# Dependency and code-scanning review — 2 November 2026

Keep the complete audit and publication gates enabled. Settings, repository
changes, published artifacts and running server deployments are separate states.

## 6 December 2026 update

Advisories published from 1 December made the root and server dependency
audits fail (cross-spawn, ws) and the server image scan fail (the same
packages plus Alpine's busybox and OpenSSL), which blocked every pull request
and main push from publishing. Dependabot also reported DOMPurify, and CodeQL
reported the standalone build config again. These are fixed as below, with no
audit exception: `scripts/dependency-audit-exceptions.json` stays empty. Every
newly locked release had passed the seven-day release window. Dependabot's
minimatch alert stays unfixed; see Remaining dependency advisories.

| Package/advisory | Where it was | Change |
| --- | --- | --- |
| cross-spawn [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) (critical), [GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh) and [GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f) (high); all three affect Windows only | Root: ESLint and glob's foreground-child (development), and cross-env, which Excalidraw declares but the client bundle never includes. Server image: cross-env, which argon2's install script runs | 7.0.6 to 7.1.2 in both lockfiles; the declared ranges already allowed it |
| ws [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) (high): automatic pong replies were not bounded | Server image: the team server's WebSocket, through `@hono/node-ws`, reachable before authentication | 8.22.0 to 8.23.1 in the server lockfile |
| DOMPurify [GHSA-hrxw-jjj6-2g2j](https://github.com/advisories/GHSA-hrxw-jjj6-2g2j) (high): a `SAFE_FOR_TEMPLATES` bypass | The client's HTML sanitizer. ThreatCaddy never sets `SAFE_FOR_TEMPLATES`, so its configurations were not affected | `^3.5.0`; only the DOMPurify lockfile entry changed |
| Alpine busybox CVE-2026-140044 (high), OpenSSL CVE-2026-107494 (critical) and CVE-2026-124709 (high) | The server runtime image's Alpine 3.24.4 base | Minimum-version floors in the runtime stage's `apk add`, like zlib's: busybox, busybox-binsh and ssl_client 1.37.0-r32, libcrypto3 and libssl3 3.5.10-r0 (CVE-2026-124709 was fixed in 3.5.9-r2, CVE-2026-107494 in 3.5.10-r0). `scripts/ci-server-image.test.mjs` checks them |

The Alpine floors fix the system packages the image scan reports; none of the
three CVEs reached the server. The busybox CVE concerns
busybox's `httpd` service, which the image never runs. Both OpenSSL CVEs
concern QUIC, which the server does not use; Node also links its own OpenSSL
(3.5.9 in Node 24.22.3), which the floors do not change. Dependabot's Node
24.23.0 base image is a feature release without security fixes, so it stays a
routine update.

## 18 November 2026 picomatch audit exception (removed the same day)

GitHub withdrew GHSA-fc5q-39xc-vjpf at 15:38 UTC on 18 November 2026, after
2.0.3 was released with the exception below. The audits no longer report it, so
CI failed with "no longer reported; remove its exception", as designed, and
the exception was deleted: `scripts/dependency-audit-exceptions.json` is empty.
The reviewed-exception check stays in CI for any future exception. The rest of
this section records the exception as it was reviewed.

GitHub reviewed [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf)
on 17 November: picomatch backtracks exponentially on single-branch repeated
extglobs such as `+(*)` (ReDoS, CWE-1333, CVSS 7.5, high). Every release up to
4.0.7, the latest, is affected, and no patched version exists. npm's only
suggested fix downgrades Vitest to 3.1.4, against the exact 5.0.5 alignment
below. Since then the root and server audits report it and exit 1; the
extension audit is clean.

This advisory is the only exception. `scripts/dependency-audit-exceptions.json`
lists it for the root and server audits with its reason, review date and end
condition. picomatch matches glob patterns that this repository controls, in
lint, build and test tooling: TypeScript ESLint, tinyglobby, fdir, Rollup plugin
utilities, Vite and Vitest. In the server it is a development dependency only.
The runtime image installs production dependencies, removes npm and is scanned
separately by Trivy. The root lockfile also classifies one path as production:
Excalidraw declares Sass as a dependency, and Sass's optional `@parcel/watcher` uses
picomatch only for Sass's `--watch` command. ThreatCaddy has no Sass sources,
and the client bundle contains none of these three packages.

The audit commands are unchanged: complete graphs, `--audit-level=high`, no
omitted dependency types and no tolerance for registry errors.
`scripts/ci-dependency-audit.mjs` reads their JSON output. It accepts a failing
audit only when every high or critical advisory is listed for that project and
still matches its review. The job fails on any other high or critical advisory,
on an audit or registry error, when the advisory's range or severity changes,
and once it is no longer reported. It fails once a fix exists: pnpm reports a
patched version, or npm finds a published picomatch outside the range. It also
fails when the advisory reaches production by another path. For the server,
every reported location must be `dev: true` in `server/package-lock.json`. For
the root, the check walks `pnpm-lock.yaml`, because pnpm's report lists only
the first path it finds, development paths first, and marks no path as
development; only the Excalidraw path above is accepted. pnpm's own
`auditConfig.ignoreGhsas` would hide the advisory before any of this is
checked, and a pnpmfile's `updateConfig` hook can set it. The CI contract test
therefore forbids pnpm audit settings and pnpmfiles. It also forbids npm or pnpm
settings and `NODE_ENV` in the workflow, audit job and audit step environment,
and an `.npmrc` written by the step. An ignored advisory still counts in the
registry's summary, which counts each finding path, so the root high and
critical counts must equal the listed findings. The registry also counts each
audited package version once, so the root report must cover every package that
`pnpm-lock.yaml` locks. A production-only root audit covers 278 of 878 and
fails, although it still lists the Excalidraw path. npm's summary does not show
omitted dependency types, so for the server and extension only the contract
test prevents a narrowed audit. `pnpm audit --ignore` does not audit at all: it
writes the id into `auditConfig.ignoreCves`, which matches CVE ids only. npm 11
has no per-advisory ignore.

The scheduled CI run audits all three lockfiles again every Monday. Maintainers
also recheck the advisory and picomatch releases weekly and update the review
date. CI fails as soon as a fixed picomatch is published or the advisory
records a patched version, and every pull request and main push is blocked
until both lockfiles are updated and the exception is deleted. Either update at
once, recording a dated exception to the seven-day release window as for Hono
4.13.18 below, or leave publication blocked until the release has passed that
window.

## 15 November 2026 Hono update

The server's Hono dependency is pinned to exactly 4.13.18, the maintainer's
[security release](https://github.com/honojs/hono/releases/tag/v4.13.18) for
GHSA-39q9-qp46-w8xg: `bodyLimit()` in 4.12.16–4.13.17 kept every transfer chunk
in memory, and the server applies it before authentication. A 1 MiB body sent
in 1-byte chunks retained about 269 MB of heap on 4.13.16 and about 3 MB on
4.13.18. This is a documented exception to the seven-day release window: the
release is four days old, and neither `npm audit` nor Dependabot reported the
repository-level advisory. Only the `hono` lockfile entry changed.

A fixed `bodyLimit()` still buffers a body without `Content-Length` up to its
limit before the route runs. The server therefore applies the larger sync, file
and backup limits (16, 51 and 101 MiB) only after authentication; anonymous
requests are read no further than the 1 MiB API limit.

## 13 November 2026 remediation update

The server's Hono dependency is pinned to 4.13.16, the maintainer's
[security release](https://github.com/honojs/hono/releases/tag/v4.13.16).
This fixes the newly reported middleware-routing, mount-prefix, form-validation,
CSS interpolation and CSRF advisories. The patch predates the seven-day release
window; no package-age exception or audit suppression is required. The complete
server audit is clear after the update. The root audit currently reports two
moderate and one low finding in the build-time dependencies described below;
the extension audit is clear. These results are point-in-time checks, not a
claim that future advisories cannot affect the lockfiles.

## Compatibility

- Root/server Vitest and root coverage use exactly 5.0.5 to keep tested tooling
  aligned. Lucide 1.75.0 and i18next-http-backend 4.0.10 are the reviewed
  releases since 26 November 2026, both proposed by Dependabot after its
  seven-day cooldown. i18next-http-backend 4.0.10 is a security release
  (GHSA-qh2f-jh77-hfwf: a request URL whose scheme or host differs from the
  `loadPath` template is refused); it has no dependencies and no install
  scripts, and the build pins the version that is bundled
  (`build/dependency-provenance.ts`). Lucide's retired brand icons use
  supported replacements with the same labels and destinations.
- `@hono/node-ws@1.3.1` still declares a node-server 1.x peer despite importing
  no node-server runtime internals. Its narrowly scoped npm peer override uses
  patched direct node-server 2.1.6. Do not force installs or skip peer checks.
  The packaged-server PostgreSQL test covers HTTP login/sync, real WebSocket
  upgrade, authentication, denied/permitted subscriptions, committed broadcasts
  and live account revocation. Remove the override when upstream declares
  support for the patched adapter.
- Pako 3 uses bundled types, namespace exports and `toText`. Bounded share
  decompression remains tested. jose 6 key types derive from its import APIs;
  exported test keys explicitly request extractability.
- The admin cancellation fixture retains its synthetic Request until abort,
  matching a live transport's request lifetime. It asserts request/provider
  cancellation without raising timeouts. See the upstream
  [Undici request finalization issue](https://github.com/nodejs/undici/issues/4068).

## Remaining dependency advisories

After the 6 December 2026 update, the server and extension audits are clean.
The root full audit reports five moderate and one low advisory, all in build
tooling:

| Package/advisory | Reachability and remaining action |
| --- | --- |
| minimatch 10.2.6: [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4); glob 11.1.0: [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) and [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) (all moderate) | Workbox 7.4.1, the latest, requires glob 11, and glob 11 needs minimatch 10, which gets no more fixes. Workbox lists the build's own files with nine patterns and three ignores that the repository controls. Moving Workbox to glob 14 was tried on 6 December and dropped: the CommonJS build that Workbox loads, in glob 14 and in glob 15, bundles its own minimatch 11.0.5. That copy is covered by [GHSA-cf2h-pxjq-68xw](https://github.com/advisories/GHSA-cf2h-pxjq-68xw) (high), GHSA-hqmv-qgp3-jx75 and GHSA-c859-jr93-m5j4, and no audit or Dependabot alert can see it. Await a Workbox release on a fixed glob; check for bundled copies before overriding a package. |
| [terser / GHSA-6jpm-p5cq-9q44](https://github.com/advisories/GHSA-6jpm-p5cq-9q44) (moderate) | Only Workbox uses terser (5.51.2), to minify the service worker. The advisory concerns an input source map's sources copied into the output map, and the build writes no source maps. Take 5.51.4 with the next routine update. |
| [minimatch / GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w) (low) | minimatch 11.0.9, used by TypeScript ESLint with repository-controlled patterns. 11.0.10 fixes it and passes the seven-day window on 7 December; take it with the next routine update. |

These packages are not imported by application/server request handlers. Build
inputs/configuration must remain trusted; CI jobs retain their time limits.
This is a scoped exposure assessment, not a claim the dependencies are patched.
Leave alerts open and recheck weekly. No severity threshold or development-package
coverage is relaxed, and audit and registry errors still fail. No advisory is
ignored; `scripts/dependency-audit-exceptions.json` lists no exception.

## CodeQL triage

The first default scan completed and reported 15 findings. Tag stripping for
text extraction is not the HTML security boundary: `renderMarkdown` and
`sanitizeHtml` in `src/lib/markdown.ts` use DOMPurify before mounting HTML.

| Alert numbers | Assessment/action |
| --- | --- |
| 1–3, Pages smoke checkout/cache | Hardened: check the verified revision before checkout, use the event SHA directly, and repeat the main/event restriction. Artifact identity checks remain mandatory. |
| 5, extension entity decoding | Fixed: decode one layer in a single pass, preserve Unicode code points and replace invalid numeric entities. Regression covers double encoding and non-BMP characters. |
| 10, CTI Markdown code spans | Fixed: choose a delimiter longer than embedded backtick runs. Backslashes do not escape CommonMark code spans. Regression checks rendered literal text and absence of injected links/images. |
| 4, STIX export test | False positive: substring search selects a synthetic output indicator for a relationship assertion; it is not a URL allowlist. |
| 9, admin generated-UI test | False positive: extracts the known generated script for syntax verification by node:vm; does not filter untrusted HTML or execute remote text. |
| 6–7, standalone builder | False positives: checks the known Vite output shape, rejects ambiguous references/unsafe script delimiters, and does not sanitize user HTML. Script raw-text comment states differ from ordinary HTML comments. Standalone tests cover embedding boundaries. |
| 8, 11–13, extension extraction | False positives for executable HTML injection: produces untrusted note/LLM text, never safe HTML. It does not bypass DOMPurify. Regex extraction can be imperfect on malformed HTML; consumers must treat the result as untrusted. |
| 14, evidence XML extraction | False positive for executable HTML injection: extracted document text becomes note content, whose HTML renderer is separately sanitized. No safe-HTML guarantee is made. |
| 15, 17, 20, standalone config | Fixed on 6 December 2026, after #15 and #17 were dismissed as false positives: the config removes the exact hosted chunk-guard tag from the repository's index.html with `split`/`join` instead of a regular expression, and fails the build when the tag is missing or repeated. The standalone output is unchanged apart from its build time. |

Dismiss confirmed false positives individually with this evidence, without
disabling queries or excluding source directories. Reopen if these helpers
become sanitizers or acquire a new HTML sink.

## Release record

Record the tested PR/main revision, immutable artifact IDs and server digest
from the required verification/publishing workflows. Extension downloads move
to 1.1.3 for the decoding fix; downloads do not update browser stores. Publishing
an image does not upgrade running team servers. Follow existing deployment
instructions and preserve persistent data and keys.
