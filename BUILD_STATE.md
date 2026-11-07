# LocAI v6.8.6.4 Foundations — build state NOT RELEASED

**Status: NOT RELEASED · NOT FULLY QUALIFIED.** v6.8.6.4 development on the owner-accepted v6.8.6.3 baseline (with its known exceptions).

**AT CLOSE, waiting on the owner.** Gates 1–8 are done on branch `claude/v6-8-6-4-build-plan-g9yzvo`; the app version is 6.8.6.4. Still no merge, tag or release: the owner runs `foundations-c` and one milestone run on the candidate SHA in `RESUME.md`. The plan is [`docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md`](docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md). Permanent rules are in [`docs/HOUSE_RULES.md`](docs/HOUSE_RULES.md).

| Gate | State | Evidence |
|---|---|---|
| 1a House rules | Done | `docs/HOUSE_RULES.md` |
| 1b Probe kit | **Done and VERIFIED on the Mac** | First real receipt: [#101](https://github.com/tylerboor-gif/LocAI-Studio/issues/101#issuecomment-6700325933), `4f89eb6`, VALID, 8 pass / 1 fail / 1 not run. `probe:verify` VERIFIED (run on the fetched comment body; the API path still needs a working read token). Linux: `npm run probe:test` 21/21, CI `probe-kit.yml` green. |
| 2 Test disposition (reissue 1) | **Approved** at Owner Stop A (2026-11-07) | `docs/TEST_DISPOSITION.md`: disposition (Keep 368, Rewrite 12, Hold 2, Delete 13) and execution tier (Always-on 25 = 11.7 s, Change-impact 319, Milestone 38). `docs/TESTING.md` |
| 3 Execute the disposition | **Done** | 13 tests retired, 12 rewritten, 2 held (#102). Tiers are data in `suites.ts`. Quick lane `scripts/quick-lane.mjs` and its CI; artifact guard; 251 archived evidence images removed (tracked tree 227.2 → 126.8 MB); 14-day retention; CI receipt verifier (workflow token) passed. Full report in `docs/build-contract/v6.8.6.4/GATE_REPORTS.md`. |
| 4 Carry-forward fixes | **Done** | #96 items, speaking bug, TAI05–12, D03/D04, UI01/UI02, P05, DEP02 (+ dev-server key leak fixed). `GATE_REPORTS.md` |
| 5 Design building blocks | **Done** | `src/components/ui`, `docs/DESIGN_RULES.md`, `npm run check:design`, signal bars, two pages converted |
| 6 Kyutai Pocket TTS + echo experiment | **Done; Owner Stop B passed** | macOS preflight PASS on `1d6c528` ([run 42384257526](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42384257526)). `foundations-b` receipt VALID, 7 pass / 2 fail / 1 not run ([#101](https://github.com/tylerboor-gif/LocAI-Studio/issues/101#issuecomment-6709719398)): Pocket warm first audio 54 ms PASS; echo-route FAIL `LISTENING_ROUTE_NOT_USED` (inconclusive, not shipped, probe fixed); #88 FAIL `OWNER_NO_BANNER`; binary bench NOT RUN `BINARY_NOT_INSTALLED`. Default voice Paul. Qwen3-TTS retired (voices listed unavailable; modules leave later). Voice licences unverified. |
| 7 Reminders and Mail readers | **Done** (`a58079b`) | Read only. Reminders (EventKit, all lists minus left-out ones) and Mail (the Mail app; iCloud first, Gmail switchable once it's in Mail; other accounts never). Host answers from a governed read; the host quotes mail; a conversation holding it is local-only (cloud blocked). Probes `reminders-reader`, `mail-reader` in stage `foundations-c`. Test `v6864-readers.ts`. |
| 8 Close | **Done, pending the owner's runs** | macOS compile PASS on `c31b4dd` (run 42398974741) after two fixed failures; one milestone run on `18966c0`: 388 executed, 384 pass, 4 fail, **UNQUALIFIED** (2 held #102; 2 blocking Qwen-rollback tests, fixed test-only in `fa44b8d`, not re-run); exceptions listed in `GATE_REPORTS.md` (Gate 8). Close commit: version 6.8.6.4, release notes, Mail containment (R64-04: a conversation with Mail-derived content is local-only, cloud blocked), `v6863-voice` and `v6863-corrective-startup` held until the v6.8.6.6 Qwen cleanup. `CLOSE_NOTES.md` |

**Known facts carried from v6.8.6.3** (unchanged by this build so far): the Gate H full grid had 20 failures out of 395, all classified in `docs/TEST_DISPOSITION.md`. Other open items: #87 real spoken barge-in, #88 OS-visible notification banners (**still FAILS** on the owner Mac: probe `OWNER_NO_BANNER` on `4f89eb6` and `1d6c528`; known exception, stays open), strict Qwen A4.1 stays **FAILED**, and the #96 items scheduled for Gate 4. The v6.8.6.3 record is in `docs/build-contract/v6.8.6.3/GATE_H_CLOSURE.md`.

**Gate 2 finding, fixed in Gate 4:** the orb stopped showing "speaking" when a barge-in was only detected (v6.8.6.3 `52b4415`). `v6834-behavior-runtime` passes.

**Echo probe:** FAIL `LISTENING_ROUTE_NOT_USED` on `1d6c528`; the receipt couldn't say why. Fixed to report its cause; reruns in `foundations-c`.

**Qwen3-TTS:** retired at Owner Stop B. Voices listed as unavailable; never synthesized. A4.1 stays FAILED as history.
