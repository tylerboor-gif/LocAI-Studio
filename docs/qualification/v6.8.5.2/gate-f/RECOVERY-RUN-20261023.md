# v6.8.5.2 Gate F — resumed impact campaign result

**Disposition: OWNER ACCEPTED WITH DOCUMENTED EXCEPTIONS / QUALIFICATION BLOCKED / NOT RELEASED.** This is a failed bounded recovery execution, not a qualification pass. No main merge, tag, release, or production correction occurred.

## Tested source

- Branch: `fix/v6.8.5.2-gate-f-qualification`
- Tested commit: `0f30007b7482228a7ee3a0916aa02438073c6853`
- Tree: `f46ec777eb658b8786cdd0d2faae004ca0b9108b`
- Version: `6.8.5.2`
- Non-documentation fingerprint: `a4718d2f7dded977fe0fb3e9bbaf45ad6eca2f376faed54ecec14795ef1f5d66` (1,260 files)
- The runner recorded a clean checkout and unchanged source fingerprint before and after execution.
- This tested source includes only the two authorized test assertion corrections and documentation/status changes; no runtime, provider, pricing, financial/Governor, dependency, or lockfile changes.

## Reconciled results

The original campaign remains preserved as **102 executed / 99 PASS / 3 FAIL / 206 NOT RUN**. Its receipts have not been rewritten. On the corrected committed source, recovery executed the 260 files that required fresh execution: 51 previously passing tree-scoped tests, the 3 original failures, and the 206 original NOT RUN files.

- Fresh execution: **260 executed / 257 PASS / 3 FAIL**.
- Valid carried-forward receipts: **48 bundle-scoped PASS** rows whose dependency scopes were unaffected by the authorized documentation and two-test changes.
- Reconciled current inventory: **305 PASS / 3 FAIL / 0 NOT RUN**, within 308 current required files.
- Reused, skipped and unknown: **0**.
- All 17 permanent suite identities remain represented: 16 suites ran; Benchmark Canaries' six bundle-scoped tests were carried from their original PASS receipts. The two historical-closed tests remain outside the current 308 and are not fresh passes.

The authorization was to stop future dispatch on failure. When the mounted-ui failure became visible in its complete suite report, all 16 selected suites had already been dispatched; the already-started work completed and no later suite was dispatched. Bench Integrity and Hub Execution ran serially. No automatic correction or additional test run followed the failures.

## New failures — stop for owner/planner review

1. `tests/mounted-ui/app-root.tsx` — `release.current_ui_notes_render` / `owner.10.09`: “the current engineering candidate description is on the current heading.” The current START_HERE heading introduced in this correction omits the required candidate description. This is associated with the documentation change; it was not edited again.
2. `tests/mounted-ui/taui-stage.tsx` — `v6831.g.stage_layout`: `Cannot read properties of undefined (reading 'findAllByType')`; `v6831.g.consent_and_voice`: expected `/System default/`, actual `Voice voice: Voice · Choose…`.
3. `tests/mounted-ui/test-lab.tsx` — `v680.lab.real_destination_prefill_no_send` / `test_lab.owner_navigation, plan.35.15`: `Open destination with draft`; `v680.lab.corrupt_record_preserved_retry`: `Cannot read properties of undefined (reading 'props')`.

No repairs or isolated reproductions of these failures were performed. They require owner/planner review and further authorization.

## Focused correction evidence

Before resuming the inventory, the two corrected Bench Integrity tests passed 2/2 uncached and the isolated Hub contained-profile test passed 1/1 uncached. On source `0f30007`, the Bench tests again passed 2/2 and the isolated Hub test passed 1/1. The Hub manifest was identical before/after at 2,711 entries with SHA-256 `e563c8fa67155dd80cc4cbf9cc8b3e18c220e7222d0e4629a7d88e7916a0bf26`; zero candidate paths changed. Original Hub/Bench overlap makes parallel interference **suspected, not proven**.

## Evidence and checksum

The complete archive is `/workspace/artifacts/LocAI-v6852-gate-f/final-recovery-evidence-20261023.tar.gz`.

- Archive SHA-256: `5c96a0b274639d9487792dabf03082c03578de0a0cd03c6d7f7d823f0a529264`.
- Internal manifest: `final-recovery-evidence-20261023/SHA256SUMS`, verified successfully.
- The archive preserves the original 99/3/206 report, all previous attempt receipts, pre-commit and clean committed-source focused results, the 260-file resumed run, per-file logs, suite reports, runner console and exit records.
- The original campaign archive checksum remains `5f4f11f141a8aab9ce361125f399622b8f337b95a06245dc5823cccfb4624ea5` and was reverified.

**No qualification claim:** the three new failures block this candidate. Preserve all evidence and wait for owner/planner direction before further engineering or qualification.
