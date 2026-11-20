# v6.8.8 Block D, step D1R: capture from the hand - report

**Status.** Built on the branch, checked on Linux only; Swift NOT compiled in the Linux container; nothing is owner-Mac acceptance; Checkpoint D1R pending.

**Candidate commit:** the branch tip at this gate's push (named in the session report; a commit cannot name itself).

### What happened at Checkpoint D1 on bbcd6612

Ty's Mac, issue #101, stage `desk-3`.

- `desk3-capture` FAIL `FEWER_THAN_THREE_CAPTURED`: 2 captures, both started by the button, `startedByPickup` 0.
- Both ended idle at 30 s on "Raise it". Tried 0, kept 0.
- In the same run LocAI Senses tried 42 views (desk-side rows): `palmsUnder1` 20, `palms1To4` 2, `palms4To12` 15, `palmsOver12` 5.
- `medianHandShare` 0.88, `medianSharp` 5.39. Difference under 0.02: 5; 0.02 to 0.08: 3; over 0.08: 3.
- `desk3-turntable` NOT RUN.
- Ty could not do most of the probe's steps.

Ty's decisions, 2026-11-20:

- Capture happens in the hand, before any copy exists. The copy is made from the views.
- A reliable way to discard is required.
- Pointing to select, pointing to lift and the existing gestures stay as they are.

### The causes, each confirmed in code

- **A.** `ReplicaStage.addView` and `viewMissed` returned without counting when the view's object number was not the enlarged copy's (`c.number !== objectNumber`). `DeskWatch.deskSide` took the view's number from a map filled by desk memory's "removed" events (`pickups`). The copy's number came from pointing. `objectPickedUp` compared the same two numbers, so a pick-up never started a capture.
- **B.** `HandPoseModule.swift` held one tracker (`sides`). It was replaced on every "removed" event, and dropped on relearn, on new corners and when desk memory relearned by itself.
- **C.** `DeskSides.feed` followed the palm nearest the tracker's last place, starting from where the object lay. It never asked whether that hand held anything.
- **D.** `.replica-capture` in `src/styles/78-ui-blocks.css` was white text on `rgba(0, 0, 0, 0.74)` with a blur. Its small lines were dimmed (opacity 0.85 and 0.9, 12 to 13 px).
- **E.** With a palm length, `deskSideCut` judges size, sliver and the desk rule against the hand. `restArea` only gives `ratio`.
- **One more, found while confirming B.** The tracker was fed inside `deskFrame`, which runs only when four corners are marked. So a capture needed a marked work area. It no longer does (`heldFrame`).

### What was built

1. **One identity.** A capture is its own object. LocAI Senses gives it an id from its own range, 300001 on (`DESK_HELD_ID_MIN`; `HELD_ID_MIN` in the twin; `CAPTURE_ID_MIN` on the page). Tries are counted for the capture by that id (`ReplicaStage.captureFor`). No desk object's number is compared anywhere. A late try of a capture that ended is never counted for the next.
2. **Start.** One control on the preview, "Capture what I’m holding" (`ReplicaStage.startCapture`), or the C key while the Desk Lab is showing (not while typing in a field, not with a modifier key).
   - It is offered whenever the camera runs (not for a replayed clip) and no capture is on.
   - Nothing has to be selected, lifted or enlarged. An enlarged copy is shrunk out of the way.
   - The preview then says "Capture started · set it down or open your hand to finish".
   - If the stage and the shelf are both full it does not start. The preview says "The shelf is full. Let a copy go before you capture another."
3. **LocAI Senses.** `desk {do: "capture", on: true, from: "hand"}` makes a new tracker, `DeskHeld` (`scripts/tai-native/Senses/DeskMemory.swift`), with no at-rest area (palm sizing only). It answers `{capturing, object, hands}`.
   - Anything else with `do: "capture"` ends the capture that is on.
   - No "removed" event, relearn or new work area makes, replaces or ends it. It is made in one place, the capture command.
   - It runs with or without a marked work area.
   - Each analysed frame carries `held {object, following, lost, views}`. Each try's `deskSide` carries `held`, `following`, `hands`.
