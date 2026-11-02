# v6.8.6.2 — independent qualification and surgical recovery

**Full-grid qualification: FAIL (historical record preserved). Focused corrective verification: PASS (two affected files). Development-baseline promotion: PENDING OWNER REVIEW / EXCEPTION. NOT RELEASED.**

## Qualification evidence

- **Frozen product source F:** `d546d0785497c2d4c81a60356770d3e60a8b28fb`; docs-only qualifier checkout R: `5cfa60e9ee3ae731b8f56e3f17190e27e63839fb`.
- **Original full-grid CI:** [run #41471731249](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41471731249), November 2, 2026. All 375 test files executed: **373 PASS, 2 FAIL, zero skipped/reused/unknown/not-run**. Preflight, version/authority, native simulations, typecheck and build passed. This run remains **FAIL**; its evidence is not rewritten or silently promoted.
- **Corrective source:** `08401f858ae2cab4c6f1b0e31a00724bb7222e8e` (two test-harness corrections plus focused workflow, **no production-code changes**). A subsequent docs-only commit `f379409570ed0d97f5ab11ce04b3d9397850cc88` added the recovery report.
- **Focused GitHub CI:** [run #41479567484](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41479567484), PASS. Typecheck passed; `tests/mounted-ui/workspace-recovery.tsx` and `tests/live-session/v6861-dev-startup.ts` each passed freshly and independently with no cache or reuse. No second 375-file grid was run.

## Disposition and remaining limits

This is **not a full-grid PASS on the corrective SHA**. The 373 original passes remain historical evidence at the original source. The two affected files passed focused CI after harness correction. The original `dev-startup` timeout's underlying cause was not demonstrated; its bounded status retry adds diagnostic attempt logs. See [RECOVERY_REPORT.md](../../build-contract/v6.8.6.2/RECOVERY_REPORT.md) for root-cause confidence, exact changes, evidence and risks.

[PR #82](https://github.com/tylerboor-gif/LocAI-Studio/pull/82) proposes **owner acceptance for a development-only baseline with explicit qualification exceptions**, not public release or complete qualification. Merge and acceptance remain the owner's decision. The standing authority pointer `docs/qualification/current.json` deliberately retains `current_work.status = IN_PROGRESS_NOT_QUALIFIED` until separately justified; the authority checker requires fail-closed status and historical evidence integrity.

Gate S owner acceptance and Gate H closure are carried forward. KNOWN-DATE-01 remains owner-deferred; real Shortcut, paid Batch, day-use and native smoke items remain pending. No new feature work, tests or qualification runs are represented by this documentation update.
