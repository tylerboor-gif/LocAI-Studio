# v6.8.8 Block D, step D0 - report (measure the held-object cut-out)

**Status.** Built on the branch, checked on Linux only, Swift NOT compiled here (the sandbox Mac CI compiles it on push), nothing is owner-Mac acceptance, Checkpoint D0 pending.

## 1. What decides "no-foreground" and "too-big" (read from the code, before any change)

Code read at `6c00353e`. Files: `scripts/tai-native/Senses/HandPoseModule.swift` (`deskFrame`, `takeSide`),
`scripts/tai-native/Senses/DeskVision.swift` (`deskFindSide`), `scripts/tai-native/Senses/DeskMemory.swift`
(`DeskSides`, `deskPalm`, `deskHandZones`, `deskSideCut`). The JavaScript twin `scripts/tai-native/desk-memory.mjs`
mirrors `deskSideCut` line for line.

**When a try happens.** After desk memory reports an object "removed", `DeskSides` follows the hand nearest where it
lay. A try is taken when that hand has been in view and steady for 400 ms (it moved under 0.15 palm lengths), at least
1.2 s after the last try, within 30 s of the pick-up, until 4 views were added or the object is set down again. A palm
length is wrist to middle knuckle on the desk camera's analysis grid (384 wide).

**The crop.** `takeSide`: the box of that hand's confident joints (confidence 0.3 or more), grown by 1.5 palm lengths
on every side, scaled from the grid to the camera picture. Apple's foreground instance mask
(`VNGenerateForegroundInstanceMaskRequest`) runs on that crop only. No observation back: reason `no-mask`. Crop under
16 picture pixels on a side: `crop-too-small`.

**The hand capsules.** `deskHandZones`, for every hand in the frame (not only the holding one): a capsule around each
finger bone and each wrist-to-knuckle bone, radius 0.9 palm, and one forearm capsule from the wrist 8 palms back along
the knuckle-to-wrist line, radius 0.8 palm.

**`deskSideCut`, in order:**

1. An instance (a non-zero label in the crop's mask) is "in the hand" when one of its pixels lies within any capsule
   widened 1.5 times (the grip).
2. An instance in the hand whose bounding box reaches all four edges of the crop (left, top, right and bottom) is taken
   to be the desk and skipped.
3. **`no-foreground`** (`DeskMemory.swift` line 538): no instance is left after steps 1 and 2. So it means one of:
   the mask held no instance at all in the crop; no instance came within the grip; or every instance within the grip
   had a box that spans the whole crop and was skipped as the desk.
4. Otherwise the kept pixels are those instances' pixels minus the capsule pixels (radius not widened). Kept area is
   counted in grid pixels: kept label pixels × (grid pixels per label pixel)².
5. Kept area under 0.25 × the area at rest: `only-hand` (the instances reached 0.25 before the capsules were taken
   away) or `too-small`.
6. **`too-big`** (line 542): kept area over **6 ×** the area at rest. The area at rest is the area of the hull desk
   memory saw change when the object left (`deskHullArea` of the "removed" event), in grid pixels.
7. The kept box's short side under 6 grid pixels: `sliver`. Else the view is kept (then `deskFindSide` refuses a kept
   box under 8 picture pixels as `crop-too-small`).

**What this says about the four candidates (reading only, nothing confirmed).**

- *Hand and object are one instance, so subtracting the hand removes both.* In its plain form this gives `only-hand`
  or `too-small`, **not** `no-foreground`: an instance that includes the hand always reaches the grip. It gives
  `no-foreground` only together with step 2: hand, forearm and object as one instance can touch all four edges of a crop
  that is only 1.5 palms bigger than the hand (the arm leaves by one edge, the object reaches the others), and is then
  skipped as the desk.
- *The crop is too tight.* Same mechanism: a tight crop makes step 2 more likely, and cuts the object off.
- *The object is not salient at that distance.* Gives an empty mask: `no-mask` if Apple returns no observation, or
  `no-foreground` if it returns one with no instance near the hand. Which of the two Apple does is not known from here.
- *The area band rejects an object held close to the camera.* Gives `too-big`, never `no-foreground`. The area at rest
  is measured where the object lay; held up, it is nearer the camera and looks bigger by the square of the distance
  ratio. Anything Apple joins to the instance outside the capsules (sleeve, arm past 8 palms, body) also counts.

So "no-foreground" on 23 of 26 tries means Apple returned a mask and the code then found nothing it accepts near the
hand. The measurement (item 2) counts each filter separately so the receipt names which one.

## 2. The measuring switch

