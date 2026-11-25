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
