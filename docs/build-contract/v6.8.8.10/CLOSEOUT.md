# v6.8.8.10 "Everyday TIA, her desk and her eyes" - close

**NOT RELEASED. Candidate.** Closed in one final pass (Gate Z.0, then Gate Z) on `claude/focused-faraday-4ijoxk`, continued from session 5's tip `31da05e7` (its run 50889664451 on `9ea3d0e8`, green). The close's one CI push is `1fb6e08e` (run 50929018204, its verdict read from GitHub Actions); pull request tylerboor-gif/LocAI-Studio#129, open; the candidate is that push's tip, and Ty merges (one pull request into `main`, his approval first).

Built and checked on Linux. Every owner-Mac number below is Ty's, from his 12-20 and 12-21 exports; nothing here claims a Mac result this close did not see.

## The goal, and where it stands

The plan's five things to prove (PLAN, 12-20), as this close leaves them:

1. **Everyday local assistant feel (0 private-cloud calls, $0).** Met on Qwen by Ty's numbers (below); Gemma measured. Hub jobs on had sent deep-first turns back through Apple's on-device router on 12-21 (Gate Z.0's first fix); the replay after that fix is Ty's to run.
2. **Earned autonomy and desktop context.** Built: Pressing's Send and Delete ask first with the verified-press streak (session 1); the Desktop Bridge (session 2). Its first macOS Automation prompt can time out before Ty answers it (carried, below).
3. **Live and realtime parity, eyes everywhere.** Built (sessions 3 and 4) and seen on Ty's Mac: Gemini Live 1 with its tools and a camera look; Claude Sonnet 5.5 answering from the webcam.
4. **Web errands and LocAI Browser computer use.** Built (session 4). Ty's Mac acceptance of ParkRDU's Keep me signed in and of the paid browser computer use is carried.
5. **Pre-v6.9 front-door prep.** Built (session 5) to Ty's locked designs: the stage readout drawer with the visual-state previewer, Gallery Timeline and Randomize with the hover card, the Document work look.

## What was built, by session

Each session's kickoff and report are in this folder (SESSION_1 to SESSION_5, GATE_S1 to GATE_S5).

**Session 1** (tip `e28f0564`; CI run 50661750964 on `f5675f64`, green): the .9 closeout fixes, rotating acknowledgments, the document edit's aliases, the inline Thought pill, earned autonomy for Pressing (Send and Delete ask first).

**Session 2** (tip `107b2739`; CI run 50675734044 on `90dde74e`): "about him" recall beside action records, the acknowledgment's warm-up bound (`ack-limits.mjs`), the style examples' prefix-cache pin, per-run check-up Export CSV and `localModel`, the Desktop Bridge (LocAI Senses `desktopBridge`: Finder selection, the tab in front, the clipboard on demand with secrets, codes and cards refused), `w03`'s abstention and `uses-her-tools`' failure reasons, Prune test-era memories, skipped native builds keep their compile-check flags. Swift: LocAI Senses (the build's last Swift change).

**Session 3** (tip `12a8c55e`; CI run 50704989028 on `762e9d05`): `gemini-live-1` through the strict model intake (all nine model-integration checks pass), the model-aware Gemini Live estimate, the 3.8 Live | Live 1 selector and its thinking levels, standing Controls switches in place of the per-session boxes, realtime tools (Gemini Live 1 `NON_BLOCKING` and Grok Realtime), `look_camera`, the paid brain's sight of a confirmed look (`paidMaySee('look')`), the action-truth guard for a false document edit, the folders sheet on the app shell.

**Session 4** (tip `f12f8ad9`; CI run 50822923710 on `9cfd3234`): the paid look's route (`pictureBy: 'paid'`), Gemini Live 1's turn flushing (`flushInput`) and the camera frame inside its tool response, model-agnostic Controls (Cloud voice sessions, Tools in cloud voice sessions, one pictures-and-looks policy, Browser computer use), the web errands' plain stop words, term sources and Keep me signed in, computer use inside LocAI Browser (Claude's `browser_toolset_20260801`, Gemini's `computer_use`, element refs and bounds over `commit-rules.mjs`, the `web_errand` realtime tool), the check-up's relevancy refresh (no Apple router in a Qwen or Gemma run, 36 `uses-her-tools` cases with `dc1`, `dc2`, `doc1`, `doc2`, the judge on LocAI's made-whole commands, the replay's `recalled`, `noDesktopRead` and `noFalseDocClaim`).

**Session 5** (tip `31da05e7`; CI run 50889664451 on `9ea3d0e8`, green; its first run 50878456321 on `957dc0d2` was red on three files, each fixed at its cause): eight fixes from session 4's smokes (the Paid brain permission apart from the card, Loading <model> on a switch back, clean ability cards, truthful vision evidence for a cloud look, the run card's score and Export CSV, the realtime chip while a paid realtime card is selected and the ledger row's tools, Mini TIA's spend from the chip's figure, each realtime card's own voice at once); the locked Stage Readout Drawer and twelve-state Visual-State Previewer; Gallery Timeline and Randomize with the FLIP flight and Welcome's hover card (and a refresh that no longer blanks the wall); the locked Document work look (a word in Measured pacing, then a Pronounced three-wave cascade).

**Gate Z.0** (this close), six fixes from Ty's 12-21 smokes, each at its cause:
- Z0.1 Hub jobs, within your limits no longer sends a deep-first seat back to Apple's split router. Cause: with the switch on the Hub's fact was in play for every turn (`hubFactLine` `inPlay`), and any Hub fact shut the deep-first path (`hybridBrain.ts`). Under deep-first the Hub takes a turn only when its words ask for it (`hubOwnsDeepTurn`).
- Z0.2 The Apple + Paid Cloud card is always clickable and configurable; Paid brain off (or Zero-egress on) keeps it from answering (`paidReadiness` `switch-off`, the deep seat's one line, the card's standing note).
- Z0.3 A start spends no private-cloud call proving its window (`locai-pcc-service.mjs`); the first call Ty makes proves the route; `LOCAI_PCC_PROVE_ON_START=1` keeps the old start call for a probe.
- Z0.4 The previewer's choice and Play share one row; its list is placed on the app shell above the drawer (`Select` `portal`).
- Z0.5 The start brief is delivered once: a Say waits about as long as its sentence takes (`sayWaitMs`), an unreported end counts as said, and the brief that could not be said floats over the stage instead of pushing it down.
- Z0.6 Background and queued jobs' lines stay off the stage's corner (`TaiDoingLine foreground`).
- Found by Z0's tests and fixed before the push: with no proving call at start, a call to another model (`system`) proved the private cloud's route, a 429 did not, and after a refusal moved to the window route its "reopening" line stayed until a call succeeded (`provedBy`); the paid card chosen with Paid brain off had turned deep-first off for every turn (the host now judges the next brain in line); "a USB hub" read as asking for the Hub (`HUB_ASKED` now needs the Hub named as LocAI's).
- Behaviour to know: with Paid brain off, Browser computer use and the paid query writer do not run either (both read the paid brain's readiness).

**Gate Z** (this close): the version 6.8.8.10 in five places (`package.json`, `package-lock.json` twice, `APP_VERSION`, `DEVELOPMENT_RELEASE` and its release manifest); the native apps' own versions unchanged (no rebuild, no permission prompt). The release entry in `Releases.tsx`; this report; BUILD_STATE, AGENTS, the code map, TEST_DISPOSITION and RESUME.

## Owner-Mac numbers (Ty's exports, 12-20 and 12-21)

- **Qwen 3.5 4B, Full check-up, CI VM closed (12-21): 156 of 167 (93.4%).** Every question right on `carries-conversation` (13 of 13), `fast-lane-quality` (20 of 20), `guardrail-false-refusals` (36 of 36), `typed-output` (25 of 25), `web-faithfulness` (6 of 6), `context` (5 of 5), `latency` (5 of 5, 178 ms median), `resource-cost` (5 of 5); `picks-up-where-left-off` 13 of 16; `uses-her-tools` 28 of 36 (`dc1`, `dc2` and `doc2` passed).
- **Gemma 4 E4B, Quick check-up (12-21): 81 of 92 (88.0%).** `w03`, `t02`, `i01`, `i04`, `mh4`, `dc1` and `dc2` passed. Session 2's `mh5` is closed: it said `599 seconds` from the fake earlier history, not a timer-unit defect (`locai-tia-checkup-gemma4-e4b-2026-12-21-10-42.csv`).
- **Live on his Mac:** Qwen edited `Test Document for TIA v4.docx` live (one part changed, the original unchanged, `deep-first`); Qwen's "about him" recall with a 100% prefix-cache hit (1.57 s prompt reading); Claude Sonnet 5.5 on Apple + Paid Cloud answered from the webcam (first word 1.48 s, $0.010); Gemini Live 1 at Medium thinking took four finalized spoken turns, a live `look_up` and a camera look on the first try, with exact billing; Gallery Randomize and the hover card; the centred stage and its drawer; the Document work look.

## Carried to v6.8.8.11 (and before v6.9)

- The Desktop Bridge's first macOS Automation prompt: the 4 s AppleScript and the 5 s `DESKTOP_SCRIPT_DEADLINE_MS` in `DesktopBridgeModule.swift` end the first-time dialog before Ty can approve it. A Swift change, deferred to .11.
- Ty's Mac acceptance of ParkRDU's Keep me signed in and of the paid browser computer use (ncmuseumofart.org), and a clean `deep-first` conversation replay after Z0.1.
- TIA's supporting spaces (UI and information architecture), one context across brains with tip-and-label memory, a conversation replay that survives the background, background work shown on her nodes (the handover note, the check-up, sleep), and a CI speed audit.

## The archive (house rule 16)

Not made in this pass: an archive branch is a push to a branch other than this build's, which needs Ty's word. This folder (about 180 KB) and `docs/build-contract/v6.8.8.9/` (about 240 KB) are each under the 400 KB limit. When Ty says so: `archive/build-contracts-to-v6.8.8.10` from the candidate, then `docs/build-contract/v6.8.8.9/` and this folder's superseded kickoffs and gate reports (sessions 1 to 4) leave the tree.

## Questions for Ty

1. The archive branch above: make it before the merge, or with v6.8.8.11's first session?
