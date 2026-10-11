# LocAI v6.3 Cloud Resume Ledger

> Historical v6.3 build ledger. For the delivered v6.3.1 tree use `../RESUME-v6.3.1.md` and `V6_3_1_HANDOFF.md`. Do not resume from the old checkpoint baseline described below.

**Last updated:** 10 September 2026 (UTC)

## Authoritative cloud baseline

- Source: `LocAI_v6_3_checkpoint_02.zip` recovered from the project's cloud files.
- Source ZIP SHA-256: `c4a6e035eb2fd6ba3448210e9f72b3c86ef48f67e853a1489ca53a6d49fb286a`.
- The checksum exactly matches the historical checkpoint report supplied by the user.
- The ZIP did not contain `.git`. Historical commit `0866b6e` and its ancestors therefore cannot be independently verified from Git metadata in this cloud task.
- A new isolated cloud Git history was created from the untouched extracted checkpoint at commit `932da25d41439572a3f2e003cc2415006765143b` (`Recover verified v6.3 checkpoint 02`).
- The source checkpoint ZIP remains preserved separately and unmodified. v6.2.1 was not used as a fallback and was not modified.

## Reported post-checkpoint work to reconcile

These items were reported as completed after checkpoint 02 but were not present in the recovered cloud tree. All three were reimplemented and verified in this cloud history:

1. Compiler regressions fixed: ES2020-incompatible `.at()` usage and the Image 2.0 `auto` quality type mismatch.
2. A zero-cost Imagine Wire Lab with 7/7 deterministic request-shape tests.
3. Optional xAI Files reuse repaired with TTL/reconciliation while local Gallery bytes remain authoritative.

## Fixed release constraints

- Cloud/isolated work only; do not access the user's computer, browser cache, local archives, or local filesystem.
- Never run paid provider smoke tests. Use deterministic serialization and dry-run tests.
- Preserve normal Image→Image and known-working xAI Imagine request paths; add beside them unless a narrowly required fix is proven.
- Local Gallery bytes are authoritative. xAI Files is optional remote cache/storage only.
- Result Sets remain grouping metadata over ordinary Gallery entries. Edit Sessions remain lightweight lineage metadata over ordinary Gallery entries.
- Keep current Imagine Image 2.0 as default while Quality, Speed, and classic Video remain selectable until provider retirement.
- Update current project documents in place and add v6.3 release documentation, test evidence, limitations, hidden limits, provider truth, and contract amendments.
- Final deliverables: clean `LocAI-studio_v6_3.zip`, supporting documents, SHA-256 checksum, and patch.

## Reconciliation progress

- Compiler regressions: **reimplemented and verified**. Replaced 2 of 2 `.at()` uses under `src/` with ES2020-compatible indexing, widened the single stale estimator option type to the shared `ImagineQuality` union (including `auto`), and removed two newly exposed unused default imports. `npm run typecheck` passes.
- Imagine Wire Lab: **reimplemented and verified**. Diagnostics now exposes seven pure in-memory image/video request-shape checks with an explicit `$0` label. The CLI deterministic gate reports 7/7 pass and contains no provider/network path.
- Optional xAI Files cache path: **reimplemented and deterministically verified**. Reference uploads use a 30-day TTL with xAI's required multipart ordering (`expires_after` before `file`), persist absolute expiry metadata, paginate the full remote file list, reconcile missing/near-expiry ids, and fall back to ordered local Gallery bytes whenever cache verification is incomplete. Local entry ids/bytes are never removed by reconciliation.

## Current phase

`RELEASE_COMPLETE`

Completed in this tranche: first-class Continue page and route, whole-clip Gallery/history handoff, archived input-video persistence, continuation lineage metadata, deterministic extension-body coverage, and separation of Continue from Bridge and Capture Frame in navigation and user-facing actions. Bridge remains the pinned start/end workflow in Video Composer; normal Image → Image is unchanged.

Completed after Continue routing: Result Stage keyboard/selection polish, guarded Save All feedback, explicit ZIP fallback, per-file Result Set index/count metadata in ZIP exports, and media-only Gallery handoff for Continue/Capture so an archived still can never masquerade as the source video. Current xAI model descriptions now distinguish default Image/Video models from still-active classic workflows.

Completed after that pass: official xAI/OpenAI/Gemini/Kimi generative audit and dated provider-truth docs. The only non-xAI transport change is a narrow, official-contract-backed Gemini Veo correction (`inlineData`, documented `asset` references, maximum three) with a 3/3 zero-network test. Version is `6.3.0`; provider audit, limitations, hidden limits, contract amendments, changelog, and handoff are in `docs/`.

Release packaging is complete. Resume from the finished v6.3 commit recorded in the external release manifest or from `LocAI_v6_3_checkpoint_03.zip`; do not replay checkpoint 02. The next action is user-side browser/provider verification, followed only by fixes grounded in a reproduced result.

## Verification status

- Verified: checkpoint cloud availability, filename, size, SHA-256, archive extraction, absence of `.git`, fresh isolated Git baseline.
- Verified: `npm run typecheck` passes after the compiler reconciliation.
- Baseline lint: failed with 221 findings (165 errors, 56 warnings), overwhelmingly pre-existing React 19/ESLint 10 rule findings across the recovered tree. This is recorded as a baseline static-gate debt, not silently described as green.
- Verified: `npm run test:imagine-wire` reports 7/7 pass; `npm run typecheck` remains green.
- Verified: `npm run test:xai-files` passes TTL field order, expiry normalization, missing/expired reconciliation, local identity preservation, and multi-page listing with mocked fetch only.
- Verified after Continue integration: `npm run typecheck`, `npm run test:imagine-wire` (7/7), `npm run test:xai-files`, and `git diff --check` all pass.
- Verified after provider/doc pass: `npm run check:version`, dependency-backed `npm run typecheck`, and `npm run build` pass; Vite transformed 271 modules.
- Verified: `npm run test:veo-wire` reports 3/3 pass with no network.
- Verified: 85/85 selected core Node script tests pass. The all-script run is partial 186/195; nine template/scaffold tests require `.grok` skill, app-env template, or Nitro files absent from the recovered checkpoint.
- Final ESLint result: 221 findings (165 errors, 56 warnings), exactly the recovered checkpoint baseline. v6.3 introduced no net lint findings and does not claim a green lint gate.
- The old v6.2.1 React regression harness was not run because its intentionally external QA dependencies are absent and unavailable in the restricted cloud environment. This is recorded as not run, not green.
- Deterministically verified: Continue serializes the classic model, trimmed/default prompt, whole-video input object, and 2–10 second duration through the dedicated extension request builder.
- Not yet verified: browser/runtime rendering or any provider request.
- Paid provider tests are intentionally excluded and remain for deliberate local user testing.
