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
- No work for tall objects (the camera limit in GATE_C.md, on the archive branch `archive/build-contracts-to-v6.8.8.1`).
- Hand-captured views are not scanned (hand capture is frozen).
- The weights are never bundled, committed or redistributed. The release notes carry SHARP's licence line, at the close.

## Re-check fixes (Ty, 11-24)

Ty ran part of the owner check on the old candidate `3f1c5a53`. LocAI first crashed at load with "Failed to resolve import `@sparkjsdev/spark`" until he ran `npm install`. Then scan by chip worked: the scan, sweep, status line, tickers, shelf round trip and Keep. Real scan: 171,808 Gaussians, 100 frames a second, hands 19 a second. Measuring switch (700,000): 84 to 100 frames a second, hands 21 to 27 a second. He first took the measuring blob for a failed scan; it was the switch. Scan by voice 3.1 passed first try (route `desk-scan`). The rest of the check is not run yet. He asked for eight fixes in one push.

### 1. More detail, and the white spray

- **Asked.** More detail in the 3D copy, and no white spray when it is turned.
- **Detail.** `SCAN_DECIMATE` (`src/utils/tai/senses/deskScan.ts`) goes from 0.5 to 1: every Gaussian is kept after the trim.
- **Cause of the spray.** SHARP returns two Gaussians for each cell of a 768 × 768 grid over the picture (1,179,648 in all, as Gate A measured): the surface the camera saw, and a guess at what lies behind it. Inside the object's outline, the second guess is the desk under the object. Along the outline, pixels that are part object and part desk get depths between the two. The scan's mask keeps both, because it only asks where a Gaussian projects, never how deep it is. A turned copy shows them as a pale spray trailing back from its edges.
- **Built.** The front-surface rule in LocAI Shape (`shapeFrontSurface` in `scripts/tai-native/Shape/ShapeMath.swift`): a Gaussian stays only when it is within 3% of its own depth of the nearest surface the camera saw there. That is the closest Gaussian in its own grid cell and the eight around it. Everything behind that surface goes. The runner reports how many it trimmed (`gaussiansTrimmed`). TIA Activity's scan row now carries `inMask` and `trimmed` in its evidence.
- **Expected count.** Higher detail, but not the 340,000 Ty estimated: about half of what is inside the outline is the hidden layer, now trimmed. The exact number shows on the bar under the copy.
- **Checked here.** The trim is only proven by the Swift test on the sandbox Mac CI, not on this Linux machine. LocAI Shape is rebuilt by the launcher on start. Tests: see the list below.

### 2. The 3D copy landed far too small

- **Asked.** The 3D copy should land on its photo at the photo's size.
- **Cause.** The view was not tied to the photo. `shapeView` fitted its camera to the bounding sphere of every Gaussian (the sphere around the object's longest diagonal, depth included, and around the spray behind its edges) and made that sphere fill 90% of the copy's box. The object covered a fraction of it. It was not a metres-to-stage scale; there is none.
- **Built.** `src/utils/tai/senses/shapeFit.ts` and `shapeView.ts`. The camera is SHARP's own (the file's intrinsic and image_size elements). The canvas shows the window of SHARP's picture that the photo copy shows, found by matching the Gaussians' projected box with the photo's opaque box (alpha 128 or more, the same outline the scan's mask used). At orientation zero the 3D copy covers the photo at the photo copy's size. The canvas is made larger than the copy (1.4 to 2.6 times, same centre) so a turned copy is not cut off.
- **Checked here.** Headless Chromium with a synthetic card: drawn over 0.120 to 0.880 of the box against the photo's 0.125 to 0.875. It stays inside the canvas at yaw 45, pitch 45, roll 90 and a combined turn. Tests: see the list below.

### 3. Pin the controls

- **Asked.** A switch to keep the tickers still while the copy is grabbed or moved.
- **Built.** A Toggle row "Pin the controls" under the Work area row in the Desk Lab's Camera column. On: the tickers stay where they are on screen while the copy is grabbed or moved. They are placed once when they appear or when the switch goes on; enlarging or shrinking, or a new 3D copy, places them again. Off: as before, they follow. Saved per Mac.
- **Checked here.** Tests: see the list below.

### 4. Mini TIA's orb morphs during a scan

- **Asked.** Mini's orb itself should change shape for a scan, not only the sweep.
- **Built.** During a scan (a "screen" look) Mini's ring takes the full horizon's rounded-box shape, the same box the full-size horizon morphs into for "reading my screen". It moves in a few quick steps (at once with reduced motion). Her core is clipped inside that box. The sweep over the preview stays.
- **Checked here.** Tests: see the list below.

### 5. The "Capture what I'm holding" button is gone

- **Asked.** Remove the button.
- **Built.** The button and its help text are removed. Hand capture stays frozen underneath. The C key still starts a hand capture (see question (a)).
- **Checked here.** Tests: see the list below.

### 6. An error boundary around the 3D layer

