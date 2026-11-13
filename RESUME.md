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
| 2 Memory and the Mac-side store (D2, D3) | Done on Linux. [Gates 1–2](docs/build-contract/v6.8.7.3/GATES_1_2.md) · [screen and skills](docs/build-contract/v6.8.7.3/GATE_2_MEMORY_SCREEN_AND_SKILLS.md). |
| 3 Say, and source pills (D4, D5) | Done on Linux. [Gate 3](docs/build-contract/v6.8.7.3/GATE_3.md). |
| A | **Ready to call, not called yet.** Ty has not been given the command. See "Continue here" 1. |
| 4 Desk Lab performance (D6) | Done on Linux. [Gate 4](docs/build-contract/v6.8.7.3/GATE_4.md). |
| 5 The replicator (D7) | **Partly built.** See "Gate 5: what exists and what is left". |
| 6 Keeping objects (D8) | Not started. |
| 7 Close | Not started. |

Nothing is proven on Ty's Mac. No candidate is named.

## Continue here (for a fresh session)

1. **Call Owner Checkpoint A.** Tell Ty, in plain words: pull the branch in GitHub Desktop, restart LocAI, open LocAI in
   the browser once (that copies his conversations and settings to the Mac), then run
   `npm run probe -- --stage pickup-a --sha $(git rev-parse HEAD)`, try the hands-on list below, and type
   "receipts are in". Then keep building; do not wait.
2. **Read sandbox-ci** for the newest push (`.github/workflows/sandbox-ci.yml`, runner `locai-sandbox`; it may be queued
   while Ty uses the Desk Lab). It is the first compile of this build's new Swift. Fix what it names, one thing at a time:
   - `Senses/PrivateCloudQuotaModule.swift` (written from Apple's documentation, never compiled);
   - `Senses/ObjectCutout.swift`, `Senses/ObjectLiftModule.swift` (never compiled);
   - `Senses/AnalysisRate.swift` and the joints-only `HandPoseModule.swift`;
   - the retained-turns count in `AppleModelModule.swift`; `voiceOnsetAt` in `Voice/BargeIn.swift`.
   Known and inherited there: `evals-package-build` fails (the sandbox Mac has no Swift Testing macros).
3. **Finish Gate 5, then Gate 6, then Gate 7** (below). Push at every gate. Run `npm run test:quick` before each push.
4. **Read Ty's `pickup-a` receipt from issue #101** when he says "receipts are in" (`npm run probe:verify`).
   `pickup-routing-cost` decides the routing arrangement: if `over150ms` is true, make `prescreen` the default in
   `loadRoutingArrangement` (`src/utils/tai/localBrain.ts`) and record which arrangement shipped.

### Checkpoint A hands-on list (give this to Ty with the command)

1. Ask TAI "What about a minor chord progression makes us the listener feel sad", then "Like a minor key in a song."
   Both should get real answers.
2. Say "think harder" on a question. The stage should say "Thinking harder (Apple's private cloud)".
3. Decision Lab › Health and the Routing tab: a line says how much of Apple's private cloud is left.
4. Tell TAI something about a project twice, in two sessions. Open TAI Activity › memory and look for it as "Noticed",
   then "Known".
5. Ask "what did we talk about last time?" and expect a date in the answer.
6. Clear the browser's site data, reopen LocAI. Conversations and TAI's settings should still be there.
7. Build an automation "Say 'stand up'" a minute ahead, in any order of When, If and Do. Hear it. Press Stop during one.
8. Ask something that needs the web. Sources appear as pills under the reply; no web address is spoken.
9. Talk over TAI under each interruption setting.

## Gate 5: what exists and what is left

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

## Gate 6 (D8), not started

- Keep: "keep this object", "save this object", "keep ⟨name⟩", or "save" / "keep" while a replica is expanded; a Keep
  button on the expanded replica. "Remember…" always means a memory; "keep" and "save" always mean the object. The
  memory side already ignores keep/save phrases (`scripts/tai-store/noticer.mjs`, `memory/usage.ts`).
- Store under `.locai/tai/objects/` (cut-out, other side, name, TAI's notes, date). Never in git, never sent anywhere.
- "Show me my capo" brings one back. A "Kept objects" drawer with delete each and "Clear all" with a confirm from the
  blocks. "Forget this object" by voice. A delete removes the files.
- Store tests, phrase tests (keep/save versus remember), and `pickup-b` steps: kept, recalled, deleted, files gone.

## Gate 7, not started

- Version 6.8.7.3 in `package.json`; release notes; `BUILD_STATE.md` (not yet updated for this build) and this file true.
- Reports in `docs/build-contract/v6.8.7.3/` (each folder must stay under 400 KB; `npm run check:artifacts`).
- A 10-step hands-on list for Ty. `pickup-b` must hold everything in `pickup-a` plus the Desk Lab steps (it does today;
  add Gate 5 and 6 steps). Add `pickup-a` / `pickup-b` to `docs/PROBE_KIT.md`'s stage list.
- Then Owner Checkpoint B. Never dispatch the milestone grid or merge; Ty does both.

## Loose ends

- Quick lane on `758dd3e9` (Gates 0–3): only the two inherited failures, `tests/mounted-ui/tai-tuning-workspace.tsx` and
  `tests/mounted-ui/tai-companion.tsx` (both expect the "TAI Diagnostics" view v6.8.7.2 moved). Fix their expectations
  or list them for Ty. The quick lane was **not** re-run after Gate 4 and the Gate 5 pieces were merged; run it.
- `preflight` fails on about 30 undeclared v6.8.7.2-era test claims (inherited; Question 11).
- `scripts/qualification/v6863-ui-interactions.cjs` drives the old stepped automation builder; it will fail if run.
- `docs/TEST_DISPOSITION.md` section counts were not bumped for this build's new test files.
- Helper worktrees under `.claude/worktrees/` are merged and can be ignored (not in git).
- sandbox-ci run 18 (`01d5f798`): typecheck, build, native builds, browser sim and Swift tests PASS; `evals-package-build`
  inherited failure; three stale expectations since fixed. Later runs were cancelled by newer pushes or still running.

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
12. **Check-up (D2).** On the Mac the two memory skills are scored by LocAI's checker, with Apple's model choosing what
    to keep, not by Apple's Evaluations. Do they count as check-up evidence?
13. **Probe route.** `pickup-memory` uses a launcher route that can age a memory, only if it carries the probe marker.
    Keep it in the shipping build, or only behind a setting?
14. **Desk Lab (D6).** If the page and LocAI Senses can't share the desk webcam, the Desk Lab shows the lower-quality
    Senses preview (about 12 a second). Acceptable as the normal view in that case?
15. **Desk Lab (D6).** The first time, the page briefly opens the default camera to learn the cameras' names. Acceptable?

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
- **E2/E3:** `scripts/tai-store/telemetry.mjs`, `scripts/tai-store/triggers.mjs` (the Say action), `scripts/tai-native/consent.mjs` (objectLift), cloud lanes, memory store, the quota read, preference modules.
- **Deleted code:** `scripts/check-current-authority.py` (paperwork script, D10).
