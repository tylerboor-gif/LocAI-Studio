# v6.8.8.1 Gate D - report

**Gate.** Gate D: the 3D copy and the tickers, D1 to D4. Branch `claude/magical-cerf-war41e`. The candidate is the branch tip (house rule 14).

**Status: built on Linux; the checks that ran are listed under Tests. Nothing is proven on Ty's Mac. The 3D copy was drawn only in headless Chromium with software WebGL; its real frame rate is not measured yet. NOT RELEASED · NOT QUALIFIED.**

Where a line says "not proven", it was checked only by tests on Linux, or not at all yet.

Ty's 11-24 answers set the values (PLAN.md, "Changes after Gates A and B"): `SHARP_TILT_DEG` 45 (one named constant, in `senses/deskScan.ts`), decimation 0.5, `MAX_SHAPE_BYTES` 40 MB.

## Ty's check

None yet. There is one owner check, at the end of the build.

## What was built

**D1. The 3D copy on the stage.**
- **Spark.** `@sparkjsdev/spark` 2.4.0 is pinned exactly in `package.json` (MIT; its peer is `three >=0.180`; LocAI has 0.186.1). It loads lazily, in its own chunk (2.8 MB, 980 kB gzipped), only when a 3D copy first appears. The Desk Lab's start-up does not carry it.
- **Where it is drawn.** `desklab/ShapeLayer.tsx` draws it inside the copy's own box (`ReplicaLayer.tsx`). So grab, two-hand resize (ENLARGE, SHRINK, RETURN), the shelf, shove and dismiss act on it unchanged. It follows the box.
- **The photo.** The photo copy hides under it only once the 3D copy is drawn. If it cannot be drawn (no WebGL, a file that will not load), the photo stays, with one line: "The 3D copy couldn’t be drawn here, so the photo copy stays."
- **The file.** It comes only from this Mac: a scratch scan from `/tai/native/shape/file`, or a kept object's from `/tai/objects/shape`. Nothing is fetched from anywhere else.
- **The view.** `senses/shapeView.ts` puts the camera where the desk camera was (SHARP's OpenCV convention, flipped to THREE's) and looks at the object's centre. At zero the 3D copy shows the same view as its photo. The view fits the object's bounding sphere, so it stays in view at any turn.
- **Mirror.** The 3D copy follows the photo copy. Its position mirrors with the view. The picture itself is not flipped, as the photo is not.
- **Checked here.** In headless Chromium (software WebGL), a SHARP-layout PLY, with ml-sharp's extra elements, parses in Spark (20,000 Gaussians, bounds as written) and draws, turned.
- **Frame rate: not measured.** Software GL gave 2 frames a second here. So nothing says yet whether the 3D copy holds the photo copy's rate. What is built to read it:
  - the bar under a 3D copy shows Gaussians, frames a second and the hand tracker's rate;
  - a `desk-shape` record (numbers only) goes out every 5 s.
- **Measuring at the limit.** With the Desk Lab's measuring switch on, a 3D copy is drawn from 700,000 Gaussians made in the page (`syntheticPly`, never stored). At 56 bytes each that is about 39 MB, the 40 MB limit. So Ty can read the frame rate at the limit without a scan that large.
- **Decimation.** It stays 0.5. The plan says to decimate more if the 3D copy's rate falls below the photo copy's. That needs Ty's numbers. I do not have them.

**D2. Orientation: one source of truth.**
- Each 3D copy has one state, `Replica.shape.orientation { yaw, pitch, roll }` in degrees (`replicaStage.ts`).
- Every input writes through `setOrientation`, and `clampOrientation` (`senses/shapeOrientation.ts`) clamps it. Yaw and pitch stay within ±`SHARP_TILT_DEG` (45). Roll is free and wraps. The tickers and the 3D layer only read it.
- A one-hand twist turns yaw. A two-hand turn turns roll (`replicaGestures.ts` marks that rotate event `twoHands`). Pitch is ticker-only.
- At the limit a hand turn stops. It never wraps.
- There is no Flip or Turn over on a 3D copy. The button is gone from the panel and the bar. The wrist-roll flip does nothing.
- One `desk-orient` record per copy and kind of input (numbers only).

