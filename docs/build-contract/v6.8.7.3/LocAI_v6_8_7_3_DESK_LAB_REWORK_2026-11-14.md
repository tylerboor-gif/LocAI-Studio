# LocAI v6.8.7.3 — Desk Lab rework (after Owner Checkpoint B)

**Builder:** Cloude (Claude Code, Fable 5.2, fresh session) · **Owner:** Ty · **Planner:** Claude (claude.ai, 2026-11-14)
**Branch:** the v6.8.7.3 branch, tip `341b5517` or later. Never rebase or force-push. This work stays in v6.8.7.3.
**Read first:** `docs/HOUSE_RULES.md`, `docs/DESIGN_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.7.3/CHECKPOINT_B.md`, Ty's `pickup-b` receipt on `341b5517` (issue #101). Then only the files named here.
**This document replaces** D7 and D8's lifting and handling in the v6.8.7.3 plan, and the Checkpoint B answers about raising, framing and "words about the object". Everything else in that plan stands.

## Why a rework, not another patch

Two reissues failed for reasons the code shows:

- **It can't tell holding from hovering.** `ObjectCutout.swift` takes Vision's "foreground" inside the hand's box plus 2.2 palm lengths. From a camera above a desk, the keyboard is foreground and anything under the hand is "touched". Receipt: cut-out 597 × 569; Ty's screenshots show a border a quarter of the picture wide.
- **Three things guess depth from the hand's apparent size** (raise to lift, push to discard, hold versus hover). Size changes more with wrist tilt than with height.
- **Handling is brittle.** A pinch must start on the copy, both hands must pinch to turn, and one low-confidence frame clears the gesture (`replicaGestures.ts`). Receipt: move, turn, magnifier, shelf, flip all 0.
- **The button picks the larger hand** (the one that just clicked), and the lift watcher keeps drawing borders while a copy is enlarged.
- **TAI only looks on trigger phrases** with an enlarged copy, so "what is this" was answered from memory.

The new design removes those causes instead of tuning them. The decisions below are made. If the code contradicts one, take the safer reading and write the question in `RESUME.md` under "Questions for Ty".

## How to work

- **Two checkpoints. Stop at each.** Checkpoint 1 is hands only, no TAI. Checkpoint 2 adds TAI. Do not start Checkpoint 2's product work until Ty's Checkpoint 1 receipt is read and its failures fixed.
- You can't see Ty's desk. So **every decision that depends on a picture reports numbers** in the receipt, and can be saved as a debug snapshot (D9). If Ty attaches snapshots or a clip to this session you may look at them. Never commit them.
- Swift is compiled and tested on the sandbox Mac (`sandbox-ci`). It has no camera: test picture logic with generated fixture images there. Ty shuts the sandbox Mac down during Desk Lab sessions, so a run may queue.
- Probe first (house rule 15). Read receipts from #101 yourself. Full quick lane before each push.
- Fable draws on Ty's plan quickly. Spend it on D2, D3 and D11. Delegate layout fixes, block conversions, test runs and reports to subagents on Sonnet or Opus. Read narrowly. Keep `RESUME.md` true so any session can continue.

## Ty's setup (as of 2026-11-14)

- Camera: an eMeet C960 webcam on top of the monitor, aimed down at the desk. It stays there. An overhead boom was tried and rejected (wobble; the monitor was in view).
- The desk mat is black. Every light in the house is a colour-changing bulb, and there is a window with daylight. Colour and brightness will shift.
- Mac: M2 Pro, 16 GB.

## Decisions

### D1. Calibrate the desk once

