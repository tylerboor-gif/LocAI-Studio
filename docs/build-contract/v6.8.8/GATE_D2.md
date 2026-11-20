# v6.8.8 Block D, step D2: handling a copy - report

**Status.** Built on the branch, checked on Linux only; Swift NOT compiled in the Linux container; nothing is owner-Mac acceptance; Checkpoint D2 pending.

**Candidate commit:** the branch tip at this gate's push (named in the session report; a commit cannot name itself).

### What Checkpoint D1R showed

Ty's Mac, issue #101, stage `desk-3` on 0b8d67c7.

- Turntable: PASS.
- Capture: FAIL `FEWER_THAN_THREE_CAPTURED`. 7 captures, 6 copies, tried 85, kept 27.
- Why tries were refused: `tooBig` 12 (`medianPalmsTooBig` 20.2), `mostlyHand` 19, `sameView` 26, `lost` 10, `notHeld` 32. `medianHandShare` 0.73, `medianPalms` 2.57.
- The kept views were wrong. A USB stick held a few cm above the keyboard came out as a piece of the keyboard with a hand-shaped hole, while the preview said "I mostly saw your hand".

Ty's decisions:

- The "no hand for 6 s" end stays.
- Escape lets go of any copy on the stage.
- Timings are judged again once the cut is right.

### The causes, each confirmed in code

- **A. Wrong cut.** `DeskMemory.swift` `deskSideCut` used every foreground instance with a pixel in the widened hand capsules, unless it filled 85% of the crop. So the keyboard around the stick came with it.
- **B. A copy let go too easily.** `replicaGestures` step 1 let go when the holding hand was not read closed for 250 ms. A reading of "other", "point" or no reading at all counted as open.
- **C. Pushes away not seen.** "Away from you" came from the work area's corners. The reversed-corners reading was likely, not proven.
- **D. The hand that captured then moved the new copy.** After a capture ended, the same hand (still closed on the object) could grab, move or shove the new copy.
- **E. A wrong memory line.** The memory banner said the sandbox was running. Nothing in LocAI can tell whether the sandbox VM runs.
- **F. Two switch drawings.** `CapabilitySwitch` drew its own switch, in a different size and colour from the shared Toggle.
- **G. An object across the edge never became an event.** The settle rule was `!g.touchesBorder`, and leftovers were absorbed after 8 s.
- **H. Mini TAI landed on controls.** `deskPresence` had only eight candidate spots.
- **I. Hand-over with no conversation open went through Qwen's readiness check.** With no conversation, a copy handed to TAI went through `take`, whose readiness check is Qwen's.
- **J. Mini TAI moves or resizes often.** Parts confirmed in code; which one Ty sees is not proven (see item 11).

### What was built

