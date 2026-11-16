# v6.8.7.4 — On It

**GATE 0 BUILT · CHECKPOINT 0 PASSED (2026-11-16) · BUILDING GATES 1–3 · NOT RELEASED · NOT QUALIFIED.** Base: `main` at
`2cb96156888588eb819277d4ad2be8da2eb226b0` (the v6.8.7.3 merge, PR #110). Branch `claude/locai-v6-8-7-4-gate-0-546rz2`.
Plan: [build plan](docs/build-contract/v6.8.7.4/LocAI_v6_8_7_4_ON_IT_BUILD_PLAN_2026-11-15.md).
Gate 0 report: [GATE_0](docs/build-contract/v6.8.7.4/GATE_0.md).
Previous build's status at close: [v6.8.7.3 RESUME](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md).

## Targets (set by Ty and the planner, 2026-11-16, from `onit-0` on `55821685`)

These replace the plan's provisional table. The receipt is the last `onit-0` comment on issue #101 (13 pass, 0 fail).

| Measure | onit-0 | Target |
|---|---|---|
| Light turn, first sound | 6.1 s | 3.0 s |
| Thinking turn | 9.9 s | acknowledgment by 2 s, answer by 5 s |
| Follow-up, first sound | 7.3 s | 4 s |
| Routing decision wait on a light turn | 1.5 s | not waited on |
| Qwen reading its prompt | 3.3 s | 1.5 s |
| Finish-detection, complete sentence | 1.5–2.3 s | under 1 s |
| Desk look | 55–85 s | acknowledgment by 2.5 s, answer by 10 s |
| Replies never heard, a week of real use | 28% | under 10% |

**What `onit-0` showed (do not rediscover):**

- The routing decision (about 1.46 s, every turn) is the largest named wait. Light turns must not wait on it.
- Apple's own first token is 1.9 s and the voice 0.8 s, so a light turn's floor is about 2.7 s. Look at Apple's prompt
  size and session reuse.
- 2 of 5 light turns were handed from Apple to Qwen (worst case 10 s).
- Qwen's prefix cache does hit: about 1,024 of 2,000 tokens, read still 3.3 s (1.9 s on follow-ups). It shows 0 on
  picture turns. D2's job is to shrink the uncached part and cover first turns and picture turns, not to switch the
  cache on.
- The wait before routing was 0.06 s here. The 5–55 s stalls belong to Desk Lab looks; measure them there.
- No reply was lost in the script; 22 of 78 were over the last week. Use the "why" field on real turns to find the cause.
- Memory pressure was normal on 11 of 13 turns with Chrome and iMovie open.
- `onit-typed-output`: `HARNESS_OLD_WORDING_WAS_THE_CAUSE` (old question 2 is settled: the check-up, not Qwen).
- Check-up on `55821685` (the "must not get worse" baseline for D2): every skill full marks except Apple tools 4/5,
  guardrail false refusals Qwen 7/8 and Apple 6/8, routing 11/12.

## State

Version still 6.8.7.3 in `package.json` (it becomes 6.8.7.4 at Gate 7). Gate 0 is built and Ty's `onit-0` passed.
**Ty's instruction (2026-11-16): build Gates 1, 2 and 3 (D1, D2, D3), push at each gate, then stop at Owner
Checkpoint A and give him the `onit-a` command.**

| Gate | State |
|---|---|
| 0 (D0, measure first) | Built; `onit-0` passed on Ty's Mac. |
| 1 (D1, the floor) | Built, Linux only: [GATE_1](docs/build-contract/v6.8.7.4/GATE_1.md). |
| 2 (D2, Qwen stops re-reading) | Built, Linux only: [GATE_2](docs/build-contract/v6.8.7.4/GATE_2.md), [INSTRUCTION_AUDIT](docs/build-contract/v6.8.7.4/INSTRUCTION_AUDIT.md). |
| 3 (D3, continuity) | Built, Linux only: [GATE_3](docs/build-contract/v6.8.7.4/GATE_3.md). |
| — | **STOPPED AT OWNER CHECKPOINT A. Waiting for Ty to run `onit-a`.** Gates 4–7 not started. |

**How the building session worked:** the lead designed and reviewed; helpers built one slice each with a list of files
they owned. Never `git stash` or reset a tree several helpers share (it happened once; nothing was lost).

## Continue here (for a fresh session)

1. Read this file, `docs/HOUSE_RULES.md`, the build plan, and the gate reports in `docs/build-contract/v6.8.7.4/`.
2. **Checkpoint A:** Ty runs `onit-a` (command below). Read the receipt from issue #101 yourself (the last comment, or
   `npm run probe:verify -- --sha <tip> --stage onit-a`). House rule 15: a Mac-only fix needs the receipt naming its
   cause, and a corrective changes one thing. Expect first: whether the Swift compiles (`native-apps-build`,
   `evals-package-build`), then each target met or missed.
