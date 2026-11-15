# Gate 7: close

Written at the original close and **rewritten on 2026-11-15** for the reworked Desk Lab (the rework replaced raising and
framing; see [CLOSEOUT](CLOSEOUT.md)). Everything here was built and checked on Linux. What Ty's Mac has shown of the Desk
Lab is in [CLOSEOUT](CLOSEOUT.md): his hands-only run (`desk-1`) and his two runs with TAI (`desk-2`), with what was accepted as debt.

## What changed at close

- **Version 6.8.7.3** in `package.json`, `package-lock.json` and `APP_VERSION` (`src/types.ts`).
- **Release notes:** the v6.8.7.3 entry in `src/pages/Releases.tsx` (routing, memory, Mac-side store, Say and late
  delivery, source pills, the reworked Desk Lab, keeping objects, talking over TAI, chart legends, cleanup). Rewritten at
  the close: corners, desk memory, numbered objects, selecting by pointing or closing a hand, the copy from the at-rest
  picture, open and closed hand, TAI on the picture, the look switch. It says plainly that looks are slow and "more sides"
  does not work yet, and keeps "candidate, not released".
- **Probe kit:** `docs/PROBE_KIT.md` lists `pickup-a` and `pickup-b` as they are in `scripts/probe/probe-list.json`.
- **Reports:** every gate has its report in this folder ([Gate 6](GATE_6.md) is the last). `RESUME.md` and
  `BUILD_STATE.md` are the lead builder's.

## The probe commands

`pickup-b` was **not re-run after the Desk Lab rework** (Ty accepted that at the close). The Desk Lab has its own two
stages, `desk-1` (hands only) and `desk-2` (TAI on the desk). Have ready: LocAI and Qwen running, the sandbox Mac shut
down, and an object to hold (a capo, a pick, a small box with a label). Then pull the branch in GitHub Desktop and run:

```bash
npm run probe -- --stage desk-2 --sha $(git rev-parse HEAD)
```

It asks you to move a hand over TAI, point and ask, drop a copy on him, and so on, and shows you the post before it sends
anything. `--stage desk-1` is the hands-only one.

## Things to try by hand

Start a Qwen + Apple Intelligence conversation in TAI unless a step says otherwise.

1. **Think hard.** Ask something that needs thought and add "think hard about it". The reply's route should say
   Apple's private cloud, and the stage should show "Thinking harder (Apple's private cloud)" while it runs.
2. **Last time.** Ask "what did we talk about last time?". The answer should name a date.
3. **Talking over TAI.** While TAI is speaking, say one word, "stop", then try "wait". Each should stop him. Do it
   under both settings, Conversational and Immediate (TAI Voice), and once with the microphone quiet or further away.
4. **Pocket voice at the start.** Start a fresh conversation. The first reply should be in your Pocket voice. If
   Apple's voice speaks first, export that conversation (TAI Activity › Conversations) and attach it.
5. **Say and Remind me.** Make a Say automation for two minutes from now ("Say: time to stretch") and hear TAI say it
   with no conversation open. Then set a "Remind me" for a time while LocAI is closed, reopen LocAI after it, and start
   a conversation: TAI should tell you it came late.
6. **Sources.** Ask something current that TAI looks up on the web. Sources should appear as pills under the answer,
   and TAI should not read out any web address.
7. **Mark the desk.** Test Lab › Desk Lab, choose the desk webcam, Start, then "Mark the corners" and click the four
   corners of your work area in the order it asks. The outline should stay on the picture, the picture and the hand
   joints should move smoothly, and everything outside the outline should be ignored.
8. **Objects and selecting.** Set something down inside the area and take your hand away: it should get an outline and a
   number. Pick it up and put it back. Point at an object (index finger out, the others curled) and hold still, or close
   an open hand on it: its outline and number should light up. (A black object on a black mat is the known weak case.)
9. **Copy, handle, shelf.** Pick up the selected object: its copy, from the picture of it lying at rest, should stay on
   the stage. For something you can't pick up, keep pointing a second longer or press Lift on its number. Close a hand
   (a pinch or a fist) on the copy to move it, open the hand to let it stay, twist your wrist to turn it, close both hands
   to turn and stretch it, let go of it at a side edge to shelve it, and roll your hand over to flip it. Use **Normal
   size** if it gets too big. The wrist roll and the shelf by hand have not yet been seen on a real hand.
10. **TAI on the desk.** TAI should fly onto the picture when you press Start, step aside when a hand comes near and turn
    toward the selected object, and go back when you press Stop. Point at an object and ask "what is this?": the picture
    should flash and the look should appear in TAI Activity. **It will be slow** (one was measured at about 85 seconds to
    the first sound). Drop a copy on TAI. Turn **Let TAI see the desk while the Desk Lab is on** off, ask again, and no
    look should be taken. Then turn it back on.
11. **Keep it.** Press Keep beside the copy's buttons (or say "keep this object"). Stop the Desk Lab, close the
    conversation, start a new one, Start the Desk Lab again and say "show me my ⟨its name⟩": it should come back on
    the stage. Then say "forget this object" and check "Kept objects" shows it gone.

**Known not working yet (do not expect these):** "more sides" (turning a held object to add closer pictures) found
nothing in 26 tries on Ty's desk; "where do I start?" outlining a part by its number and TAI's name suggestions have not
yet been seen working. The old steps for raising an object or framing it with both hands are gone.

When you're done, type "receipts are in".

## Checked on Linux for this gate

At the close push (2026-11-15): `npm run typecheck`, the full quick lane, `node scripts/preflight.mjs` and
`npm run check:design`; the results are in the session report. The sandbox Mac graded candidate `609c6f4e` on 2026-11-15; see [CLOSEOUT](CLOSEOUT.md#the-grid).
