# v6.8.7.3 — Desk Lab rework, Desk Checkpoint 1 (hands only)

Plan: [Desk Lab rework](LocAI_v6_8_7_3_DESK_LAB_REWORK_2026-11-14.md). It replaces D7 and D8's lifting and handling in
the [v6.8.7.3 plan](LocAI_v6_8_7_3_PICK_IT_UP_BUILD_PLAN_2026-11-13.md) and the Checkpoint B answers about raising,
framing and "words about the object". Ty's `pickup-b` receipt on `341b5517` was read first (issue #101): cut-out
597 × 569, 52 borders drawn, move / turn / magnifier / shelf / flip all 0.

Nothing here has run against Ty's camera. Linux proves the logic on generated desk scenes; the sandbox Mac compiles the
Swift and runs the same scenes through it. What only Ty's desk can show is listed under "Measured, not known".

## What was built (D1–D9, D13–D15)

| # | Decision | What it is now |
|---|---|---|
| D1 | Calibrate the desk once | **Mark the corners** (Work area row, after Start): four clicks on the preview, in the order it asks (nearest your left hand, nearest your right hand, far right, far left). Saved per camera with TAI's preferences on the Mac. The area is outlined at all times; **Recalibrate** redoes it. Without it the Desk Lab still tracks hands and says "Mark your desk's corners to select objects." |
| D2 | Desk memory | In LocAI Senses, memory only (`Senses/DeskMemory.swift`). It compares **structure** (where edges are, relative to the brightness around them), not colour, in cells of the work area. The reference follows the desk wherever a cell is calm with no hand near. A light scene change or a bumped camera relearns everything and shows "Relearning the desk…"; three relearns in 20 s suggests recalibrating. Settle rule: changed, no hand near, not reaching in from the edge, unchanged for 0.5 s → appeared, removed or changed. |
| D3 | Objects | At most 12 per run, forgotten at Stop. Each gets a **number tag** the moment it is outlined. Its picture is taken at rest (the live picture when set down; the last picture of the calm desk when something that was always there is taken away). Three signals: the changed region, Apple's foreground instance on that part of the picture only, and movement. Fewer than two → dashed outline, still selectable. Pointing at something that never moved asks Apple's mask about a small area at the fingertip; an instance that fills that area or most of the work area is refused. Hands and forearms: the joints plus a forearm brush (person segmentation is not used). |
| D4 | Selecting | **Point** (index out, others curled) at or just beyond the fingertip for 0.4 s, or **close an open hand** on it. One at a time. Two-hand framing no longer lifts. The number tag is also a button. |
| D5 | The copy | From the at-rest picture. **Pick it up**: the selected object leaves its spot (desk memory says so), and its copy peels off where it lay. **Can't pick it up**: keep pointing 1 s more while a ring fills on the outline, or press **Lift** on the tag. Set down again, it comes back under the same number when its size matches. "More sides" is Checkpoint 2. |
| D6 | Handling | Close a hand on the copy (pinch or fist) → grab and move one to one; open → it stays; twist the wrist → turn; both hands closed → turn and resize (past 1.6× enlarged, under 0.8× it returns); release at a side edge → shelf; fast open-hand shove that starts on it → let go (away from you or sideways). Hover highlight after 150 ms. A gesture survives 250 ms of a missing or uncertain hand. Hand cursor and state chip. Magnifier and Flip are buttons. **Nothing reads the hand's apparent size.** Enlarging no longer makes TAI look. |
| D7 | One state at a time | Mark your desk → Watching → Selected → Copy on stage → Enlarged, shown in the chip. With a copy held or enlarged there are no outlines; with a copy on the stage nothing is selected until **Select another** (which puts the copy on the shelf). |
| D8 | Smoothness | 30 analyses a second while a hand moves, 15 at rest, 5 with none; 15 at most when the Mac isn't cool. Joints are drawn one analysed frame ahead along their movement. |
| D9 | Seeing what it saw | **Save what the Desk Lab saw** (the picture with the work area, outlines and numbers; desk memory's own view; Apple's instances; the numbers), **Record a test clip** (10 s of low-detail brightness pictures and joints), **Replay the last clip** (camera off), **Clear**. In `.locai/tai/desk-debug/`: at most 20 snapshots and 3 clips, never in git, never sent anywhere. |
| D13 | Layout | The line under "Camera and hand tracking" stays on one line. "Customize" is gone from this page (it arranged panels this page doesn't have). "Kept objects" is in the right column under the Camera pane. "Compare two cameras" is a sub-line under the camera row, marked available, not needed. |
| D14 | Cameras | Copies come from the desk webcam. The iPhone is held ready only if you choose it and turn "Keep the iPhone ready" on (off by default). Desk View is unchanged. |
| D15 | `apple-bridge` | See below. |

## `apple-bridge` (D15)

- **The two foreign requests** both went to LocAI's own launcher (the voice readiness check), not to any outside host.
- **The error** was the test's stand-in speech helper refusing a generated voice ("Qwen3-TTS voices need LocAI Voice").
- **Why only on Ty's Mac:** the test read the real `~/locai-pocket/pocket-voices.json`. Ty has installed Pocket voices,
  so the test picked one as its first voice; Linux and the sandbox Mac have none. Reproduced on Linux with a made-up
  home folder holding one voice: same wait line as the receipt.
- **Done:** the test now points at an empty voice list in its own temp folder (hermetic), fails by name
  (`POCKET_VOICE_LEAKED`) if a Pocket voice ever reaches it, and the receipt carries the error's class and the hosts.
- **Not retired.** Three of its four promises are covered by the barge-in matrix. The fourth (a spoken turn recognised
  on the Mac, nothing sent out, one user turn, the microphone released) is not. It stays, now expected to pass on Ty's
  Mac. Question 5 in `RESUME.md`.

## Checked on Linux

The quick lane on the finished code: every file that ran passed (verdict ESCALATED: E1, E4, UNCOVERED and one deleted
file, for the one milestone run). `npm run typecheck`, the design lint and `npm run probe:test` (119 of 119) pass.

| Promise in the plan's "Checked by" | Where | Result |
|---|---|---|
| A hand over a keyboard with nothing moved → no object; an object set down → that object only; something taken → removed; three things → three; a colour shift → no object; a whole-scene change → relearn; a quiet desk → no noise | `tests/live-session/v6873-desk-memory.ts` (generated scenes, JavaScript twin) | 9 pass |
| The same scenes through the Swift, every event identical | same file, Swift half | NOT RUN on Linux; **passes on the sandbox Mac** |
| Launcher and LocAI Senses twin: events, objects, lift from memory, desk actions need a run and a grant, clip saved, replayed with the same events, snapshots capped at 20 | `tests/live-session/v6873-desk-senses.ts` | 5 pass |
| Inventory, numbering, away and back, dashed outlines; pointing and closing to select; lost frames; apparent size changes nothing; the work area's geometry | `tests/live-session/v6873-desk-objects.ts` | 10 pass |
| States and when a copy lifts (pick-up, point-hold, button; not while a copy is on the stage) | `tests/live-session/v6873-desk-watch.ts` | 4 pass |
| The copy: lift from the at-rest picture, move, turn, resize, enlarge at 1.6×, return under 0.8×, shelf, let go; enlarging starts no look | `tests/live-session/v6873-replica-stage.ts` | 10 pass |
| D6 gestures including lost frames, a resting second hand, a hand that only grows in the picture | `tests/live-session/v6873-replica-gestures.ts` | 14 pass |
| Mounted: mark the corners, numbered outlines, select, Lift, Select another, Enlarge, Stop | `tests/mounted-ui/v6873-replicator.tsx` | 2 pass |
| Keeping objects still works with the new copy; the older Desk Lab pages | `v6873-kept-objects-desk`, `v6866-desk-lab`, `v687-desk-gestures`, `v6873-desk-smooth`, `v6873-desk-tracker`, `v6873-object-lift` | all pass |
| The `desk-1` probes on stand-in records | `scripts/probe/desk-1.test.mjs` | 13 pass |

One bug the new tests found and fixed: a pointing hold kept counting through a gap longer than a quarter second when no
frame arrived at all (LocAI Senses slows to 5 a second with no hand in view).

Removed with the behaviour they tested: the old stage and replicator cases for raising, framing, "nothing in your hand",
the second-lift flip, the iPhone still with webcam fallback, the look on enlarge and the phrase list; one line in
`v687-desk-gestures` ("no object was framed to lift"). `senses/liftTriggers.ts` is deleted.

## The sandbox Mac

`sandbox-ci` on `4e373a6a` (the code of this checkpoint): typecheck PASS, production build PASS, **LocAI Senses built
from these Swift sources**, the Swift-only test files 10 of 10 PASS (desk memory in Swift matches the twin event for
event; the 30 / 15 / 5 analysis rate matches), quick lane 160 of 160 files passed (ESCALATED, as on Linux), design
lint PASS. `evals-package-build` fails there only, as before (that Mac's toolchain; it passes on Ty's Mac).

What the sandbox cannot show: it has no camera. The camera glue (`HandPoseModule.swift`, `DeskVision.swift`) compiles
but has never seen a frame.

## Measured, not known (the `desk-1` receipt answers these)

- Whether desk memory holds under colour-changing bulbs and on a black mat (`referenceNoise`, relearns).
- Whether Apple's foreground instance agrees with the changed region on a real desk (`agreement`, `instanceScore`).
  A black object on the black mat is the known weak case; the search was not widened for it.
- Pinch against fist (`pinchHoldRate`, `fistHoldRate`).
- The cost of 30 analyses a second (`analysisFpsMoving`, `delayMs`, `cpuPercent`, `deskMs`).
- Time from picking up to the copy (`pickupMs`). The settle rule alone makes this about 0.5–0.9 s.

## Readings of the plan that Ty should know

- **"Away from you" needs the corner order.** The camera can't tell which edge is yours, so marking asks for the
  corners in a fixed order.
- **Same number on return is by size only.** The plan says "size and appearance"; appearance isn't compared yet.
- **A known object that leaves with a closed hand over it counts as picked up**, even if the closing wasn't read as a
  selection first. An object pushed away with an open hand is "moved", and no copy lifts.
- **The enlarged copy keeps two buttons** ("Ask TAI what this is", "Ask TAI to read the label"). They are Ty's own
  press, through the existing look path. Nothing looks on its own. Checkpoint 2 replaces them with the desk sense.
- **The old `pickup-b` steps `pickup-replica-lift` and `pickup-replica-gestures`** still describe raising and framing.
  They are left alone until Checkpoint 2, when `pickup-b` is run again.

## Ty's steps

1. Pull in GitHub Desktop. Restart LocAI.
2. In Terminal, in the LocAI folder:

   ```bash
   npm run probe -- --stage desk-1 --sha $(git rev-parse HEAD)
   ```

   It asks for each step in turn (mark the corners, hands away for 12 seconds, set three things down, point at each,
   pick one up, handle the copy, pinch and fist, move a hand for 20 seconds, record and replay a clip).
3. In the Desk Lab, press **Save what the Desk Lab saw** three times at moments worth seeing (for example: three things
   outlined; something that should have been outlined and wasn't; a copy on the stage). The files are in
   `.locai/tai/desk-debug/` in the LocAI folder. Attach the three `.png` files (and a clip if something went wrong) to
   the Claude session. Don't put them in GitHub.
4. Type "receipts are in".