**D3. The tickers.** `desklab/ShapeTickers.tsx`.
- **Where.** Only on a 3D copy, fading in. A yaw bar under the copy, a pitch bar beside it, a roll wheel at a corner. Each shows its value in degrees.
- **Marks.** Yaw and pitch show hash marks over ±180°, greyed, with ±45 bright. Roll is live all the way round.
- **Places.** `tickerLayout` puts them outside the reach ring (`max(0.14, width × 0.75)`) and inside the stage. The wheel searches corner and side spots, outward, until it finds room clear of both bars.
- **Point and slide.** Through `pointZones`: a pointing fingertip rests on a ticker for `HOVER_MS` (150 ms) and it engages. Then the fingertip's place sets the value, clamped. A change of hand shape or leaving the zone releases it, and the value stays.
- **No grab from a ticker.** A hand on a ticker is left out of selecting and grabbing (`handsOffControls`, new in `pointZones.ts`; `DeskLab.tsx` uses it).
- **Mouse and keys.** Mouse drag (pointer capture) and the arrow keys on the focused ticker (Shift: ten times).
- **Never reset.** They never reset on show, hide, shelf or return.

**D4. Help text.** One paragraph, `SCAN_HELP`, under the capture paragraph (which is unchanged). It covers Scan, the tickers, and "tall things scan best lying down or held up". It was committed in Gate C.

## Causes, named from code

- **The wheel inside the reach ring.** The test writer found it, over 370 copy positions near the edges. `tickerLayout` clamped the wheel toward the copy when the bars walled off the near spots, so it could land inside the ring, where reaching for it would grab the copy. The builder fixed `tickerLayout`: the wheel now searches outward and is never clamped toward the copy. The test passes.
- **Gate C's CI failure** (run 45428927730 on `34634647`). One Mac-only assertion failed: `v6881.c5.shape_status_compiled_follows_the_cache_file_and_clear_scratch_removes_only_scans`. The test wrote both `scan-0123456789ABCDEF.ply` and `scan-0123456789abcdef.ply`. macOS's file system ignores case, so they were one file and the listing differed. That is a test fix (a non-colliding upper-case name), not a code fix. It is in this push. Everything else in that run passed: the typecheck, the build, the native builds (LocAI Shape included), 14 Swift-only files and 151 of 152 quick-lane files.

## Tests

New, `tests/live-session/v6881-gate-d.ts` (12 proofs):

- `v6881.d2.yaw_and_pitch_clamp_at_the_sharp_limit_and_roll_wraps_and_is_free`: yaw and pitch clamp at ±45; roll wraps and is free.
- `v6881.d2.a_3d_copy_starts_at_zero_and_setorientation_is_the_one_clamped_way_it_changes`: a 3D copy starts at zero, and `setOrientation` is the one clamped way it changes (null for a copy with no 3D shape).
- `v6881.d2.one_hand_turn_is_yaw_two_hands_turn_roll_and_at_the_limit_a_hand_turn_stops`: a one-hand turn is yaw, a two-hand turn is roll, and at the limit a hand turn stops.
- `v6881.d2.flip_does_nothing_on_a_3d_copy`: a flip on a 3D copy changes no face and no mirror.
- `v6881.d2.a_photo_copy_still_turns_in_its_plane_steps_the_turntable_and_flips`: a photo copy still turns in its plane, steps the turntable and flips.
- `v6881.d2.a_grab_and_twist_turns_yaw_and_a_two_hand_turn_turns_roll`: through the tracker, a grab and twist turns yaw and a two-hand turn turns roll.
- `v6881.d2.orientation_survives_the_shelf_enlarge_shrink_normal_size_and_a_second_copy`: orientation holds through shelf, enlarge, shrink and Normal size, and each copy has its own.
- `v6881.d3.the_yaw_and_pitch_bars_sit_outside_the_copys_reach_ring_and_inside_the_stage`: the yaw and pitch bars sit outside the reach ring and inside the stage.
- `v6881.d3.the_roll_wheel_sits_outside_the_copys_reach_ring_and_inside_the_stage_near_every_edge`: the wheel does too, at every copy position the stage allows (the test that found the cause above).
- `v6881.d3.pointing_at_a_ticker_engages_slides_clamps_through_setorientation_and_release_keeps_the_value`: pointing engages a ticker, sliding sets the value, it clamps, and release keeps it.
- `v6881.d3.a_pointing_hand_on_a_ticker_never_starts_a_grab_and_the_zone_claims_it`: a hand on a ticker is claimed by its zone and starts no grab.
- `v6881.d1.synthetic_ply_has_a_header_the_stores_scan_check_accepts_and_the_size_it_says`: the measuring PLY has a header the store's check accepts, and the size it says.

