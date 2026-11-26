# v6.8.8.2 Gate E: delivery

**Status.** First slice built on Linux: the orb pill (E1) and the Mini TIA ribbon and drawer (E2). Not yet built: asking her "what's waiting?" through the typed decision (E2), "Save this" (E3), and the Help paragraphs (E4). Nothing is proven on Ty's Mac. NOT RELEASED · NOT QUALIFIED.

Sandbox CI on `c0f8cb48` (run 45667746258): **success**.

## What was built (`src/components/tai/TaiDelivery.tsx`, mounted by `TaiAppHost.tsx`)

**E1. The pill.**
- One compact translucent pill at the bottom rim of the orb, on the full orb (from the ring's geometry) and on Mini TIA (under the mini orb), like the phone glyph's placement.
- It says what is open: "2 changes overnight" (or "while you were away" when a change was made outside 01:00–06:00), "1 idea", "1 job finished", joined with "·".
- No pill means nothing is open. It follows the analyst store (`subscribeFindings`), the sleep pass's unseen changes (read every minute) and TIA's finished jobs.

**E2. Mini TIA: the ribbon and the drawer.**
- **The ribbon:** a borderless two-line subtitle under the mini orb. Ty's last line is dimmed; hers is current. It fades 8 s after the last line while she is not speaking.
- **Click the ribbon or the pill:** a translucent card (340 px wide, at most 400 px tall), built from the shared `Surface` and `Button` blocks:
  - **Open items first.**
    - A sleep change: one sentence ("TIA tidied away “…”", or "TIA will let “…” fade unless it comes up again"), "Why:" with its reason and evidence count, and **Undo** or **Keep**.
    - An idea (a clean-up proposal): its title, "Why:" with its summary and evidence count, and **Do it** (runs `actOnProposal()`, recorded in TIA Activity), **Later** and **Dismiss** (runs `dismissFinding()` through `actOnProposal`; it is not proposed again).
    - Finished jobs: how many are in TIA Activity.
  - **Below:** this conversation's transcript, scrollable.
- A click anywhere else closes it.
- **Later** is a new finding state, `snoozed`. It leaves the open list and comes back open when the next conversation starts.
- "Keep" on a sleep change marks it seen; it stays applied.

## Tests

- `tests/mounted-ui/v6882-gate-e-delivery.tsx`: the pill's words; the ribbon's lines; a change's sentence and Why; mounted on the Mini orb: the pill, the ribbon, the drawer with items before the transcript, Why with evidence, Later and its return at the next conversation, Undo, and a click away closing it.

## Questions for Ty

1. "Keep" on a sleep change (it stays applied and leaves the drawer), beside Undo. **Answered (Ty, 11-25): agreed.**
2. The pill counts finished jobs too, which the Mini dock's jobs badge already shows. **Answered: agreed.**

---

## E1–E3 redone after Ty's 11-25 design notes

Built on Linux (`src/components/TaiDelivery.tsx`, `src/styles/78-ui-blocks.css`); nothing is proven on Ty's Mac.

- **E1, the pill on Mini TIA:** it sits on the orb's rim at 3 o'clock (12 o'clock is the mic indicator; the quick buttons are below), mirrored to 9 o'clock when the right side has no room (`miniPlacement`). It lives in its own layer outside the dock, so it never makes the landing logic move her.
- **E2, the conversation preview:** one glass bubble beside her, on the side with more room (beyond the pill when they share a side). It holds Ty's last line (dimmed), her current line, and her action line (a running simulation, a job or lookup she is doing, or the browser task's state, `actionLine`). At most three lines, ellipsized, fading 8 s after the last line while she is not speaking. The floating doing line and the browser live-view card under the Mini orb are gone; the live view is in the drawer. Clicking the bubble opens the drawer.
- **E3, the big stage:** no pill over the composer. A persistent clickable node inside the neural-network visualisation (inside the ring, upper right, `stageNode`), labelled with what is open ("2 ideas"). Clicking it opens the drawer as a popover on the right side of the stage, clear of the ring and above the composer (`stagePopover`). Clicking the node again or Esc closes it.
- Tests: pure placement tests in `tests/mounted-ui/v6882-gate-e-delivery.tsx`; `v688-u1.tsx` now checks the action line is the bubble's.

Question (default): the node's spot inside the ring (upper right, 58% of the radius). Default: keep.

---

## UI notes U1–U5 (Ty, 11-25, late)

Built on Linux; nothing is proven on Ty's Mac. **NOT RELEASED · NOT QUALIFIED.**

- **U1, the pill in front.** The Mini pill is drawn above the dock's layer. It was at z 31 under the dock's 48. Now it sits in front of the photon ring.
- **U2, the black card.** Cause: the pill, bubble, node and popover used `--surface-2` and `--text-1`. Those do not exist, so their hard-coded dark fallbacks drew a black card with grey text in both themes. They now use the theme's own tokens (`--bg-panel-strong`, `--text`, `--text-dim`, `--ui-glass-*`).
- **U3, the ideas node.** It is one real neuron of the stage's network (`taiScene.ts`, upper right, with its own edges). While something is waiting it glows warm and its pathways light. When what is waiting changes, signal travels out along them. The clickable label follows that neuron on screen (`deliveryBus.ts`). Click opens the popover on the right side. Click again or Esc closes it.
- **U4, Mini TIA's conversation.** The bubble opens her conversation inside her composer (`TaiMiniConversation.tsx`): running turns you can scroll, her action line at its edge, and the browser live view. It collapses when the session ends or after 2 minutes idle. Closing the composer closes it. The pill's popover now holds only what is waiting. The two are independent.
- **U5, the model card follows Deep brain.** It says "Apple + Private Cloud" with "Apple on this Mac answers quick turns; Apple's private cloud answers the rest" (never "On this Mac" while deep turns leave it), or "Qwen + Apple" on this Mac. The settings facts line says the same.
- **U6, noted, not fixed (next build).** The main TIA stage scrolls. 8 activity records are not in TIA Activity.

### Tests

- `tests/mounted-ui/v6882-ui-notes.tsx` (new).
- Rewritten: `v6882-gate-e-delivery.tsx`, `tai-model-cards.tsx`, `tai-companion.tsx` (two TAI-internal modules allowed, both checked), `tai-vision-evidence.tsx` (R1's `for` field; "Where TIA looks").
- `TaiCapabilitiesView` now tolerates a consent read without its list.

### Questions for Ty

1. Mini TIA's conversation collapses after 2 minutes idle. Default: keep.
2. The ideas neuron is the network's most upper-right front node. Default: keep.

---

## E2–E4 (11-25, late)

**Status:** built on Linux; nothing is proven on Ty's Mac. **NOT RELEASED · NOT QUALIFIED.**

- **E2, "what's waiting?"** It is read by the typed decision (request `waiting`, router v5), not by matching words. The hybrid opens the popover when something is waiting and says "Here's what's waiting: <the pill's words>. I've opened it for you." (or where it is), or "Nothing is waiting for you right now." It is LocAI's own line (host-marked). Only Apple's own typed decision does it.
- **E3, "Save this."**
  - Router v6 adds one choice, `save`, to the request field. Both datasets are updated together.
  - A second typed read, on Apple on device, says what to save (this conversation, a write-up, or notes) and where (a LocAI Project, "TIA" unless he names one; Apple Notes; or his folder).
  - The conversation is saved as he and she said it; an interrupted reply is marked. A write-up or notes are written by the deep seat from the conversation, "only what was actually said".
  - Every save goes through the governed dispatcher. The Project save is the minutes' path made general. Notes is `minutes.notes-send`. The folder is a new capability, `files.save-folder`, with a standing consent `save-folder` that Ty approves once for one folder in What TIA can do › "Save to your folder". Markdown only, never over an existing file (the launcher picks "Name (2).md").
  - She says where it went only after the dispatcher reports it ran (house rule 4). She does not offer to open it, because nothing opens a saved file yet.
- **E4, Help.** "What TIA can do" ends with a fold, "How the pill, 'Save this' and the sleep pass work": one paragraph each for the pill, what is waiting and the conversation, "Save this", and the sleep pass.
- **Fix:** the capabilities view's Refresh finishes again (an earlier edit in this build had cut off its last step).

### Tests

`tests/live-session/v6882-gate-e-ask.ts`, `scripts/tai-native/save-markdown.test.mjs`. The router-version assertions in `v688-p1b-turns.ts` and `v6882-after-b.ts` follow v6.

### Questions for Ty

1. Saves go to a Project named "TIA" when he names no place. Default: keep.
2. She does not offer to open what she saved (opening would be a new action). Default: next build.
3. The save folder is one folder. Default: keep.

---

## Ty's verification pass

On the branch tip: pull in GitHub Desktop. `npm install` is not needed (no package change). Quit LocAI and start it with `npm run dev` in Terminal. Each item, with what to look for:

1. **pcc-1** (with pcc1-image): which route works, and whether the image call is taken.
2. **"Check-up · Private cloud"** (about 41 calls): the score; any failing call named.
3. **A camera look and a screen look with Qwen stopped.** In Turns, `pictureBy` is private cloud or Apple on device. There is no "Start Qwen first".
4. **"Ask TIA" about a dropped image**, on the stage and on Mini TIA. Type a question or just say it; she answers about the picture.
5. **A camera choice in the same breath:** "What am I holding? You can use the tyPhone camera". No question comes back.
6. **"Sure, why not?" after her offer.** It is answered, and the route is `requestGuard` when the decision read a hold.
7. **One web question with the bridge.** The bridge is in the first person ("Checking …").
8. **Five minutes of normal talk at normal mic gain**, watching for echo. Each turn record now has `playback` with listening/separate counts.
9. **The Mini composer extension** (click the bubble), **the pill in front of the ring**, **the popovers in light and dark themes**, and **the ideas neuron on the big stage**.
10. **Gate D's checks:** Health › Sleep › Run sleep now, then the pill: a learned change with its replay score, and Undo.
11. **Gate E's checks:** "what's waiting?"; "save this conversation" to a Project; then to the folder after choosing it once; the Help fold.

**Send:** the session transcripts, the turns export, and the probe receipts.