- A **Calibrate** step: Ty clicks the four corners of his work area on the preview. Store the corners per camera in the Mac-side store. Show the outlined area on the preview at all times; a "Recalibrate" button redoes it.
- From the corners derive: the **work-area mask** (everything outside is ignored: Ty's body, the monitor, the floor), **desk coordinates** (0–1 across the area, via the homography), and the **directions** "away from you" (near edge to far edge) and sideways.
- Positions, gesture directions and TAI's place (D10) use desk coordinates. Pictures are shown and cut out as the camera sees them; do not flatten them in this build.
- Without a calibration the Desk Lab still tracks hands, and says "Mark your desk's corners to select objects."

### D2. Desk memory (LocAI Senses, memory only)

- Keep a reference picture of the work area at analysis size. Compare the live picture to it by **structure** (edges and local contrast on normalised brightness), not colour, so a colour-bulb shift isn't read as an object.
- Update the reference continuously wherever nothing is moving and no hand or arm is near. Daylight drift is absorbed this way.
- If most of the area changes at once (a light scene change, a bumped camera), relearn the whole reference and show "Relearning the desk…". If the mismatch persists, suggest recalibrating.
- **Settle rule:** a region that differs from the reference, has no hand near it, and has been stable for 0.5 s is an event: something **appeared**, was **removed**, or **moved**. Shadows of arms are gone by then.
- Nothing here is saved or sent anywhere. Report `referenceNoise` (share of the area that "changed" over 10 s with no hands).

### D3. Objects: the desk learns what you handle

- An in-session inventory, at most 12 objects, forgotten when the run ends.
- An object is born from a settle event. Its **outline** is the changed region. Its **picture** is taken at rest, with no hand on it: the live picture for something set down, the old reference for something taken away.
- **Three signals, and they must agree:** the changed region (D2), Apple's foreground instance mask run only on a crop around that region (use an instance's edge when it and the region mostly overlap), and movement when it is picked up. Report an agreement score per object. Low agreement draws a dashed outline and can still be selected.
- **Something never moved** (the keyboard): when Ty points at it (D4), run the foreground mask in a small area around the fingertip and take the instance under the pointer. Refuse one that fills most of the work area.
- Hands and forearms are never objects (hand joints, plus person segmentation if the SDK dump confirms it; the bone brush is the fallback).
- Every object gets a **number tag** the moment it is outlined (D12). No model is involved.
- A black object on the black mat is the known weak case. Report it honestly (`agreement`, `outlineShare`); do not widen the search to compensate.

### D4. Selecting

Two ways, both on the desk, neither needing TAI:

- **Point:** index finger out, the others curled. The object at or just beyond the fingertip, held 0.4 s, is selected.
- **Close your hand on it:** an open hand that closes with its grip over a known object selects it. This is what picking something up looks like.

Selection draws the object's outline and number tag. One selection at a time. Remove two-hand framing as a way to lift.

### D5. The replica comes from the at-rest picture

- **Pick it up:** when the selected object leaves its spot in a closed hand, its replica peels off where it lay. The trigger is the object leaving, never the hand's size.
- **Can't pick it up:** keep pointing 1 s more while a ring fills on the outline, or press "Lift" on the tag. The button no longer guesses a hand.
- Keep the lift's moment (scan line, peel, sound cue), drawn on the preview.
- **Checkpoint 2 only — more sides:** while the picked-up object is held in view and steady, LocAI Senses may add closer views of it (up to 4), finding it by its at-rest appearance and its movement. Show "Turn it to add sides · 2". Best effort: a failed view adds nothing. Always offered, never required; no model decides.
- When it is set down again it rejoins the inventory, with the same number if its size and appearance match.

### D6. Handling a replica: open hand, closed hand

No gesture may depend on the hand's apparent size. Remove the raise, the growth push and the "pinch must start on the copy" rule.

| What Ty does | What happens |
|---|---|
| Closes a hand over the replica (pinch or fist, either counts) | Grabs it; it moves with the hand, one to one |
| Opens the hand | Drops it; it stays there |
| Twists the wrist while holding it | Turns it, continuously |
| Closes both hands on it | Turns and resizes it together, continuously; past 1.6× it is enlarged for Ty to see, under 0.8× it returns |
| Releases it at a side edge | Puts it on the shelf (as now) |
| A fast open-hand shove that starts on it | Lets it go: away from you is the push, sideways is the swipe |