3. Then Gate 4 (D4, jobs), unless Ty or the planner says otherwise. `scheduleHandoverNote()` is the first thing to
   wrap as a job.
4. Never merge, never dispatch the milestone grid, never claim owner-Mac acceptance from Linux. Never rebase or
   force-push. **Leave the test grid alone** (`milestone-full-grid.yml`, the quick lane's selection logic,
   `docs/TEST_DISPOSITION.md`): Ty and the planner are analysing it separately.
5. Gates 1–4 suit Fable; 5–7 suit Opus. Delegate inventories, conversions, test runs and reports to subagents.
6. Swift on Linux and replaying a desk clip: see the [v6.8.7.3 RESUME](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md#continue-here-for-a-fresh-session).
7. Ty is not a coder: plain English, he only pulls in GitHub Desktop and runs commands given to him.

**Ty's command for Checkpoint A** (GitHub Desktop: this branch, Pull origin; restart LocAI; start Qwen; talk to TAI in
the Pocket voice as usual):

```bash
npm run probe -- --stage onit-a --sha $(git rev-parse HEAD)
```

It asks him to press **Run the speed check** on Health's "Feels fast" card (22 questions, spoken aloud, roughly ten
minutes, not timed on a Mac; it ends the conversation and
starts a second one by itself), then to open the Desk Lab, point at an object and ask "what is this?" once, then it
waits up to five minutes for the handover note and runs the check-up (Qwen twice: old prompt layout and new).
Separately, by hand: Decision Lab › TAI's models › Workbench › "Try Apple on a picture".

## Where Gate 0 lives

- `src/utils/tai/telemetry/turnTimings.ts` (waits, moments, the cause of a stop), `turnRecorder.ts`, `types.ts`;
  call sites in `appleSpeechAdapter.ts`, `sessionController.ts`, `brains/hybridBrain.ts`, `brains/appleBrain.ts`,
  `qwenResponder.ts`, `memory/withMemory.ts`, `triggers/nextConversation.ts`, `objects/objectTurns.ts`,
  `browser/webLookup.ts`, `senses/deskLook.ts`, `senses/replicaStage.ts`, `components/TaiAppHost.tsx`.
- `scripts/tai-store/telemetry.mjs`: `feelsFast`, the `checkup` export, `desk-lab` samples.
- `src/components/insights/FeelsFast.tsx`, `src/utils/tai/insights/targets.ts`, `telemetry/speedScript.ts`,
  `scripts/probe/onit-script.json`.
- Check-up: `scripts/tai-native/evals/` (`Skills.swift`, datasets, `skills.json`), twin rules in
  `scripts/tai-native/fixture-evals.mjs`, `insights/view.ts` `speedSkillView`.
- Desk Lab: `src/utils/tai/hands/events.ts` (batching), `scripts/probe/probes/hands-workspace-evidence.mjs`
  (`sourceRows` unpacks), `/tai/insights/health/desk-lab` in `scripts/locai-tai-services.mjs`.
