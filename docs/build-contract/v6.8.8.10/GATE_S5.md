# v6.8.8.10 session 5: report (Gates 0, A, B and C; stopped before Gate Z)

Work continued from `f12f8ad9` (session 4's tip on `claude/great-pascal-xgebkz`; its run 50822923710 on `9cfd3234`, green) on `claude/focused-faraday-4ijoxk`. Built and checked on Linux; nothing here is owner-Mac acceptance. No Swift changed.

## Ty's rulings (12-21)

1. The Stage Readout Drawer (with the Visual-State Previewer), Gallery Timeline and Randomize (with the hover metadata shootout), and the Document Work (`document-edit`) visual state are locked (default: Measured pacing and a Pronounced synaptic cascade, looping until the document work ends).
2. Session 2's open question `mh5` is closed: Gemma's 12-21 CSV (`locai-tia-checkup-gemma4-e4b-2026-12-21-10-42.csv`, 81 of 92) showed `mh5` said `599 seconds` from the fake earlier history, not a timer-unit defect.
3. This session stops before Gate Z: no version bump, no CLOSEOUT, no Releases entry, no archive branch, no pull request.

## Commits

All carry the skip marker except the session's one CI push. `2463ffd4` Gate 0 code; `0a8a1c05` Gate A code, Gate 0's tests and the paid card test's rewrite; `1cf4ab3e` Gate B code; `957dc0d2` Gate C, the stage's full width, Gates A to C's tests and every rewrite: the session's one CI push, run 50878456321 (sandbox CI), running when this was written; its verdict is read from GitHub Actions.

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

## Tests

New, each registered in `src/utils/bench/suites.ts`: `tests/live-session/v68810-s5-gate-0.ts` (14), `tests/mounted-ui/v68810-s5-gate-0-ui.tsx` (3), `tests/live-session/v68810-s5-gate-a.ts` (5), `tests/mounted-ui/v68810-s5-gate-a-ui.tsx` (3), `tests/live-session/v68810-s5-gate-b.tsx` (6), `tests/mounted-ui/v68810-s5-gate-b-ui.tsx` (4), `tests/live-session/v68810-s5-gate-c.ts` (8), `tests/mounted-ui/v68810-s5-gate-c-ui.tsx` (2). Rule 19 rewrites, each in TEST_DISPOSITION: the paid card's two tests and Controls' (the Paid brain permission first), and the ten mounted tests that found the graphics in the left pane or pressed Minimize (they open the Visuals drawer; the single canvas is proven through her real ways of docking).

Defects the tests found, fixed before the push: the Gallery never rendered the shootout's panel (Gate B); in a window with no size the drawer was placed at `NaN` (Gate A). Found by the builder's screenshot of the built app: the stage kept the old left column through the app shell's layout anchor (`--tai-stage-columns`), squeezing TIA into it; and the Document work word was buried under its own pathways (drawn additively), so the pathways, the core and stray arcs step back while the word holds.

Checked here, as the kickoff asked (no container sweep): `npx tsc -b` clean; `node scripts/preflight.mjs --runs-ci` PREFLIGHT_METADATA_PASS (it lists 329 push files; the CI Mac runs them); `tai-persona-registry.tsx` and every new and rewritten test pass, run one file at a time, with the existing tests the test agents found reading the changed files (about 220, among them every test of `turn/deepTools.ts` and of TaiCompanion); the design lint passes; the boot check visits 63 views with 0 failed (its two "no ability cards to measure" notes are the same as at `1a9398ed`, GATE_S1). The two Swift-only voice tests report NOT RUN here (no Swift toolchain).

## The follow-up: run 50878456321's three red files (Ty, 12-21)

Run 50878456321 on `957dc0d2`: typecheck, build, the design lint, all Swift, 4 of 4 native simulations, 9 of 9 model integration; quick lane 850 of 853. Each of the three fixed at its cause:

1. `tests/mounted-ui/tai-companion.tsx` (`v681.tai.contained_no_authority`): `components/tai/` had gained imports outside its presentation-only list (Gate C's `./docWork`, and the earlier `brains/realtimeSpend` and a type import of `./TaiCompanion`, which the test's list had been widened for). The host now computes Mini TIA's dock dollars (`sessionSpendUsd`) and hands them to TaiCompanion as a plain number (`dockSpendUsd`); the hands look's type lives in `taiModel.ts`. The list loses `realtimeSpend` and `./TaiCompanion` and gains only `./docWork`, with a new assertion that `docWork.ts` imports nothing.
2. `tests/live-session/v6888-s7-date-words.ts`: `brains/realtimeSpend.ts` built its day key by hand; it uses the one stored day key, `paidSpend.ts` `paidDayOf`.
3. `tests/mounted-ui/v68810-s5-gate-b-ui.tsx` (`new_entry_pinned_first…`): reproduced here only under load (three copies on busy CPUs): the wall showed 0 cards right after Randomize. Cause, in Gallery.tsx: every archive read set `loading`, which replaced the whole wall with "Loading archive…", and the read also runs by itself 250 ms after any new entry is written (`subscribeArchive`). So each entry arriving while the Gallery was open blanked the wall and lost its scroll place. Only the first read, before any record is known, shows the line now; a later read refreshes the wall in place. Under the same load, six runs of the file pass.

Checked here: `npx tsc -b` clean; `node scripts/preflight.mjs --runs-ci` PREFLIGHT_METADATA_PASS; the three files, every session 5 test, `tai-persona-registry.tsx` and the tests that read the files these fixes touch (realtimeSpend, voiceReceipt, taiModel, visualPreview, TaiCompanion's mounts, the Gallery's) pass, one file at a time. The fix push is the follow-up's one CI run, named in RESUME.

## Not proven here

Everything on Ty's Mac: the drawer and the preview on his screen and GPU (the screenshots here are headless Chromium), the Document work look during a real document edit, the Gallery's flight on his archive, the realtime voices seeded on the real cards, the chip's total over a real day, the paid look's evidence with Claude's real answer, "Loading <model>" after a real restart on a Live card, and session 4's untested web errands (RESUME steps 5 and 6).

## Questions for Ty

None open (`mh5` closed 12-21).

Stopped for Ty's final .10 closure walkthrough before Gate Z closeout.
