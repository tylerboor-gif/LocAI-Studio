# v6.8.8.11 session 5: your 15-minute Mac walkthrough

## Before you start

1. Pull `claude/beautiful-dijkstra-5j1qyg` in GitHub Desktop and restart LocAI's launcher.
2. No Swift changed: no app is rebuilt and macOS asks for nothing new.
3. Cost: about $0.02 (one or two paid turns), 0 private-cloud calls.

## The walkthrough

| Minutes | Do | Expect |
|---|---|---|
| 0 to 2 | **The stage.** Have a short conversation, stop it, and watch her web | The "Handover note" pill holds still while pulses arrive. If none appears, watch the "Check-up running" pill at minute 12 |
| 2 to 5 | **Thought.** Abilities › Overview › Spending money: "Paid brain" on. Pick "Apple + Paid Cloud", Claude, Effort High. Ask something that needs working out. Click the pill, then "Copy", then "Close" | A violet neuron and "Thinking…", then "Thought". The box names the model and shows its thinking. Close puts it away |
| | Now ask "Apple Intelligence" something simple. You may try Qwen too | No pill. Qwen's thinking is off in its profile, so expect none there either |
| 5 to 7 | **The right rail.** Look it over, then press "More brains" | No Local brain switch, no setup recap. More brains holds MacGPT and "Notes only". Links at the foot: Activity, Abilities, System & Remote, Check-up |
| | On "Apple + Paid Cloud": pin with ☆, open "All models ▸", type in the filter, pick a model | Only Claude, or only Gemini. Thinking or Effort, Output and the model's tools change at once |
| 7 to 8 | With Qwen as deep brain and her tools on, and "Your active browser tab" on: "What tab am I on?" Then: "Thanks for putting it on the calendar" | An answer in words (LocAI itself, if that is the front tab). No "LocAI read your calendar" |
| 8 to 10 | **Settings › System & Remote.** Then Abilities: open its four rooms and "Advanced" | Overview, Permissions & Sources, Hands & Guardrails, Automations & Retention. Each source's three answers in one row |
| 10 to 12 | **Memory.** Open its three views. Add a label with "+ Add label", look at what a memory is linked to ("Unlink" is for a wrong one), open "Briefing Card" | What TIA knows, Past conversations, Manage & export. Everything changes where you press it |
| 12 to 14 | **Check-up › Scoreboard.** Choose "Conversation replay" and see "Spoken" off. Then "Quick check-up", "Apple on this Mac", "Start". Go to Companion, come back, "Stop" | It goes on while you are away and shows on her stage |
| | "System & Spend", then "Lab" | Six rows of brain families. Lab: Workbench, Routing, Turns, Mac acceptance, Stalls, Memory tuning |
| 14 to 15 | **Today** | No read ideas; any there are stand at the foot of the Scoreboard |

## Status and links

- Branch `claude/beautiful-dijkstra-5j1qyg`. Not released. Not merged.
- CI: [51155791121](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51155791121) on `45a2a7e3` is green in 8 min 9 s: 545 test files, 0 failed. Its lane asks for the milestone grid, as every broad change does. Commits after it are paperwork.
- Report [GATE_S5](docs/build-contract/v6.8.8.11/GATE_S5.md); plan [PLAN](docs/build-contract/v6.8.8.11/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).

## Next: Gate Z

Session 5 stopped before it on your instruction. Not done: the version bump, CLOSEOUT, the pull request, the merge and the milestone grid. One small thing for it: `tests/surface-parity/source-iterative-authority.tsx` loses beside other tests on the CI Mac and passes alone; it wants a wait for its event, or a place in `SERIAL_TESTS`.

## For the milestone grid at the end of the build

E1 (broad change): `tests/support/evidence.ts`, `src/utils/bench/suites.ts` (sessions 1 and 5) and `scripts/run-bundled-test.mjs` (sessions 1 and 4). You dispatch the grid once, at the build's end.

## Ty's rulings

1. **The Desk Lab:** kept as it is. It only runs when you open it, and a pointing question ("what is this?") does not name the desk.
2. **"Apple first" and the Local brain switch:** done in session 5.
3. **The supporting spaces mockup:** done in session 5, from the written spec (see the question below).
4. Music, TV and Spotify's first-permission timeouts (`MediaModule.swift`): v6.9.

For v6.9 too: `DesktopBridgeModule.swift` still says "Abilities › This Mac". The browser shows the new name.

## Questions for Ty

1. Does the look of the rebuilt pages match your locked mockup? Its file (`tia-spaces-overhaul-v68811.html`) was not in the repository.
