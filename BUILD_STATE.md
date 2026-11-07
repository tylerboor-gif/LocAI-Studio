# LocAI v6.8.6.4 Foundations — build state NOT RELEASED

**IN PROGRESS. Stopped at OWNER STOP A.** Gates 1 and 2 are done on branch `claude/v6-8-6-4-build-plan-g9yzvo`. The version is still 6.8.6.3: no version bump, merge, tag or release. The plan is [`docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md`](docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md). Permanent rules are in [`docs/HOUSE_RULES.md`](docs/HOUSE_RULES.md).

| Gate | State | Evidence |
|---|---|---|
| 1a House rules | Done | `docs/HOUSE_RULES.md` |
| 1b Probe kit | Done on Linux, Mac run pending | `npm run probe:test`: 21/21 pass locally and in GitHub CI (`probe-kit.yml`, run 42311299471). Typecheck exit 0; preflight PASS; existing `work-queue/github-mutations` passes. **No real Mac receipt yet.** That's Owner Stop A step 1, then `probe:verify`. |
| 2 Test disposition (reissue 1) | Draft, waiting for Ty | `docs/TEST_DISPOSITION.md`: disposition (Keep 368, Rewrite 12, Hold 2, Delete 13) and execution tier (Always-on 25 = 11.7 s, Change-impact 319, Milestone 38). `docs/TESTING.md` |
| 3–8 | Not started | Gate 3 is on hold (owner instruction 2026-11-07) until the revised table is approved. |

**Known facts carried from v6.8.6.3** (unchanged by this build so far): the Gate H full grid had 20 failures out of 395, all classified in `docs/TEST_DISPOSITION.md`. Other open items: #87 real spoken barge-in, #88 OS-visible notification banners (the probe kit now has a probe for it), strict Qwen A4.1 stays **FAILED**, and the #96 items scheduled for Gate 4. The v6.8.6.3 record is in `docs/build-contract/v6.8.6.3/GATE_H_CLOSURE.md`.

**New finding (Gate 2):** `live-session/v6834-behavior-runtime.tsx` points to a probable real regression from v6.8.6.3 `52b4415`. The orb stops showing "speaking" when a barge-in is only *detected*, before the audio has stopped. Owner decision (2026-11-07): fix the code in Gate 4; the test is kept.
