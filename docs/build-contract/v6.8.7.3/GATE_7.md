# Gate 7: close

Everything here was built and checked on Linux. Nothing new in v6.8.7.3 is proven on Ty's Mac yet; Checkpoint B is
where that happens.

## What changed at close

- **Version 6.8.7.3** in `package.json`, `package-lock.json` and `APP_VERSION` (`src/types.ts`).
- **Release notes:** the v6.8.7.3 entry in `src/pages/Releases.tsx` (routing, memory, Mac-side store, Say and late
  delivery, source pills, Desk Lab, the replicator, keeping objects, talking over TAI, chart legends, cleanup). It
  states nothing as proven on the Mac and keeps "candidate, not released".
- **Probe kit:** `docs/PROBE_KIT.md` lists `pickup-a` and `pickup-b` as they are in `scripts/probe/probe-list.json`.
- **Reports:** every gate has its report in this folder ([Gate 6](GATE_6.md) is the last). `RESUME.md` and
  `BUILD_STATE.md` are the lead builder's.

## Checkpoint B: the command

Have ready: LocAI and Qwen running, the sandbox Mac shut down, an object to hold (a capo, a pick, a small box with a
label), and your iPhone if you want to try it as the close-up camera. Then pull the branch in GitHub Desktop and run:

```bash
npm run probe -- --stage pickup-b --sha $(git rev-parse HEAD)
```

It runs everything in `pickup-a`, then the Desk Lab and replicator steps. It asks you to speak, start the Desk Lab, hold
something up and make gestures when it needs you. It shows you the post before it sends anything.

## Ten things to try by hand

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
7. **Desk Lab.** Test Lab › Desk Lab, choose the desk webcam, Start. The picture and the hand joints should move
   smoothly, with no stutter.
8. **Lift and handle** (changed after Checkpoint B). Hold your object in one hand and keep it still: a border appears
   around what LocAI found. Raise it toward the camera and a copy of just that object lifts onto the stage. Also try
   an object lying on the desk: frame it with both hands until the border appears, then widen them. Then pinch the
   copy and drag it, rotate it with two pinched hands, pinch it and hold for the magnifier, put it on the shelf and
   bring it back, lift the other side and flip it, then let it go. Your other hand can rest in view.
   (The cut-out's edges are rough around your fingers in this first version.)
9. **Ask about it.** Lift it again and enlarge it (the Expand gesture, or "Enlarge for TAI"). Only now does TAI look.
   Ask "what is this?" and "read the label". Then ask something unrelated: that turn should carry no picture.
10. **Keep it.** Press Keep beside the copy's buttons (or say "keep this object"). Stop the Desk Lab, close the
    conversation, start a new one, Start the Desk Lab again and say "show me my ⟨its name⟩": it should come back on
    the stage. Then say "forget this object" and check "Kept objects" shows it gone.

When you're done, type "receipts are in".

## Checked on Linux for this gate

`npm run typecheck`, `npm run check:design`, `npm run check:artifacts`, `npm run probe:test`, `npm run build`, and the
app's release-notes test (`tests/mounted-ui/app-root.tsx`). The milestone grid has not been run; Ty dispatches it once,
on the candidate SHA, after Checkpoint B.
