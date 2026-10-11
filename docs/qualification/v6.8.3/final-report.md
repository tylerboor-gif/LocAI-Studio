# LocAI v6.8.3 — final candidate qualification

**CANDIDATE / OWNER PENDING, not RELEASE.** Native integrated Apple speech, corrected real Laya inference, paid Grok, owner visual/touch checks and the unavailable longer October 10 master-plan comparison were not completed in this environment. No paid builder requests.

## Exact qualified source

Full-grid commit: `ea07cdb691ab1d1c8ef895fad314f759f62b2953`, source fingerprint `ca221b2b0b77f64da4262377407be557d44331738832690a4c0bf106ad783073`. Final corrected source commit: `18649df39f2112352cd1373317b0f2a5f793e443`, fingerprint `90ec487241b5acd9cacced545f0c642ceece987fcf798068367afeec061d7ac0` (1477 files). Post-grid source differences are two release-metadata assertions and six documentation files (BUILD_STATE plus five master docs), rolled forward to v6.8.3 with blocked owner acceptance retained. All three affected test files were re-executed successfully. Application source was unchanged. Original baseline `58dcdd4` and Gate D `5d2093c` remain in full bundle history. Delivery adds qualification evidence only after those focused reruns. The shared candidate identity excludes qualification outputs and compiled output; ZIP independently recomputes the final fingerprint and ships the production build.

## Final grid (one run)

| Check | Exit code | Seconds |
|---|---|---|
| typecheck | 0 | 40.29 |
| suites | 1 | 392.71 |
| build | 0 | 44.15 |

Runner summary: Bench suites: FAILED tests/mounted-ui/app-root.tsx, tests/bench-integrity/owner-plan-authority.ts, tests/bench-integrity/v6821-claim-traceability.ts

All 17 permanent suites were exercised (194 test files). Full grid exited 1 with three release-metadata failures: current release UI expected v6.8.2.3; master-doc version check was pinned to v6.8.2.3; legacy incomplete-claim guard required BLOCKED wording. Current notes/version assertions and master docs were rolled forward; the guard and frozen-plan hash checks remain intact. All three affected files were rerun successfully (combined exit 0). The all-suite command is not relabeled green and was not repeated. All other full-grid tests passed; final validation combines that retained grid with successful focused corrections. Typecheck, raw full suite log, production build log, focused reruns and exit-code receipts are packaged alongside this report. HX-502 did not fail in this run; historical intermittent failures remain preserved and no timing root cause is claimed. Earlier targeted attempt 1 failed only the stale schema label; attempts 2 and 3 passed after updating it. Original logs are retained.

## Corrections and coverage

LY-01: repaired the shared worker constructor for all three kinds, not one audition case. Regression fails on all three untouched Gate D shapes and passes on current source. Published 0.3.0 package source confirms `noul` P(true), indexed score probabilities and rubric legend; source provenance is in `laya-v030-source-contract.md`. Real Mac checkpoint compatibility remains pending.

VO-01: shared teardown reports one final connection receipt to the host; host records the existing canonical Global Ledger. Regression covers final amount, no tick rows, repeated-stop idempotency, stable economic identity, spend sum and IndexedDB persistence with no audio/transcript/key fields. Base amount is derived-unsettled; tools disabled; abrupt process/browser termination may prevent final receipt. No provider usage reconciliation is claimed.

SE-01: reconciled both protocol threat table and broker header with source: existing browser-held key or launcher environment key, loopback broker, ephemeral socket token, static Host/Origin/header defense and per-spawn worker secret. Existing browser-key architecture was preserved; strict launcher-only ownership is not claimed.

Pattern scan across src and the worker found one Laya transport-plan constructor used by preview/send, one worker question constructor (all three branches fixed), one worker normalizer (score/noul fixed), one production TAI controller factory and one common teardown path (all hosted paid connections use the receipt). No second paid voice receipt implementation or remaining false browser/per-launch assertion was found in the active TAI/protocol/broker files.

## Carry-forward and owner acceptance

`docs/V6_8_3_ISSUE_STATUS.md` includes the inherited register unabridged and new LY/VO/SE/PLAN dispositions. `docs/V6_8_3_OWNER_SMOKE.md` gives separate free Apple/Laya, separately approved paid Grok/Luna, TAI/Composer and Radial steps. Native Swift compile/sign/start has owner evidence; integrated behavior and Swift 6 concurrency safety do not. No test certifies real geometry, touch comfort, provider entitlement or large Hosted Shell runtime compatibility.

## Resume / reproduce

Restore bundle branch `v6.8.3` or open the versioned ZIP root. Install dependencies normally on the target machine; this builder used `npm ci --ignore-scripts` because dependency postinstall network access was restricted. Run `npm run typecheck`, `NODE_OPTIONS=--max-old-space-size=3072 npm run test:all`, `npm run build` only when qualifying new source. Do not repeat the full grid simply to restore these identically qualified bytes. Private prior-session /mnt/user-data helper scripts are not required. For the next iteration, start with the owner smoke results, preserve this evidence and change only the newly justified seam.

Confidence: source corrections and deterministic qualification are supported by raw receipts; published runtime schema is source-confirmed. Installed-runtime behavior, actual audio delivery, paid provider behavior and subjective visuals remain unverified for the stated environment limits.
