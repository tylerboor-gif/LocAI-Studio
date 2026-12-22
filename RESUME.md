# v6.8.8.11 session 4: your 10-minute Mac check

## Before you start

1. **Before you pull:** open TIA › Memory and write down the line that says how many things she remembers, and how many conversation summaries.
2. Pull `claude/beautiful-dijkstra-5j1qyg` in GitHub Desktop and restart LocAI's launcher. No Swift changed: no app is rebuilt and macOS asks for nothing new.
3. Cost: about $0.05 (one Gemini Live minute, two paid turns), 0 private-cloud calls.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 0 to 1 | Open TIA › Memory again | The same two numbers. Your memories read as they did |
| 1 to 4 | Deep brain on Qwen, her tools on. Ask about something she knows without using its words: "What do I listen through when I mix?" for your monitors | She answers from the memory. If she does not, tell me the question: it sets how close a meaning has to be |
| 4 to 5 | Ask her something your memories have nothing to do with: "How long should I preheat a cast iron pan?" | A plain answer, with nothing of yours in it |
| 5 to 7 | "What did we decide about the Memory redesign?" (or any real topic of yours) | She looks it up and answers with the conversation's date, or says she has nothing on it. The turn's details say `recall_past` |
| 7 to 9 | The same question to Gemini Live 1, with tools in cloud voice sessions and "her memory of you" on | The same answer, spoken |
| 9 to 10 | On a paid model with "her memory of you" off, ask it again | It says it has nothing or may not see it. Turn the switch on and ask again: now it answers |

## Status and links

- Branch `claude/beautiful-dijkstra-5j1qyg`. Not released. Not merged.
- CI: [51126325682](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51126325682) on `4ddcefa9` is green in 1 min 43 s. The run before it ([51121981038](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51121981038)) passed 529 of 530 files; the one failure was a test's own setup, and no app code changed after it. Commits after it are paperwork.
- Report [GATE_S4](docs/build-contract/v6.8.8.11/GATE_S4.md); plan [PLAN](docs/build-contract/v6.8.8.11/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).

## Next: session 5

The supporting spaces overhaul, from its locked mockup, and the close (PLAN, item 5). What it needs from memory is ready: labels, links, pins and the Briefing Card, each with a typed helper in `src/utils/tai/memory/client.ts`.

## For the milestone grid at the end of the build

E1 (broad change): `tests/support/evidence.ts`, `src/utils/bench/suites.ts` (session 1) and `scripts/run-bundled-test.mjs` (sessions 1 and 4). You dispatch the grid once, at the build's end.

## Ty's rulings (12-22, at session 3's close)

1. **The Desk Lab:** kept as it is. It only runs when you open it, and a pointing question ("what is this?") does not name the desk.
2. **"Apple first" and the Local brain three-way switch:** remove, in session 5 with the right siderail.
3. **The supporting spaces mockup:** locked for session 5 (GATE_S3 has the list).
4. Music, TV and Spotify's first-permission timeouts (`MediaModule.swift`): v6.9. No Swift in sessions 3 to 5.

## Questions for Ty

None open.
