# Current v6.8.3.5 R1.1 qualification and baseline candidate

**OWNER ACCEPTED WITH KNOWN VISUAL DEFERMENT / FULL DETERMINISTIC QUALIFICATION PASS / READY FOR BASELINE INTEGRATION / NOT OFFICIALLY RELEASED.** Qualified source `6e676298d79c9205ae58414f8877a629c5ef9a4e`, tree `020c2a7557809039bdb96320a4a678588187a022`, passed 226/226 uncached files across all 17 blocking suites. See the [complete qualification archive](r1.1/final-qualification/README.md), including full console, timing, per-file logs, checksums and both unchanged earlier failures.

The owner accepted all R1.1 corrective visuals on 2026-10-14. The mini TAI's elevated-volatility animation stutter is an **open, nonblocking visual follow-up**, explicitly accepted and not fixed. Prior accepted R1 visuals and v6.8.3.4 behaviors remain accepted. No paid calls, merge, issue closure, release tag, or official RELEASE claim.

## Historical R1.1 implementation checkpoint before qualification

## Historical R1.1 source-ready checkpoint

**SOURCE READY FOR QUALIFICATION — NOT YET QUALIFIED / OWNER R1.1 VISUAL SMOKE PENDING / NOT RELEASED.** See [the existing R1.1 checkpoint](r1.1/README.md) for exact source/checkpoint SHAs, 15/15 clean-source focused results, browser evidence and owner hold. The original R1 implementation receipts and all prior qualification evidence below remain intact. The owner accepted R1 full-size horizon and Grok listening/speaking; the bounded reissue preserves those decisions. No full qualification or paid calls occurred here.

## Preserved R1 engineering checkpoint

# v6.8.3.5 implementation checkpoints

**SOURCE READY FOR QUALIFICATION — NOT YET QUALIFIED / OWNER VISUAL & MAC GPU PENDING / NOT RELEASED.** Authority: [owner-supplied build instructions](../../build-contract/V6_8_3_5_TAI_HORIZON_IMAGE_DROP_2026_10_13.md). Branch: `feat/v6.8.3.5-tai-horizon-image-drop`, from exact integrated v6.8.3.4 baseline `39f0adaca1cbe46b449f664ac75bf8a37579a07e`; 223/223 historical qualification is preserved, not reused for this build. No full grid, provider call, merge or release tag.

## Gate B — `c8ddcd6268a218770996f046f4c65dc0b33634b3`

TAI stage local file drop/picker validates PNG/JPEG/WebP signatures and local decode, 32 MB and 64 MP bounds. Pending reads cancel; second selections and Escape invalidate stale handoffs. The shared radial host binds the actual image independently of its receipt, rechecks current eligibility/model/slot and invokes existing Gallery/App handlers. The selected image is recovered in the existing unsent chat draft. Optional host height adapts shared wheel/list geometry; Gallery unchanged.

Five targeted files passed uncached: new image-drop regression, App root (including actual TAI→Chat recovery), radial-wheel, radial-slot-closure and production Gallery regression. Typecheck passed. [Receipts](gate-b/targeted/summary.json). Built-app browser byte/decode, physical route selection and unsent recovery checks subsequently passed at Gate D. This is development evidence, not qualification.

## Design provenance

The supplied V4 ZIP, original V2 HTML and PDF are preserved under `docs/owner-evidence/v6.8.3.5/event-horizon/`. V4 is the integration starting architecture; V2 supplies visual character. Prototype controls are supporting reference material, not production UI. Current owner authorization supersedes the earlier mockup-pending timeline; final aesthetics/Mac GPU acceptance remain pending.

## Gate C / D — `271188909fe9de4c5bfeeb8e9e9b7e1b9f8e4b26`

Five supplied V4 horizon modules are adapted against the current companion, retaining the neural renderer and Living Surface. Shader/compositing, motion defaults, lifecycle safety and TAI host refinements are described with screenshots and development receipts in [Gate D](gate-d/README.md). Owner aesthetics and Mac GPU/live-session smokes remain pending. Gate E completed clean-tree targeted checks against that exact source.

## Gate E — frozen source and development checks

Exact implementation source: `271188909fe9de4c5bfeeb8e9e9b7e1b9f8e4b26`. The final branch tip adds only documentation/evidence. [Non-documentation Git blob/mode manifest](gate-e/source-manifest.json) covers application, configuration, tests, dependencies, lockfile and historical fixtures for comparison; its source SHA remains the engineering freeze, not a full qualification SHA.

**11 targeted files executed / 11 passed / 0 failed / 0 reused / 0 skipped / 0 unknown / 0 not run**, in two selected runner invocations. Both record `dirty: false` and the exact source SHA. These counts cover only selected files, not the full grid:

- [Mounted UI: 9/9](gate-e/mounted/summary.json): App root with actual image attachment/recovery, radial wheel, source-slot closure, TAI companion/composer/stage, production Gallery and the two new v6.8.3.5 regressions.
- [Manifest integrity: 2/2](gate-e/manifest/summary.json): plan-intent and permanent-suites.
- [Version](gate-e/version.log), [typecheck](gate-e/typecheck.log) and [production build](gate-e/build.log) PASS. Existing chunk-size/dynamic-import build warnings remain nonblocking. Working tree observed clean before and after checks; all reports stayed under `/tmp/locai-v635-source-freeze` until completion, then were copied without changing original receipts.

Built-app browser evidence has zero provider POSTs and no page errors on the successful image/lifecycle/settings runs. The standalone replay and follow-up timeout limitations are explicitly retained in Gate D; they do not constitute live voice or Mac GPU acceptance. Preserve all v6.8.3.4 and earlier receipts; no prior qualification result applies to v6.8.3.5.

**STOP:** heavyweight implementation ends here. Cloud-Luna's separately assigned full qualification must use an exact clean checkout of the final pushed tip, external output/start markers and the existing integrity guard. Do not run it during this engineering checkpoint. Owner aesthetics/Mac GPU acceptance, full qualification, integration and RELEASE are not claimed. [Owner re-smoke/status](../../V6_8_3_5_ISSUE_STATUS.md).