4. **The right hand.** No hand is followed at first. Every hand in view is tried, and the hand whose cut finds something that is not hand is followed (`deskHeldPick`). A hand "holds something" when the cut found something and it is not mostly hand (`DeskSideFound.held` in `DeskVision.swift`).
   - With two such hands, the one with the longer palm wins (the one raised toward a camera that looks down).
   - Until one does, the prompt is "Hold it up to the camera." A hand that holds nothing is never followed.
   - Each frame the followed hand is the palm within 2 palm lengths of where it was (`DESK_HELD_FOLLOW_PALMS`).
   - Gone for over 1 s (`DESK_HELD_LOST_MS`), it is lost and counted. The preview says "I lost your hand. Bring it back into the picture." After that a hand is followed again only once its cut finds something held. Another hand is never taken for it by being nearest.
   - Three tries in a row in which the followed hand held nothing: it is no longer followed (`DESK_HELD_MISSES`).
   - The 2, the 1 s and the 3 are first values.
5. **Steps as before.** Raise it (1 view), turn it round (8), turn it over (3). The four gates and their values are unchanged (sharp 1.5, short side 48 px, hand share 0.85, difference 0.08). The first kept view is the front. Because the front now comes from the capture, LocAI Senses' cap went from 11 to 12 (`DESK_CAPTURE_MAX`). The copy's cap is still 12 views.
6. **End.** Which end it was is recorded on the `desk-capture` row.
   - `released`: after at least one kept view, 3 tries in a row in which no hand held anything (`CAPTURE_RELEASED_TRIES`).
   - `full`: 12 views.
   - `idle`: no new view for 12 s (`CAPTURE_IDLE_MS`) on a step. "Turn it round" moves to "turn it over", and after that it ends. "Raise it" gives up after 30 s.
   - `handGone`: added here, NOT in the kickoff. After at least one kept view, no hand in the picture at all for 6 s (`CAPTURE_GONE_MS`). Reason: when Ty sets it down and takes his hand away there is no hand, so no try, so the three-tries rule cannot count. Without this he would wait up to 24 s.
   - The 3 and the 6 s are first values.
   - Also `discarded` and `stopped`.
7. **The copy.** When a capture ends with at least one kept view, a copy is made from the views (`origin: 'capture'`, beside 'lift' and 'kept'). It goes on the stage with its turntable showing. The copy that was there moves to the shelf.
   - It can be put on the shelf, kept with all its views (the existing 12 MB cap) and looked at by TAI (the view showing), like any copy.
   - With no kept view there is no copy. The preview says why in one line: "No copy was made: I never saw anything in your hand." or "No copy was made: no view was kept." plus the commonest reason's line.
8. **Discard, always on the preview.**
   - An ✕ on the prompt card for a capture in progress. It ends it and keeps nothing. The preview says "Capture discarded. Nothing was kept."
   - An ✕ on the turntable line for the copy on the stage (the same as "Let it go").
   - Escape for both: a capture first. Not while typing in a field. In the view enlarged 2×, Escape still returns to the lab.
   - "Let it go" in the chip row stays.
   - Note for Ty: Escape now lets go of any copy on the stage, kept or not.
9. **Legible prompts.** New file `src/styles/91-v688-d1r.css` (one import line in `src/index.css`).
   - The prompt card, the start control and the turntable line have a nearly solid backing (0.96) and full-contrast text. Light backing with dark text in the light theme, dark backing with white text in the dark theme.
   - No line is dimmed. The coaching line is 15 px.
   - The view kept last shows small (40 px high) beside the dots.
   - `78-ui-blocks.css` was not edited.
10. **Removed, not left beside the new route.**
    - `objectPickedUp`, `objectReturned`, `canCapture`, `CAPTURE_PICK_UP`, `viewsOf`, `copyOf`.
    - The `pickups` map in `deskWatch.ts`.
    - The "See more of it" button and its panel text ("Pick the object up to see more of it").
    - In Swift and the twin: `DeskSides`, `setDown`, `DESK_SIDES_RETURN_MIN/MAX`, `deskSidesLines`, `captureOn`, and `palmsSeen` in `HandPoseModule.swift`. So `lift` and `restPalm2` now always read -1 in the measuring row. `deskRestPalm` and `deskLift` stay as tested functions that nothing calls in the app.
    - The capture ending when the copy is shrunk, shelved or let go. A capture is no longer tied to a copy.
    - A copy lifted by pointing keeps its one picture.
    - Changed on purpose: while a capture is on, pointing does not select and a pick-up lifts no copy (the hands in view hold the real object or rest on something else).
    - Changed on purpose: the arrow keys and the previous / next buttons now go through every view of both sets (round, then turned over). Every view can be reached without a gesture. The rotate and flip gestures are as built.
