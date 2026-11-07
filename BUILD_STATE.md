# LocAI v6.8.6.4 Foundations — build state NOT RELEASED

**Status: NOT RELEASED · NOT FULLY QUALIFIED.** v6.8.6.4 development on the owner-accepted v6.8.6.3 baseline (with its known exceptions).

**IN PROGRESS.** Gates 1–5 are done on branch `claude/v6-8-6-4-build-plan-g9yzvo`; Gate 6 is built but not closed (open work in `RESUME.md`), then Owner Stop B. The version is still 6.8.6.3: no version bump, merge, tag or release. The plan is [`docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md`](docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md). Permanent rules are in [`docs/HOUSE_RULES.md`](docs/HOUSE_RULES.md).

| Gate | State | Evidence |
|---|---|---|
| 1a House rules | Done | `docs/HOUSE_RULES.md` |
| 1b Probe kit | **Done and VERIFIED on the Mac** | First real receipt: [#101](https://github.com/tylerboor-gif/LocAI-Studio/issues/101#issuecomment-6700325933), `4f89eb6`, VALID, 8 pass / 1 fail / 1 not run. `probe:verify` VERIFIED (run on the fetched comment body; the API path still needs a working read token). Linux: `npm run probe:test` 21/21, CI `probe-kit.yml` green. |
| 2 Test disposition (reissue 1) | **Approved** at Owner Stop A (2026-11-07) | `docs/TEST_DISPOSITION.md`: disposition (Keep 368, Rewrite 12, Hold 2, Delete 13) and execution tier (Always-on 25 = 11.7 s, Change-impact 319, Milestone 38). `docs/TESTING.md` |
| 3 Execute the disposition | **Done** | 13 tests retired, 12 rewritten, 2 held (#102). Tiers are data in `suites.ts`. Quick lane `scripts/quick-lane.mjs` and its CI; artifact guard; 251 archived evidence images removed (tracked tree 227.2 → 126.8 MB); 14-day retention; CI receipt verifier (workflow token) passed. Full report and done-when results in `RESUME.md`. |
| 4 Carry-forward fixes | **Done** | #96 items, speaking bug, TAI05–12, D03/D04, UI01/UI02, P05, DEP02 (+ dev-server key leak fixed). `RESUME.md` |
| 5 Design building blocks | **Done** | `src/components/ui`, `docs/DESIGN_RULES.md`, `npm run check:design`, signal bars, two pages converted |
| 6 Kyutai Pocket TTS + echo experiment | **Built, not closed** | Service, worker, speech path, picker, probes (`foundations-b`), tests. Open: macOS compile of `VoiceModule.swift`, pocket-tts API and manifest schema VERIFY, voice licences unverified. `RESUME.md` handoff |
| 7–8 | Not started | |

**Known facts carried from v6.8.6.3** (unchanged by this build so far): the Gate H full grid had 20 failures out of 395, all classified in `docs/TEST_DISPOSITION.md`. Other open items: #87 real spoken barge-in, #88 OS-visible notification banners (**still FAILS** on the owner Mac: probe `OWNER_NO_BANNER` on `4f89eb6`; stays open), strict Qwen A4.1 stays **FAILED**, and the #96 items scheduled for Gate 4. The v6.8.6.3 record is in `docs/build-contract/v6.8.6.3/GATE_H_CLOSURE.md`.

**Gate 2 finding, fixed in Gate 4:** the orb stopped showing "speaking" when a barge-in was only detected (v6.8.6.3 `52b4415`). `v6834-behavior-runtime` passes.

**Pending probe:** `echo-route` reports NOT RUN `PENDING_GATE_6` until Gate 6 adds the echo measurement.
