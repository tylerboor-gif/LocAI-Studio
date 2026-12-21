# v6.8.8.10 session 5: report (Gates 0, A, B and C; stopped before Gate Z)

Work continued from `f12f8ad9` (session 4's tip on `claude/great-pascal-xgebkz`; its run 50822923710 on `9cfd3234`, green) on `claude/focused-faraday-4ijoxk`. Built and checked on Linux; nothing here is owner-Mac acceptance. No Swift changed.

## Ty's rulings (12-21)

1. The Stage Readout Drawer (with the Visual-State Previewer), Gallery Timeline and Randomize (with the hover metadata shootout), and the Document Work (`document-edit`) visual state are locked (default: Measured pacing and a Pronounced synaptic cascade, looping until the document work ends).
2. Session 2's open question `mh5` is closed: Gemma's 12-21 CSV (`locai-tia-checkup-gemma4-e4b-2026-12-21-10-42.csv`, 81 of 92) showed `mh5` said `599 seconds` from the fake earlier history, not a timer-unit defect.
3. This session stops before Gate Z: no version bump, no CLOSEOUT, no Releases entry, no archive branch, no pull request.

## Commits

(filled as the gates land)

## Scope

| Item | State |
|---|---|
| 0.1 "Paid brain" on Controls is a standing permission (`brains/paidBrainPrefs.ts`, off by default, kept locally); on frees the Apple + Paid Cloud card and selects nothing; off (or Zero-egress on, which turns it off and restores it) leaves the paid card if chosen; the card shows the Controls line while it is off | Built at the cause |
| 0.2 Back on the local card (Qwen or Gemma + Apple, the paid card not chosen) with the seated model not loaded: `warmSeatedModel` loads it, so the composer says "Loading <model>" (`seatWarmNeeded`: never while the worker runs it, a load is under way or the start walk will reach it; only on a switch, so LocAI's start keeps its voice-first order) | Built at the cause |
| 0.3 An ability card's title line holds the title, its status and its switch; the paid tag sits on its own line under the title; Change folder(s) is a button in the card; the Abilities tab strip has room above and below | Built as written |
| 0.4 The vision evidence reads where the picture went (`visionDestination`: the turn's `pictureBy` and the paid record's `image`): "Sent to <model> on your paid key; local capture slot discarded." with the sent size in pixels and bytes; "On this Mac only" only when a brain on this Mac looked; Apple's private cloud named when it looked | Built at the cause |
| 0.5 The run card (Overview, Health, Skills) says each brain's score ("finished · 81 / 92 passed") with its own Export CSV (the check-up's run file, or the replay's) | Built as written |
| 0.6 The Global Ledger: Grok's and Gemini Live's receipts were already written at each end (and at the next start after a crash); Grok's row now names the tools that were on, not "Tools disabled" always. The top bar's chip stays while a paid realtime card is selected, with that card's total today (each receipt adds to it), and while a session runs its estimate with today's total | Built (ledger verified, one wrong line fixed) |
| 0.7 Mini-TIA's dock reads `sessionSpendUsd`, the chip's own figure (Gemini Live's usage when its meter holds none) | Built at the cause |
| 0.8 A realtime card speaks with its own roster's voice: his last choice there, else Despina (Gemini Live) or Eve (Grok), known at once (`realtimeVoices.ts`); the cause was her Pocket voice's id handed to a realtime card, which its provider refuses, and its roster read only when the menu opened | Built at the cause |
| A1 No left pane; TIA and the composer centred between the side list and the settings rail; what she is doing (a simulation and its Stop) stays at the stage's upper left | Built as written |
| A2 The readout's Visuals handle (on hover or focus), the drawer anchored under it on the app shell (never moving the stage), Pinned/Unpinned, unpinned closes 200 ms after the mouse leaves the readout and the drawer, Escape closes | Built as written |
| A3 No Minimize or Close; one Motion card (Auto, High, Balanced, Low; Calm motion and the system's reduced motion said beside it); Volatility, Horizon intensity and Black point on one card; Show horizon and Advanced horizon tuning; Save appearance and Saved appearance; What TIA reacted to, About this visualization and Owner evaluation as pills | Built as written |
| A4 Visual-State Previewer: twelve states in a LocAI Select with Play/Stop (`visualPreview.ts`); presentation only; a session that draws anything but rest, or document work, takes over and ends it | Built as written |
| B1 The action pills (frosted, crisp border, lifted on hover) and Randomize: the button reshuffles (and turns Randomize on), the switch goes between Timeline and Randomize | Built as written |
| B2 Randomize on: the spine folds away and the cards fly to their new places (FLIP, Web Animations; none under reduced motion); off: the spine and the day headers come back | Built as written |
| B3 Entries new since the shuffle are pinned first, newest first, under "New since your shuffle", until the next press folds them in | Built as written |
| B4 The view and its order are kept across pages and restarts (`galleryShuffle.ts`, localStorage) | Built as written |
| B5 Welcome's hover shootout on each card (140 ms, 200 ms grace, focus, the wire and its node, Prompt, Model, Mode, Space, Created, Open and Redo; Welcome's own `wl-ex-*` look); it closes on scroll, a click, a drag and the detail opening | Built as written |
| C1 `document-edit` in the runtime and horizon states; the scene springs her nodes into a word (2.6 s, a fresh one each cycle, warm glyphs, a scan) and back into her sphere with three wave-fronts through different regions (2.8 s), looping; leaving springs back without a snap; reduced motion: a warm steady glow, no flight (`docWork.ts`, `taiScene.ts`) | Built as written |
| C2 Each operation of the `document` tool that runs (read, edit, create, export) is document work (`documents/docWorkSignal.ts`, off in `finally`); TaiAppHost hands it to TaiCompanion, where it takes over processing and rest (speaking, an interruption and an error keep their look); Document work is in the previewer | Built as written |
