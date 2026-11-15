# v6.8.7.3 — Desk Lab rework, Desk Checkpoint 2 (TAI)

Plan: [Desk Lab rework](LocAI_v6_8_7_3_DESK_LAB_REWORK_2026-11-14.md), D5 "more sides" and D10–D12.
Before it: [Desk Checkpoint 1](DESK_CHECKPOINT_1.md) and Ty's `desk-1` receipt on `c90d681b` (issue #101), read first.

Nothing in this checkpoint has run against Ty's camera or his models. Linux proves the logic with stand-ins; the sandbox
Mac compiles the Swift. What only Ty's Mac can show is under "Measured, not known".

## What Ty's `desk-1` receipt said, and what was done

8 pass, 1 fail, 3 not run on `c90d681b`. His three snapshots show the desk memory working on the black mat: two things
set down were outlined and numbered with all three signals agreeing (agreement 1, Apple's instance score 0.53–0.57),
shimmer 0, no relearns.

| Receipt | Reading | Done |
|---|---|---|
| `desk-reference-noise` PASS: shimmer 0, relearns 0 | Desk memory holds on his mat and lights. | Nothing. |
| `desk-objects` NOT RUN (`NO_OBJECT_RECORDED`, but 2 objects on the desk); `desk-pickup` NOT RUN (`NO_LIFT_RECORDED`, but Ty saw the copy); `desk-select` FAIL (1 of 3 by pointing) | The page records these rows the moment they happen. The probe only counted rows from after its own question, and Ty had already set things down and lifted one while the earlier steps ran. The snapshots show objects 1 and 2 outlined and a copy on the stage. **A reading, not proven**: no row from before the question was read. | The desk probes now count what the Desk Lab recorded since the first desk probe of the run began (same commit). The shimmer and speed steps still measure their own seconds. The launcher's telemetry read takes a `since`. If `desk-select` still shows fewer than three by pointing on the next run, pointing itself is the fault. |
| `desk-replay` NOT RUN (`NO_REPLAY_RECORDED`; the clip was saved, 203 pictures) | "Replay the last clip" only works after Stop, and the probe didn't say so. Not proven either. | The probe now says: press Stop, then Replay. |
| `desk-handling` PASS: grab 16, move 16, turn 14, two hands 4, shove 2, shelf 1 | Handling is recognised. | Ty's notes a–c below. |
| `desk-hold-rates` PASS: pinch 0.77, fist 0.84 | Both closed shapes hold; both stay. | Nothing. |
| `desk-speed` PASS: 26 analyses a second while moving, joints delay 97 ms, 63% of one processor core, desk memory 11 ms a frame | 30 a second is affordable but not free. The page showed "The Mac is short on memory". | Nothing changed. Reported. |

Ty's notes:

- **a. The copy over the hand is awkward to steer.** A held copy is now see-through, so the hand and its joints show.
- **b. A copy stretched too far can't be managed.** It stops at 2.5× (60% of the picture's width), one squeeze brings an
  enlarged copy back (it used to need squeezing under 0.8× from wherever the stretch ended), and **Normal size** is a button.
- **c. Turning the copy over with the wrist feels off.** The copy is a flat picture. Turning your hand flat on the desk
  (like a dial) turns it; rolling your wrist over does not flip it, and nothing here reads that roll. "More sides"
  (below) adds up to four closer pictures and **Next side** steps through them. It is still pictures, not a 3D model.
  Turning it over as a gesture is out of this plan's scope. Question 1 in `RESUME.md` asks what felt wrong.
- **Apple's voice on the first turn.** Cause found: the Pocket voice was still loading when the first reply was ready,
  and LocAI fell back to Apple's voice at once. Now the first reply of a conversation waits up to 4 seconds for a voice
  that is already loading, then falls back as before. Later replies are unchanged. Nothing about memory use changed.

## What was built

