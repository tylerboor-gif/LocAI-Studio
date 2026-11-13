# v6.8.7.3 — Pick It Up

**IN DEVELOPMENT · NOT RELEASED · NOT QUALIFIED.** Base: `main` at `25e25e69d6082664695091c88fc5635abeda23ca` (the
v6.8.7.2 merge). Branch `claude/brave-fermat-w9igus`.
Plan: [build plan](docs/build-contract/v6.8.7.3/LocAI_v6_8_7_3_PICK_IT_UP_BUILD_PLAN_2026-11-13.md) (revision 2).
Previous build's status at close: [v6.8.7.2 RESUME](docs/build-contract/v6.8.7.2/RESUME_AT_CLOSE.md).

## State

| Gate | State |
|---|---|
| 0 Debts and housekeeping | Done on Linux. [Cleanup](docs/build-contract/v6.8.7.3/GATE_0_CLEANUP.md) · [debts](docs/build-contract/v6.8.7.3/GATE_0_DEBTS.md). Archive branch: `archive/evidence-pre-v6873` (stays a branch; never merged). |
| 1 Conversation (D1, D9) | Done on Linux. [Gates 1–2](docs/build-contract/v6.8.7.3/GATES_1_2.md) · [barge-in and probes](docs/build-contract/v6.8.7.3/GATE_1_BARGEIN_AND_PROBES.md). |
| 2 Memory and the Mac-side store (D2, D3) | Done on Linux. [Gates 1–2](docs/build-contract/v6.8.7.3/GATES_1_2.md) · [screen and skills](docs/build-contract/v6.8.7.3/GATE_2_MEMORY_SCREEN_AND_SKILLS.md). |
| 3 Say, and source pills (D4, D5) | Done on Linux. [Gate 3](docs/build-contract/v6.8.7.3/GATE_3.md). |
| A | **Run by Ty on `9ea94cd6`** (12 pass, 4 fail). Receipts read, fixes pushed: [Checkpoint A](docs/build-contract/v6.8.7.3/CHECKPOINT_A.md). The fixes are not yet proven on Ty's Mac. |
| 4 Desk Lab performance (D6) | Done on Linux. [Gate 4](docs/build-contract/v6.8.7.3/GATE_4.md). |
| 5 The replicator (D7) | **In progress** on helper branch `gate5-replicator` (worktree `.claude/worktrees/gate5-replicator`, not pushed). See "Gate 5". |
| 6 Keeping objects (D8) | **Store half done** ([store](docs/build-contract/v6.8.7.3/GATE_6_STORE.md)): files under `.locai/tai/objects/`, routes, page client, phrases, `pickup-objects` probe. The Keep button, the drawer and the voice hooks wait for Gate 5's stage. |
| 7 Close | Not started. |

Nothing new is proven on Ty's Mac. No candidate is named.

## Continue here (for a fresh session)

1. **Merge Gate 5** when its helper branch is finished: `git merge gate5-replicator` (expect small conflicts in
   `scripts/probe/probe-list.json`, `scripts/probe/pickup-desk.test.mjs` and `scripts/locai-tai-services.mjs`; the
   Gate 6 store already added `pickup-objects` at the end of `pickup-b`). If the branch is gone, the list under
   "Gate 5" is the work.
2. **Wire Gate 6's UI** onto the stage: a Keep button on the expanded replica, "keep/save" by voice
   (`objectIntentOf` in `src/utils/tai/objects/objectIntents.ts`), "show me my ⟨name⟩", "forget this object", and a
   "Kept objects" drawer (delete each, "Clear all" with a confirm from the blocks) using
   `src/utils/tai/objects/keptObjects.ts`. Mounted tests. Then `GATE_6.md`.
3. **Gate 7** (below), then call Owner Checkpoint B.
4. **Read sandbox-ci** for the newest push. It is the first compile of this session's Swift change
   (`Voice/BargeIn.swift`, `recognitionLed`) and the first run of its Swift scenarios (`tests/support/voice-bargein/`:
   Y5, Y12–Y14, and the `led` word probes compared with `interruption-words.mjs`). If a scenario disagrees, fix the
   rule in one place and its twin. Known and inherited there: `evals-package-build` (no Swift Testing macros).
5. Run `npm run test:quick` before each push (needs `git fetch --depth=200 origin main` once in a fresh clone).

