# LocAI v6.8.5.3 Gate F independent qualification report

**Disposition: CANDIDATE / BLOCKED — NOT QUALIFIED, NOT RELEASED.** The authorized campaign completed all selected coverage, but six blocking tests failed. No tests were excluded, waived, reused or repaired.

## Frozen candidate and provenance

- Source branch: `fix/v6.8.5.3-gate-f-qualification`
- Qualified-attempt candidate commit: `a1d346fd2ed0b07f3470f1eef7f2f00e88e6674a`
- Git commit tree: `3b47c06a63fabf1a5c784e754da170fc826a771a`
- Application version: `6.8.5.3`
- Non-documentation source/test fingerprint: `88eabd3fa9e7edabca4f5674d29e7199f525edcf486d60805e9475cd09def455` (1,286 tracked entries)
- Runner source identity hash: `5086771f5b47e6c1213308fea7172aaba96255cfe15fa1d5b272682fb843919a`
- `package-lock.json` SHA-256: `9bbf4480f4964509ff1272d20e91f0cdb3f62abd2aa6c47ef1a3abd51fba9493`
- Runner receipt recorded `dirty:false`; the tracked worktree was clean before and after execution, and the before/after non-documentation fingerprint was identical.
- Environment: Node `v24.19.0`, Linux x64, esbuild `0.28.2`; nested Node process check passed; at start, 23,433 MB disk and 32,553 MB memory were available.

The candidate is a direct child of the inspected accepted Gate E source `8d388777a6b4d28736494df71385f494ffa0dfdc` (source tree `ce0a4c22007571066374efbabc9d5e34a0ea6145`). The Gate F source commit was pushed before qualification. No product, test, manifest or dependency edits occurred during or after the run; later closeout changes are documentation-only.

Gate F candidate commit file inventory (12 paths):

- Version/source: `package.json`, `package-lock.json`, `src/types.ts`, `src/utils/bench/suites.ts`, `src/pages/Releases.tsx`.
- State and Gate F documentation: `BUILD_STATE.md`, `RESUME.md`, `docs/V6_8_5_3_CHANGELOG.md`, `docs/V6_8_5_3_ISSUE_STATUS.md`, `docs/build-contract/v6.8.5.3/GATE-F.md`, `docs/build-contract/v6.8.5.3/OWNER-SMOKE-CHECKLIST.md`, `docs/architecture/macos27-seams.md`.

Post-grid closeout commit contains documentation-only qualification report/inventory/checksums and current status records. It does not modify the qualified-attempt application, tests, manifest, dependencies or lockfile; the source fingerprint remains the same.

## Execution and coverage

Command:

```sh
node scripts/run-suites.mjs --release 6.8.5.3 --full --no-cache --report \
  --report-dir /workspace/artifacts/LocAI-v6853-gate-f/qualification-20261024T000000Z/grid
```

Runner `tqe-1` started `2026-10-24T19:56:36.690Z`, completed `2026-10-24T20:08:28.917Z`, wall time `711,600 ms`, exit code `1`. It selected all 17 permanent blocking suites and executed every selected file uncached:

| Result | Count |
|---|---:|
| Executed | 324 |
| Passed | 318 |
| Failed | 6 |
| Reused / skipped / unknown / not run | 0 / 0 / 0 / 0 |

Every blocking suite had at least one executed test. Per-suite results:

| Blocking suite | Executed | Passed | Failed |
|---|---:|---:|---:|
| hub-execution | 16 | 16 | 0 |
| planner-routing | 8 | 8 | 0 |
| provider-wire | 52 | 52 | 0 |
| model-discovery | 5 | 5 | 0 |
| exact-models | 5 | 5 | 0 |
| pricing | 8 | 8 | 0 |
| ui-honesty | 7 | 7 | 0 |
| surface-parity | 22 | 22 | 0 |
| storage-integrity | 15 | 15 | 0 |
| artifact-contracts | 12 | 12 | 0 |
| recovery-review | 8 | 8 | 0 |
| artifact-runtime | 9 | 9 | 0 |
| work-queue | 9 | 9 | 0 |
| mounted-ui | 80 | 78 | 2 |
| benchmark-canaries | 6 | 6 | 0 |
| live-session | 43 | 42 | 1 |
| bench-integrity | 19 | 16 | 3 |

The complete 324-row per-file classification is in [`COMPLETE-TEST-INVENTORY.tsv`](COMPLETE-TEST-INVENTORY.tsv). Original raw console, machine-readable result records, per-file logs containing stdout/stderr, timing, completion receipt and checksums are preserved in the evidence archive listed below.

## Failure register

