# v6.8.5.3 Gate F — bounded recovery active

**Original Gate F result remains 318/324 with six failures. The one authorized recovery grid completed 322/324 with two failures; v6.8.5.3 remains unqualified.** Both new failures are current BUILD_STATE/RESUME heading assertions in historical v6.8.4.2 handoff tests. Original candidate and archive are unchanged. The recovery report and new archive are in [`docs/qualification/v6.8.5.3/gate-f/RECOVERY-REPORT.md`](../../qualification/v6.8.5.3/gate-f/RECOVERY-REPORT.md). Details of the original run remain below as historical evidence.

---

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

**CANDIDATE / BLOCKED / NOT QUALIFIED / NOT RELEASED.** The exact version-bumped candidate was committed and pushed before the one authorized full campaign:

- Commit: `a1d346fd2ed0b07f3470f1eef7f2f00e88e6674a`; Git tree `3b47c06a63fabf1a5c784e754da170fc826a771a`.
- Non-documentation source/test fingerprint: `88eabd3fa9e7edabca4f5674d29e7199f525edcf486d60805e9475cd09def455` (1,286 tracked entries); it was identical before and after the run.
- `package-lock.json` SHA-256: `9bbf4480f4964509ff1272d20e91f0cdb3f62abd2aa6c47ef1a3abd51fba9493`.
- The runner recorded `dirty:false`. The worktree was clean before and after qualification.

`node scripts/run-suites.mjs --release 6.8.5.3 --full --no-cache --report --report-dir /workspace/artifacts/LocAI-v6853-gate-f/qualification-20261024T000000Z/grid` completed on Node 24.19.0/Linux x64 with exit code 1: **324 executed, 318 passed, 6 failed, zero reused/skipped/unknown/not-run** across all 17 permanent suites. All 17 suites had nonempty execution. See [`qualification report`](../../qualification/v6.8.5.3/gate-f/QUALIFICATION-REPORT.md) and the complete [`per-file inventory`](../../qualification/v6.8.5.3/gate-f/COMPLETE-TEST-INVENTORY.tsv).

The six failures are preserved separately in the report: `app-root.tsx` release heading status assertion; two old `taui-stage.tsx` rendered-node assertions; `tai-apple-brain.ts` shared Qwen-memory recall assertion; `owner-plan-authority.ts` missing expected `HANDOFF.md`; and two historical v6.8.4.2 handoff tests hard-coding APP_VERSION 6.8.5.1. No assertions were waived, repaired, or rerun. The previously flagged three Gate E assertions reproduced. The full per-file stdout/stderr, timing, runner receipts, selected release inventory, source identity and preflight logs are preserved in the evidence archive.

### Evidence archive

- Archive: `/workspace/artifacts/LocAI-v6853-gate-f/LocAI-v6.8.5.3-Gate-F-qualification-evidence.tar.gz`
- SHA-256: `50428673dd35e0fc506b93e1e4db2cbff939047af72628dffba2647d0be508cb`
- The archive's root `SHA256SUMS` checksums 363 evidence files. The runner-output checksum list is also retained at `qualification-run/grid/SHA256SUMS`.

**Decision:** qualification criteria are not met. No final grid repetition, additional corrective work, main promotion, tag, or official RELEASE is authorized by this Gate F result. Preserve the owner's narrow smoke classifications and all outstanding native-Mac/provider-live limitations; #71 remains deferred.