New, `tests/mounted-ui/v6881-gate-d-tickers.tsx` (6 proofs):

- `v6881.d3.the_three_tickers_are_there_only_for_a_3d_copy_and_read_its_orientation`: three tickers, only for a 3D copy, each reading its orientation.
- `v6881.d3.arrow_keys_step_the_tickers_through_the_stage_shift_ten_and_yaw_and_pitch_stop_at_45`: arrow keys step them, Shift steps ten, and yaw and pitch stop at 45.
- `v6881.d3.a_hands_turn_moves_the_yaw_and_roll_tickers`: a hand's turn moves the yaw and roll tickers.
- `v6881.d3.each_ticker_is_a_pointing_zone_where_it_is_drawn_engages_after_the_hold_slides_clamps_and_releases`: each ticker is a pointing zone where it is drawn; it engages after the hold, slides, clamps and releases.
- `v6881.d3.the_tickers_and_their_values_go_to_the_shelf_with_the_copy_and_come_back_unchanged_and_follow_it_when_enlarged`: the tickers and values go to the shelf with the copy, come back unchanged, and follow it when enlarged.
- `v6881.d2.the_panel_of_a_3d_copy_has_no_flip_and_a_photo_copys_still_has_one`: a 3D copy's panel has no Flip, and a photo copy's still has one.

Both files are added to the V688 regression list in `src/utils/bench/suites.ts`.

Checked by hand, not by a test in the lane: Spark parses and draws a SHARP-layout PLY in headless Chromium (above).

First push `80a97781`: CI run 45423800973 passed.

Before the push:
- Typecheck passed. Each touched test file passed when run on its own: the two new files, `v6881-gate-c.ts` (with the case fix), and the existing desk tests that reach the changed files (`v6873-replica-gestures.ts`, `v688-desk-handling.ts`, `v688-desk-turntable.ts`, and the mounted Desk Lab tests `v6866-desk-lab`, `v687-desk-gestures`, `v6873-desk-presence`, `v6873-desk-smooth`, `v6873-desk-tai`, `v6873-kept-objects-desk`, `v6873-replicator`, `v688-desk-capture-layout`).
- `npm run build` passed; Spark is its own lazy chunk.
- The quick lane (`--pre-push`, against `origin/main`) said PRE-PUSH PASS: the boot check and 114 test files, 8 NOT RUN (needs macOS). It left 185 files to the push, and `package.json` and `package-lock.json` (E1) and the deleted `wakeTest.ts` to the milestone run.
- Per the plan's testing rule, the full selection was not run in the container.

After the push: sandbox Mac CI run https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/45432629186 on `a41746b6` **passed** (it plans against the push before, `34634647`, so it also ran the fixed Gate C test). Gate C's code was covered by its own run (https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/45428927730), where only that test failed.

Per the plan's testing rule, the full selection was not run in the container.

## Questions for Ty

Each has the builder's default. It stays as built unless he says otherwise.

1. **The tickers' hand.** Pointing engages a ticker after `HOVER_MS` (150 ms). If it lights too easily or too slowly, that is the one number. Default: as built.
2. **Framing.** The 3D copy fits the object's bounding sphere, so it stays in view at any turn. At zero it can look a little smaller than the photo. Default: as built.
3. **Measuring at the limit.** With the measuring switch on, a 3D copy is drawn from 700,000 made-up Gaussians, never stored, so he can read the frame rate at 40 MB. Default: as built.
4. **Decimation.** It stays 0.5 unless his frame-rate numbers show the 3D copy does not hold the photo copy's rate. Then it is one constant (`SCAN_DECIMATE`). Default: stays 0.5.

## What this gate does not do

- No owner check yet. There is one check, at the end of the build.
- The frame rate is not measured. Software GL here cannot say.
- No Flip or back side for a 3D copy. The back does not exist.
- Pitch has no hand input in this build (ticker only).
- No work for tall objects (the camera limit in GATE_C.md).
- Hand-captured views are not scanned (hand capture is frozen).
- The weights are never bundled, committed or redistributed. The release notes carry SHARP's licence line, at the close.
