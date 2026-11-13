# v6.8.7.3 — Pick It Up

**IN DEVELOPMENT · NOT RELEASED · NOT QUALIFIED.** Base: `main` at `25e25e69d6082664695091c88fc5635abeda23ca` (the
v6.8.7.2 merge). Branch `claude/brave-fermat-w9igus`.
Plan: [build plan](docs/build-contract/v6.8.7.3/LocAI_v6_8_7_3_PICK_IT_UP_BUILD_PLAN_2026-11-13.md) (revision 2).
Previous build's status at close: [v6.8.7.2 RESUME](docs/build-contract/v6.8.7.2/RESUME_AT_CLOSE.md).

## State

| Gate | State |
|---|---|
| 0 Debts and housekeeping | Done on Linux. [Cleanup](docs/build-contract/v6.8.7.3/GATE_0_CLEANUP.md) · [debts](docs/build-contract/v6.8.7.3/GATE_0_DEBTS.md). Archive branch: `archive/evidence-pre-v6873`. |
| 1 Conversation (D1, D9) | Done on Linux. [Gates 1–2](docs/build-contract/v6.8.7.3/GATES_1_2.md) · [barge-in and probes](docs/build-contract/v6.8.7.3/GATE_1_BARGEIN_AND_PROBES.md). |
| 2 Memory and the Mac-side store (D2, D3) | Store, noticer and the move done. The "TAI learned" screen, three check-up skills and `pickup-memory` are with a helper. |
| 3 Say, and source pills (D4, D5) | Done on Linux. [Gate 3](docs/build-contract/v6.8.7.3/GATE_3.md). |
| A | Not called yet (waits for Gate 2's screen and probe). |
| 4 Desk Lab performance (D6) | With a helper. |
| 5 The replicator (D7) | Not started. |
| 6 Keeping objects (D8) | Not started. |
| 7 Close | Not started. |

## Continue here

1. Merge the helper branches as they finish (memory screen and skills; Desk Lab performance), add their probes to
   `pickup-a` / `pickup-b`, run the quick lane, push.
2. Call Owner Checkpoint A, then build Gates 5–7.
3. sandbox-ci run 18 (`01d5f798`): typecheck, build, native builds, browser sim and Swift tests PASS. Two failures:
   `evals-package-build` (inherited: the sandbox Mac has no Swift Testing macros) and the quick lane (three stale
   expectations, fixed in `f7320e12`; `tai-tuning-workspace` and `tai-companion` are inherited from v6.8.7.2).

## Questions for Ty

1. **The transcript `tai-mwf8qtxp-ppa32g` did not arrive with the plan** (only the plan file was attached). The replay
   test uses the three turns the plan quotes. Attach it if you want the exact recorded wording.
2. **Quota (D1).** Apple gives no percentage: only plenty left, running low or used up, plus a reset date. "Running low"
   stands in for "under 15%". Say if you want a different rule.
3. **Routing arrangement (D1).** Flagged turns are decided before Apple starts, in both arrangements (the decision
   usually takes longer than the 600 ms hold). Light turns follow the plan. `pickup-routing-cost` measures the cost.
4. **Barge-in (D9).** LocAI Voice ignores any single word spoken over TAI under both settings, so "mhm" or "yeah" never
   stops him, while "mm-hm" does under immediate. Keep that, or let immediate stop on one word?
5. **Barge-in (D9).** Under conversational, a redirect stops TAI only if it starts with his name or a correction word
   ("no", "wait", "actually"). Plain "tell me about X instead" is treated as an aside. Acceptable?
6. **`apple-bridge` (`v683.b.apple_end_to_end`).** It guards only the legacy speech helper, and the new matrix covers
   barge-in, redirect and heard ranges. It meets the plan's condition for retiring. Retire it?
7. **Say (D4).** A Say needs the LocAI window open. Now that the voice choice lives on the Mac, should the launcher
   speak a Say with no window, in a later build?
8. **Say (D4).** The plan says late reminders already existed; they did not. Next-conversation delivery was added for
   Say only. Should "Remind me" get it too?
9. **Say (D4).** Stop during a Say also stops any reply TAI is speaking. Acceptable?
10. **Checkpoint zip (D10).** It now leaves out every build folder, so a remote job cannot read a plan. Narrow it to
    older folders only?
11. **Claims register.** `preflight` has failed since v6.8.7.2 on about 30 undeclared test claims. It is paperwork;
    retire the register, or have it brought up to date?

## Owner-accepted exceptions (carried unchanged from v6.8.7.2)

1. Native Hands on real Chrome was not demonstrated on Ty's Mac (LocAI Browser replaces it).
2. Gate 8 real parking booking: deferred, not run.
3. Shortcut creation: deferred.
4. Apple model retained-history and image-token accounting: unknown.
5. Model eval case 1 (arithmetic): both models missed it; informational only.
6. R3's stricter assertion in `v686-iphone-senses.ts`, and display capture cropped to the window.
7. Exceptions inherited from v6.8.6.6.
8. **apple-bridge `v683.b.apple_end_to_end`** fails only on Ty's Mac.

**Inherited:** five Linux-only script test failures (`brand-check`, `check-auth-invariant`, `grok-pwa-plugin`,
`with-app-env`, `write-atomic`). **Environment only:** `gallery-radial-preview` needs commit `94815e99` (shallow clone);
Swift files are NOT RUN without `swiftc`.

Full text: [v6.8.7.1 RESUME at close](docs/build-contract/v6.8.7.1/RESUME_AT_CLOSE.md#owner-accepted-exceptions).

## Escalations for the one milestone run

- **E1:** `src/utils/bench/suites.ts`, `scripts/quick-lane.mjs`.
- **E4:** `sessionProtocol.ts` changed (answered model, context record, sources): the selection exceeds 240 s.
- **E2/E3:** `scripts/tai-store/telemetry.mjs`, triggers (the Say action), cloud lanes, memory store, consent-free quota read.
- **Deleted code:** `scripts/check-current-authority.py` (paperwork script, D10).
