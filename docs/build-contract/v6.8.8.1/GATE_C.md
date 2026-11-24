# v6.8.8.1 Gate C - report

**Gate.** Gate C: Scan, C1 to C5. Branch `claude/magical-cerf-war41e`. The candidate is the branch tip (house rule 14).

**Status: built on Linux; the checks that ran are listed under Tests. Nothing is proven on Ty's Mac. The scanner itself ran only in Gate A's probe; Gate C's scan route, stage and storage are checked here with a fake runner. NOT RELEASED · NOT QUALIFIED.**

Where a line says "not proven", it was checked only by tests on Linux, or not at all yet.

Ty's 11-24 answers set the values (PLAN.md, "Changes after Gates A and B"):
- way (b) only: the object's box from the frame around its at-rest cut-out, with only the Gaussians inside its outline (`objectLift scanInputs` "context");
- decimation 0.5 (`SCAN_DECIMATE`);
- `MAX_SHAPE_BYTES` 40 MB;
- `SHARP_TILT_DEG` 45. It lives in `senses/deskScan.ts` and Gate D uses it.

**Camera limit (Ty, 11-24).** The Iron Man (about 15") could not be captured. The overhead camera sees the top of a tall object. Nothing is built for it. The help text says "tall things scan best lying down or held up".

## Ty's check

None yet. There is one owner check, at the end of the build.

## What was built

**C1. The hand-over size limit.**
- **Cause.** `senses/deskLook.ts` `appleLook`, the Desk Lab's hand-over with no conversation, always sent the picture inline. The launcher takes at most 256 KiB of arguments (`supervisor.mjs` `MAX_ARGS_BYTES`). Base64 grows a picture by a third. With the prompt added, anything over about 192 KB failed as `args-too-large`. But `pictureFromDataUri` let pictures through up to 200 KB. So 192 to 200 KB failed. v6.8.8 K2 then shrank pictures to 180 KB to stay under it.
- **Fix.** `appleLook` now uses the Workbench's rule: `fittedFromDataUri` and `askApplePictureAnySize` (`bench/applePicture.ts`). A picture up to 180 KB goes inline. A larger one goes through the exchange directory. Nothing is shrunk below Apple's own bound (4 MB, 2,048 px).
- The scan's own large inputs and its `.ply` go by file on the Mac, never in arguments or JSON bodies. The browser only learns a file name.

**C2. The Scan chip.**
- **On an object.** The selected object's tag shows **Scan** beside **Lift** (`desklab/DeskObjectsLayer.tsx`). A click scans. So does pointing at it and holding still for Lift's hold time (`LIFT_HOLD_MS`, 1000 ms). The same ring fills (the `desk-ring` animation, drawn by `desklab/PointZone.tsx` `HoldRing`). The chip is off while a lift or another scan is running.
- **What Scan does on an object.** `deskWatch.scanObject` lifts its copy exactly as Lift does, then scans that copy. If no copy could lift, nothing starts.
- **On a copy.** The copy's panel (`ReplicaLayer.tsx`) has a **Scan** button. It scans the object's at-rest picture. Once the copy has a 3D copy, the button is quiet and scans again.
- **Way (b) only.** A captured or kept copy has no at-rest picture to scan. So does an object whose context copy is gone (only the newest 8 keep one). Both get one line: "Set it down again and take your hand away so I can scan it."
- **A pointing finger on a preview control is claimed.** `senses/pointZones.ts` keeps the controls on the preview (the Scan chip now; the tickers in Gate D). Each analysed frame, `DeskLab.tsx` hands it the pointing fingertips. A hand on a control is left out of selecting and grabbing for that frame. So reaching for Scan never selects, lifts or grabs anything.
- Shared UI blocks only (`Button`).

**C3. "TIA, scan this".**
- **The decision.** `router/intents.ts` `DESK_LOOK_FIELD` gains a fourth choice, `scan`: "Ty asks TIA to scan the object he is pointing at or holding, or the copy on the stage, to make a 3D copy of it." `deskLookOf` reads it.
- **Version.** `ROUTER_VERSION` is 4. Both routing datasets (`routing-accuracy.json`, `typed-output.json`) carry router version 4. Their schema is the base schema, unchanged, since they carry no desk field. So the scan cases are in the desk routing tests, not in the datasets. With the desk off the schema is unchanged.
- **Who can start a scan.** Only Apple's own typed decision (tier `apple-model`) starts one. A failed decision or the keyword fallback never scans. There is no phrase list.
- **What starts.** `hybridBrain.ts` calls `desk.scan()` (`deskSense.scan`, which calls the Desk Lab's `scanFor`). `scanFor` scans the copy on the stage if there is one, else the object that is selected or pointed at. No model answers. The route says `answeredBy: none`, tier `rules`, intent `desk-scan`.
- **What she says.**
  - Started: "Scanning it now. It takes about 15 seconds." It says what is happening and promises nothing.
  - Nothing selected, no copy: "Point at what you want me to scan, then ask me again."
  - A scan is already running: "A scan is already running. Press ✕ to cancel it."
  - No at-rest picture: "Set it down again and take your hand away so I can scan it."
  - Desk Lab off: "Scanning works only while the Desk Lab is running."
- **A behaviour change, said plainly.** A demonstrative turn ("what is this?" while pointing) used to skip the typed decision. LocAI's pre-screen looked at once. Now such a turn also waits for the typed decision, and its picture is taken meanwhile. Without a phrase list, only the decision can tell "scan this" from "what is this". Unless the decision says `scan`, the look is exactly as before. The Hub's fields never ride such a turn. Apple's and Qwen's speculative starts are not begun on such a turn (`hybridBrain.ts`, `preScreen === 'none'` guard). The cost is the decision's time on those turns.
- **Limit: voice scan needs the hybrid brain.** It works in the conversation modes that use it (qwen-apple). The plain Qwen modes keep the pre-screen look only.
- **Not built: "use the Scan chip".** The kickoff says she says to use the Scan chip when the keyword fallback answers. That is not built. LocAI cannot know a declined turn asked for a scan without matching words. It simply does not scan.

**C4. While it scans.**
- **The orb.** For the life of a scan, the orb shows the magenta "what's on my screen" frame-and-sweep (`horizonBus` kind `screen`, stage `examining`). `senses/deskScan.ts` `setScanVision` is switched by the Desk Lab. `TaiAppHost.tsx` reads it. No new colour or shape.
- **The copy.** It shows the same magenta sweep over its picture (`93-v6881-scan.css`, `replica-shape-sweep`; reduced motion stops the movement).
- **The status line.** The preview bar says "Scanning · about 15 seconds". When the model is installed but its compiled cache is missing, it says "Scanning · the first scan takes up to a minute". The launcher's `GET /tai/native/shape/status` answers `compiled`. The line may show the short form for a moment, until that answer arrives.
- **Cancel.** The ✕ or Escape cancels. The request closes, the launcher kills the scanner, and no file is kept. The copy stays a photo (or keeps the 3D copy it already had). The line says "Scan cancelled. The copy stays a photo."
- **One TIA Activity row per scan** (`sense.desk.scan`, effect create):
  - "Scanned <name>", with the time and size, or
  - "Scan didn’t finish", with the plain reason: no model, cancelled, ran out of memory, scanner failed, too large, or set it down.
- **Rule 4.** The shape becomes `ready` only once the launcher answered with a valid file name and a size above zero. Nothing says a scan is done before the file exists.

**C5. Storage.**
- **Scratch scans.** `.locai/tai/scans/scan-<16 hex>.ply`. They are deleted when the last Desk Lab run ends (`shape.mjs` `clearScratch`, called from `services.mjs`). A running scan is cancelled first.
- **Keep.** `scripts/tai-store/objects.mjs` moves the scan on the Mac into the object's folder as `shape.ply`. The browser only names the file. `meta.shape` holds `bytes`, `gaussians` (from the PLY header), `sourceView` ("at-rest") and `scannedAt`.
- **Limits.** `MAX_SHAPE_BYTES` is 40 MB. The pictures' 12 MB cap is unchanged. A PLY header check guards the move and every read: magic line `ply`, `binary_little_endian`, a vertex count.
- **A scan made after Keep.** The copy's keep control shows "Keep the 3D copy". It attaches the scan with the new `attach-shape` call and replaces an earlier one.
- **Guarded GETs.**
  - `/tai/native/shape/file?name=` serves a scratch scan, only while a Desk Lab run is on, by name, size and header.
  - `/tai/objects/shape?id=` serves a kept object's shape.
  - Both answer raw bytes with no cache. Every other name or id is a 404.
- **Too large.** A scan over 40 MB is deleted at once and answered `too-large`.
- **Delete.** Deleting an object, and "Clear all", remove shapes with their folders.
- **Privacy.** Files are 0600 in 0700 folders. Never in git. Nothing leaves the Mac.

## Causes, named from code

- **C1.** `deskLook.ts` `appleLook` always sent the picture inline, and `MAX_ARGS_BYTES` (256 KiB, `supervisor.mjs`) plus base64's growth by a third plus the prompt made about 192 KB the real limit. `pictureFromDataUri` allowed up to 200 KB, so pictures between the two failed. K2's 180 KB shrink was a workaround, not a fix.
- **C3, why the decision now runs on a look turn.** `hybridBrain.ts` `stateOf` and `unrecognised` skipped the decision for any turn LocAI's own pre-screen read as a look. That left no way for the decision to say `scan`.
- **C4, the late "first scan" line.** `ReplicaStage.scan` shows the short line first and asks `scanStatus` meanwhile. It switches to the first-scan line only if the model is installed and not compiled.

## Tests

New, `tests/live-session/v6881-gate-c.ts` (22 proofs):

- `v6881.c1.a_large_picture_goes_through_the_exchange_and_a_small_one_inline_neither_shrunk`: the hand-over sends a small picture inline and a large one by the exchange directory, and shrinks neither.
- `v6881.c3.the_router_is_version_4_and_the_desk_field_gained_scan`: `ROUTER_VERSION` is 4, the desk field has `scan` and its description, and `deskLookOf` reads it.
- `v6881.c3.a_scan_decision_by_apples_model_while_pointing_scans_and_no_model_answers`: a `scan` decision from Apple's model starts the scan and says the started line, with no model answer.
- `v6881.c3.an_object_decision_while_pointing_looks_as_before_and_never_scans`: an `object` decision on a pre-screen turn looks as before and starts no scan.
- `v6881.c3.a_failed_or_keyword_fallback_decision_never_scans`: a failed decision or the keyword fallback gives the pre-screen look, or nothing, and never a scan.
- `v6881.c3.with_nothing_indicated_the_scanners_own_line_is_said_and_with_the_desk_off_no_desk_field_is_asked`: with nothing selected she says the point line, and with the desk off the router gets no desk field.
- `v6881.c4.a_scan_is_scanning_until_the_launcher_answers_with_a_file_then_ready`: the shape is `scanning` until the launcher answers with a file, then `ready`.
- `v6881.c4.the_first_scan_says_so_only_when_the_model_is_installed_and_not_yet_compiled`: the first-scan line shows only for an installed, uncompiled model.
- `v6881.c4.discard_cancels_a_running_scan_and_the_copy_stays_a_photo`: the ✕ or Escape aborts the scan and the copy keeps its photo.
- `v6881.c4.a_failed_scan_says_why_and_leaves_no_shape`: a failed scan says why in plain words and leaves no shape, and an earlier 3D copy is kept.
- `v6881.c4.a_captured_or_kept_copy_is_not_scanned_and_a_second_scan_is_busy`: a captured or kept copy gets the set-it-down line, and a second scan is refused while one runs.
- `v6881.c4.a_scan_run_posts_the_context_way_and_one_activity_row_says_what_was_made`: a run posts way `context` with decimation 0.5, and writes one Activity row with the time and size.
- `v6881.c4.aborting_a_scan_posts_the_cancel_and_resolves_cancelled_with_a_cancelled_row`: an abort posts the cancel and writes a cancelled row.
- `v6881.c4.a_reply_without_a_valid_file_name_and_size_is_not_ok`: a reply with no valid file name and size is not ok, and launcher codes become plain reasons.
- `v6881.c4.the_orbs_scan_state_is_on_only_while_a_scan_runs`: the orb's scan state is on only while a scan runs.
- `v6881.c4.a_hold_zone_fires_once_after_the_hold_and_the_finger_must_leave_to_fire_again`: a hold zone fires once after its hold time, forgives a short gap, and needs the finger to leave before firing again.
- `v6881.c4.a_slide_zone_engages_after_the_hold_follows_the_tip_along_its_axis_and_releases`: a slide zone engages after the hold, follows the tip (0 to 1, clamped) and releases (the zone Gate D's tickers use).
- `v6881.c5.keep_moves_a_valid_scan_into_the_object_as_shape_ply`: Keep moves a valid scan in as `shape.ply`, with `meta.shape` filled from the header.
- `v6881.c5.a_bad_name_header_size_or_missing_file_is_refused_and_nothing_is_kept`: a bad name, header, size or a missing file is refused and nothing is kept.
- `v6881.c5.attach_shape_replaces_and_remove_and_clear_delete_the_copy_with_the_object`: a later scan attaches and replaces, and delete and Clear all remove it with the object.
- `v6881.c5.get_shape_serves_the_bytes_of_a_kept_objects_copy_and_nothing_else`: the guarded GET serves a kept shape's bytes and nothing else.
- `v6881.c5.shape_status_compiled_follows_the_cache_file_and_clear_scratch_removes_only_scans`: `compiled` follows the cache file, and `clearScratch` removes only scans.

New, `tests/live-session/v6881-shape-route.ts` (2 proofs):

- `v6881.c5.a_scratch_scan_is_served_only_while_a_desk_lab_run_is_on_and_goes_when_it_ends`: a scratch scan is served only during a run, by exact name and header, and is deleted when the run ends.
- `v6881.c5.a_scan_over_the_largest_the_stage_takes_is_deleted_and_answered_too_large`: a scan over 40 MB is deleted, answered `too-large`, and its inputs are gone too.

Updated assertions (5), each because Gate C changed what they measured:

- `v6873-desk-routing.ts`, the demonstrative turn: the typed decision is now asked once, not zero times, because it could say `scan`. The look still follows the pre-screen.
- `v6873-desk-routing.ts`, the refused look: the counts now expect one router decision (it was none), because the look turn now takes the decision. No model answers and no cloud is asked, as before.
- `v6873-desk-routing.ts`, the old schema sent by Apple's decide: the desk field's choices now include `scan`.
- `v688-p1b-turns.ts`: `ROUTER_VERSION` is 4.
- `v688-u2-turns.ts`, a hand holding something: one decision is now taken (it was none), because a look turn takes it. The look is unchanged.

`tests/live-session/v6881-gate-c.ts` is added to the V688 regression list in `src/utils/bench/suites.ts`.

Before the push:
- Typecheck passed. Each touched test file passed when run on its own (the 12 files above, plus `scripts/probe/pickup-objects.test.mjs` and `scripts/tai-native/shape.test.mjs`).
- The quick lane (`--pre-push`, against `origin/main`: 99 changed files) said PRE-PUSH PASS: the boot check and 114 test files, 8 of them NOT RUN (needs macOS). It left 183 files to the push (E2, E3 and time), and the deleted `wakeTest.ts` to the milestone run.
- Per the plan's testing rule, the full selection was not run in the container.

After the push: sandbox Mac CI run https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/45428927730 on `34634647` passed the typecheck, the build, every native app (LocAI Shape included), the 14 Swift-only files and 151 of 152 quick-lane files. The one failure was `v6881.c5.shape_status_compiled_follows_the_cache_file_and_clear_scratch_removes_only_scans`: the test wrote both `scan-0123456789ABCDEF.ply` and `scan-0123456789abcdef.ply`, and macOS's file system ignores case, so they were one file. A test fix (an upper-case name with no lower-case twin), not a code fix; it is in Gate D's push.

Per the plan's testing rule, the full selection was not run in the container.

## Questions for Ty

Each has the builder's default. It stays as built unless he says otherwise.

1. **A demonstrative desk turn now waits for the typed decision.** "What is this?" while pointing used to look at once. Now it waits for the decision, because only the decision can tell "scan this" from "what is this". The look is the same unless it says scan. The cost is the decision's time on those turns. Default: as built.
2. **"Use the Scan chip" after a declined decision is not said.** LocAI cannot know a declined turn asked for a scan without matching words. So when the keyword fallback answers, she does not scan and does not point at the chip. Default: as built.
3. **The Scan chip's hold time equals Lift's (1 s).** Default: as built.
4. **Voice scan works only in the hybrid conversation modes (qwen-apple).** The plain Qwen modes keep the pre-screen look only. Default: as built.

## What this gate does not do

- No owner check yet. There is one check, at the end of the build.
- The 3D layer and the tickers are Gate D. A scan is made, kept and served here, but nothing draws it yet.
- Already in this push, ahead of Gate D:
  - D4's help paragraph (`SCAN_HELP` in `DeskLab.tsx`, which also describes the tickers);
  - the start of D2's orientation state: `replicaStage.setOrientation`, `shapeOrientation.ts` `clampOrientation`, and the one-hand or two-hand flag on rotate events (`replicaGestures.ts`);
  - the `desk-shape` and `desk-orient` event names (`hands/events.ts`), and the ticker styles in `93-v6881-scan.css`.
- No work for tall objects (the camera limit above).
- Hand-captured views are not scanned (hand capture is frozen).
- The weights are never bundled, committed or redistributed. LocAI does not download them (house rule 5). The release notes carry SHARP's licence line, at the close.
