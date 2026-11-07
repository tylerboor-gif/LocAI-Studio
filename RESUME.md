# v6.8.6.4 Foundations — resume pointer

**Status: NOT RELEASED · NOT FULLY QUALIFIED.** v6.8.6.4 on the owner-accepted v6.8.6.3 baseline (with its known exceptions), at its close. Gates 1–8 are done; the app version is 6.8.6.4. Waiting on the owner: `foundations-c`, then one milestone run on the candidate SHA. No merge, tag or release.

- **Candidate SHA for the milestone run:** `f41fe578dab9e0af91abae93f6ff4160bb99f0da` (the one commit after it changes only `RESUME.md`, to record this SHA)
- **Plan:** [`docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md`](docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md). [`docs/HOUSE_RULES.md`](docs/HOUSE_RULES.md) wins over older documents.
- **Gate reports (moved at close):** [`GATE_REPORTS.md`](docs/build-contract/v6.8.6.4/GATE_REPORTS.md). **Owner answers, holds, licences, Mail containment:** [`CLOSE_NOTES.md`](docs/build-contract/v6.8.6.4/CLOSE_NOTES.md).
- **Branch:** `claude/v6-8-6-4-build-plan-g9yzvo` (based on `main` `85c5dec`).

## Escalations (batched; nothing triggered)

Per the builder test budget (`docs/TESTING.md`), an escalation doesn't trigger a run. The quick lane against `main` ESCALATES (E1: `suites.ts`, `package.json` and the runner changed; E4: over budget), and Gates 4–8 and the close touch protected or broad files. **One** milestone run answers all of them, triggered by the owner on the final SHA.

Not the final candidate's evidence: the earlier milestone run on `18966c0` ([run 42399104167](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42399104167)): 388 executed, 384 pass, 4 fail, UNQUALIFIED (two held vision tests #102; two Qwen-rollback tests, since fixed test-only and now held, see below).

Run by the builder during the close (focused only, no grid): typecheck, build, preflight, artifact guard, current-authority check, `quick-lane.test.mjs`, `probe.test.mjs`, and the files for code touched: `v6864-mail-containment`, `v6864-readers`, `v686-cloud-lanes`, `permanent-suites`.

## Next (owner)

1. Check out the candidate SHA, restart LocAI, switch on Reminders and Mail (iCloud) under **TAI › What TAI can do › Reminders and Mail**, and run:

   ```bash
   npm run probe -- --stage foundations-c --sha <the candidate SHA>
   ```

2. Trigger the milestone full grid once on the same SHA (Actions › "LocAI milestone full grid" › Run workflow, authorization `AUTHORIZE_FULL_GRID`). The builder then reads only the verifier verdict and the names of failing files.
3. Set `voiceLicensesVerified` in the Pocket manifest on the Mac (licences recorded in `CLOSE_NOTES.md`).
4. Merge decision.

Owner smoke notes (close): everything working as intended.

## Open items

- **#88 notification banner: FAIL** (`OWNER_NO_BANNER`). Known exception, stays open; the probe can't read macOS notification settings (`settingsReadable: false`).
- **Echo experiment:** not shipped (`LISTENING_ROUTE_NOT_USED`, inconclusive); reruns in `foundations-c`, else deferred with its code.
- **Held tests:** #102 (two vision rehearsals); `v6863-voice` and `v6863-corrective-startup`, linked to the v6.8.6.6 Qwen cleanup.
- **Mail:** the host quotes mail and the conversation becomes local-only (cloud blocked). Local-only summaries come in v6.8.6.6; the full fix in v6.8.6.5. Reader VERIFY items on the Mac: iCloud `account type` string, Gmail server name, INBOX order.
- **Pocket binary benchmark:** NOT RUN (`BINARY_NOT_INSTALLED`); the Python package stays the runtime.
- **Pre-existing:** `screen-geometry-sim` doesn't compile on macOS (Linux passes).
- **Later builds:** Qwen modules and Laya source removal; retiring archived `.log` files; second archive (`docs/engineering/modernization/HANDOFF_SECOND_ARCHIVE.md`).

## Questions for Ty

None open. The audit register comes with v6.8.6.5.
