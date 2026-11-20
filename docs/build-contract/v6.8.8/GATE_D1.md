# v6.8.8 Block D, step D1 - report

**Status.** Parts 1 and 2 and the D1 correction are built on the branch, checked on Linux only; Swift NOT compiled in the Linux container; nothing is owner-Mac acceptance; Checkpoint D1 (again) pending.

## Part 1: the cut-out

**Superseded in part by the planner's correction below (section 'Part 1 corrected'). The lift band described here was pushed as 9cab4d60 and measured; it did not engage. The breakdown counts and the measuring row stay.**

### Evidence

Ty's receipt, issue #101, stage `desk-3-capture-measure` on `f99e2e5b`: desk camera, 26 tries, 3 objects.

- `cropCaps` (today's way) kept 6. tooBig 11, noForeground 9. Median kept ratio 4.81 against the limit of 6.
- `cropPerson` kept 5 (tooBig 9, noForeground 9, onlyHand 3; median 0.34).
- `frameCaps` kept 0 (all 26 tooBig, median 1050.88).
- `framePerson` kept 2 (tooBig 24, median 70.07).
- Medians: cropInstances 1, cropGrip 1, cropSpanning 0, largestHandShare 0.62, personOnHand 0.74, cropShare 0.16, 188 ms.
- No close-up camera chosen.

### The planner's reading

Whole-frame cutting is out; keep the crop around the hand. Apple's person mask is not better than the hand capsules; keep the capsules.

### Cause (c), confirmed in code: the area band punished distance

`deskSideCut` (`scripts/tai-native/Senses/DeskMemory.swift`) compared the kept area, in desk-grid pixels, with `restArea`: the area of the outline desk memory saw change where the object lay (`deskHullArea` of the "removed" event), also in grid pixels. The camera looks down at the desk, so an object raised toward it looks larger by the square of how much nearer it is. 11 of the 20 rejections were too-big.

Also found: D0's `restPalm2` divided the area at rest by the palm length *at the try*. That palm is longer the higher the hand is, so `restPalm2` itself shrank as the object was raised. The unit has to be the palm *at the desk*.

### The fix (one thing)

`lift` = the holding hand's palm length now, divided by its palm length at the desk when it took the object. Clamped to 1 to 4 (`DESK_SIDES_LIFT_MAX`). Nothing is held below the desk, so a ratio under 1 is a tilted hand, not distance; 4 is a guard against one bad hand reading.

**Palm at the desk (`deskRestPalm`).** LocAI Senses keeps every palm seen in the last 4 s (`DESK_REST_PALM_MS`). When an object is "removed", it takes the palms whose centre lay within 2 palm lengths (`DESK_REST_PALM_REACH`) of the object's box and uses their lower quartile. It needs at least 3 palms (`DESK_REST_PALM_MIN`); with fewer, the palm at the desk is unknown. Why the lower quartile: the camera looks down, so the hand is farthest, and its palm shortest, when it is at the desk. The quartile, not the minimum, so one bad frame does not decide.

**New band.** A view is kept when the kept area is at least 0.25 x the area at rest (unchanged) and at most 6 x the area at rest x lift² (was 6 x the area at rest). Only the upper limit moves, because only the upper limit punished distance. The width of the band (0.25 and 6) is unchanged so the receipt compares one change. When the palm at the desk is unknown, lift is 1: exactly the old band.

`restPalm2` (sent to the close-up camera) now uses the palm at the desk when it is known.

**Known weakness.** A palm seen tilted at the desk reads short, which makes lift too large (more lenient). The receipt's `medianLift` shows what lift really was.

**Files.** `scripts/tai-native/Senses/DeskMemory.swift` (`deskRestPalm`, `deskLift`; `deskSideCut` and `deskSideMeasure` take `raised`), `DeskVision.swift` (`deskFindSide`, `deskMeasureSide`), `HandPoseModule.swift` (`palmsSeen`, `takeSide`), and the twin `scripts/tai-native/desk-memory.mjs`.

### Old against new, on the same tries

Under the same switch (Desk Lab › Seeing what it saw › Measure held objects), each try's row now carries `cropCapsWhy` and `cropCapsRatio` (the band as it was, unchanged), `cropPalmWhy` and `cropPalmRatio` (the new band; its ratio is kept area / (area at rest x lift²)), and `lift`. The real try (`found`) uses the new band.

### The measuring row and the receipt, extended (item 1)

Row `desk-side-measure` adds:

- `noForeground`: where a no-foreground of today's way was decided. `no-instance` = the crop's mask held no instance at all. `not-in-grip` = instances, but none reached the grip. `spanning` = every instance in the grip was skipped as "the desk" because its box reaches all four edges of the crop. Empty otherwise.
- `lift`.
- `cropSpanShare`: the share of the crop the largest skipped instance fills. Near 1 it is a surface; low, it is something thin that merely touches four edges.
- `cropPalmWhy`, `cropPalmRatio`.

Receipt (`scripts/probe/probes/desk3-lib.mjs`):

- Counts `noFgNoInstance`, `noFgNotInGrip`, `noFgSpanning` (always all three).
- For `cropCaps` and `cropPalm`, the kept ratio's spread: `<way>RatioUnder6`, `<way>Ratio6To12`, `<way>RatioOver12`, beside `<way>MedianRatio`.
- `medianLift`, `medianCropSpanShare`.
- The ways are now `cropCaps`, `cropPalm`, `cropPerson`. The whole-frame ways (`frameCaps`, `framePerson`) and the frame medians are no longer in the receipt, to stay within 64 numbers (at most 61 now). LocAI Senses still measures them into the row.

The probe's instruction now asks Ty to raise each object toward the camera at least once.

### (d) No-foreground, 9 tries: not yet named

The count is the same under capsules and under the person mask because it is decided before the hand is removed. Three possibilities, and my reading of the code:

1. **Skipped as spanning: most likely.** The crop is the hand's joint box grown 1.5 palms. The forearm capsule runs 8 palms back from the wrist, so an arm always leaves through one edge. The receipt's median `largestHandShare` of 0.62 says hand and object are usually one instance. When that one instance (arm, hand and object) also reaches the other three edges (an object wider than about 1.5 palms beyond the fingers, or a crop clipped by the frame edge when the hand is raised near it), its box touches all four edges and the rule written for "the desk" skips it. The test is on the box, not on how much of the crop the instance fills. If the receipt shows this (`noFgSpanning` high, `cropSpanShare` low): replace the four-edge box test with a fill test (skip only an instance that fills most of the crop), or stop applying the desk rule to an instance that contains the hand.
2. **Instances, but none in the grip: unlikely by geometry.** The grip is every capsule widened 1.5 times (finger capsule radius 0.9 palm, so 1.35 palms around every bone, plus the forearm), and the crop only reaches 1.5 palms past the joints, so nearly all of the crop is inside the grip; only its corners are outside. If the receipt shows it anyway: the hand joints were poor (capsules need wrist and middle knuckle at confidence 0.3); widen the grip or fall back to the palm box.
3. **No instance at all: least likely.** When Apple finds nothing it normally returns no observation, which is reason `no-mask`, and the receipt has no no-mask. If the receipt shows it: the crop is not salient (the object fills the crop); grow the crop.

**Nothing was changed for (d).** The code proves none of the three. The breakdown counts in the next receipt name it, and the planner sends a correction.

### Tests (Linux)

- typecheck PASS.
- `tests/live-session/v6873-desk-memory.ts`: all JavaScript assertions PASS, including three new: `palm_at_the_desk_is_the_lower_quartile_of_palms_seen_near_the_object`, `area_band_follows_the_lift_on_its_upper_limit_only`, `measured_cut_says_how_much_of_the_crop_a_skipped_instance_fills`. `swift_matches_the_twin` NOT RUN (no swiftc here); its Swift harness `tests/support/desk-memory/main.swift` prints the new "L" lines, so the sandbox Mac compares Swift against the twin.
- `tests/live-session/v688-desk-measure.ts` 6/6 PASS.
- `scripts/probe/desk-3.test.mjs` 4/4 PASS.
- No new test file, so nothing to register.
- Boot check and pre-push quick lane (`npm run test:quick -- --pre-push`): PRE-PUSH PASS, the boot check and 113 test files; 287 test files left to sandbox-ci on the push; for the milestone run: UNCOVERED `scripts/boot-check.mjs`, E1 `src/utils/bench/suites.ts`. It is the pre-push verdict only, not a quick-lane PASS for the whole change.

### Checkpoint (part 1), for Ty

GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin. Quit and restart LocAI. VM off. Top bar › Hub › Test Lab › Desk Lab › Seeing what it saw › Measure held objects on. Optional: set Close-ups to your iPhone. Terminal, LocAI-Studio folder: npm run probe -- --stage desk-3-capture-measure --sha <commit>. Hold up three objects and turn each, and raise each toward the camera at least once. About 10 minutes, no spend.

## Part 1 corrected: the cut-out after Ty's receipt on 9cab4d60

**Receipt** (issue #101, `desk-3-capture-measure` on 9cab4d60): 6 tries, 1 object, 0 kept. `medianLift` 1. `cropPalm` kept 0, the same as `cropCaps` (tooBig 4, noForeground 2 for both). Kept ratio against area at rest: median 8, two tries over 12, two between 6 and 12. `noFgSpanning` 2, `noFgNoInstance` 0, `noFgNotInGrip` 0. `medianCropSpanShare` 0.81. `medianLargestHandShare` 0.56.

**What it showed.**
1. The lift fix did not engage: the palm at the desk was unknown on most tries, so the fallback (the old band) decided.
2. The outline at rest is not a reference to judge by: lift cannot explain 12 times.
3. Named cause of no-foreground: the "desk" rule. Hand, forearm and object as one instance filled a crop only 1.5 palm lengths wider than the hand, touched all four edges, and was skipped as the desk. My part 1 reading (spanning most likely) was right; the fix was held for the receipt, as briefed.

**The cut now** (`deskSideCut` with `palm`, `scripts/tai-native/Senses/DeskMemory.swift`; twin `scripts/tai-native/desk-memory.mjs`). Everything is judged against the holding hand's palm length (wrist to middle knuckle) at the try, in the same picture. Nothing remembered from the desk is needed, and nothing depends on the area at rest.

- **Size band: kept area between 0.1 and 12 square palm lengths** (`DESK_HELD_MIN_PALM2`, `DESK_HELD_MAX_PALM2`). Why: a palm is about 10 cm, so a square palm is about 100 cm². Lower 0.1 is about 10 cm², a 3 cm square showing past the fingers; less is a scrap of the mask, not an object. Upper 12 is about 1200 cm², the face of a 30 x 40 cm box; one hand does not hold more than that up to a camera, so more is arm, sleeve, body or desk joined to the instance. The ratio does not change with distance, because hand and object grow together in the picture.
- **Sliver:** the kept box's short side under 0.2 palm lengths, about 2 cm (`DESK_HELD_SLIVER_PALMS`); it was 6 desk-grid pixels.
- **The desk rule, fixed (both options the planner offered, and why).**
  - (a) The hand is taken away first and what is left is judged: an instance in the grip is the desk only when what is left of it, after the hand capsules are removed, fills 0.85 or more (`DESK_SIDES_SURFACE`) of all the crop that is not hand. The four-edges box test is gone from this cut.
  - (b) The crop grew from 1.5 to 2.5 palm lengths around the hand (`DESK_SIDES_CROP_PALMS`), so a held object has background around it.
  - Why both: on the receipt the joined instance filled 0.81 of the 1.5-palm crop, so with the old crop even the new test would have been close to its limit; the larger crop gives the test room.
- **How a real desk surface is told apart from a held object:** a surface runs under everything, so once the hand is taken away it fills all of the crop that is not hand (1.0, over 0.85) and is skipped. A held object has background round it and fills less. An object so large that it still fills 0.85 of a crop of over 40 square palms is over the 12 square palm limit anyway, so it would be refused as too big in either case.
- **Why this invariant and not another:** the palm at the try is in every picture a try is made from (a try needs the hand), it scales with the object, and it needs no desk memory. No better invariant was found in the code: the outline at rest and the lift both depend on the pick-up being seen.
- **The lift decides nothing any more.** `deskRestPalm` and `deskLift` stay as measurement only: the row still carries `lift`, and the receipt now has `liftUnknown`, the number of tries where the palm at the desk was not known.
- **Old beside new under the switch:** `cropCaps` is the old cut throughout (area at rest x 0.25 to 6, sliver in grid pixels, four-edges desk rule) and `cropPalm` is the new one, on the same tries. `cropCapsRatio` is kept area / area at rest; `cropPalmRatio` is now the kept area in square palm lengths (so its spread counts Under6 / 6To12 / Over12 are in square palms, and Over12 is the new too-big). New row number `cropSurface` (instances the new desk rule skipped; receipt `medianCropSurface`). Note: both are measured on the new 2.5-palm crop, so `cropCaps` numbers are not directly comparable with the earlier receipts' 1.5-palm crop.
- **Guided capture uses this cut.** Its keep rule is this cut plus sharp enough, big enough (48 px short side), mostly not hand, different enough. No dependence on area at rest. The area at rest is still used for one thing outside the cut: recognising that the object was set down again (something 0.5 to 2 times its size appearing), which ends a capture.
- **Tests:** `tests/live-session/v6873-desk-memory.ts` proofs `held_object_is_sized_in_palm_lengths_of_the_holding_hand_not_against_its_outline_at_rest` and `desk_rule_takes_the_hand_away_first_and_judges_what_is_left` replace `area_band_follows_the_lift_on_its_upper_limit_only`, whose behaviour was removed by the correction. The Swift harness prints the same "L" lines. Swift not compiled on Linux.
- **Not measured yet:** 0.1, 12, 0.2, 0.85 and 2.5 are chosen from what a hand holds and from the one receipt, not from a Mac run. Checkpoint D1 is where Ty measures it; the capture receipt's reasons and `medianHandShare`, and the measure receipt's `cropPalm` spread, will show whether the limits are right.

## Part 2: guided capture and the turntable

**Superseded in part by the section 'Correction' below: "Next step", "Done", the prompts and the turntable buttons under the preview are gone; a capture now has 12 s and 30 s waits; `endedDone` is `endedIdle`; `desk-3.test.mjs` has 8 tests.**

### Guided capture

- After any lift (pick-up, point-and-hold, or the Lift button) the enlarged copy shows a button "See more of it" (`ReplicaStage.startCapture`, `src/utils/tai/senses/replicaStage.ts`; panel in `src/components/desklab/ReplicaLayer.tsx`). It is not offered for a copy put back from Kept objects, or one that already has 12 views.
- It prompts one at a time: "Pick it up and raise it to the camera." then "Turn it slowly one way, all the way round." then "Turn it over." The first kept view moves raise to round by itself. Eight round views move it to "Turn it over" by itself. "Next step" moves on by hand. "Done" ends it. It also ends when the object is set down, the copy is shrunk, shelved or let go, or the run stops.
- Coaching: when a try keeps nothing, one line says why, from the failure reason.
  - no-foreground, no-mask: "I couldn’t pick it out. Hold it over a clear part of the desk."
  - only-hand, mostly-hand: "I mostly saw your hand. Hold it by the edges."
  - too-small, sliver, crop-too-small: "Too small in the picture. Raise it to the camera."
  - too-big: "That looked bigger than the object. Hold only the object."
  - blurry: "That one was blurred. Hold it still for a moment."
  - same-view: "That looks like the last view. Turn it a little more."
- LocAI Senses tries views only while a capture is on (new action `desk {do: "capture", on}`; `HandPoseModule.swift` `capture`, `DeskMemory.swift` `DeskSides.capture`). Before D1 it tried by itself for 30 s after every pick-up. A try still needs the holding hand in view and steady: moved under 0.15 palm lengths for 400 ms, and 1.2 s since the last try.
- While a capture is on, hand gestures do not handle the enlarged copy. Cause: the hand in view is holding the real object, closed, in front of the copy. Read as handling it would grab, flip or shove the copy away.
- The cut-out is the corrected cut (crop 2.5 palms around the hand, hand capsules, size in palm lengths).

### Thresholds and caps

A view is kept when all of these pass. The constants are in `scripts/tai-native/Senses/DeskMemory.swift`, mirrored in `scripts/tai-native/desk-memory.mjs`.

- **Sharp enough.** `deskSharpness` at least 1.5 (`DESK_CAPTURE_SHARP_MIN`). It is the mean absolute 4-neighbour Laplacian, in gray levels 0 to 255, over kept pixels whose four neighbours are also kept, measured at the mask's size. Under 50 such pixels counts as 0. Reason `blurry`. The steady-hand rule above also guards against motion blur.
- **Big enough.** The kept box's short side is at least 48 picture pixels (`DESK_CAPTURE_SIDE_MIN`), and the area is inside the size band of the corrected cut (0.1 to 12 square palm lengths). Reason `too-small`.
- **Mostly not hand.** At most 0.85 (`DESK_CAPTURE_HAND_MAX`) of the pixels of what was in the grip lie inside the hand capsules. Reason `mostly-hand`. Why 0.85 and not a half: the capsules are wider than the hand (0.9 palm around every bone) and the forearm counts as hand. The D0 receipt's median hand share of the largest instance was already 0.62.
- **Different enough from the last kept view.** `deskViewDifference` at least 0.08 (`DESK_CAPTURE_DIFF_MIN`). Each kept view has a signature: its cut-out as a 16 x 16 gray thumbnail. The difference is the mean absolute difference of two signatures over the full range (0 to 1). A box whose width/height changed by 1.25 times or more (`DESK_CAPTURE_ASPECT`) counts as different whatever the picture. Reason `same-view`. The first view of a capture has nothing to differ from.
- **The four numbers 1.5, 48, 0.85 and 0.08 are first values.** They were chosen from the code and the D0 receipt. They were not measured on Ty's Mac. Every try's row (`desk-side`) carries `sharp`, `handShare` and `difference`, and the desk-3 capture receipt reports their medians, so they can be set from the Checkpoint D1 receipt.
- **Maximum views: 12 per object** (`VIEWS_MAX`): the at-rest picture, up to 8 round (`ROUND_MAX`), up to 3 turned over (`OVER_MAX`). LocAI Senses' own cap is 11 kept per capture (`DESK_CAPTURE_MAX`).

### The turntable

- Kept views are in capture order, in two sets: round (the at-rest picture first, then the views kept while raised and turned) and turned over.
- The rotate gesture (wrist twist while holding the copy, or both hands turning) steps through the set showing. Every 25 degrees is one view (`TURN_STEP_DEG`), round and round, either direction. Less than a step carries over. The flip gesture (holding wrist rolled over) goes to the turned-over set and back. A copy with one view behaves as before: turning spins the picture, flip mirrors it.
- Changed on purpose: a copy with several views no longer spins in the plane when turned. The turn steps views instead.
- The stage says how many views and which one: "One view", "View 2 of 5", "View 1 of 2 · turned over · 6 views in all".
- Mouse: buttons "Previous view", "Next view", and "Turn over" / "Turn back" (it is "Flip" when there is no turned-over set). No native or caret dropdowns anywhere; buttons only.

### Saved with the object

- Keep saves the turntable. `scripts/tai-store/objects.mjs` writes `view-01.png` and so on beside `front.png`, with `meta.views` saying which are the turned-over set. "Put on the stage" brings the copy back with its turntable (`src/utils/tai/objects/keptObjects.ts`, `objectDesk.ts`). An object kept before D1 comes back as before; its old "other side" is the turned-over set.
- **Size cap per object: 12 MB for all its pictures together, and at most 11 views besides the front** (`KEPT_OBJECT_MAX_BYTES`, `KEPT_VIEWS_MAX`). The store refuses more with `too-large` / `too-many-views`. Each picture is still at most 8 MB.
- **Dropped first** (`fitKeptViews`): the round view kept last, then the one before it, until it fits. Then the turned-over views, last first. The front is never dropped. When views were dropped, the Kept objects line says how many of how many were kept.
- Pictures stay on the Mac under `.locai/tai/objects/`. Nothing enters git, a log or a receipt.

### What TAI looks at

Cause: a spoken look at an object ("what is this?") always read the picture at rest (`DeskLooks.picture`, `src/utils/tai/senses/deskLook.ts`). With the copy turned to another view, he still saw the front. Now a look at an object whose copy is out uses the view showing (`showing` in DeskLooks, wired in `src/components/DeskLab.tsx`). The enlarged copy's buttons and handing the copy to TAI already used the view showing (`shownSide`), which now follows the turntable. A kept copy's views have no picture id for the model (as before D1), so TAI still answers from his notes for those.

### What was removed

Removed, not left beside the new path: `SIDES_MAX`, `SIDES_WINDOW_MS`, `openSides`, `closeSides`, `sidesStatus`, `sidesLine`, `PICK_UP_FOR_SIDES`, `addSide`, `sideMissed`; the "Hold it still and turn it to add sides · N of 5" and "Pick the object up to add more sides." lines; the "Next side" button; the 30 s window and the four-view cap in `DeskMemory.swift` / `desk-memory.mjs` (`DESK_SIDES_MAX`, `DESK_SIDES_WINDOW_MS`). A test pins that they are gone.

### Probe stage desk-3

New stage. `desk-3-capture-measure` stays as it is, except its instruction now says to press Enlarge and "See more of it", because held objects are tried only during a capture.

- **Command:** `npm run probe -- --stage desk-3 --sha <tip>`. About 10 minutes of Ty's time in all, no spend; it never spends, creates or sends. Steps: `kit-self-check`, `locai-launcher`, `native-apps-build`, `desk3-capture`, `desk3-turntable`. One instruction and one "y" per part, owner time stated first, full path "LocAI › Hub › Test Lab › Desk Lab".
- **`desk3-capture`** (about 6 minutes). PASS `CAPTURED_THREE` (three or more objects whose copy has 4 views or more, the at-rest picture included). FAIL `FEWER_THAN_THREE_CAPTURED`. NOT RUN `NO_CAPTURE_RECORDED`, and the usual `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`. Metrics: `captures`, `objects`, `objectsCaptured`, `views1..3` and `ms1..3` (views kept and time taken for each of the first three objects), `tried`, `kept`, `medianViews`, `medianRound`, `medianOver`, `medianMs`, `maxMs`; how each was lifted (`byPickup`, `byPointHold`, `byButton`); how each ended (`endedDone`, `endedFull`, `endedSetDown`, `endedClosed`); a count per reason for tries that kept nothing (`noForeground`, `onlyHand`, `mostlyHand`, `tooSmall`, `tooBig`, `blurry`, `sameView`, `noMask`); and `medianSharp`, `medianHandShare`, `medianDifference`.
- **`desk3-turntable`** (about 4 minutes). PASS `TURNED_AND_RESTORED` (a copy showed every one of its views by gesture, and a copy put back from a kept object with 2 views or more was stepped). FAIL `NOT_EVERY_VIEW_BY_GESTURE`, `NO_KEPT_TURNTABLE_TURNED`. NOT RUN `NO_TURN_RECORDED` and the usual three. Metrics: `steps`, `turnOvers`, `byGesture`, `byButton`, `copiesTurned`, `copiesEveryViewByGesture`, `bestViews`, `bestViewsByGesture`, `keptSteps`, `keptViews`, `keptViewsSeen`.
- **New rows the page records** (numbers and flags only): `desk-capture` (one per capture that ended) and `desk-turntable` (one per step or turn-over). `desk-side` gained `mostlyHand`, `blurry`, `sameView`, `over`, `sharp`, `handShare`, `difference`.
- **Files:** `scripts/probe/probes/desk3-capture.mjs`, `desk3-turntable.mjs`, `desk3-lib.mjs`, `scripts/probe/probe-list.json`, test `scripts/probe/desk-3.test.mjs`. The old `desk2-sides` step's instruction was updated to the new way (it reads the same `desk-side` rows).

### Tests (Linux)

- New `tests/live-session/v688-desk-turntable.ts` (9 proofs; registered in `V688_REGRESSIONS`).
- Updated because the behaviour they described was removed by the plan (item 9). Each was replaced by a test of the new behaviour; none was weakened.
  - `tests/live-session/v6873-desk-memory.ts`: capture tracker (up to eleven, nothing until turned on, no 30 s window; sharpness and difference gates). The Swift harness `tests/support/desk-memory/main.swift` prints the same "G" lines. `swift_matches_the_twin` NOT RUN here, no swiftc.
  - `tests/live-session/v6873-desk-watch.ts`: two tests rewritten for capture.
  - `tests/live-session/v6873-replica-stage.ts`: the "sides line" test was removed with the line it tested, and its coverage moved to the new file. The flip test now goes to the turned-over set and proves no handling during a capture.
  - `tests/mounted-ui/v6873-replicator.tsx`: panel test rewritten (offer, prompts, coaching, mouse buttons).
  - `tests/storage-integrity/v6873-kept-objects.ts`: new proof (views kept, caps, delete).
  - `scripts/probe/desk-3.test.mjs`: 7 tests.
- typecheck PASS. Design-rules check PASS.
- Swift changed in `DeskMemory.swift`, `DeskVision.swift`, `HandPoseModule.swift`; none compiled on Linux.
- Boot check and pre-push quick lane (part 2): `npm run test:quick -- --pre-push` on the final tree (planner's correction included): PRE-PUSH PASS, the boot check and 110 test files, 2 NOT RUN (needs macOS: they compile Swift); 293 test files left to sandbox-ci on the push; for the milestone run: UNCOVERED `scripts/boot-check.mjs`, E1 `src/utils/bench/suites.ts`. The pre-push verdict only, not a quick-lane PASS for the whole change.

### What was not done

- The planner's correction was folded into this push; it has not been measured on the Mac.
- The four capture thresholds are not calibrated on the Mac (see above).
- The close-up camera (iPhone) is not used by guided capture. Views come from the desk camera only. The measuring switch still measures a close-up still per try when Close-ups is set.
- A kept copy's views cannot be shown to TAI as pictures (no picture id after restore), as before D1.
- No true 3D model (out of scope). Selecting by pointing, pointing to lift and the other gestures were left as they are. Nothing in the Hub was touched. Nothing was renamed.
- Guided capture has no time limit of its own. It ends by Done, set-down, 12 views, shrink, shelf, let go or Stop.
- The old `desk-2` stage's `desk2-sides` step still exists (D2 desk debt retires it).

## Correction: guided capture usable with a hand full

### What happened at Checkpoint D1

Ty's Mac, receipt on issue #101, stage `desk-3` on 0ae77481.

- `desk3-capture` FAIL `FEWER_THAN_THREE_CAPTURED`: 3 captures of 1 object, tried 25, kept 5.
- Not kept: sameView 13, tooBig 7. noForeground 0, onlyHand 0, mostlyHand 0, blurry 0.
- `medianDifference` 0.02 (threshold 0.08), `medianHandShare` 0.52, `medianSharp` 5.75.
- All three captures were started by point-and-hold.
- `desk3-turntable` NOT RUN.
- The cut-out fix worked: no "nothing found", no "only hand".
- The flow failed. The capture's prompts and its buttons were under the fold, so Ty scrolled between steps with one hand holding the object. The probe told him to enlarge the copy before lifting, in one long sentence.

### The rule

From the moment a capture starts until it ends, nothing needs a click, a key or a scroll, and everything Ty reads is on the preview.

### 1. Start without a button

- Cause: a capture could only start from "See more of it", which is under the fold.
- Now, with a copy enlarged, picking the real object up starts the capture (`ReplicaStage.objectPickedUp`, called by `DeskWatch` on desk memory's "removed" event; `src/utils/tai/senses/replicaStage.ts`, `deskWatch.ts`).
- Enlarging a copy never starts a capture by itself, even with the object already in the hand (it lifted by being picked up): Ty may only want to look. He sets it down and picks it up again, or presses "See more of it".
- "See more of it" stays as a second way in.
- The preview says "Capturing object N · started when you picked it up · set it down to finish".
- When a capture starts, the Desk Lab brings the preview into the window by itself (`scrollIntoView`, `src/components/DeskLab.tsx`).

### 2. Prompts on the preview

- `ReplicaLayer` (`src/components/desklab/ReplicaLayer.tsx`, styles in `src/styles/78-ui-blocks.css`, class `.replica-capture`) draws, at the top of the live preview:
  - that a capture has started (small);
  - the current prompt in large text (20 to 34 px);
  - a row of dots (views kept in this step's set, of how many wanted: 1 for "Raise it", 8 for the round set, 3 for the turned-over set) with "2 of 8";
  - under it, small, why the last try kept nothing.
- Nothing about a capture is rendered below the preview.
- The prompts are now: "Raise it to the camera." / "Turn it slowly, all the way round." / "Turn it over." When the capture was started with the button, the first is "Pick it up and raise it to the camera."
- While a capture is on, the enlarged copy is see-through (opacity 0.55) so the hand and object show.

### 3. It advances itself

- "Raise it": until the first view is kept.
- "Turn it round": until the round set is full (8), or no new view has been kept for 12 seconds (`CAPTURE_IDLE_MS`).
- "Turn it over": the same (3 views, or 12 seconds), and then the capture ends.
- It ends when the object is set down, or the sets are full.
- "Next step" and "Done" are removed (the buttons and `captureNext`).
- One more limit: "Raise it" gives up after 30 seconds with no view kept (`CAPTURE_RAISE_IDLE_MS`). Reason: hand gestures are off during a capture, so a capture that could never end (the object taken away, not held up) would leave the copy stuck.
- The `desk-capture` row's `done` flag is replaced by `idle`. It gains `startedByPickup` and `startedByButton`.

### 4. Spoken prompts

- When a voice session is on, TAI says each prompt once as its step begins, through the live session's own voice (`sayHostLine`, `src/utils/tai/scribe/scribeSession.ts`, the existing path for a host line). It says nothing without a live voice session or while minutes are taken.
- Never over his own reply (`replyIsSpeaking`).
- With no voice session: text only. No new voice machinery.
- Wired in `src/components/DeskLab.tsx` (`say`).
- Not proven on the Mac.

### 5. The turntable on the preview

- After a capture, the bottom of the preview shows "Captured · N views" (until the copy is turned), a dot per view of the set showing with the one showing marked, and "View 2 of 5" (`.replica-turntable`).
- On the enlarged copy itself: previous and next ("‹" and "›", labelled "Previous view" / "Next view").
- The left and right arrow keys do the same, enlarged or not (ignored while typing in a field, in a listbox, or with a modifier key).
- With a turned-over set, "Turn over" / "Turn back" is on the preview line.
- The rotate and flip gestures step it as before.
- The "Previous view" / "Next view" buttons and the turntable line under the preview are removed. The row of chips that was always there stays (Flip included).

### 6. What the receipt showed, and what changed

**6a. sameView (13 of 25, medianDifference 0.02 against 0.08).**

- Threshold NOT changed: Ty was scrolling, not turning.
- The receipt now carries the spread of the difference over tries that reached that gate: `diffUnder002` (under 0.02), `diff002To008` (0.02 to under 0.08), `diffOver008` (0.08 and over).

**6b. tooBig (7 of 25 for a USB-stick-sized object, limit 12 square palms).**

The object is under a fifth of a square palm, so over 11 square palms of something else were in the kept shape. From the code (`deskSideCut`, `scripts/tai-native/Senses/DeskMemory.swift`), what could be in it:

1. Anything beside the forearm. An instance counted as "in the grip" when it came within 1.5 times the radius of ANY hand capsule, the forearm's too. The forearm capsule is 8 palm lengths long. So whatever lay beside the arm on the desk was kept whole.
2. Sleeve, upper arm and body. Every pixel of a used instance outside the capsules was kept. Hand, arm and object are usually one instance (the receipts' largest instance is 0.5 to 0.6 hand). The forearm capsule is a straight strip 0.8 palm in radius, so a sleeve, a bent arm or the body outside it counted as object. The crop grew from 1.5 to 2.5 palms at D1, which let more of this in (about 45 square palms of crop against about 22).
3. The other hand's own instance is not a cause: its capsules take it away.

The code proves 1 and 2 let non-object into the shape. The receipt cannot say which made the 7.

Fixed, with `palm` only (the old cut, `palm` 0, is unchanged and still measured as `cropCaps`):

- (a) Only the hand's own bones make a grip. The forearm is trimmed and holds nothing (the same rule `ObjectCutout.swift` already has as `trimOnly`).
- (b) What lies more than 1 palm length behind the wrist, along the forearm, is never kept (`DESK_HELD_BEHIND_PALMS` 1.0; twin `HELD_BEHIND_PALMS`).
- The mostly-hand share no longer counts what was trimmed.
- Known cost: an object held so that it reaches back more than a palm past the wrist, wider than the forearm capsule, is cut short there.
- The 12 square palm limit and the 2.5 palm crop are NOT changed.
- New receipt numbers: the kept area in square palm lengths over tries that reached the cut: `palmsUnder1`, `palms1To4`, `palms4To12`, `palmsOver12`, `medianPalms`, `medianPalmsTooBig` (over the tries refused as too big), and `medianBehind` (the share of what was outside the hand that was trimmed as behind the wrist). The `desk-side` row gained `palms` and `behind`.
- The 1.0 is a first value, not measured on the Mac.

### 7. The probe's instructions

Files: `scripts/probe/probes/desk3-capture.mjs`, `desk3-turntable.mjs`, `desk-lib.mjs`.

- Numbered steps, one line each, with the full path "LocAI › Hub › Test Lab › Desk Lab › …" to anything pressed.
- The object first, its copy enlarged only after it has lifted, then the object picked up.
- "Switch the sandbox VM off" at the top. One short question at the end of each part.
- While the question waits, the probe reads the Desk Lab's rows every 2 seconds and prints "object 1 of 3 done: N views kept." as each capture ends (or, under 4 views, how to add more). That wait is Ty's and does not count against the step's limit.
- `desk3-capture` metrics changed: `endedDone` is now `endedIdle`. New `startedByPickup`, `startedByButton`, and the spreads above.
- `desk3-capture-measure` and `desk2-sides` instructions say the new way too.

### 8. Layout test

- `tests/mounted-ui/v688-desk-capture-layout.ts` (registered in `V688_REGRESSIONS`) with `tests/support/desk-capture-layout/entry.tsx` and `run.mjs`.
- Headless Chrome at 1400 x 1100 opens the real Desk Lab with the app's stylesheet, lifts and enlarges a copy, scrolls down to the options as Ty had, and picks the object up.
- It proves: the prompt, the dots, the coaching line and "a capture has started" are inside the preview's box and inside the window; the prompt is the large text; nothing about a capture is below the preview; the preview was brought back into the window; and afterwards the turntable line and previous / next are on the preview.
- Browser: Playwright's Chromium where Playwright is installed; otherwise an installed Chrome, Chromium or Edge driven over its DevTools socket (`CHROME_PATH` to name one).
- With no browser it is NOT RUN, which this repo counts as a failure, never a pass. Not known: whether the sandbox Mac has a browser.
- The page stands a 170 px bar in for the app's own top bar and Test Lab heading. It is not the whole app.

### 9. The Mac check red since the D1 push: `v6873.desk.swift_matches_the_twin`

- Cause (the planner's reading, confirmed in the code): the test compares Swift's printed lines with the twin's in order. The twin pushed the "G ... D ..." line before the M, R, Q and L lines, and `tests/support/desk-memory/main.swift` appends it after them.
- Fixed on the twin's side (`tests/live-session/v6873-desk-memory.ts`): the G line is pushed after the L lines.
- When the test fails it now says first: the first differing line number, both lines, and how many lines each side printed.
- New "F" lines (the forearm proofs) are printed last on both sides.
- Not proven: Swift was not compiled here, so a second difference may still be behind the first. The next Mac run's first line will name it.
- The job log of the failed run could not be read from here (HTTP 404).

### Tests (Linux)

- New: `tests/mounted-ui/v688-desk-capture-layout.ts` (1 proof, PASS with Playwright and PASS over DevTools).
- Updated because the behaviour they described was replaced by this correction (none weakened):
  - `tests/live-session/v688-desk-turntable.ts` (10 proofs; new `v688.capture.picking_the_object_up_with_its_copy_enlarged_starts_it`; the "ends" proof now ends by idle, not Done);
  - `tests/live-session/v6873-desk-watch.ts`;
  - `tests/live-session/v6873-replica-stage.ts`;
  - `tests/mounted-ui/v6873-replicator.tsx` (the panel proof is now `v6873.replicator.guided_capture_and_the_turntable_on_the_preview`);
  - `tests/live-session/v6873-desk-memory.ts` (new `v6873.desk.forearm_is_trimmed_and_holds_nothing`; `swift_matches_the_twin` NOT RUN here, no swiftc);
  - `scripts/probe/desk-3.test.mjs` (8 tests).
- Swift changed in `DeskMemory.swift`, `DeskVision.swift`, `HandPoseModule.swift` and the harness `tests/support/desk-memory/main.swift`; none compiled on Linux.
- Typecheck passes.
- Pre-push verdict: `npm run test:quick -- --pre-push` on this tree: PRE-PUSH PASS, the boot check (its build runs the typecheck) and 168 test files, 1 NOT RUN (needs macOS: it compiles Swift); 321 test files left to sandbox-ci on the push; for the milestone run: UNCOVERED `scripts/boot-check.mjs`, E1 `src/utils/bench/suites.ts`, UNCOVERED `tests/support/desk-capture-layout/entry.tsx`. The pre-push verdict only. Run on their own as well: the five touched Desk Lab test files and the 372 probe tests, all PASS except `swift_matches_the_twin` (NOT RUN here, no swiftc).

### What was not done

- The difference threshold (0.08) and the size limit (12) were not changed.
- No capture threshold was calibrated.
- The spoken prompts are wired but not heard on a Mac.
- The layout test's page is the Desk Lab alone, not the whole app.
- After a capture ends while the object is still in the hand, hand gestures are on again (as before).
- D2 is not started.

### Checkpoint D1 (for Ty)

1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin.
2. Quit and restart LocAI.
3. Switch the sandbox VM off.
4. Terminal, LocAI-Studio folder: `npm run probe -- --stage desk-3 --sha <commit>`

About 10 minutes, no spend.
