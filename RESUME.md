# v6.8.8.11: your final Mac check (10 minutes), then the grid and the merge

## Before you start

1. Pull `claude/beautiful-dijkstra-5j1qyg` in GitHub Desktop and restart LocAI's launcher.
2. No Swift changed in Gate Z.0: no app is rebuilt and macOS asks nothing new.
3. Cost: about $0.02 (one paid turn), 0 private-cloud calls.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 0 to 3 | **Full width.** TIA › Memory › "What TIA knows" | A memory already open, the Briefing Card beside it. A "Receipts" chip holds what LocAI verified she did (it shows only if there are any) |
| | "Past conversations", then "Export JSON" on the open one | A file in Downloads, and a line saying whether it is the whole conversation or its summary |
| | Abilities › "Permissions & Sources". Check-up: scroll the Scoreboard. Activity | "Where TIA looks" among the sources. The "7 days" selector stays whole. A conversation reads beside the ledger |
| 3 to 4 | **Laptop width.** Narrow the window to under about 1500 px. Memory, then Activity and "Open" | Two columns and a "Briefing Card" button. The conversation opens as "TIA transcript" over the page. Nothing clipped |
| 4 to 7 | **The rail.** On the Companion, set "Deep brain" to "Qwen 3.5 4B" | "Qwen 3.5 4B · parameters" close below, pills "Apple on-device ▸" and "About this pair ▸". No "(trial)" |
| | Abilities › Overview › Spending money: "Paid brain" on. Pick "Apple + Paid Cloud" | No "Deep brain". The cost line starts "On your key." |
| | Claude, Effort "High", one question that needs working out | A violet "Thinking…", then "Thought" |
| 7 to 10 | **A check, started and left.** Check-up › Scoreboard: "Quick check-up", "Apple on this Mac", "Start". Go to the Companion | "Check-up running" on her stage |
| | Watch that pill (and "Handover note", if it appears). Go back and press "Stop" | The pills hold still while pulses arrive. The run stops |

## Status and links

- Branch `claude/beautiful-dijkstra-5j1qyg`. Candidate, not released, not merged.
- CI: [51190532343](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51190532343) on `89d0951a`: green, 4 min 44 s; receipt valid, 0 failed (356 of 356 files). The lane reads ESCALATED: that is the grid's to answer.
- Pull request: [tylerboor-gif/LocAI-Studio#130](https://github.com/tylerboor-gif/LocAI-Studio/pull/130), open
- Close report: [CLOSEOUT](docs/build-contract/v6.8.8.11/CLOSEOUT.md); plan [PLAN](docs/build-contract/v6.8.8.11/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).

## What you do next

1. This check.
2. Dispatch `milestone-full-grid.yml` once, on the candidate.
3. Merge the pull request.

## For the grid (E1, broad changes)

`tests/support/evidence.ts`, `src/utils/bench/suites.ts`, `scripts/run-bundled-test.mjs`, `package.json` and its lock file (the version), and the test pages `capability-rows-layout`, `controls-layout`, `rail-layout` and `tia-pages-layout` under `tests/support/`.

## Rulings still open

None.

## For v6.9

- The first-permission timeouts for Music, TV and Spotify (`MediaModule.swift`).
- `DesktopBridgeModule.swift` still says "Abilities › This Mac". The browser shows the new name.
- The next build's first session makes `archive/build-contracts-to-v6.8.8.11` from the merged candidate.

## Questions for Ty

None.
