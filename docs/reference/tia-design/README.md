# TIA design reference (locked by Ty, 2026-11-28)

Two interactive mockups that Ty approved as **the reference for TIA's page content areas**. Where an older design note or plan disagrees, these win for the content areas of TIA's pages.

- `abilities.dc.html`: TIA › Abilities. The pattern for **a page of many settings and toggles**.
- `activity.dc.html`: TIA › Activity. The pattern for **a page of lists and history**.
- `mini-nodes.dc.html` (added v6.8.8.6 Gate V, 12-05): Mini TIA's two neurons, ideas (warm) and changes (bright pink `#ff4fa3` since v6.8.8.6 session 2B; `#7fe3ff` before, which is her resting cyan; Mini's nodes are solid). Ty chose **A, two neurons in her network**: no label until hover, focus or click; they ride the orb and dim behind it. B (two fixed rim points) was not chosen. The source of the Design canvas `Tk39ft9dgx4cG6fVv8as2h`.

- `today.dc.html` (added v6.8.8.6 session 3, 12-05): TIA › Today, locked by Ty for Gate T. The header row with Check now and Make today's brief; four readouts (Next up, Needs you, TIA is doing, Since you last looked); the brief as tiles; one Needs you list (Yours, Suggestion, Idea) with chip filters; TIA is working on; Your day as a timeline; Closed this week. Built in `src/components/TaiToday.tsx` from the shared blocks.

- `supporting-spaces-v68811.html` (added v6.8.8.11 Gate Z.0, 12-22): TIA's supporting pages on a full canvas, locked by Ty as a **layout, density and interaction reference, not a port**. It is plain HTML and opens in a browser: Ultrawide, Laptop 1440 and Compact 1100, light and dark. One deliberate override: the right siderail is tighter than the file's ([SESSION_5Z](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.12/docs/build-contract/v6.8.8.11/SESSION_5Z.md), Z.0.2). Its sample claims ("0 ms live prefill tax", token counts, scores) are placeholders.

Ty's own live examples of good UI in LocAI, to read alongside them: **Check-up › Health** and **Hub › Global Ledger**.

**Follow the practices, not the exact details.** The sample data, wording, colours and sizes are approximate. Extrapolate the practices below to every TIA page; don't copy pixels.

## How to read the files
They are Design-canvas boards: plain HTML with inline styles, `<sc-for>` / `<sc-if>` templates, and a small `DCLogic` class at the bottom that holds the sample data and the interactions. They need the canvas runtime (`support.js`) to render, so read them as source. Ty has the live canvas and can share screenshots.

## Header rows stay [T]
Only the **central content area** changes. Every TIA page keeps the header row it has today, and the Companion keeps its own header with the rotating greeting.

## The practices
1. **A visual first, then the words** [T: "ADHD requires something to draw my focus to the area first before I can read"].
   - Open a page with something the eye lands on: a small chart, a big number in colour, a status card.
   - Colour means something: red for failed, amber for needs-you, green for verified or on. Normal states are grey.
2. **Compact cards in a grid, not long rows.** Cards size to their content (auto-fill grid, about 300 px minimum). No opaque white, no card inside a card.
3. **A control sits beside its own label** [T: "I should not have to turn my head from reading a toggle's description to see the toggle"].
   - The toggle is on the title line, next to the name and its status chip.
   - The description gets its own line under the title, wrapping naturally at the card's width. Never a full-width row with the label at the far left and the control at the far right.
4. **No nested setting rows.** A sub-choice is a row of chips inside its card (the Reminders lists), or a segmented control ("Asks first / On her own").
5. **No caret menus, no dropdown filters, no long scrolling lists.**
   - Filters are one row of chips with counts.
   - Groups are tabs (black pill when selected).
   - History folds into one summary line per day (a mini bar plus counts), opened in place.
   - A long collection opens in a **scrollable popover** with the same rows ("Show all" under Conversations), so the page itself never grows.
6. **Toggles and pill buttons, never checkboxes.** One selected style everywhere: the black pill.
7. **Actions are labelled pill buttons in one row** (Open · Export · Delete), visible, not hidden behind hover or a caret.
8. **Detail appears only when asked for.** The inspector card shows up when an item is picked, never as a permanently empty panel.
9. **Badges only where they carry news.** An outcome badge is coloured only for Failed, Needs a look and Verified; "Done" is grey. Reads carry no alarm badge.
10. **Settings live with their subject.** For example, Activity's "Keep" (retention) settings sit in Abilities, not under Activity's list.
