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

CHECKS_PLACEHOLDER

## The sandbox Mac

SANDBOX_PLACEHOLDER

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

TY_STEPS_PLACEHOLDER
