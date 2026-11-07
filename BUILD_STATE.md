# LocAI v6.8.6.4 Foundations — build state NOT RELEASED

**IN PROGRESS. Stopped at OWNER STOP A.** Gates 1 and 2 are done on branch `claude/v6-8-6-4-build-plan-g9yzvo`. The version is still 6.8.6.3: no version bump, merge, tag or release. The plan is [`docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md`](docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md). Permanent rules are in [`docs/HOUSE_RULES.md`](docs/HOUSE_RULES.md).

| Gate | State | Evidence |
|---|---|---|
| 1a House rules | Done | `docs/HOUSE_RULES.md` |
| 1b Probe kit | **Done and VERIFIED on the Mac** | First real receipt: [#101](https://github.com/tylerboor-gif/LocAI-Studio/issues/101#issuecomment-6700325933), `4f89eb6`, VALID, 8 pass / 1 fail / 1 not run. `probe:verify` VERIFIED (run on the fetched comment body; the API path still needs a working read token). Linux: `npm run probe:test` 21/21, CI `probe-kit.yml` green. |
| 2 Test disposition (reissue 1) | Waiting for Ty's explicit approval (deletions and tiers) | `docs/TEST_DISPOSITION.md`: disposition (Keep 368, Rewrite 12, Hold 2, Delete 13) and execution tier (Always-on 25 = 11.7 s, Change-impact 319, Milestone 38). `docs/TESTING.md` |
| 3–8 | Not started | Gate 3 is on hold (owner instruction 2026-11-07) until the revised table is approved. |

**Known facts carried from v6.8.6.3** (unchanged by this build so far): the Gate H full grid had 20 failures out of 395, all classified in `docs/TEST_DISPOSITION.md`. Other open items: #87 real spoken barge-in, #88 OS-visible notification banners (**still FAILS** on the owner Mac: probe `OWNER_NO_BANNER` on `4f89eb6`; stays open), strict Qwen A4.1 stays **FAILED**, and the #96 items scheduled for Gate 4. The v6.8.6.3 record is in `docs/build-contract/v6.8.6.3/GATE_H_CLOSURE.md`.

**New finding (Gate 2):** `live-session/v6834-behavior-runtime.tsx` points to a probable real regression from v6.8.6.3 `52b4415`. The orb stops showing "speaking" when a barge-in is only *detected*, before the audio has stopped. Owner decision (2026-11-07): fix the code in Gate 4; the test is kept.

**Pending probe:** `echo-route` reports NOT RUN `PENDING_GATE_6` until Gate 6 adds the echo measurement.