- Probes: `scripts/probe/probes/onit-*.mjs`.

## Questions for Ty

**Answered by the planner on 2026-11-16 (recorded in GATE_1):** the light-turn acknowledgment (3.0 s, agreed);
follow-ups skipping the decision (accepted; the non-answer catch still escalates, tested; the decision alongside is
measured report-only); replaced-before-sound on its own line with its time cost (agreed); the Apple picture trial in the
probe and Workbench only (built); the check-up with the real prompt in both layouts in one receipt (built);
conversations dropping at the start (measure only).

**Open now:**

- **G. Finer cache checkpoints for Qwen** were left at today's setting because their memory cost could not be
  established from Linux. `onit-a-qwen-cache` reports the settings and the cached share; if the 1.5 s target is missed
  by the rounding, the planner decides whether to try 256 or 128 on your Mac.
- **H. Picture turns cannot reuse Qwen's cache** with this model runner. Leave it, or look for another route later?
- **I. The remaining audit items** (contradictions C4, C7–C10 and duplicates D9–D18, D20) are listed, not fixed.
  Which gate should carry them?
- **J. A thread carries the last conversation's saved summary**, not the in-conversation rolling one (it is not saved).
  Good enough, or should the rolling summary be saved at the end of each conversation?
- **K. Carried turns that are not private can reach Apple's private cloud** like any other history. Keep, or hold
  carried turns on the Mac?

**Earlier:**

1. **"Stays fast".** The plan says to measure the whole turn through the production path. A check-up runs silently in
   the launcher and cannot speak a turn, so the skill's verdict now comes from your **real turns** (the same first-words
   time Health shows, in seconds, same speed bands), and the speed check on Health is what runs real turns on demand.
   Is that the reading you and the planner want, or should a check-up itself speak a few test turns aloud?
