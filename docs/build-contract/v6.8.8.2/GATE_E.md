# v6.8.8.2 Gate E: delivery

**Status.** First slice built on Linux: the orb pill (E1) and the Mini TIA ribbon and drawer (E2). Not yet built: asking her "what's waiting?" through the typed decision (E2), "Save this" (E3), and the Help paragraphs (E4). Nothing is proven on Ty's Mac. NOT RELEASED · NOT QUALIFIED.

Sandbox CI: read after the push.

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

## Questions for Ty, with the builder's default

1. "Keep" on a sleep change (it stays applied and leaves the drawer). The plan named Undo only for sleep changes. Default: keep both.
2. The pill counts finished jobs too, which the Mini dock's jobs badge already shows. Default: keep both for now.
