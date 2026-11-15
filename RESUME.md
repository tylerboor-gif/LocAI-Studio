# v6.8.7.4 — On It

**GATE 0 BUILT · STOPPED AT CHECKPOINT 0 · NOT RELEASED · NOT QUALIFIED.** Base: `main` at
`2cb96156888588eb819277d4ad2be8da2eb226b0` (the v6.8.7.3 merge, PR #110). Branch `claude/locai-v6-8-7-4-gate-0-546rz2`.
Plan: [build plan](docs/build-contract/v6.8.7.4/LocAI_v6_8_7_4_ON_IT_BUILD_PLAN_2026-11-15.md).
Gate 0 report: [GATE_0](docs/build-contract/v6.8.7.4/GATE_0.md).
Previous build's status at close: [v6.8.7.3 RESUME](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md).

## State

Version still 6.8.7.3 in `package.json` (it becomes 6.8.7.4 at Gate 7). Gate 0 (D0, "measure first") is built and
checked on Linux only. **Nothing of Gate 1 is built. Do not start it until Ty brings targets from the planner.**

| Part | State |
|---|---|
| Turn record: named waits, picture captured, each brain's request, the voice's request, Qwen's reading time and cached tokens, why a reply wasn't heard | Built. The acknowledgment time has a field and no writer (the acknowledgment is Gate 1). |
| Check-up: "Answers from the web", Qwen's "Follows instructions", "Stays fast", five questions per skill, export with scores and times | Built. The Swift side compiles only on a Mac: unproven until `onit-0`. |
| Desk Lab: per-second rows batched; a health reading every five seconds, marked in Health's "Over time" | Built. |
| Health: "Feels fast" card, with "Run the speed check" | Built. Targets are the plan's provisional ones. |
| Probe stage `onit-0` | Built. **Waiting for Ty to run it.** |

## Continue here (for a fresh session)

1. **Checkpoint 0 is a full stop.** Ty runs `onit-0` (command below), takes the receipt to the planner, and comes back
   with targets. Read the receipt from issue #101 yourself: `npm run probe:verify -- --sha <tip> --stage onit-0`.
2. Then set the targets in `src/utils/tai/insights/targets.ts` (drop `provisional`) and start Gate 1 (D1, the floor).
3. Never merge, never dispatch the milestone grid, never claim owner-Mac acceptance from Linux. **Leave the test grid
   alone** (`milestone-full-grid.yml`, the quick lane's selection logic, `docs/TEST_DISPOSITION.md`): Ty and the planner
   are analysing it separately.
4. Gates 1–4 suit Fable; 5–7 suit Opus. Delegate inventories, conversions, test runs and reports to subagents.
5. Swift on Linux and replaying a desk clip: see the [v6.8.7.3 RESUME](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md#continue-here-for-a-fresh-session).

**Ty's command for Checkpoint 0** (GitHub Desktop: this branch, Pull origin; restart LocAI; start Qwen):

```bash
npm run probe -- --stage onit-0 --sha $(git rev-parse HEAD)
```

It asks him once to press **Run the speed check** on Health's "Feels fast" card (thirteen questions, spoken aloud,
about five minutes), then runs a quick check-up (longer than before: five questions per skill).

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

1. **"Stays fast".** The plan says to measure the whole turn through the production path. A check-up runs silently in
   the launcher and cannot speak a turn, so the skill's verdict now comes from your **real turns** (the same first-words
   time Health shows, in seconds, same speed bands), and the speed check on Health is what runs real turns on demand.
   Is that the reading you and the planner want, or should a check-up itself speak a few test turns aloud?
2. **Qwen's "Follows instructions".** From the code it looks like the check-up's fault (Qwen was never told the
   allowed values). `onit-typed-output` settles it on your Mac. If it says the model, the planner decides what follows.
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

- **E4 (Gate 0):** the change is wide (the turn pipeline's files), so the quick lane's selection is about 637 s against its
  240 s budget: it ran 79 protected tests (all pass) and deferred 73. The deferred files were run by hand on Linux
  afterwards. They pass except these, which fail the same way on untouched `main` (inherited, not Gate 0's):
  `tai-persona-registry.tsx` (`pickup-routing-cost.mjs` and `noticer.mjs` are not in the instruction registry; a second
  "You are TAI" in `pickup-routing-cost.mjs`), `v686-macos27-readiness.ts`, `v6873-desk-routing.ts` (two cases),
  `tai-vision-evidence.tsx`, `tai-native-rail.tsx` (does not build), and the files that need Swift.
- **E3:** `scripts/tai-store/telemetry.mjs`, `src/utils/tai/triggers/nextConversation.ts` (protected; their protected tests ran and pass).
- **E2:** `src/utils/tai/insights/targets.ts` (no direct test; its transitive set ran).
- **E1:** none (no broad file changed; new tests are script tests or sit in files already registered).
