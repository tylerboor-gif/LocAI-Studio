# v6.8.6.1 — owner-accepted DEVELOPMENT baseline (qualification exceptions)

**Decision date:** 2026-10-31
**Disposition:** **DEVELOPMENT_BASELINE_ACCEPTED_WITH_EXCEPTIONS**.
**Purpose:** merge combined v6.8.6.1 Scribe/Voice + repository modernization through [PR #81](https://github.com/tylerboor-gif/LocAI-Studio/pull/81) into `main` so the existing v6.8.6.2 builder can resume. This is NOT a production release, deployment, live-provider validation or an independently full-grid-PASS qualification. No release tag is required.

**Owner authorization:** In the 2026-10-31 conversation, following explanation that the original full grid FAILED and corrections were tested only in focused scopes on different SHAs, the owner explicitly requested proceeding with whatever is needed to merge into `main`, prioritizing forward development and accepting uncovered integration regressions as development risk. This is an explicit **owner-approved exception to the strict zero-failure fresh full-grid promotion gate for this development baseline only**, not a retroactive modification of prior test results or a permanent change to safety/test standards. No further full-grid run is authorized by this decision.

## Identity and evidence

- Last independently full-grid-qualified baseline: v6.8.6 on `main`, commit `9b9152cf9db157c0ece2f2b65c2d00f630976d09` (344/344 PASS). The combined modernization/voice candidate shares that starting point and preserves both ancestries.
- Combined prior full-grid source: `fadaa7ca5d893691079a5f3b837cafdf7e8839b5`. [Run 41208272712](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41208272712) completed 361 fresh tests: **354 PASS / 7 FAIL / 0 UNKNOWN / 0 NOT RUN / 0 REUSED / 0 SKIPPED**. Preserve exactly that FAIL and [its report](../../qualification/v6.8.6.1/INTEGRATED_FULL_GRID_2026-10-31.md), evidence archive/checksum.
- Corrective head with exact present source/test changes: `d7aad8587e79370e875d2a41d5abbb018b4b778b`. Git compare from failed grid source: **12 paths** changed: two CI workflow files, three root/current handoffs, one current qualification pointer, the original failed-grid report, `scripts/build-local.mjs`, `scripts/verify-evidence-retirement.py`, `src/utils/instructions/registry.ts`, `tests/bench-integrity/plan-intent.ts`, and `tests/live-session/apple-bridge.ts`. This record and current-pointer updates are documentation-only changes after that head; no additional product/test source correction is authorized here.
- [Run 41210644639](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41210644639) on `501acd9555e39c07d86424f971b47bec5d36ec38`: **five** originally failing files PASS; two directly affected Scribe files PASS; two original residual files FAIL. Their correction was not erased.
- [Run 41211306265](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41211306265) on `d7aad8587e79370e875d2a41d5abbb018b4b778b`: **two** remaining original files PASS, including genuine 134-second guarded contained-source build; archive and authority checks PASS; typecheck and actual production build PASS, zero FAIL/UNKNOWN/NOT RUN in these *focused* selections. The earlier five were NOT all rerun on this exact SHA. All original seven paths have targeted passing evidence, **not one 7/7 all-on-current-SHA result**.
- Strict baseline test file identities 344 retained, plus 17 v6.8.6.1 tests registered (361 total) and seven native scripted simulation paths preserved. No test intentionally deleted, disabled, converted to PASS, or omitted from the canonical full release manifest. Historical modernization 344/344 result is separately source-scoped.

## Known exceptions the owner accepts for development-baseline promotion

1. **No independent fresh 361/361 full-grid PASS** on corrected source. 354 historical passes were on earlier source. Five corrective PASS observations were on an intermediate SHA, not the final head; unknown regression impact outside targeted paths remains possible.
2. **Four Mac owner-smoke items PENDING:** 20+ minute real meeting, generated Qwen voice in an actual conversation, Apple/Qwen/Both switching, reduced-motion behavior. No inference from Linux Swift simulation or fixture success. Apple Notes Shortcuts setup also pending.
3. **Actual macOS runtime and Qwen/ONNX postinstall NOT VERIFIED** by hosted CI (the hosted dependency path used `npm ci --ignore-scripts`); no live microphone, GPU, model download or paid-provider validation claimed.
4. **Inherited qualification debt:** 500 unresolved claim bindings and three dynamic expressions remain explicitly documented; no silent retirement or relabeling.
5. Previous 361-file full grid remains **FAIL**, and earlier environment-blocked voice-only qualifier remains **BLOCKED / GRID NOT RUN** at its own source.

**Limits on this exception:** Permission, financial authority, secrets/privacy, destructive safeguards and source integrity requirements are not waived. The protected release registry remains intact; subsequent builders must restore appropriately broad qualification before any higher-assurance claim or risky source changes. A failing new development check is a real failure, not a grandfathered PASS.

## Operational handoff after GitHub merges PR #81 into main

- **GitHub PR merge is the checkpoint.** Record the actual `main` merge SHA and new main tree in the PR's final comment. The owner accepts the corrected integration with the above exception for **continued development**, not for deployment or RELEASE designation.
- Clod must start from that exact new `main` SHA, preserve already-started v6.8.6.2 work, reconcile it against the new baseline carefully, and carry the listed pending Mac/runtime gates forward. No automatic new version, production deployment or provider spending is authorized by this document.
- Read [canonical test-efficiency issue #26](https://github.com/tylerboor-gif/LocAI-Studio/issues/26#issuecomment-6545075568) for measured speed bottlenecks, sharding, dependency-aware test selection, archive retention and spending; improvement work is separately staged, NOT a reason to block this baseline.
- PR #80 contains modernization lineage already incorporated in PR #81; **do not merge PR #80 separately into main**. Preserve historical PR and archive evidence, note supersession without deleting or rewriting past source.
- All qualification receipts remain scoped to exact commits. `docs/qualification/current.json` distinguishes the full-grid FAIL from this separate **owner-accepted development-baseline exception**.

**Stop rule:** This document authorizes only the described baseline promotion. It does not authorize another full grid, paid calls, contacting the owner's Mac, production deployment, deleting archives, or rewriting tests/history.
