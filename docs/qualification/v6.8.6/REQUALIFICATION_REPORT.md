# v6.8.6 — requalification report (corrective round 2)

**Verdict on the frozen candidate `e4627cc`: PASS (full, uncached release grid).** Not released. Owner-Mac items are not covered by this grid (see the handoff).

This report supersedes the earlier FAIL reports for the next candidate. Those reports (`QUALIFICATION_REPORT.md`, `FINAL_QUALIFICATION.md` at `4c90cb2`) keep their banners and stay as history.

## Runs

| Run | Source | Command | Swift | Result | Log |
|---|---|---|---|---|---|
| 1 | `e2c0e90` | `node scripts/run-suites.mjs --release current --no-cache --report` | 6.2 (`swift-6.2-RELEASE`) | **FAIL**: 344 executed, 343 pass, 1 FAIL (`tests/bench-integrity/plan-intent.ts`), 0 NOT RUN, wall 932 s | `evidence/requalification/grid-e2c0e90.log` |
| 2 | `e4627cc` (frozen candidate) | same | 6.2 (`swift-6.2-RELEASE`) | **PASS**: 344 executed, 344 pass, 0 FAIL, 0 UNKNOWN, 0 NOT RUN, wall 893 s | `evidence/requalification/grid-e4627cc.log` |

Run 2 is the only run that counts for the candidate. Run 1 is kept as evidence.

## Run 1 failure and fix

- `plan-intent.ts` (`v67.closure.suite_intent_matches_the_tests`): `tests/artifact-contracts/sim-not-run-fails-the-file.ts` named the claim `v685.ambient_listening`. The `artifact-contracts` suite declares only `artifact.execution_binary_roundtrip`, so the declaration table and the tests disagreed.
- The self-test proves the NOT RUN rule, not the ambient claim. Declaring the ambient claim in that suite would have been inaccurate. Its claims are now `undefined as never`, the repo's existing claim-less idiom. Behaviour is unchanged; the self-test passes.
- Commit: `e4627cc` (its parent is `e2c0e90`). The fix changes only `tests/artifact-contracts/sim-not-run-fails-the-file.ts`.

## Candidate identity (`e4627cc`)

| Field | Value |
|---|---|
| Source SHA | `e4627cc43aeac1619432317b71da84bee8f4b3cb` |
| Tree | `22621458a56535db8675130696867e7b00bbae40` |
| Product/test source fingerprint | `5cf3f3d60e1bbd433010d9ce9c1c3450c87133209038080371dc0d9f781efc70` (1,332 blobs) |
| Toolchain | Swift 6.2 (`swift-6.2-RELEASE`, SHA-256 `8e3d63a3…a41bc077`, GPG VALIDSIG `52BB7E3D…981F`) |
| Install | `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci` (postinstall enabled) |

Reproduce the fingerprint: `git ls-tree -r e4627cc -- src tests scripts server migrations public package.json package-lock.json index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json eslint.config.mjs node-shims.d.ts | sha256sum`.

## Grid run 2 — suite totals

17 suites, 344 files: all passed. The summary line is `EXECUTED 344 (PASS 344) · REUSED 0 · SKIPPED (not claimed) 0 · FAILED 0 · UNKNOWN 0 · NOT RUN 0`. Per-file lines are in the log.

## What this does not cover

- The owner-Mac items in `docs/build-contract/v6.8.6/OWNER_MAC_SMOKE.md` (a real Mac run, not a simulation).
- The macOS 27 `#if LOCAI_SDK_27` path, which cannot compile on Linux.
- The `npm run lint` debt (informational, unchanged).