| File / failing assertion | Observed failure | Classification and disposition |
|---|---|---|
| `tests/mounted-ui/app-root.tsx` — `release.current_ui_notes_render` (`owner.10.09`) | Current release heading did not expose the owner-acceptance status required by the assertion. The candidate release entry truthfully says qualification pending and development candidate; owner feedback was scoped to specific smokes, not blanket native reliability acceptance. | Release-status presentation/test-contract mismatch; unresolved. Do not change wording to imply broader owner acceptance without authority. |
| `tests/mounted-ui/taui-stage.tsx` — `v6831.g.readiness` | Expected legacy rendered node was absent; assertion failed while reading its `props`. | Historical mounted-UI contract incompatibility; unresolved whether stale selector or behavioral regression. |
| `tests/mounted-ui/taui-stage.tsx` — `v6831.g.consent_and_voice` | Expected legacy rendered node was absent; assertion failed while reading its `props`. | Historical mounted-UI contract incompatibility; unresolved whether stale selector or behavioral regression. Consent/voice behavior has not been waived. |
| `tests/live-session/tai-apple-brain.ts` — `v685.m3.qwen_control_unchanged` | The control did not satisfy “recalls from the one shared memory.” Other Apple-unavailable and selector-order assertions in that file passed. | Deterministic behavior failure / possible production regression. Requires owner-authorized engineering diagnosis; no correction attempted. |
| `tests/bench-integrity/owner-plan-authority.ts` — current release artifacts | Test tried to read `docs/build-contract/v6.8.5.3/HANDOFF.md`, which does not exist; this Gate F package provides `GATE-F.md`. The test stopped with `ENOENT`. | Qualification/document-path contract mismatch. The remaining assertions in this file were not reached; unresolved. |
| `tests/bench-integrity/v6842-engineering-handoff.ts` — `v6842.handoff.baseline_authority_registration_and_candidate_truth` | Historical test expected `APP_VERSION === '6.8.5.1'`; actual version authority is 6.8.5.3. | Stale hard-coded current-version assertion in a historical handoff test; test maintenance is needed, but no rewrite was authorized in this run. |
| `tests/bench-integrity/v6842-r1-engineering-handoff.ts` — `r1.handoff.additive_claims_authorized_hydration_and_owner_truth` | Historical test expected `APP_VERSION === '6.8.5.1'`; actual version authority is 6.8.5.3. | Stale hard-coded current-version assertion in a historical handoff test; test maintenance is needed, but no rewrite was authorized in this run. |

No failure is waived because it may be historical. The three assertions flagged before qualification reproduced: `v685.m3.qwen_control_unchanged`, `v6831.g.readiness`, and `v6831.g.consent_and_voice`.

## Preflight and final qualification decision

On the frozen version-bumped source, these independently recorded preflight checks passed: `npm run check:version` (0), `npm run typecheck -- --force` (0), and `npm run build` (0). The production build emitted existing dynamic-import/chunk-size warnings; no lint PASS is claimed. The Linux ONNX native binding loaded after the bounded, invocation-scoped proxy installation recovery. No provider calls were made.

The run was **complete but failed qualification**: six of 324 tests failed across mounted-ui, live-session and bench-integrity. The version/type/build results and 318 passing test receipts do not override those failures. No additional test run, source correction, promotion, release tag or official RELEASE designation is authorized by this closeout.

Owner evidence remains bounded as recorded in the Gate F handoff: screen geometry/evidence review (owner-reported PASS), camera visual PASS, ambient visual PASS only, composer destination navigation functional PASS, Destinations popup partial visual PASS, and conversational-flow improvement as encouraging smoke only. Native speech-turn reliability and other owner-Mac/provider-live checks remain pending. GitHub #71 remains next-build work. These observations do not convert the candidate to owner-accepted or qualified.

## Evidence archive

- Archive: [`LocAI-v6.8.5.3-Gate-F-qualification-evidence.tar.gz`](/workspace/artifacts/LocAI-v6853-gate-f/LocAI-v6.8.5.3-Gate-F-qualification-evidence.tar.gz)
- Archive SHA-256: `50428673dd35e0fc506b93e1e4db2cbff939047af72628dffba2647d0be508cb`
- Sidecar: [`LocAI-v6.8.5.3-Gate-F-qualification-evidence.tar.gz.sha256`](/workspace/artifacts/LocAI-v6853-gate-f/LocAI-v6.8.5.3-Gate-F-qualification-evidence.tar.gz.sha256)
- The archive's `SHA256SUMS` covers 363 evidence files, including every raw per-file log and runner output plus preflight receipts, source fingerprint manifests and failed installation history.
- External run directory: `/workspace/artifacts/LocAI-v6853-gate-f/qualification-20261024T000000Z/`.