| # | Decision | What it is now |
|---|---|---|
| D5 | More sides | After a pick-up, while the object is held steady in view, LocAI Senses adds closer pictures of it (up to 4, at least 1.2 s apart, within 30 s): Apple's foreground mask around the holding hand, minus the hand. The copy's panel says "Turn it to add sides · 2"; **Next side** steps through them. A try that finds nothing adds nothing. No model decides. |
| D10 | TAI on the preview | Pressing Start flies Mini TAI onto the camera picture (the same Mini TAI, moved), also in the 2× view. Stop sends him back where and how he was. He sits at a far corner of the work area, moves to the other corner when a hand comes near, and leans toward the selected or highlighted object. He never sits on a control, and his own buttons work. A flash crosses the picture every time he takes a picture. If TAI is closed, he stays closed. |
| D11 | The desk is a sense | While the Desk Lab runs, TAI's turn code gets one fact: the desk is live, the numbered objects, and what Ty is indicating (selected or pointed at, or the object whose copy is on the stage, within the last 5 s). **"This", "that", "these", "those"** while something is indicated → one look at that object (LocAI's rule, no model). Otherwise the routing decision gains one field, `needs_desk_look` (none, object, desk), filled in by Apple's model with that fact in front of it; "it" is left to that decision so "what time is it" doesn't look. A desk look is the work area with every object's number drawn on it (LocAI Senses draws them). With the desk off the decision is exactly the old one. |
| D11 | The switch | **Let TAI see the desk while the Desk Lab is on** (Desk Lab settings), on by default. Off: no looks at all. |
| D11 | Where pictures go | Only to the on-device model that sees (Qwen), through the existing look path: LocAI Senses holds the picture, the launcher puts it in that model's single-use slot, the page confirms its hash. Apple's own model can't see pictures. No cloud model and not Apple's private cloud: a turn with a look is no longer sent up automatically, not even its words. Remote, trigger and wake-word turns never start a desk look. |
| D11 | Flash and Activity | Every look flashes and is written to TAI Activity ("Looked at your desk" / "Looked at object 3"). |
| D11 | Highlighting | When TAI answers a desk look with a number ("number 2"), LocAI outlines that object in green for 8 seconds and TAI leans toward it. LocAI checks the number exists. |
| D11 | Hand it to TAI | Let go of a copy on him. With a conversation on he answers aloud. With none he answers once in text beside himself, and no conversation starts. The enlarged copy's two buttons do the same. |
| D12 | Names | TAI's name for an object shows on its tag as "Sharpie?"; tap to accept. Or say "call this the capo" while pointing at it, or type it in "Name of object 3". Keeping an object is unchanged. |

The Desk Lab's privacy line now says TAI may take one picture when asked or handed something, and how to stop that.

## Checked on Linux

The quick lane on the finished code: every file that ran passed (verdict ESCALATED: E1, E4 and two UNCOVERED files,
for the one milestone run). `npm run typecheck`, the design lint and `npm run probe:test` (117 of 117) pass. With
Apple's open-source Swift now installed in the cloud session, the Swift half of the desk memory test runs on Linux too.

| Promise in the plan's "Checked by" | Where | Result |
|---|---|---|
| A demonstrative with something indicated attaches a look; with nothing indicated it doesn't; with the switch off it never does; the decision's `desk` → a desk look; `object` with nothing indicated → the desk; the decision is asked once, not twice; without the desk the decision's schema and instructions are exactly the old ones; naming needs no model | `tests/live-session/v6873-desk-routing.ts` | 8 pass |
| A desk picture is never in a cloud or private-cloud request: a look turn is not sent up, and an explicit cloud request carries no picture or picture hash | same file | pass |
| A fixture model answering by number drives a highlight; an unknown number outlines nothing | `v6873-desk-routing.ts`, `v6873-desk-sense.ts` | pass |
| The fact, its 5-second memory, the switch, Stop forgets; looks for one object and for the desk (numbers passed and described); refusals fetch and hold nothing; flash, Activity entry and record each time; hand-over with and without a conversation; suggestions never over Ty's own name | `tests/live-session/v6873-desk-sense.ts` | 15 pass |
| Through the launcher and the LocAI Senses twin: the numbered desk picture, fetched by hash, held for the local vision model only; refused without a run; gone after Stop | `tests/live-session/v6873-desk-look-senses.ts` | 3 pass |
| Mounted: the switch (on by default; off means no look), the name field, "Sharpie marker?" tapped to accept, the green outline, Stop | `tests/mounted-ui/v6873-desk-tai.tsx` | 2 pass |
| TAI on the picture: far corner, avoids controls, moves aside without flicker, turns, the flash, goes back at Stop, the 2× view | `tests/live-session/v6873-desk-presence.ts`, `tests/mounted-ui/v6873-desk-presence.tsx` | 5 and 2 pass |
| More sides: a steady hand gives a view, a moving one none, a fifth is refused, 30 s ends it, only-hand gives none; added to the right copy, capped at 4; Next side cycles | `v6873-desk-memory` (JavaScript and Swift, 15), `v6873-desk-senses` (6), `v6873-desk-watch`, `v6873-replica-stage`, `v6873-replicator` | all pass |
| The first reply waits (bounded) for a warming Pocket voice; later replies don't | `tests/live-session/v6864-pocket-voice.ts` | 6 pass |
| The `desk-2` probes on stand-in records | `scripts/probe/desk-2.test.mjs` | 9 pass |