- **Asked.** A missing or broken package must blank only the 3D copy, never TIA's page. On 11-24 LocAI failed at load.
- **Cause.** The 3D layer (ShapeLayer, with THREE and Spark) was imported at load. When `@sparkjsdev/spark` was not installed, the dev server failed on the import and the whole page failed with it.
- **Built.** The 3D layer now loads on demand inside a boundary (`src/components/desklab/ShapeSlot.tsx`). For the dev server, a missing optional package resolves to a module that throws when loaded (`scripts/optional-packages-plugin.mjs`). A missing or broken package blanks only the 3D copy; the photo stays. The bar says: "The 3D copy can’t be drawn: a package it needs isn’t installed. Quit LocAI, run npm install in the LocAI folder, and start it again. The photo copy stays." A build is unchanged: it still fails on a missing package.
- **Checked here.** With the package moved aside, every Desk Lab file still transforms and the import becomes the throwing module. With it installed, nothing changes. Tests: see the list below.

### 7. Help text

- **Asked.** Replace the tall-objects line. (The measuring switch's help is the builder's addition: it misled Ty on 11-24.)
- **Built.** "Scans work best with the object lying down, face up, or held up." replaces the tall-objects line. The measuring switch's help now says it draws a made-up 700,000-Gaussian test shape instead of the scan.
- **Checked here.** Tests: see the list below.

### 8. The npm install rule

- **Asked.** Whenever a build adds or changes a package, the owner check's first step is: quit LocAI, run `npm install`, then start it again.
- **Built.** Written into CLOSEOUT's owner check, PLAN's owner-check template and the close steps, and `docs/PROBE_KIT.md`.
- **Checked here.** Documents only; no test.

### Tests

New files, both registered in `src/utils/bench/suites.ts`:
- `tests/live-session/v6881-recheck.ts` (14 proofs):
  - `plyFacts`, `alphaBox`, `shapeFrame`, `marginFor` and `canvasBox`;
  - the Mini ring's box morph (`ringDistance`, `lookMorph`, `morphToward`);
  - `pinnedLayout` and the pin setting;
  - the optional-package plugin, and the missing-package line;
  - the scan posting decimate 1 and carrying `inMask` and `trimmed` into its Activity row.
- `tests/mounted-ui/v6881-recheck-ui.tsx` (3 proofs):
  - the 3D copy's boundary renders nothing, leaves its siblings alone and says why once;
  - the Desk Lab's Pin the controls switch sits under Work area and keeps its setting;
  - the new help line.

Changed:
- `v6881-gate-d-tickers.tsx`: +2 proofs. Pinned tickers stay put when the copy moves and are placed again when it is enlarged; unpinned tickers follow the copy.
- `v6881-shape-math.ts` and `tests/support/shape-math/main.swift`: +1 proof of `shapeFrontSurface` against the test's own implementation of the rule. It is NOT RUN here (no Swift toolchain); the sandbox Mac CI runs it.
- `v6881-gate-c.ts`: expects decimate `SCAN_DECIMATE` (1).
- `v6873-replicator.tsx` and `v688-desk-capture-layout.ts`: no start button; a capture starts with the C key.

Checked by hand here:
- headless Chromium: the fit, with the numbers in item 2;
- the Vite dev server with Spark moved aside, then put back: item 6.

### Questions for Ty

Each has the builder's default.

1. **The C key.** The C key still starts a hand capture. Remove it too? Default: keep it.
2. **The front-surface tolerance.** It is 3% of depth. If some spray remains, or the edges look eroded, say which, and the builder tunes it.
3. **The canvas margin.** The canvas is 1.4 to 2.6 times the copy. If a turned copy is still cut off, say at which turn.

### Before the push

Typecheck clean. Each touched test run alone: `v6881-recheck` 14/14, `v6881-recheck-ui` 3/3, `v6881-gate-c` 22/22, `v6881-gate-d`, `v6881-gate-d-tickers` 8/8, `v6873-replicator` 4/4, `v688-desk-capture-layout` 1/1, and the horizon and TaiCompanion tests (`v6853-horizon-reissue`, `v6835-horizon-lifecycle`, `tai-stabilization`, `tai-companion`) all pass. Design rules pass. Quick lane (`--pre-push`): PASS, the boot check and 115 test files (7 NOT RUN: need macOS).

### After the push

- Sandbox Mac CI run https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/45472779389 on `bf9e193a` **passed**. That run compiled LocAI Shape with the front-surface rule, and it ran the Swift proof of the rule.
- The screen-geometry diagnostic (run 45472779963, "NOT qualification") failed. It ran because a Swift test file changed. The failure is its preflight step: every v6.8.8.1 test's claim (`v6881.gate_b`, `gate_c`, `gate_d`, `recheck`) is not yet declared in `bench/planIntent.ts`. Gates B to D carry the same flag. The declarations are the close's step 1 ("`bench/planIntent.ts` declarations as before"); nothing in the code failed.