- Magnifier and flip are buttons for now. One-hand resize is out of scope.
- Hover first: the replica highlights when an open hand is over it for 150 ms, so Ty can see a grab will land.
- **Survive lost frames:** keep a gesture alive through up to 250 ms of a missing or low-confidence hand.
- Show a small hand cursor and a state chip (Free / Grabbed / Turning).
- Measure pinch against fist on Ty's desk (hold rate while moving). Keep whichever closed shapes hold reliably; report both.
- Enlarging no longer makes TAI look (D11).

### D7. One state at a time

Calibrate → Watching → Selected → Copy on stage → Enlarged. With a copy grabbed or enlarged there are no selection borders and no lift hints. "Select another" returns to Watching.

### D8. Smoothness

Analyse 30 times a second while a hand is moving, 15 at rest, 5 with none. Draw the joints one frame ahead by their velocity. Drop back to 15 if the thermal state isn't nominal. Report delay and processor use.

### D9. Seeing what it saw

- **"Save what the Desk Lab saw":** the picture, the work area, the changed region, the foreground instances, the final outline and the numbers, to `.locai/tai/desk-debug/`. At most 20, a Clear button, never in git, never sent anywhere.
- **"Record a test clip"** (10 s, same folder) and a replay path, so desk memory and selection can run on a saved clip. A probe replays it and reports numbers.

### D10. TAI on the preview (Checkpoint 2)

- Pressing Start flies Mini TAI into the preview, where he stays while the Desk Lab runs, including in the 2× view. Stopping returns him. It is the same Mini TAI, moved; not a second one.
- He has a place in desk coordinates (default: a far corner of the work area). He moves aside when a hand comes near and turns toward the selected object.
- A visible flash on the preview every time he takes a picture.
- He never covers a control, and his own controls stay reachable (design rules).

### D11. The desk is a sense, not a mode (Checkpoint 2)

TAI must stay everything he already is while the desk is on. Nothing here may be a "Desk Lab mode" or a phrase list.