Two bugs the new tests found, fixed: a look from a spoken turn carried no object number, so "what is this" while
pointing would have been refused every time; and a name suggestion was recorded for an object Ty had already named.

## The sandbox Mac

`sandbox-ci` on `9e2410e9` (the same Swift as this checkpoint; the commits after it change only TypeScript, tests and
documents): typecheck PASS, production build PASS, **LocAI Senses built from these Swift sources** (the numbered desk
picture and "more sides" compile), the Swift-only test files 10 of 10 PASS, quick lane 166 of 166 files passed
(ESCALATED, as on Linux), design lint PASS. `evals-package-build` fails there only, as before.

What the sandbox cannot show: it has no camera and no models. The new camera code compiles but has never seen a frame.

## After Ty's `desk-2` run on `37df728c` (2026-11-14)

Receipt (issue #101): 4 pass, 1 fail, 5 not run. Ty also attached one exported conversation and seven notes.

| What Ty saw | Cause | Done |
|---|---|---|
| "What is this" did nothing; answers took very long or never came (`desk2-what-is-this` FAIL `LOOK_NOT_ATTACHED`: 2 looks, both refused) | **Proven from the receipt, the conversation's consent rows and the code.** The pointing rule fired both times and the object's picture was fetched. The launcher shows a picture to Qwen only after Qwen's vision check has passed in this run of the worker, and the desk look never ran that check (a spoken "look" does). So both looks were refused, the turn went on with no picture, and Apple's model was left to answer "What is this?" with nothing to see: a minute of silence and a reminders read in the export. | A desk look runs the vision check first (once per worker). If he still can't look, **TAI says why** himself and no model answers blind. The record and the probe now name the reason (`LOOK_REFUSED_VISION_NOT_READY`, `LOOK_REFUSED_NO_PICTURE`). |
| Slow turns with the Desk Lab on | With the desk live, every turn LocAI didn't recognise waited for an extra routing decision (seconds on Ty's Mac), even under his "pre-screen" arrangement that normally skips it. Whether Qwen itself is slow while the camera runs is **not measured**. | The decision is asked about the desk only for turns the pre-screen flags (questions, long or specialist turns, follow-ups). While Qwen reads a desk picture the hand analysis holds at 15 a second instead of 30 (it lets go by itself after 45 s). |
| "Where do I start?" recorded no desk look | Unknown: the receipt couldn't say whether the decision was asked or what it answered. | A `desk-decision` row each time; the probe reports them (`DECISION_SAID_NO_DESK_LOOK`, `DECISION_NOT_ANSWERED`). |
| Conversations dropping out at the start | **No cause found** in today's changes (TAI's move onto the picture, the 2× view, the voice wait). One unproven possibility: Mini TAI's End-session button now sits on the picture. | Nothing changed. An export of a conversation that dropped would settle it (the timeline's stop event and its reason). |
| A copy can't be dropped on TAI because he moves away from the hand | By design he moved aside from any hand. | While a copy is held he stays put and shows a quiet ring; a drop counts within his orb plus 40%. |
| The probe said no hand was over TAI, though he moved aside | A row was written only when he switched corners. | A row whenever his place changes with a hand near, and when a hand covers him and he stays. Which shift moved him on Ty's Mac is not proven. |
| Mini TAI loses his event horizon on the picture and doesn't get it back | **Proven.** The ring was put into the dock's element once; moving the dock into the 2× view and back makes a new element, and the ring stayed in the old one. | The ring, the dock's placement and the scene follow the element. A mounted test fails on the old code. |
| "More sides" didn't seem to work (`desk2-sides`: 26 tries, 1 added) | Unknown without his camera: a failed try gave no reason. | Every failed try has a reason, on the copy's panel and in the receipt (mostly hand, too small, too big, couldn't pick it out) with the size ratio. No threshold was loosened. Sides need a copy: grab the object with a closed hand (or select it) and lift it clear. A copy made with Lift or by pointing now opens to sides when its object is picked up, and says so until then. |
| Shelf items can't be selected | Not unclickable in the code. A copy shelved at the right edge came back at that same spot, under the shelf, so a click looked like nothing; and no hand gesture reached the shelf. | It comes back clear of the shelf. An open hand over a shelf item highlights it; closing the hand brings it back already held. |
| Ty expected a wrist turn to flip the copy over | It only turned in the picture's plane. | Rolling the hand over (palm down ↔ palm up) while holding a copy flips it: to the next side when it has several, to its mirror image when it has one. Read from which way the knuckles run, never from the hand's size. |

Ty's answers: TAI's size on the picture is right; hold off on "a pick-up needs selecting first".

Checked on Linux after these changes: typecheck, the full quick lane (every file that ran passed; ESCALATED as
before), `npm run probe:test` 117 of 117, the design lint. New or extended tests: the vision check before a look and
the refusal sentence through the hybrid brain, the cloud wrapper and the Qwen-only wrapper (no model called); each
sides reason in JavaScript and Swift; the roll flip (a roll flips once, a wobble at edge-on doesn't, no spin during
the roll, two hands don't flip); the shelf by click and by hand; TAI's ring through the 2× view and back; the
hand-over wait.

The sandbox Mac on `525a877a` (the code of these fixes): typecheck PASS, production build PASS, **LocAI Senses built
from these Swift sources** (the vision yield, the side reasons), Swift-only tests 10 of 10 PASS, quick lane 166 of 166
files passed (ESCALATED), design lint PASS. `evals-package-build` fails there only, as before (this time with the code
`ENGINE_CHECK_FAILED` instead of `FRAMEWORK_NOT_USED`; nothing in this work touches it).

**Not verified anywhere:** that the vision check passes on Ty's Mac and Qwen then answers in reasonable time; the roll
flip and the shelf gestures on a real hand; the reasons "more sides" will give.

## Measured, not known (the `desk-2` receipt answers these)

- Whether Apple's routing model sets `needs_desk_look` sensibly on Ty's questions ("where do I start?").
- Whether Qwen recognises small things from this webcam, reads the drawn numbers, and answers by number. If it
  doesn't say "number N", nothing is highlighted.
- Whether the name taken from TAI's first sentence is a usable name.
- Whether "more sides" finds the object in a hand at all. The hand is cut away along its joints; fingers over the
  object will leave gaps. This is the least certain part.
- Whether TAI on the picture is in the way at the normal preview size (he is 128 px there).
- A hand-over with no conversation answers only if Qwen is already loaded on the Mac. Otherwise TAI says he can't
  look right now.

## Readings of the plan that Ty should know

- **"It" does not trigger a look by rule.** Only this/that/these/those do; "it" goes to the routing decision.
- **TAI highlights by saying a number**, and LocAI outlines it. The model does not call a tool; Qwen has none here.
- **With Qwen-only conversation options** there is no routing decision, so only the pointing rule and naming work;
  "where do I start?" needs the option that has Apple's routing decision.
- **Indicating** includes the object whose copy is on the stage, the whole time it is there.
- **Kept objects** still store a front and a back only; extra sides are not saved.

## Ty's steps

1. Pull in GitHub Desktop. Restart LocAI.
2. In Terminal, in the LocAI folder:

   ```bash
   npm run probe -- --stage desk-2 --sha $(git rev-parse HEAD)
   ```

   It asks for each step in turn: watch TAI fly onto the picture and move a hand over him; point at something and ask
   "what is this?"; drop a copy on TAI with a conversation on and with none; set three things down and ask "where do I
   start?"; pick something up and turn it; accept a name and say "call this the …"; the switch off, then on.
3. Optional, to settle the three "not run" steps from last time:

   ```bash
   npm run probe -- --stage desk-1 --sha $(git rev-parse HEAD)
   ```

4. If something looks wrong, press **Save what the Desk Lab saw** and attach the files from `.locai/tai/desk-debug/` to
   the Claude session (not GitHub).
5. Type "receipts are in".
