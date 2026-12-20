# K3: every element of the old Check-up page and its new place

Session 9, Gate K (Lane K). Ty, 12-19: "Nothing shown today is lost." One row per element of TIA › Check-up as it was at `115bb4ed`
(the page, its toolbar and its six tabs), with where it is now. "Mounted in" names the test that mounts it in its new place; the
selectors are the ones `tests/mounted-ui/v6889-s9-gate-k3-ui.tsx` finds (rows marked ✱ are proved in the file named instead).

## The page and its toolbar

| # | Old element (tab › place) | New place | Mounted in |
|---|---|---|---|
| 1 | Toolbar › Model select (Both / Apple on-device / Qwen) | Toolbar › brain chips: All and every brain from the one list, with turns (every tab) | k3 `[data-brain-chips]` |
| 2 | Toolbar › Time range select | Unchanged | k3 `Time range` |
| 3 | Page › tab pills (Overview … Workbench) | Unchanged | k3 `[data-ins-tab-button]` |

## Overview

| # | Old element | New place | Mounted in |
|---|---|---|---|
| 4 | Headline, "Worked out … ago", check-up due | Overview › headline card (unchanged) | k3 `[data-ins-headline]` |
| 5 | "Run a check-up · about N minutes" button | Run card (above every tab but Workbench) › Quick check-up › a brain or All › Start | k3 `[data-ins-check="quick"]`, `[data-ins-check-start]` |
| 6 | Its Stop and its state line | Run card › Stop and the progress line in place of the line beside Start | ✱ gate-k `nothing_appears_or_greys_out…` |
| 7 | Model card "Apple on-device" (first words, writing speed, skills, turns, View details) | Overview › one card per brain: Apple on this Mac | k3 `[data-ins-brain-card="apple"]` |
| 8 | Model card "Qwen" (the seated local model) | Overview › one card per local model (Qwen, Gemma), and one each for the private cloud, Cloud Pro, a paid brain and a realtime voice | k3 `[data-ins-brain-card^="local:"]` |
| 9 | Latest check-up (donut) | Overview (unchanged) | k3 `[data-ins-latest-checkup]` |
| 10 | Skills by type | Overview (unchanged) | k3 `[data-ins-skills-card]` |
| 11 | The Mac right now (four meters) | Overview (unchanged) | k3 `[data-ins-mac-now]` |
| 12 | What changed | Overview (unchanged) | k3 `[data-ins-what-changed]` |
| 13 | Empty state: what a check-up asks | Overview (unchanged words; it points at the run card) | ✱ `v6872-insights-lens` |

## Skills (the run controls)

