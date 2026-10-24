# v6.8.5.3 Gate F — version, release closeout and independent qualification

## Starting point and scope

- Latest inspected source branch: `claude/sharp-hopper-0ryj1s`.
- Starting source commit: `8d388777a6b4d28736494df71385f494ffa0dfdc`; tree `ce0a4c22007571066374efbabc9d5e34a0ea6145`.
- Source branch head was re-resolved from GitHub before work and still matched that SHA. Remote `main` was `ce0b5b3264392e0ddf9538130f63b6ff3d632959`, an ancestor of the source branch. Work proceeded in a separate worktree and Gate F branch; `main` was not used as the base or modified.
- Earlier gate source, fixtures, recordings, screenshots, failure reports and focused receipts remain in their original commits. No Gate S–E production behavior is changed here.
- Package, lockfile root version fields and `APP_VERSION` are bumped exactly once from 6.8.5.2 to 6.8.5.3. The `Info.plist` values and native broker/helper protocol identifiers are separate native bundle/protocol versions and are not rewritten as part of the four-component application release number.
- Gate P2 already contains the amendment's composer recess and Mini-docking changes; no reapplication or reversal was made.

## Owner evidence classification

| Evidence | Classification |
|---|---|
| Screen image fills frame; local Qwen description; image evidence inspectable | Owner-reported real-Mac PASS, limited to that described run |
| Camera-use visual treatment | OWNER VISUAL PASS |
| Ambient-listening visual distinction and mic-state truth | OWNER VISUAL PASS; not lifecycle acceptance |
| Universal Composer slash navigation and unsent draft behavior | OWNER FUNCTIONAL PASS |
| Destinations popup position | PARTIAL VISUAL PASS; redundant button retirement deferred to #71 |
| Conversational-flow improvement | Encouraging smoke evidence; not native turn-reliability acceptance |

All other original acceptance claims stay at their existing receipt/status. The current owner checklist records remaining checks. #71 is deferred in full.

## Claims and release-manifest scope

The 6.8.5.3 release manifest retains all 17 `PERMANENT_SUITES` as blocking and registers every changed or new executable regression test relative to the qualified 6.8.5.2 main baseline. The list is in `src/utils/bench/suites.ts` and is verified by `releaseManifestProblems` during qualification.

New version-scoped proof IDs emitted by the Gate S–E test files use the `v6853.*` namespaces: `ea` (screen geometry), `eb` (speech-turn integrity), `e` (direct-look authorization/recovery and local routing), `c` (communication profiles), `p`/`p2` (shared composer, Mini placement and void geometry), `d1`/`d2` (Hex Tunnel), `host` (persistent host lifecycle), and `ee` (camera/ambient visuals). These are test proof identifiers, not a new authorization or financial claim registry. Existing consent, session, privacy, local-only routing, unsent navigation, and execution/financial authority remain the governing contracts.

The release manifest's `newRegressions` list is generated from all changed executable `tests/<permanent-suite>/<file>.ts[x]` paths against the inspected `main` baseline; support fixtures are not executable entries. No test is removed or waived. Prior 6.8.5.2 qualification history is background only and contributes no 6.8.5.3 passes.

## Gate F preparation

- Read-only macOS 27 seam inventory: [`docs/architecture/macos27-seams.md`](../../architecture/macos27-seams.md). No native compatibility code changed.
- Changelog, issue status, current BUILD_STATE/RESUME, user-facing Releases entry and owner smoke checklist are updated for candidate status.
- Initial dependency install hit `EAI_AGAIN` at NuGet through the ONNX package's `global-agent` bootstrap. With both NuGet and npm registry permitted by the enforced policy, Node's TLS-verified environment-proxy request returned HTTP 200. The inspected `onnxruntime-node@1.30.0` install script bootstraps `global-agent`. One invocation-scoped `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' npm ci --cache /tmp/locai-v6853-npm-cache` then installed dependencies; the Linux native binding loaded. No persistent proxy change, TLS bypass, dependency or lockfile dependency change was made.
- Preflight passed on the version-bumped source: `npm run check:version` (exit 0), `npm run typecheck -- --force` (exit 0), and `npm run build` (exit 0). The build emitted the repository's existing chunk-size and dynamic-import warnings; no lint PASS is claimed.
- The lockfile dependency graph is unchanged; only its top-level project version and root package version changed. Its SHA-256 is recorded in the external evidence directory. The 6.8.5.3 manifest names all 17 permanent suites and registers 29 executable regression paths; no permanent suite was removed and the three previously reported Gate E assertions remain selected.

## Frozen candidate and full-grid result

**Candidate freeze and qualification pending.** The prepared change set contains the application version authorities, release manifest and user-facing release entry, plus the Gate F/changelog/status/checklist/build-state/resume/macOS seam documentation. The candidate SHA, Git tree, source/test fingerprint, lockfile hash and complete changed-file inventory will be recorded after commit and push, before starting the grid.

The three Gate E sweep assertions (`tai-apple-brain.ts` / `v685.m3.qwen_control_unchanged`, and `taui-stage.tsx` / `v6831.g.readiness`, `v6831.g.consent_and_voice`) remain selected and blocking. No test rewrite or exclusion is authorized. The one authorized uncached grid will start only after the candidate is pushed, source identity is frozen, the worktree is clean, and the execution environment is checked. Upon completion, this section and the qualification archive will record actual file counts, suite results, stdout/stderr, exit codes and checksums. Do not claim qualification before a complete all-pass report.