- Desk Lab › "Seeing what it saw" › toggle "Measure held objects". Off by default (localStorage key `locai.deskLab.measureSides`), disabled while a run is on, applies from the next Start. It is the only visible addition; with it on, nothing Ty sees changes (the try is decided and shown exactly as before).
- **Off:** the track call to LocAI Senses is exactly what it was (`deskTrackArgs`, `src/utils/tai/senses/deskLab.ts`), and the run takes no measuring seam. Proof: `tests/live-session/v688-desk-measure.ts`.
- **On:** the track call carries `desk.measure: true`. LocAI Senses (`HandPoseModule.swift` `takeSide`) sends the try's own `deskSide` message first, then measures the same picture four ways (`DeskVision.swift` `deskMeasureSide`) and sends one `deskSideMeasure` message. The four ways:
  - `cropCaps` = today's way: Apple's foreground instance mask on the crop around the hand, the hand taken away by its capsules.
  - `cropPerson` = the same crop, the hand taken away by Apple's person mask (`VNGeneratePersonSegmentationRequest`, balanced).
  - `frameCaps` = the whole frame instead of the crop, capsules.
  - `framePerson` = whole frame and person mask (the plan's "second way").

  The grip (what counts as "in the hand") is always the capsules widened 1.5 times. Each way is cut by `deskSideMeasure` (`DeskMemory.swift`, mirrored in `scripts/tai-native/desk-memory.mjs`), which with the capsules gives exactly `deskSideCut`'s reason and ratio (tested), and counts each filter.
- **Numbers per attempt** (row `desk-side-measure`, `src/utils/tai/senses/deskMeasure.ts`): `closeUp`, `found` (the real try), `hands`, `cropShare` (crop area / frame area), `cropInstances` / `frameInstances`, `cropGrip` / `frameGrip` (instances reaching the grip), `cropSpanning` / `frameSpanning` (of those, skipped as "the desk" because their box spans the whole crop or frame), `largestHandShare` (share of the largest instance in the crop covered by the hand capsules), `personOnHand` (share of the capsules' pixels the person mask covers; -1 without a person mask), `ms`, and for each way `<way>Why` (kept, a cut reason, `no-mask`, `crop-too-small`, `no-person`; close-up only: `no-hand`, `no-size`, `no-still`; anything else `other`) and `<way>Ratio` (kept area / area at rest).
- **Close-up camera:** when the switch is on and Close-ups is set to a camera other than the desk camera, the page asks for one close-up still per try, one at a time (`objectLift` `lift` with `boxOnly` and `measure`, `ObjectLiftModule.swift` `liftMeasure`): still scaled to at most 1920 px, the largest hand found in it, the crop grown from it as on the desk camera (1.5 palms), the same four ways. The size at rest is not known on that camera, so `restPalm2` (area at rest in square palm lengths of the holding hand on the desk camera) times the close-up hand's palm squared stands in for it. No picture is made.
- **Cost with the switch on:** the measurement runs on the same Vision queue after the real try, so the next try can wait for it (about a few hundred ms per try, estimated, not measured). Nothing is kept: pictures, crops and masks stay in memory for the one call.
- **Files:** `scripts/tai-native/Senses/DeskMemory.swift`, `DeskVision.swift`, `HandPoseModule.swift`, `ObjectLiftModule.swift`; `scripts/tai-native/desk-memory.mjs`; `src/utils/tai/senses/deskProtocol.ts`, `deskMeasure.ts` (new), `deskLab.ts`, `deskSession.ts`, `deskWatch.ts`, `objectLift.ts`; `src/components/DeskLab.tsx`; `src/utils/tai/hands/events.ts` (the row name).

## 3. Probe stage desk-3-capture-measure

- **Command** (the SHA is the branch tip): `npm run probe -- --stage desk-3-capture-measure --sha <tip>`. About 10 minutes of Ty's time, no spend; never spends, creates or sends.
- **Steps:** `kit-self-check`, `locai-launcher`, `native-apps-build`, `desk3-capture-measure` (the one question, owner time stated first, full path "LocAI › Test Lab › Desk Lab"), `desk3-capture-measure-closeup` (no question; reads the same run; NOT RUN `OWNER_SKIPPED` if the question was not answered y). Files `scripts/probe/probes/desk3-lib.mjs`, `desk3-capture-measure.mjs`, `desk3-capture-measure-closeup.mjs`; `scripts/probe/probe-list.json`; test `scripts/probe/desk-3.test.mjs`.
- **Codes.** `desk3-capture-measure`: PASS `MEASURED`; NOT RUN `MEASURE_SWITCH_OFF` (tries recorded but none measured: the switch was off, or LocAI Senses is older than this commit), `NO_ATTEMPT_RECORDED`, plus the usual `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`. `desk3-capture-measure-closeup`: PASS `MEASURED`; NOT RUN `NO_CLOSE_UP_CHOSEN`, `NO_ATTEMPT_RECORDED`, `OWNER_SKIPPED`, `LOCAI_NOT_RUNNING`. Report-only: neither fails the cut-out.
- **Metrics per camera:** `attempts`; desk only: `triedReal`, `foundReal`, `objects`; close-up only: `deskAttempts`; medians `medianCropInstances`, `medianFrameInstances`, `medianCropGrip`, `medianFrameGrip`, `medianCropSpanning`, `medianFrameSpanning`, `medianLargestHandShare`, `medianPersonOnHand`, `medianCropShare`, `medianMs`; per way `<way>Kept`, `<way>MedianRatio` and one count per reason that occurred (e.g. `cropCapsNoForeground`); close-up misses `noHand`, `noSize`, `noStill` counted once per row. At most 59 numbers, within the receipt's 64.
- **Live status:** the probe kit's quiet line (`STEP_QUIET_SAY_MS` in `scripts/probe/kit.mjs`) is now 15 s, checked every 5 s, so a running step prints a line at least every 20 s (was 30 s; affects every stage). Owner waits never count against a step's limit (unchanged, R1).
- **How the receipt names the cause (for the planner):**
  - High `cropSpanning` with `cropCapsWhy` no-foreground: the "desk" rule skipped a hand+object(+arm) instance.
  - `cropInstances` 0 or no-mask: not salient, or an empty mask.
  - `frameCaps` kept where `cropCaps` is not: the crop is too tight.
  - `cropPerson` kept where `cropCaps` is not: the capsules are the problem.
  - too-big with a high ratio on every way: the area band rejects an object held close.

## 4. Probe parts that never ran on Ty's Mac (unchanged)

- **desk-1** on `c90d681b` (issue #101): 8 pass, 1 fail, 3 not run. The three that never ran: `desk-objects` (NOT RUN `NO_OBJECT_RECORDED`), `desk-pickup` (NOT RUN `NO_LIFT_RECORDED`), `desk-replay` (NOT RUN `NO_REPLAY_RECORDED`). Source: `docs/build-contract/v6.8.7.3/DESK_CHECKPOINT_2.md`. The kit has no way to run one step alone; the command runs the whole stage: `npm run probe -- --stage desk-1 --sha <tip>` (Desk Lab open; desk-replay needs Stop, then "Replay the last clip"). Also open there: `desk-select` FAIL (1 of 3 by pointing), never re-run.
- **pickup-b:** never re-run after the Desk Lab rework. `npm run probe -- --stage pickup-b --sha <tip>` (start LocAI and Qwen, sandbox Mac shut down, an object to hold, iPhone optional; see `docs/PROBE_KIT.md` for its steps). Not changed in D0.

## 5. Test results

- typecheck PASS.
- Build + boot check PASS (62 views, 0 failed) on `90829b9c`'s tree.
- `tests/live-session/v688-desk-measure.ts` 6/6 PASS. Registered in `V688_REGRESSIONS` (`src/utils/bench/suites.ts`).
- `tests/live-session/v6873-desk-memory.ts`: all JS assertions PASS, including two new (`measured_cut_is_the_side_cut_counted_step_by_step`, `measured_cut_names_an_instance_skipped_as_the_desk`). `swift_matches_the_twin` NOT RUN (no swiftc); its harness `tests/support/desk-memory/main.swift` now also prints the measured "Q" lines, so the sandbox Mac compares Swift against the twin.
- `v6873-desk-watch` and `v6873-desk-tracker` PASS.
- `scripts/probe/desk-3.test.mjs` 4/4. desk-1, desk-2, pickup-desk, onit-close script tests PASS (onit-close failed once when run together with three other files under load, its tests use 100 to 260 ms timers, and passed 33/33 on the re-run; not caused by this change). `npm run probe:test` 118/118.
- Quick lane verdict: run once, `npm run test:quick`, exit code 3. Printed verdict: "ESCALATED: the tests that ran passed, but this change needs a milestone run (UNCOVERED, E1, E4). Not a pass." No failing test file. It also printed E2 (`hub-tai-lib.mjs`, `HubShell.tsx`, `planIntent.ts`, `probeRow.ts`), E3 (`exactModelContracts.ts`, 265 protected tests pulled in), UNCOVERED `scripts/boot-check.mjs`, E1 (`src/utils/bench/suites.ts` broad change) and E4 (selection 1040 s over the 240 s budget; ran 216 protected tests, deferred 140). Several of those entries come from the whole branch against `main`, not from D0 alone. Swift tests NOT RUN (needs macOS). Not a quick-lane PASS.
- **Swift:** changed in `DeskMemory.swift`, `DeskVision.swift`, `HandPoseModule.swift`, `ObjectLiftModule.swift`. NONE of it was compiled in this Linux container. The sandbox Mac CI compiles it on push; its verdict is not read and not waited for.

## 6. Checkpoint D0 (for Ty)

GitHub Desktop › `claude/zealous-lamport-joay5y` › Pull origin; quit and restart LocAI; VM off; then `npm run probe -- --stage desk-3-capture-measure --sha <tip>` (the tip is named in the session report). About 10 minutes, no spend. The planner reads the receipt and names the cause before D1 is briefed.