| # | Old element | New place | Mounted in |
|---|---|---|---|
| 14 | "Check-up" card head and its help | Run card › "Run a check" and its help | k3 `[data-ins-check-run]` |
| 15 | Check-up due line | Skills › Latest results | k3 `[data-sk-due]` |
| 16 | "No check-up has run yet." | Skills › Latest results | ✱ `v6872-insights-skills` |
| 17 | Quick check-up · estimate | Run card › Quick check-up, each brain's minutes, calls and dollars, and All | k3 `[data-ins-check-brain] [data-ins-check-cost]` |
| 18 | Full check-up · estimate | Run card › Full check-up | k3 `[data-ins-check="full"]` |
| 19 | "On this Mac only" and its line (0 private-cloud calls, $0) | Run card › brain "Apple on this Mac" (its cost reads 0 private-cloud calls · $0) | ✱ `v6889-s2-gate-g-ui` |
| 20 | One button per other installed local model | Run card › one brain per installed local model | k3 `[data-ins-check-brain^="local:"]` |
| 21 | "Also check Qwen" switch | Run card › pick the local model, or All | k3 (no `[data-sk-with-qwen]`; local brains present) |
| 22 | "Check-up · Private cloud · about N calls" | Run card › brain "Private cloud" under a check-up | k3 `[data-ins-check-brain="pcc"]` |
| 23 | Its plan line, "Run it anyway" and its override line | Run card › the plan line, "Run it anyway" beside Start, its line under | k3 `[data-ins-check-pcc-plan]`, `[data-ins-check-run-anyway]`, `[data-ins-check-anyway-line]` |
| 24 | Stop (a check-up) | Run card › Stop | ✱ `v6872-insights-skills` |
| 25 | Export all | Skills › Latest results › Export all | k3 `[data-sk-export-all]` |
| 26 | Conversation replay button | Run card › Conversation replay › a brain or All › Start; Workbench › "Try another arrangement" | k3 `[data-ins-check="replay"]`, `[data-wb-replay-trial] [data-sk-replay-start]` |
| 27 | Replay arrangement pills (As she is, deep first, on-device first, short list, W1, W2) | Workbench › "Try another arrangement" | k3 `[data-wb-replay-trial] [data-sk-replay-arrangement]` |
| 28 | Silent switch | Workbench › "Try another arrangement" (the run card's runs are always silent, said on the card) | k3 `[data-sk-replay-silent]` |
| 29 | Replay plan line and "This run:" line | Run card › the line beside Start and the plan line; Workbench trial keeps both | k3 `[data-ins-check-line]`, `[data-sk-replay-this-run]` |
| 30 | Replay "Run it anyway" and its lines | Run card (Private cloud picked) and Workbench trial | ✱ `v6887-s4-checkup-rows` |
| 31 | Replay state line | Run card › progress line; Workbench trial › state line | k3 `[data-sk-replay-state]` |
| 32 | Replay result: score, Export, "Each sentence" | Skills › Latest results, one per brain (and under the Workbench trial) | ✱ `v6887-s1-replay-list` |
| 33 | "Teach her" with its line and Stop | Health › its own card "Teach her" | k3 `[data-ins-health-teach] [data-sk-teach]` |
| 34 | First-run note | Run card | ✱ `v6872-insights-skills` |
| 35 | Check-up state line (getting ready, n of m, finished, stopped, paused) | Run card › progress line; Skills › Latest results › one row per brain's run | ✱ `v6872-insights-skills` |
| 36 | Failed run box with its steps and Dismiss | Skills › Latest results | k3 `[data-sk-failed]` |
| 37 | Private cloud's per-skill result lines | Skills › Latest results, and a Private cloud column in each skill | ✱ `v6886-s6c-k5-skills-not-run` |
| 38 | Steps not run, with their calls | Skills › Latest results | k3 `[data-sk-not-run]` |
| 39 | Progress bar | Run card | ✱ gate-k |
| 40 | Each skill card (columns, verdict, trend, why it missed, Open in the Workbench, Export this run, judged) | Skills (unchanged; one column per brain, the picked brain's alone) | k3 `[data-sk-skill]` |

## Health

| # | Old element | New place | Mounted in |
|---|---|---|---|
| 41 | Now (four meters with "What this means") | Unchanged | k3 `[data-ins-health-now]` |
| 42 | Feels fast, the speed check, thinking turns, continuity check | Unchanged ("Qwen answered" reads "The deep brain answered") | k3 `[data-ins-feels-fast]` |
| 43 | What's running and its setting | Unchanged | ✱ `v6874-whats-running` |
| 44 | Speed, per model (Apple and each local model) | Health › Speed: Apple and each local model, then a row per other brain | k3 `[data-ins-health-speed]` |
| 45 | Over time | Unchanged | k3 `[data-ins-health-over-time]` |
| 46 | Mac read score line | Unchanged | ✱ `v6888-s8-pills-teach` |
| 47 | Check-ups on this Mac (receipts), Read again, Mac acceptance checks | Unchanged | k3 `[data-ins-health-checkups]` |
| 48 | More detail: Stall details, Speed pass | Unchanged | k3 `[data-ins-health-details]` |
| 49 | LocAI's own parts | Unchanged | k3 `[data-ins-health-running]` |
| 50 | Sleep | Unchanged | ✱ `v6889-s9-gate-0-sleep-ui` |
| 51 | Model and integration tests | Unchanged | k3 `[data-ins-health-model-tests]` |
| 52 | Apple Intelligence (quota line, private cloud today, readiness) | Unchanged | k3 `[data-ins-health-apple]` |
| 53 | Private cloud use (bars, day by day, conversations, Export, every brain's rows) | Health › "Every brain's use": chips, bars by who answered, the rows, day by day, conversations, Export | ✱ `v6889-s9-gate-b-ui` |
| 54 | Native apps | Unchanged | k3 `[data-ins-health-native]` |
| 55 | Senses and Open This Mac | Unchanged | k3 `[data-ins-health-senses]` |

## Routing, Turns, Workbench

| # | Old element | New place | Mounted in |
|---|---|---|---|
| 56 | Routing › RoutingLab | Unchanged, under a new "Who answered" card (one row per brain) | k3 `[data-ins-routing-brains]` |
| 57 | Turns › Model select | Toolbar brain chips (row 1) | ✱ `v6872-insights-turns` |
| 58 | Turns › Route select, four switches, the table, the inspector, rating, Add to test set, Every model call, the conversation sheet, Export | Unchanged | k3 `[data-turns-table]` |
| 59 | Workbench › Ask a model, answers, Add to test set, settings, Apple picture trial | Unchanged; "Try another arrangement" added | k3 `[data-wb-ask]`, `[data-wb-settings]` |
