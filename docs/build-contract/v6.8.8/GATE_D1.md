# v6.8.8 Block D, step D1 - report

**Status.** Part 1 (the cut-out) built on the branch, checked on Linux only. Swift NOT compiled in the Linux container (the sandbox Mac CI compiles it on push; its verdict was not read and not waited for). Nothing is owner-Mac acceptance. Part 2 (guided capture and the turntable) not yet built.

## Part 1: the cut-out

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

## Part 2: guided capture and the turntable

Not built yet.