11. **The twin.** Every change in `DeskMemory.swift` is mirrored in `scripts/tai-native/desk-memory.mjs` (`DeskHeld`, `deskHeldPick`, `deskHeldLines`, the constants).
    - `tests/live-session/v6873-desk-memory.ts` writes eight "held-" clips. It compares the tracker's lines and a new "K" line (`deskHeldPick`) with what `tests/support/desk-memory/main.swift` prints. The old "R" line (set down) is gone on both sides.
    - Swift was not compiled here, so `v6873.desk.swift_matches_the_twin` is NOT RUN on Linux. The sandbox Mac runs it.
12. **Probe stage `desk-3`, rewritten** (`scripts/probe/probes/desk3-capture.mjs`, `desk3-turntable.mjs`, `desk3-lib.mjs`, `scripts/probe/probe-list.json`; test `scripts/probe/desk-3.test.mjs`). Nothing depends on selecting, lifting, enlarging or a gesture, and a test pins that. The old instructions of `desk3-capture-measure` and `desk2-sides` now describe the new way.

    Part capture (about 6 minutes, no spend), steps as in `desk3-capture.mjs`:
    - First close spare browser tabs, and leave Desk Lab › Camera › Gesture sensitivity on Normal.
    - 1. Open the Desk Lab and press Camera › Start.
    - 2. Pick up object 1 and hold it up to the camera in one hand.
    - 3. Press the camera picture › Capture what I’m holding (or the C key).
    - 4. From here read the camera picture only and touch nothing: raise it, turn it slowly all the way round, turn it over.
    - 5. Set the object down and take your hand out of the picture. The window prints "object 1 of 3 done".
    - 6. Do steps 2 to 5 with object 2, then with object 3.
    - 7. Leave the last copy on the camera picture and the Desk Lab running, and come back to the window.
    - Question: when "object 3 of 3 done" has printed, type y and press Return (s and Return to skip).
    - PASS `CAPTURED_THREE` (three or more captures that made a copy with 4 views or more; each capture is its own object). FAIL `FEWER_THAN_THREE_CAPTURED`. NOT RUN `NO_CAPTURE_RECORDED`, `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`.
    - Metrics (`classifyCapture`): `captures`, `objectsCaptured`, `copies`, `tried`, `kept`, `medianViews`, `medianRound`, `medianOver`, `medianMs`, `maxMs`, `byButton`, `byKey`, `endedIdle`, `endedFull`, `endedReleased`, `endedHandGone`, `endedDiscarded`, `endedStopped`, `handsAtStart0`, `handsAtStart1`, `handsAtStart2`, `lost`, `neverFollowed`, `notHeld`, `views1..3`, `ms1..3`, one count per reason (`noForeground`, `onlyHand`, `mostlyHand`, `tooSmall`, `tooBig`, `blurry`, `sameView`, `noMask`), `medianSharp`, `medianHandShare`, `medianDifference`, `diffUnder002`, `diff002To008`, `diffOver008`, `palmsUnder1`, `palms1To4`, `palms4To12`, `palmsOver12`, `medianPalms`, `medianPalmsTooBig`, `medianBehind`.

    Part turntable (about 4 minutes, no spend), steps as in `desk3-turntable.mjs`:
    - The Desk Lab is still running from the part before, with the last copy on the camera picture.
    - 1. Press the right arrow key until the line at the bottom of the camera picture has shown every view and is back at the first.
    - 2. Press Keep (in the row under the camera picture; leave the name as it is).
    - 3. Press Let it go.
    - 4. Open Kept objects › What’s kept on this Mac.
    - 5. Press Put on the stage, on the object you just kept.
    - 6. Press the right arrow key again until every view has shown and it is back at the first.
    - 7. Press Camera › Stop and come back to the window.
    - Question: when you have done steps 1 to 7, type y and press Return (s and Return to skip).
    - PASS `KEYS_SHOWED_EVERY_VIEW_AND_RESTORED` (a captured copy with 2 views or more showed every view by key or button, and a copy put back from a kept object with 2 views or more was stepped). FAIL `NOT_EVERY_VIEW_BY_KEY`, `NO_KEPT_TURNTABLE_TURNED`. NOT RUN `NO_TURN_RECORDED`, plus the usual three.
    - Metrics (`classifyTurntable`): `steps`, `turnOvers`, `byGesture`, `byButton`, `copiesTurned`, `capturedCopiesTurned`, `copiesEveryViewByKey`, `bestViews`, `bestViewsByKey`, `keptSteps`, `keptViews`, `keptViewsSeen`.