1. **The cut keeps what is new at the hand (cause A).**
   - HandPoseModule keeps the most recent analysed frame with no hand detected, at most once a second (`DESK_EMPTY_GAP_MS` 1000), with or without a work area. Desk events never clear it. Memory only.
   - `deskFindSide` passes the crop and the same place of that picture, in gray at the label grid's size, to `deskSideCut`.
   - With a palm (the capture's cut):
     - A pixel differs when the two grays are more than `DESK_NEW_TOL` 20 apart (of 255).
     - An instance is used only when more than `DESK_NEW_MOST` 0.5 of the pixels it would give (not hand, not behind the wrist) differ.
     - Guard: when more than `DESK_NEW_GUARD` 0.5 of the crop's background (no instance, not hand, not behind the wrist) differs too, or that background is under `DESK_NEW_GUARD_MIN` 0.05 of the crop, the comparison is not trusted for that try.
     - With no picture or an untrusted one, only the instance with the largest share of its pixels inside the grip is used (first among instances that would give at least 0.1 square palms, the size gate's minimum), never every instance that touches it.
     - An instance that gives no pixels (all hand) is never judged and is used as before. "Only your hand" and the hand-share gate stay as they were.
   - New reason `nothing-new` (trusted comparison, nothing at the hand new). Coaching line: "I saw only what was already on the desk there, nothing new in your hand."
   - Per try (deskSide message, desk-side row): `newPicture`, `newTrusted`, `newGuard`, `newShares` (row: `newUsed`, `newShareMin`), `newRefused`, `newFallback`, `nothingNew`. The desk-capture row counts `nothingNew`.
   - The old cut (palm 0, the measuring switch only) is unchanged.
   - Twin: `scripts/tai-native/desk-memory.mjs` (`NEW_TOL`, `NEW_MOST`, `NEW_GUARD`, `NEW_GUARD_MIN`), mirrored line for line. The harness `tests/support/desk-memory/main.swift` prints new "N" lines compared with the twin.
   - All values are first values.
2. **Only an open hand lets a copy go (cause B).**
   - Only a run of "open" readings for `DROP_SETTLE_MS` (120 ms, as before) lets go. "Other", "point" or not tracked never lets go by itself.
   - A holding hand not seen at all for `HOLD_LOST_MS` 1,200 ms (first value) lets go.
   - While the hand is read but not closed, the copy follows the palm. After an unseen gap it carries on from where the hand is (no jump). A hand that arrives closed still does not grab.
   - The drop event says how (`by`: open or lost; `closed`: the last definite reading was closed). The desk-hold row gains `dock`, `byOpen`, `byLost`, `whileClosed`.
3. **"Away from you" comes from the hands (cause C).**
   - Wrist to middle-knuckle direction of every hand seen while the Desk Lab runs, smoothed as the unit vector of an exponentially weighted mean with time constant `AWAY_TAU_MS` 2 s, started from the first hands seen. The corners' `deskGeometry.away()` only until then.
   - The shove survives up to `GRACE_MS` of frames not read "open". `SHOVE_DISTANCE` 0.14, `SHOVE_WITHIN_MS` 450 and `SHOVE_SPEED` 0.9 are unchanged.
   - Every open-hand move that started on the copy and went at least `SHOVE_MOVE_MIN` 0.05 is reported as a `desk-shove` row: distance, speed, angle from away, `stayedOpen`, not-open frames, the first test it failed (distance, speed, direction, not-open), `awayFromHands`, and `awayVsCornersDeg` (the angle between the hands' away and the corners' away). That last number proves or disproves the reversed-corners reading on Ty's Mac.
4. **A hand that just captured cannot handle the new copy (cause D).** `ReplicaStage.endCapture` calls `tracker.holdOff()`. Every hand in view, and any that comes in before no hand has been seen for `HOLD_OFF_GONE_MS` 500 ms, cannot grab, move, shove or take from the shelf until read open once. The page does not know which hand LocAI Senses followed, so it holds off every hand in view.
5. **The memory line (cause E).** `MEMORY_TIGHT_LINE` is now "The Mac is short on memory. Closing other apps or browser tabs helps." Nothing in LocAI can tell whether the sandbox VM runs (`insights/verdicts.ts` has a `sandboxMacRunning` fact nothing sets). `memoryTightLine(true)` names it for the day something can tell.
6. **One switch (cause F).**
   - `CapabilitySwitch` now draws the shared Toggle (40 x 24, with its On/Off word) everywhere it appears: Ambient listening, Calm motion, Show horizon, the Hub's switches, ExecutionControl, ChatConfigPanel and the rest. No `.gp-switch` remains on TAI's panels (the only uses are GovernorPreferences, in About and Decision Lab, already the Toggle). The compact model-parameter switch keeps its size.
   - "On" colour: `App.tsx` puts `data-tai-brain` (the selected model card's accent, `src/utils/tai/brainAccent.ts`, from the saved next-session choice) on the same `.app-shell` that carries `data-space`. `70-v6852-tai-models.css` maps it to the existing card colours (`--card-accent`; #0e9384 for Qwen + Apple).
   - New `91-v688-d2.css`: on TAI's panels (the settings rail `.tai-contextual-settings`, What TAI can do `.tai-capabilities-workspace`, TAI Tuning `.tai-workspace`, Today `[data-tai-today]`, the Desk Lab `[data-desk-lab]`, the look controls `.tai-controls`) the Toggle's on track is `var(--card-accent, var(--green))`. Outside them it stays green. With Notes only it stays green. Approval checkboxes are untouched.
   - Measured in headless Chrome (the rail-layout harness): every switch 40 x 24, on = rgb(14,147,132) on TAI's panels, light and dark.
7. **Probe stage `desk-3`.**
   - Part capture gains a numbered step "3. Hold it however is natural, including low over the desk." (later steps renumbered) and item 1's numbers.
   - New part `handling` (`scripts/probe/probes/desk3-handling.mjs`), after turntable (turntable starts from the captured copy, and a push lets a copy go). Steps: start the camera, put a kept copy on the stage, grab and move five times, push five, swipe five, one line for putting it back.
   - PASS `GRABBED_PUSHED_AND_SWIPED`. FAIL `DROPPED_WHILE_CLOSED`, `FEWER_THAN_FIVE_GRABS`, `FEWER_THAN_FIVE_PUSHES`, `FEWER_THAN_FIVE_SWIPES`. NOT RUN `NO_HANDLING_RECORDED`.
   - Turntable unchanged.
8. **An object across the edge (cause G).** A changed group touching the border becomes an event (`edge`) once no hand has been in view for `DESK_EDGE_QUIET_MS` = 2 x `DESK_SETTLE_MS` = 1,000 ms and it is not moving. Its outline is the part inside the work area. The page draws it dashed, and Apple's instance outline does not replace it. Leftovers are learned only after that chance (8,000 ms > 1,500 ms, asserted). Swift and twin.
   - New fixture scenes: `objectAcrossEdge` (event at 3,933 ms, 1,000 ms after the last hand), `armReachesIn` (an arm across the near edge resting six seconds: no event), `edgeWhileHandStays` (no outline while the other hand rests in view; it comes 1,000 ms after the hands leave).
   - `DeskEventInfo.edge`; the desk-object row gains `edge`.
9. **Mini TAI's spot on the desk preview (cause H).** `deskPresence` spots gain candidates along the stage edges (7 across top and bottom, 5 down each side, after the original eight, so where he first lands is unchanged when one of those is free). With none free, the least control under him. The other spot never falls to the stage centre. The move-aside rule and hysteresis are unchanged.
10. **Hand-over with no conversation open (cause I).**
    - With no conversation open, `DeskLooks.handOver` (a copy handed to TAI, or the copy's ask button) sends the view showing to Apple's on-device model (`bench/applePicture.ts` `askApplePicture` to LocAI Senses `appleModel.respondImage`; `pictureFromDataUri` fits it to 200 KB), never through `take`.
    - No session starts, Qwen is not loaded, nothing leaves the Mac, trace is off (the picture is never in a trace).
    - The bubble reads "Apple’s on-device model looked: <answer>". Refusals show `plainPictureError`'s own line. A picture that cannot be made to fit: "That view is too large for Apple’s model to be handed here." It never falls back to Qwen.
    - Same Activity row as a Qwen look (`evidence.model` "apple", no picture), flashed. The desk-look row gains `apple`, `qwen`, `answerMs`. With a conversation open nothing changes (Qwen).
    - The dead Qwen one-shot dependency (`oneShot`, `createQwenResponder` in DeskLab) was removed. The `applePicture.ts` header was rewritten for Ty's one exception. The helper stays in `bench/` because no test or lint pins that folder as trial-only (searched).
    - The `desk2-hand-to-tai` receipt gains `byApple`, `byQwen`, `refused`, `medianAppleAnswerMs`, `worstAppleAnswerMs`.
11. **Mini TAI's moves, counted first (cause J).**
    - `src/components/tai/dockStats.ts` (imports nothing) counts each placement: trigger (first, scroll, resize, route, mutation, observer, transition, horizon, owner, desk), result (clear, least-crowded, no-safe-region, owner), `moved`, `sizeChanged`, `kept`, and the cost in ms. Dock data attributes: `data-tai-dock-trigger`, `-moved`, `-size-changed`, `-kept`, `-placements` (cost already existed). `TaiAppHost` writes one numbers-only `tai-dock` row every 5 s when there were placements.
    - Once placed he moves again only when a hard obstacle claims his spot, the spot leaves the viewport, the route changes (or he returns from the Desk Lab), or Ty moves him (`taiDockReplace`). Soft overlap alone never moves him.
    - He never changes size while staying. A move that changes size scales with the move (`taiDockWarpFrames`; same keyframes as before when size is unchanged). Soft overlap is the union (each pixel once, `softArea`).
    - Untouched: `TAI_MOVE_WARP`, `placeAt` and the owner's Move, TaiCompanion's minimize and restore warp, and how `taiDockPlan` chooses where he first lands.
    - 11e: the counts need Ty's Mac (part `dock`); not decided here.
12. **Probe stages.** The desk-2 stage list is now: `kit-self-check`, `locai-launcher`, `native-apps-build`, `desk2-tai-preview`, `desk2-hand-to-tai`, `desk2-sides`, `desk2-names`, `desk2-look-switch`. `desk2-what-is-this` and `desk2-where-to-start` moved to U2's checkpoint (they stay in the probe list). desk-3 gains part `dock` (`scripts/probe/probes/desk3-dock.mjs`): open a chat with an artifact, open the artifact, scroll about 20 s. Report only: PASS `PLACEMENTS_COUNTED`, NOT RUN `NO_PLACEMENT_RECORDED`. `docs/PROBE_KIT.md` is updated.

### What was compiled where

No Swift was compiled in the Linux container. Swift changed in `scripts/tai-native/Senses/DeskMemory.swift`, `DeskVision.swift`, `HandPoseModule.swift` and the harness `tests/support/desk-memory/main.swift`. The first compile is the sandbox Mac (sandbox-ci) on the push, then Ty's Mac in the probe's `native-apps-build` step. `v6873.desk.swift_matches_the_twin` is NOT RUN here.

### Tests (Linux)

- New file `tests/live-session/v688-desk-handling.ts` (6 proofs), registered in `V688_REGRESSIONS`: PASS on its own. Typecheck PASS.
- New proofs in existing files:
  - `v6873-desk-memory.ts`: `capture_cut_keeps_what_is_new_at_the_hand_not_what_is_near`; `object_across_the_edge_gets_a_dashed_outline_once_no_hand_is_in_view_an_arm_never`.
  - `v6873-desk-presence.ts`: `v688.d2.desk_presence_finds_a_free_spot_along_the_edges_least_control_otherwise_never_the_centre`.
  - `v6853-dock-placement.tsx`: three `v688.d2.dock_*` proofs.
  - `v688-gate-c-rail-layout.ts`: `v688.d2.one_switch_on_tai_panels_one_size_in_the_selected_cards_colour`.
  - `v6873-desk-sense.ts`: `v688.d2.apple_refusals_each_say_their_own_plain_line_never_qwen`.
  - `desk-3.test.mjs` (3 new tests) and `desk-2.test.mjs`.
- Pre-push verdict (`npm run test:quick -- --pre-push`): PRE-PUSH PASS on this tree: the boot check (62 views, 0 failed; its build runs the typecheck) and 173 test files, 2 NOT RUN (needs macOS: `tai-senses.ts`, `v686-mic.ts`); 334 test files left to the push (sandbox-ci, no budget). For the milestone run: UNCOVERED `scripts/boot-check.mjs`, E1 `src/utils/bench/suites.ts` (planned against `origin/main`; this gate only added one regression path), UNCOVERED `tests/support/desk-capture-layout/entry.tsx`, `tests/support/rail-layout/entry.tsx`. The pre-push verdict only, never a quick-lane PASS for the whole change.
- Existing tests run on their own: all PASS on their own: `v688-desk-handling.ts`, `v6873-replica-gestures.ts`, `v6873-desk-memory.ts` (every JavaScript proof; `swift_matches_the_twin` NOT RUN, no swiftc), `v6873-desk-presence.ts`, `v6873-desk-sense.ts`, `v6873-desk-watch.ts`, `v688-desk-turntable.ts`, `v6873-replica-stage.ts`, `v6874-desk-look-floor.ts`, `v6873-desk-look-senses.ts`, `v6853-dock-placement.tsx`, `tai-companion.tsx`, `tai-model-cards.tsx`, `gallery-radial-preview.tsx` (after fetching the old commit it reads), `v688-gate-c-rail-layout.ts` (headless Chrome), `v6873-desk-smooth.tsx`, the other dock, switch and Desk Lab mounted tests, and all 375 probe-kit tests (`node --test scripts/probe/*.test.mjs`). `v6873-desk-routing.ts`: its two proofs that already fail on 0b8d67c7 still fail (desk routing is U2's); its other proofs pass. Design-rules check PASS.
- Existing tests changed, only where this gate changed what they pin; none weakened:
  - `v6873-replica-gestures.ts`: the drop event says how; "away" from the hands, not the corners; 300 ms became 1,200 ms unseen.
  - `v6873-desk-memory.ts`: the forearm proof's three cuts are given a no-hand picture in which everything at the hand is new, so it still proves the forearm rule with the same values; clip lengths for the new scenes.
  - `tai-companion.tsx`: `CapabilitySwitch` may import only `./ui`, with the pure shared blocks asserted on the line above; `./dockStats` is allowed and asserted import-free.
  - `tai-model-cards.tsx`: the card colours may also sit on `.app-shell[data-tai-brain]`, and only the switch track reads them outside cards.
  - `v6873-desk-sense.ts`: a no-conversation hand-over is Apple's, replacing the Qwen one-shot; the desk-look row gains `apple`, `qwen`, `answerMs`.
  - `v6873-desk-watch.ts`: the desk-side row gains the D2 fields.
  - `v688-desk-turntable.ts`: the desk-capture row gains `nothingNew`.
  - `desk-3.test.mjs`: stage list, `handling`, `dock`; capture steps renumbered.
  - `desk-2.test.mjs`: stage list without the two routing parts; hand-to-tai metrics.
  - `v6874-desk-look-floor.ts`, `v6873-desk-routing.ts`, `v6873-desk-look-senses.ts`: an inert `oneShot` stub removed, because the dependency no longer exists.
  - `v6873-desk-smooth.tsx`: banner assertions added.
- Found, not this gate's (desk routing is U2's): `tests/live-session/v6873-desk-routing.ts` proofs `nothing_indicated_no_look_and_one_decision` and `decision_desk_takes_a_desk_look_and_answer_by_number_highlights` already FAIL on 0b8d67c7 (checked on a worktree at that commit).

### Known weaknesses

- An object lifted straight up and held over where it lay may overlap its own old place in the no-hand picture and read "nothing new". `newShareMin` and `nothingNew` in the receipt will show it.
- With a hand in view since the run started there is no no-hand picture (fallback). An exposure change makes the comparison untrusted (fallback).
- "Away" from the hands assumes wrist to knuckle points away from Ty. A sideways-pointing hand pulls the 2 s average.
- The hold-off covers every hand in view, not only the one LocAI Senses followed.
- An arm whose hand is out of the picture is not "a hand in view", so after 1 s still it could become an edge object.
- A very wide, still, textured sleeve with its hand in view can be learned and reported "removed" after it leaves. This is pre-existing (seen with an extreme fixture; not the edge rule).
- With every desk-preview spot covered, Mini TAI takes the least-covered one and the row says a control is under him.
- The Hub's switches are now the shared Toggle in green (they used `var(--accent)`).
- The Apple answer is cut to 400 characters in the bubble.

### What was not done

- Whether the sandbox VM runs is still not known to LocAI (item 5).
- Item 11e (which move Ty sees) is not decided; it needs the `dock` counts from his Mac.
- Desk routing and the two failing routing proofs are U2's.
- No gate threshold from D1 was changed. The first values below were not set from a receipt.

### Questions for Ty

1. The first values: `DESK_NEW_TOL` 20, "most" 0.5, guard 0.5 (item 1); `HOLD_LOST_MS` 1,200 ms (item 2); `AWAY_TAU_MS` 2 s and `SHOVE_MOVE_MIN` 0.05 (item 3); `HOLD_OFF_GONE_MS` 500 ms (item 4); `DESK_EDGE_QUIET_MS` 1,000 ms (item 8). Set them from the Checkpoint D2 receipt?
2. The hold-off after a capture applies to every hand in view (one resting elsewhere must be opened once too). Acceptable?
3. The Hub's switches are now the shared round Toggle in green, not the Hub accent. Keep?
4. The two desk-routing proofs already failing on 0b8d67c7: for U2.

### Checkpoint D2 (for Ty)

1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin.
2. Quit and restart LocAI. Close spare browser tabs.
3. Terminal, LocAI-Studio folder: `npm run probe -- --stage desk-3 --sha <that commit>`
4. Terminal: `npm run probe -- --stage desk-2 --sha <that commit>`
5. Hand a copy to TAI with no conversation open: LocAI › Hub › Test Lab › Desk Lab › Camera › Start, put a kept copy on the stage (Kept objects › What’s kept on this Mac › Put on the stage), close your hand on it, carry it onto Mini TAI on the camera picture and open your hand there. Beside him you should see "Looking…" then "Apple’s on-device model looked: …" (or Apple's own reason if it can't).
6. A look, free: the switches on TAI's settings rail and TAI › What TAI can do are one size and take the selected model card's colour.

About 25 minutes, no spend.