- **Desk context for routing:** a small fact like the other senses: the desk is live, how many objects, and what Ty is **indicating** (the object pointed at, held, selected or grabbed within the last 5 s).
- **"This" resolves to what is indicated.** The existing routing decision gains one field, `needs_desk_look` (`none`, `object`, `desk`), with a deterministic pre-screen for a demonstrative ("this", "that", "it") while something is indicated. "What is this", "what's this object" and "read that" must all work. Remove the Checkpoint B list of words about the object.
- **Looking at the desk** (`sense.desk.look`, Read): either one object's picture, or the work area with every object's **number drawn on it** plus the list of tags and names, so the model can answer by number.
- **Ty's standing permission** (2026-11-14): one setting, "Let TAI see the desk while the Desk Lab is on", a `Toggle`, on by default. Off returns to no looks. Each look flashes (D10) and is recorded in TAI Activity.
- **Desk pictures go only to the on-device models** (the existing look path: Apple's image input or Qwen vision). Never to Apple's private cloud or any cloud model. A turn that carries a desk picture is not escalated automatically.
- **Highlighting** (`desk.highlight {number, label?}`, harmless, no approval): TAI outlines an object by its number, with an optional short label, and turns toward it. LocAI checks the number exists.
- **Hand it to TAI:** dropping a replica on him is a look at that object. With a conversation on he answers aloud. With none, he answers once in text beside himself and no session starts.
- Web lookup, memory and everything else route as they do today. The target experience: parts laid out on the desk, Ty asks "where do I start?", TAI looks at the desk, looks things up if needed, highlights one part and talks him through it. Recognising small parts from this webcam is unproven; report what the models actually return.

### D12. Names

- The number tag is the object's handle from the moment it is outlined.
- A name comes from TAI's look (shown as a suggestion, "3 · Sharpie?", accepted with a tap) or from Ty ("call this the capo", or the name field).
- Keeping an object (D8 of the plan: keep, save, the Kept objects drawer) is unchanged and stores the name.

### D13. Ty's layout notes (`DeskLab.tsx`)

1. The first line under "Camera and hand tracking" must not wrap early and push the preview down.
2. "Customize" does nothing: wire it or remove it.
3. "Kept objects" moves to the right column under the Camera pane, sized to match.
4. "Compare two cameras" becomes a sub-line under the camera selection row, shown as available, not needed.

### D14. Cameras

Close-ups default to the desk webcam, and the iPhone is held ready only when Ty chooses it. The iPhone's Desk View works but arrives through the 10-frames-a-second fallback feed; leave it as is.

### D15. Carried debt: `apple-bridge`

The receipt now carries its wait line: `state stopped; turns 2; last events: response.completed, mic.stopped, error, spend.updated, session.stopped; foreign requests 2`. Barge-in passes on Ty's Mac under both settings (`pickup-bargein`). So resolve it now: report which hosts the two foreign requests went to and what the error was, then make the test hermetic. Retire it only if it guards just the legacy helper and the barge-in matrix covers the rest.

## Checkpoints

### Desk Checkpoint 1 — hands only

D1–D4, D5 (without "more sides"), D6–D9, D13, D14, D15.

- **Ty can:** mark his desk, set things down and see them outlined and numbered, select one by pointing or grabbing, pick it up and see its copy stay behind, move, turn, resize and shove the copy away.
- **Checked by:** Swift tests on generated fixtures (a hand over a keyboard with nothing moved → no object; an object set down → that object only; a colour shift → no object; a whole-scene change → relearn); gesture tests for D6 including lost frames; mounted tests for the states.
- **Probe stage `desk-1`** (Ty performs each step when asked): calibration saved; `referenceNoise`; three objects set down (appeared, `agreement`, `outlineShare` each); each selected by pointing; one picked up (peel, time); grab-move, one-hand turn, two-hand turn-resize, shove, shelf; pinch and fist hold rates; delay and processor use at 30 a second; the replay of a saved clip.
- **Stop.** Tell Ty: pull, restart LocAI, run `npm run probe -- --stage desk-1 --sha $(git rev-parse HEAD)`, save three debug snapshots and attach them, then type "receipts are in".

### Desk Checkpoint 2 — TAI

D5's "more sides", D10–D12.

- **Ty can:** see TAI on the preview, ask "what is this" about what he's pointing at, hand TAI an object, ask where to start and see a part highlighted.
- **Checked by:** router tests (a demonstrative with something indicated attaches a look; with nothing indicated it doesn't; with the setting off it never does); a fixture model answering by number drives a highlight; a desk picture is never in a cloud or private-cloud request (request-shape test).
- **Probe stage `desk-2`:** TAI visible and out of the hands' way; "what is this" while pointing (look attached, object number); hand to TAI with and without a conversation; a highlight by number; sides added on a pick-up; the look flash and Activity entry each time.
- Then the plan's Owner Checkpoint B stands: full `pickup-b`, hands-on list, candidate named only when clean or sorted.

## Out of scope

One-hand resize. Magnifier and flip as gestures. Flattening the picture into a top-down view. A second camera for fingertip height or desk taps. The GoPro. A projector. Speeding up Desk View's fallback feed. Remembering the desk's objects between sessions (only kept objects persist). Recognising named people. Sending any desk picture off the Mac.

## Contradiction check

- **The v6.8.7.3 plan's D7** (lift from the hand, expand to lift, the six gestures) and **Checkpoint B** (raise, frame, the phrase list) are replaced here.
- **House rule 1:** desk memory, objects, snapshots and clips stay on the Mac; desk pictures reach only on-device models.
- **House rule 3:** Stop ends the run, and with it desk memory, objects and TAI's place on the preview.
- **House rule 4:** an outline with low agreement is drawn as uncertain; TAI's name for an object is a suggestion until Ty accepts it.
- **House rule 6:** looking and highlighting are read-only and harmless; nothing here acts on Ty's apps.
- **The Desk Lab's promise** changes again and must say so in its own words: while it runs, LocAI remembers what the desk looks like, on this Mac only, and forgets when it stops; TAI may look when the switch is on.
- **Not verified by the planner, measured instead:** whether desk memory holds up under colour-changing lights and on a black mat; whether Apple's foreground mask agrees with the changed region on a real desk; pinch versus fist; whether the on-device models can recognise small parts; the cost of 30 analyses a second.
