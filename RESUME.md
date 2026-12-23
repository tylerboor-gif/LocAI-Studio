# v6.8.8.12 session 1: your morning check (10 minutes), then the model intake

## Before you start

1. Pull `claude/friendly-clarke-zbn6z5` in GitHub Desktop and restart LocAI's launcher.
2. No Swift changed: no app is rebuilt and macOS asks nothing new.
3. Cost: about $0.25: one Claude turn, and one small Hub plan at the end. The New job page itself is free.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 0 to 2 | **Hub › Mission Control › New job › Set it up by hand** | Your locked layout. "Needs you: write the goal" in amber, "Create job" grey |
| | Write a goal, press "+ V&V / QA" | The chip turns green. "3 seats", "Claude leads, GPT builds, Gemini checks" |
| 2 to 5 | Drop a song on "Drop a file here". Drag the two handles, "Preview selection", "Cut the clip" | The part you hear is green. "Clip ready", and "1 clip" with its length at the top |
| | Drop a folder of notes | Its files are listed, each "on this Mac until you approve" |
| | Change "Target $" and press "Hard stop" | "Planning estimate" follows |
| 5 to 6 | Switch macOS to Dark, then narrow the window | Same page. Two columns at laptop width, one when very narrow |
| | "Create job" | The Team sheet. Creating is free |
| 6 to 8 | TIA › Companion, "Apple + Paid Cloud", Claude Opus 5.5, Effort "High". One question that needs working out | The violet "Thought" neuron lights while it thinks |
| 8 to 9 | Ask her what is open on your desktop | No flash of text in the stage's upper left. The readout at the right does not shift |
| 9 to 10 | Start a small Hub job and go to another app until its plan is ready | One notice naming the job. A click opens that job, not Today. (Not before 8 am: quiet hours hold it) |

## Go: the model intake

The path is ready for **Claude Opus 5.6** and **GPT-6.3 Astra**. It was rehearsed with both, and four faults it would have hit are fixed ([GATE_S1](docs/build-contract/v6.8.8.12/GATE_S1.md), A4).

- Hub › Squad › New models: confirm each one's facts, mark it ready, then "Integrate with the Hub". One job can take both.
- Afterwards Opus 5.6 is first in TIA's paid picker by itself.
- On Opus 5.6 the "Thought" neuron lights when a stretch of thinking ends, not during it. Anthropic sends it that way.

## Know before you spend

"High" on Opus 5.5 used to run at medium: LocAI left it out of the request. It is sent now, so a Hub seat you set to High on Opus 5.5 thinks longer and costs more than before. Seats on their default are unchanged.

## Status and links

- CI: run [51275104420](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51275104420) on `75d31655` was red on one of 860 test files, a test about where build documents live, fixed. The fix's run [51277293445](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51277293445) on `dce8d2ef` is green, 0 failed. Together they cover every change here.
- Report: [GATE_S1](docs/build-contract/v6.8.8.12/GATE_S1.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- v6.8.8.11 is merged. Its build folders are on `archive/build-contracts-to-v6.8.8.11`.

## Questions for Ty

1. Accept in Mission Control's state pill does not yet check that the result is the one you looked at; the result card does. It was left alone because jobs on LocAI's own code use it and your intake comes next. Add it in session 2?
2. The Squad has no Researcher or Designer seat, so the page offers V&V / QA, Reviewer and UI / UX Design. Do you want those two added to the Squad?
