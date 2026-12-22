# v6.8.8.11 session 3: your 15-minute Mac check

## Before you start

1. Pull `claude/beautiful-dijkstra-5j1qyg` in GitHub Desktop and restart LocAI's launcher. No Swift changed: no app is rebuilt and macOS asks for nothing new.
2. Cost: about $0.05 (one Grok minute, one voice clip, three paid turns) and about 3 private-cloud calls.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 1 to 3 | Deep brain on Private cloud. Right after the restart, ask her something that needs thought | The private cloud answers, a few seconds later than usual while its Terminal window opens and tucks away. Cloud Pro does not step in |
| 3 to 5 | TIA › Companion › Visuals: play **Handover note**, then **Check-up running**, then **Dreaming** | An amber lobe that breathes, with streams running to one neuron; an emerald band passing down all of her; Dreaming as it was |
| 5 to 7 | TIA › Voice › Cloud voice previews, Grok Realtime (28): play a new one. Then talk to Grok for a moment with it | Each named with its tone; the conversation connects |
| 7 to 10 | Deep brain on Qwen, her tools on, Camera and screen on. Say **"Fit check."** Then **"How does this page layout look?"** | She takes one photo, then one picture of your screen, and answers from each |
| 10 to 12 | Choose a paid model, turn on **pictures and looks**, say "Fit check." Turn it off and ask again | It looks; with the switch off it takes no picture and says it cannot |
| 12 to 15 | Still on the paid model: a chat of ten turns or more, then ask about your first message. Switch to Qwen and ask again | The paid model quotes it exactly. Qwen answers from the summary and the recent turns |

## Status and links

- Branch `claude/beautiful-dijkstra-5j1qyg`. Not released. Not merged.
- CI: [51096485471](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51096485471) on `d29b7bee` is green in 6 min 35 s: 453 test files, none failed (one passed on its rerun). Commits after it are paperwork.
- Report [GATE_S3](docs/build-contract/v6.8.8.11/GATE_S3.md); plan [PLAN](docs/build-contract/v6.8.8.11/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).

## Next: session 4

Memory (PLAN, item 4), from this branch's tip. No Swift.

## For the milestone grid at the end of the build

E1 (broad change) from session 1: `tests/support/evidence.ts`, `scripts/run-bundled-test.mjs`, `src/utils/bench/suites.ts`. You dispatch the grid once, at the build's end.

## Ty's rulings (12-22, at session 3's close)

1. **The Desk Lab:** kept as it is. It only runs when he opens it, and a pointing question ("what is this?") does not name the desk.
2. **"Apple first" and the Local brain three-way switch:** remove. Done in session 5, with the right siderail's locked overhaul.
3. **The supporting spaces mockup:** locked for session 5 (Abilities in 4 rooms, Memory in 3 views with editable labels, links and the Briefing Card, Check-up in 3 views with the shell-lifted runner, Voice as it is, System & Remote, the right siderail in 4 blocks with MacGPT under More brains). Session 4 builds the memory routes its Memory view reads.

## Ty's rulings (12-22, at session 2's close)

1. Grok Realtime on `grok-voice-3.0` with all 28 voices: done in session 3.
2. Music, TV and Spotify's first-permission timeouts (`MediaModule.swift`): v6.9. No Swift in sessions 3 to 5.
3. Voice previews with Cloud voice sessions off: kept as built.

## Questions for Ty

None open.
