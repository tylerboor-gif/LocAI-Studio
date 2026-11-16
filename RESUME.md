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
| 1 (D1, the floor) | Built, Linux only: [GATE_1](docs/build-contract/v6.8.7.4/GATE_1.md). **One piece still in work: the acknowledgment in the Pocket voice** (synthesise once at warm-up, replay). D1.10 (Apple against Qwen on a picture) not built: needs new Swift. |
| 2 (D2, Qwen stops re-reading) | **In progress.** Diagnosis and the audit are done: [INSTRUCTION_AUDIT](docs/build-contract/v6.8.7.4/INSTRUCTION_AUDIT.md). Why the cache stops at 1,024: reuse is only from a checkpoint every 512 tokens, and the prompt first changes at the date-and-time line about 1,150–1,300 tokens in (the working-mode line is first and the capability list sits mid-persona). Being built: fixed + slow text first and unchanging, per-turn text moved to the final user message, the trim to about 3,000 characters, a `prime` request at warm-up, checkpoint settings, picture turns behind a Mac-only check, the check-up using the real prompt. |
| 3 (D3, continuity) | **In progress:** the handover note, threads (four hours), recall by topic. Still to do after it: the check-up skill "Picks up where you left off" and the `onit-a` steps for Gates 2 and 3. |

**How this session works:** the lead (Fable) designs and reviews; helpers build one slice each with a list of files
they own. Work-in-progress commits are pushed often and say "not a candidate". A gate is done when its report is in
`docs/build-contract/v6.8.7.4/` and the quick lane has been run.

## Continue here (for a fresh session)

1. Read this file, `docs/HOUSE_RULES.md`, the build plan, and the gate reports in `docs/build-contract/v6.8.7.4/`.
2. Finish the gate marked in progress above, push, then the next. Stop at Owner Checkpoint A with the `onit-a` command.
3. Never merge, never dispatch the milestone grid, never claim owner-Mac acceptance from Linux. Never rebase or
   force-push. **Leave the test grid alone** (`milestone-full-grid.yml`, the quick lane's selection logic,
   `docs/TEST_DISPOSITION.md`): Ty and the planner are analysing it separately.
4. Gates 1–4 suit Fable; 5–7 suit Opus. Delegate inventories, conversions, test runs and reports to subagents.
5. Swift on Linux and replaying a desk clip: see the [v6.8.7.3 RESUME](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md#continue-here-for-a-fresh-session).
6. Ty is not a coder: plain English, he only pulls in GitHub Desktop and runs commands given to him.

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

**New at Gates 1–2 (2026-11-16):**

- **A. The acknowledgment on a light turn.** The plan says 1.2 s for every turn. Apple's floor is about 2.7 s, so
  every light turn would get "Thinking about that." before a two-word answer. Built: a light turn gets one only if it
  passes 3.0 s (your target) or Apple hands it up. Is that right?
- **B. Deep follow-ups and Apple's private cloud.** A follow-up to a Qwen answer now goes straight to Qwen with no
  routing decision (that is what removes the 1.5 s). So a deep follow-up no longer goes up to the private cloud by
  itself; "think harder" still does, and so does a non-answer from Qwen. Acceptable?
- **C. Replies replaced before any sound** are counted on their own line and left out of the "never heard" share
  (nothing had been said). Agree?
- **D. Apple against Qwen on a picture (D1.10).** Apple's model cannot be handed a picture through anything LocAI has.
  It needs a new piece of Swift that cannot be compiled or proven from Linux. Write it blind for you to try, or leave
  it for a later build?
- **E. The check-up never used Qwen's real prompt** (a 90-character stand-in), so "check-up unchanged" could not see a
  bad trim. Gate 2 makes it use the real prompt where that is a small change; the comparison then starts from a new
  check-up on your Mac, not from `onit-0`.
- **F. Conversations dropping at the start:** measured only. A possible cause in the code (any error event from LocAI
  Voice, even a harmless one, ends the conversation) is not fixed until `onit-a` names it.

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

- **E4 (Gate 0):** the change is wide (the turn pipeline's files), so the quick lane's selection is about 637 s against its
  240 s budget: it ran 79 protected tests (all pass) and deferred 73. The deferred files were run by hand on Linux
  afterwards. They pass except these, which fail the same way on untouched `main` (inherited, not Gate 0's):
  `tai-persona-registry.tsx` (`pickup-routing-cost.mjs` and `noticer.mjs` are not in the instruction registry; a second
  "You are TAI" in `pickup-routing-cost.mjs`), `v686-macos27-readiness.ts`, `v6873-desk-routing.ts` (two cases),
  `tai-vision-evidence.tsx`, `tai-native-rail.tsx` (does not build), and the files that need Swift.
- **E3:** `scripts/tai-store/telemetry.mjs`, `src/utils/tai/triggers/nextConversation.ts` (protected; their protected tests ran and pass).
- **E2:** `src/utils/tai/insights/targets.ts` (no direct test; its transitive set ran).
- **E1:** none (no broad file changed; new tests are script tests or sit in files already registered).