13. **Layout test** `tests/mounted-ui/v688-desk-capture-layout.ts` (with `tests/support/desk-capture-layout/entry.tsx` and `run.mjs`). Headless Chrome at 1400 x 1100, the real Desk Lab and the app's stylesheet. It proves:
    - the start control, the prompt card (started line, prompt, dots, coaching line), the small kept view and the capture's ✕ are inside the preview's box and inside the window;
    - afterwards the turntable line, previous / next and the copy's ✕ are too;
    - pressing C with the page scrolled down starts the capture and brings the preview back into the window;
    - nothing about a capture is below the preview;
    - in the light and in the dark colour scheme, each block's backing is 0.9 or more solid and each line's contrast is 7 or more over a white and over a black picture, with no line dimmed.

### What was compiled where

Nothing in Swift was compiled in the Linux container. Swift changed in `scripts/tai-native/Senses/DeskMemory.swift`, `DeskVision.swift`, `HandPoseModule.swift` and the harness `tests/support/desk-memory/main.swift`. The first place it compiles is the sandbox Mac on the push (sandbox-ci), then Ty's Mac in the probe's `native-apps-build` step. TypeScript: typecheck and the production build ran in the container.

### Tests (Linux)

- Pre-push verdict: `npm run test:quick -- --pre-push` on this tree, before the merge with Gate C's push: PRE-PUSH PASS, the boot check (its build runs the typecheck) and 168 test files, 1 NOT RUN (needs macOS: it compiles Swift); 321 test files left to sandbox-ci on the push; for the milestone run: UNCOVERED `scripts/boot-check.mjs`, E1 `src/utils/bench/suites.ts`, UNCOVERED `tests/support/desk-capture-layout/entry.tsx`. The pre-push verdict only, never a quick-lane PASS for the whole change.
- Run on their own as well, all PASS: `tests/live-session/v688-desk-turntable.ts` (13 proofs), `v6873-desk-watch.ts`, `v6873-replica-stage.ts`, `v6873-desk-senses.ts`, `tests/mounted-ui/v6873-replicator.tsx`, `tests/mounted-ui/v688-desk-capture-layout.ts` (with Playwright and over DevTools), `scripts/probe/desk-3.test.mjs` and `desk-2.test.mjs` (17 tests).
- `tests/live-session/v6873-desk-memory.ts`: every JavaScript proof PASS; `v6873.desk.swift_matches_the_twin` NOT RUN here (no swiftc). The sandbox Mac runs it on the push.
- Typecheck PASS. Design-rules check PASS.
- Updated because the behaviour they described was replaced by this gate (none weakened; each was replaced by a proof of the new behaviour): the seven test files above and the probe test.
- After the pull that brought Gate C in: typecheck, the design-rules check, the boot check (62 views, PASS) and the touched Desk Lab and probe tests were run again on the merged tree, all PASS (`swift_matches_the_twin` NOT RUN, no swiftc). The full pre-push lane was not run a second time on the merged tree.

### Known weaknesses

- A hand resting on something (the mouse) "holds something" by the cut. If it is the only hand in view at the first try, or the only one in view after the followed hand is lost, it is followed and views of the mouse can be kept. With both hands in view at the start, the raised one (longer palm) wins. The receipt's `lost` and `handsAtStart2` show how often this could have happened. The ✕ discards.
- The longer-palm rule assumes the camera looks down at the desk.
- After a capture ends while the object is still in the hand, hand gestures are on again and can handle the new copy (handling a copy is D2).
- Escape lets go of any copy on the stage.
- The measuring switch's old cut `cropCaps` means nothing during a capture from the hand (no size at rest).
- If Ty rebuilds LocAI but an older LocAI Senses keeps running, a capture starts and no view ever arrives. The probe's `native-apps-build` step and the restart in the checkpoint cover it.

### What was not done

- Not touched, because they are D2 and U2: handling a lifted copy, the swipe-away gesture, the memory banner's wording, desk routing.
- No gate threshold was changed. Nothing was renamed.
- No file outside the Desk Lab, Senses and probe files was changed except `src/index.css` (one import line).
- The amendment was not committed by this gate.

### Questions for Ty

- The extra end "no hand in the picture for 6 s" was added beyond the kickoff. Keep it?
- Escape lets go of any copy on the stage, kept or not. Is that what you want?
- The first values 3 tries (released), 6 s (hand gone), 2 palm lengths and 1 s (following): set them from the Checkpoint D1R receipt?

### Checkpoint D1R (for Ty)

1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin.
2. Quit and restart LocAI. Close spare browser tabs.
3. Terminal, LocAI-Studio folder: `npm run probe -- --stage desk-3 --sha <that commit>`

About 10 minutes, no spend.