2. *(Settled by `onit-0`: the check-up's wording was the cause, not Qwen.)*
3. **Reading and writing speed per model in the check-up** (the plan's "model watch" line under D7): not in Gate 0.
   Which gate should carry it?
4. **Desk probes** (`desk-1`, `desk-2`, `pickup-b`) now wait about 11 seconds before reading, because the Desk Lab stores
   its per-second readings ten seconds at a time. Say if that is a nuisance.
5. Carried from v6.8.7.3, still open: conversations dropping out at the start (export one if it happens again; was the
   Desk Lab running?); "what is it" left to Apple's routing decision; "Ty" as TAI's name while talking over him; a full
   shelf refuses a lift; an unnamed object kept as "Object kept ⟨date⟩".

## Carried from v6.8.7.3

The whole list is in the [v6.8.7.3 RESUME](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md#carried-to-v6874). In this
build's scope (D7): slow looks (D1, D4), conversations dropping out at the start (D1), the composer's line (D1).
Parked, unchanged: "more sides", "where do I start?", name suggestions, `desk-select`, the other loose ends.
**Grid modernization stays OPEN and is not this build's work** (Ty and the planner).

## Owner-accepted exceptions (1–8 carried unchanged from v6.8.7.2; 9–12 added at the v6.8.7.3 close)

1. Native Hands on real Chrome was not demonstrated on Ty's Mac (LocAI Browser replaces it).
2. Gate 8 real parking booking: deferred, not run.
3. Shortcut creation: deferred.
4. Apple model retained-history and image-token accounting: unknown.
5. Model eval case 1 (arithmetic): both models missed it; informational only.
6. R3's stricter assertion in `v686-iphone-senses.ts`, and display capture cropped to the window.
7. Exceptions inherited from v6.8.6.6.
8. **apple-bridge `v683.b.apple_end_to_end`** failed only on Ty's Mac (it read his real Pocket voices; made hermetic in Desk Checkpoint 1, kept by Ty's answer).

9. **`desk-2` on `bb9a2bd6`: 4 pass, 3 fail, 3 not run (issue #101), sorted by Ty on 2026-11-15:**
   - `desk2-what-is-this` (`LOOK_NOT_IN_ACTIVITY`): Ty repeated it by hand on `bb9a2bd6` and the look worked.
     **Owner-confirmed by hand.** The probe's result is attributed to answering before TAI's turn finished; not proven.
   - `desk2-look-switch` (not run): Ty turned the switch off by hand and no look was taken. **Owner-confirmed by hand.**
   - `desk2-hand-to-tai`: worked by hand, very slow. **Owner-accepted.**
   - `desk2-sides` (`NO_SIDE_ADDED`: 26 tried, 0 added, 23 no foreground): "more sides" does not work yet.
     **Owner-accepted debt.**
   - `desk2-where-to-start` (no desk look or decision recorded) and `desk2-names` (no suggestion): unproven on Ty's Mac.
     **Owner-accepted debt.**
10. **The three `desk-1` steps that never ran** (`desk-objects`, `desk-pickup`, `desk-replay`), **and `pickup-b` not re-run
    after the rework: owner-accepted.**

11. **`evals-package-build` fails on the sandbox VM only** (sandbox CI on `609c6f4e`, not the milestone grid): the VM has the Command Line Tools, not full Xcode, so the build reports `plugin for module 'TestingMacros' not found` (`xcodeUsed: false`). Environment, not code; Ty will address the VM separately.

12. **The milestone full grid did not complete on v6.8.7.3; Ty accepted both failed attempts** (attempt 1, run 43734884754:
    provisioning; attempt 2, run 43738723676: native preflight `screen-geometry Swift compile failed`, cause unclassified).
    Both stay NOT RUN / INCOMPLETE evidence. The grid modernization effort **remains OPEN** and is carried to v6.8.7.4.

**Inherited:** five Linux-only script test failures (`brand-check`, `check-auth-invariant`, `grok-pwa-plugin`,
`with-app-env`, `write-atomic`). **Environment only:** `gallery-radial-preview` needs commit `94815e99` (shallow clone);
Swift files are NOT RUN without `swiftc`.

Full text: [v6.8.7.1 RESUME at close](docs/build-contract/v6.8.7.1/RESUME_AT_CLOSE.md#owner-accepted-exceptions).

## Escalations for the one milestone run

- **Gates 1–3 (final run):** the quick lane ends **ESCALATED, not a pass**: E1 (`src/utils/bench/suites.ts` gained
  `V6874_REGRESSIONS`), E4 (about 868 s selected against 240 s; 102 protected tests ran and pass, the rest deferred),
  E2/E3, and 18 `scripts/probe/probes/onit-a-*` files UNCOVERED by a bundled test (they have script tests:
  `onit-a*.test.mjs`). The deferred and changed tests were then run by hand: 123 files, 112 pass, 5 need Swift, the rest
  are the inherited failures below. Details: [GATE_3](docs/build-contract/v6.8.7.4/GATE_3.md#verified-on-linux-gates-13-together-final-run).
- **Inherited, failing the same way on untouched `main`:** `tai-persona-registry.tsx` (now only the second "You are TAI"
  in `scripts/probe/probes/pickup-routing-cost.mjs`; left alone because the one-line fix would change what that probe
  sends to Apple's model), `v686-macos27-readiness.ts`, `v6873-desk-routing.ts` (two cases), `tai-vision-evidence.tsx`,
  `tai-native-rail.tsx` (does not build), and the files that need Swift.
- **E4 (Gate 0), E3, E2:** as recorded at Gate 0 (`scripts/tai-store/telemetry.mjs`, `triggers/nextConversation.ts`
  protected; `insights/targets.ts` no direct test). Gate 1 adds `scripts/tai-store/turn-measures.mjs`, imported by the
  protected `telemetry.mjs`.