### What Ty should re-check after pulling (Checkpoint A, second pass)

1. Say "think hard about it" on a question: the stage says "Thinking harder (Apple's private cloud)".
2. Have two short conversations, wait half a minute, then ask "what did we talk about last time?": the answer names
   the date.
3. Talk over TAI under each setting; say just "stop" or "wait". If it still fails, export that conversation: its
   record now says how each attempt was decided.
4. If Apple's voice still speaks first, export that conversation: "Reply voice" now says why Pocket was late.
5. `npm run probe -- --stage pickup-a --sha $(git rev-parse HEAD)` once more (for the Say step, wait for the voice
   before pressing Enter).

## Gate 5: what existed at the start of this session, and what the helper branch is building

**Built and tested on Linux**

| Piece | Where |
|---|---|
| Six replica gestures (move, rotate, loupe, dock, dismiss, flip); nothing triggers on a hand at rest | `src/utils/tai/senses/replicaGestures.ts`, `tests/live-session/v6873-replica-gestures.ts` |
| Cut-out plan: the object touching a hand is chosen, the hand trimmed away | `scripts/tai-native/Senses/ObjectCutout.swift`, `tests/support/object-cutout/main.swift`, `tests/live-session/v6873-object-cutout.ts` (Swift only; runs on the sandbox Mac) |
| The lift in LocAI Senses: module `objectLift`, ops `standby`, `release`, `lift` (one full-resolution still, Vision foreground mask, hands found in that same still, PNG with transparency, in memory only) | `scripts/tai-native/Senses/ObjectLiftModule.swift`; consent rule in `scripts/tai-native/consent.mjs` (uses the Desk Lab's `desk-lab` grant) |

**Left to build (D7 in the plan is the spec)**

1. **Fixture twin** for `objectLift` in `scripts/tai-native/fixture-senses.mjs` and `fixture-broker.mjs` (a small fixture
   PNG; behaves: nothing-in-hand, camera-gone), then add `'objectLift'` to the module list in
   `tests/live-session/tai-native-broker.ts`.
2. **Page client** `src/utils/tai/senses/objectLift.ts`: `standby`, `release`, `lift` through `nativeInvoke`, with the
   per-use `desk-lab` grant. Check how `startDeskRun` gets its grant; a lift during a run may need its own grant or the
   launcher may need to let the running Desk Lab's grant cover it. Decide the safer way and test it.
3. **Lift on expand.** In a `session.onGesture` listener for `'expand'` (`src/utils/tai/senses/deskSession.ts`): call
   `lift`. If nothing is in hand, TAI says "I don't see anything in your hand" and expand does what it does today.
4. **The replica layer.** Mount as `children` of `DeskStage` (`src/components/desklab/DeskStage.tsx`, the
   `[data-desk-overlay]` layer). Feed `ReplicaGestureTracker` from `DeskSession.frame()` while a replica is on the stage.
   State: position, scale, rotation, selected, expanded, loupe, shelf (up to three), front and back.
5. **The moment.** Scan line over the object's box in the preview (the lift result has `box`), the cut-out peels off
   with a glow and grows onto the stage, TAI's orb turns to it, a quiet sound cue (off when LocAI is muted). Reduced
   motion gets a simple fade.
6. **Flip pairing.** After a lift, a second lift of the turned object pairs as front and back.
7. **TAI looks when it's expanded.** Expanding is the consent moment: that one still goes down the existing look path
   (`src/utils/tai/senses/look.ts`), with the line "TAI is looking at this object." Analysis beside the replica.
   Callouts: text Vision reads and parts TAI names, pinned as labels; pinching a label has TAI say more. Voice while
   expanded: "what is this?", "read the label". The look path must fire only on expand (a test and a probe step).
8. **Two cameras.** One `Select`: "Close-ups: Desk webcam · iPhone". iPhone in warm standby during the session
   (`objectLift.standby`), its picture shown only as a small inset during a lift and while a replica is expanded. If the
   iPhone finds nothing in hand or isn't connected, fall back to the desk webcam's still and say so in one line. If
   standby costs too much (probe), start it on demand and show "Getting the close-up…".
9. **Privacy copy** on the Desk Lab changes, in plain words: frames stay on the Mac and aren't saved; a still reaches
   TAI only when Ty expands an object; nothing is kept unless he says to keep it. Also update the `desk-lab` consent
   wording in `consent.mjs` ("Nothing is saved or sent to a model" is no longer true once D7 ships).
10. **Tests:** mounted tests of the stage with the twin; the look-only-on-expand test. **Probes for `pickup-b`:** iPhone
    standby cost, time from gesture to still per camera, the webcam's frame rate with standby on, a lift on Ty's desk
    (still taken, object found, cut-out size, time from gesture to replica), each new gesture recognised once, the look
    path fired only on expand.
11. Release-notes line: edges around fingers are rough in this first version.
12. Write `docs/build-contract/v6.8.7.3/GATE_5.md`.

## Gate 6 (D8): store half done

What exists is in [GATE_6_STORE.md](docs/build-contract/v6.8.7.3/GATE_6_STORE.md). Left: the UI wiring in "Continue
here" 2, and the `pickup-b` steps for kept, recalled, deleted on the real stage.

## Gate 7, not started

- Version 6.8.7.3 in `package.json`; release notes; `BUILD_STATE.md` (not yet updated for this build) and this file true.
- Reports in `docs/build-contract/v6.8.7.3/` (each folder must stay under 400 KB; `npm run check:artifacts`).
- A 10-step hands-on list for Ty. `pickup-b` must hold everything in `pickup-a` plus the Desk Lab steps (it does today;
  add Gate 5 and 6 steps). Add `pickup-a` / `pickup-b` to `docs/PROBE_KIT.md`'s stage list.
- Then Owner Checkpoint B. Never dispatch the milestone grid or merge; Ty does both.

## Loose ends

- Quick lane on `ded5ec8a` + the triggers-test fix: every selected test passes on Linux except the Swift-compiling
  files (NOT RUN: no Swift here). Escalations: E1, E4, UNCOVERED (`pickup-store-import.mjs`,
  `scripts/qualification/v687-desk-visual.mjs`).
- `preflight` still fails on 5 "removed" claims from the v6.8.7.2 Ollama removal (Question 2 below). The 30 undeclared
  claims are declared.
- `scripts/qualification/v6863-ui-interactions.cjs` drives the old stepped automation builder. Nothing runs it.
- `apple-bridge` is to be retired once Ty confirms talking over TAI works (his answer to the old question 6).
- A Say with no LocAI window open: a later build (Ty's answer to the old question 7).
- sandbox-ci for `9ea94cd6` ended with no log (the runner went away). No sandbox result exists for this session's pushes yet.

## Questions for Ty

1. **Apple's voice at the start of a session.** Not fixed yet, on purpose: the record didn't say why Pocket was late.
   It does now. After pulling, if it happens again, export that conversation and attach it. Memory was tight during
   your run (2.4 GB available), which is the likeliest cause; shutting the sandbox Mac down during voice use should help.
2. **Five old Ollama claims.** The claims register still lists four `v6833.ollama.*` claims and `governor.evidence`
   for test files that no longer make them (Ollama was removed in v6.8.7.2). Bringing the register fully up to date
   means marking those five as retired. May I retire them? (It touches `suites.ts`, which the milestone run covers.)
3. **The probe-only memory route (old question 13), in plain words.** To prove "an unused memory fades after 30 days"
   without waiting 30 days, the memory probe asks LocAI to age one memory. LocAI only agrees for a memory the probe
   itself just created and marked; it can't touch a real memory. Keeping it means every later check-up of memory can
   prove fading on your Mac. Removing it means that proof needs a 30-day wait or a special build. It is left in, as
   built. Say if you'd rather have it behind a setting.
4. **Kept objects.** "Show me my ⟨name⟩" brings back a kept object only when one matches; otherwise it means what it
   meant before ("show me my calendar"). And "forget this object" acts on the replica on the stage. Say if either
   should differ.

Answered at Checkpoint A (see the [report](docs/build-contract/v6.8.7.3/CHECKPOINT_A.md)): the old questions 1 and 3–15.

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
- **E2/E3:** `scripts/tai-store/telemetry.mjs`, `scripts/tai-store/triggers.mjs` (the Say action, late reminders), `scripts/tai-native/consent.mjs` (objectLift), `scripts/locai-tai-services.mjs` (kept-objects routes), `scripts/heal/remote-lane.mjs` (checkpoint zip), cloud lanes, memory store, the quota read, preference modules.
- **Deleted code:** `scripts/check-current-authority.py` (paperwork script, D10).
