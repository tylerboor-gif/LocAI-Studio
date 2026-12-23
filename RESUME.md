# v6.8.8.12 session 2A: your check (10 minutes)

## Before you start

1. Pull `claude/friendly-clarke-zbn6z5` in GitHub Desktop.
2. **Restart LocAI's launcher.** The Branch menu needs it.
3. No Swift changed: no app is rebuilt and macOS asks nothing new.
4. Cost: under one cent. Everything else is free.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 0 to 1 | **Hub › Mission Control › New job › Set it up by hand** | One "Needs you (N) ▸" pill beside "Draft", no wall of pills. It opens a list; a click opens that job |
| 1 to 2 | Press "Discard draft", go to another space, come back | Your next job, or the "What do you want?" box. The empty form stays gone |
| 2 to 3 | New job, then "LocAI's code" | A **Branch** menu on the branch you have checked out, with its commit. Pick `main`, then pick yours again. GitHub Desktop does not change branch |
| 3 to 4 | Set it up by hand › turn on "Provider's own workspace" › "What it may use" | LocAI's own menus, opening above the sheet |
| 4 to 6 | **Hub › Squad › New models** | Two columns, three on the wide screen. One blue button per card. "Select for batch" answers at once, and the bar sits flush at the bottom |
| | On `claude-opus-5-6`: "Ask TIA to gather facts (free)" | She looks them up. Go on while she works |
| 6 to 8 | **Hub › Decision Lab** › Candidate "Gemini Decision 2". Turn on "Approve unknown output exposure". Pick one seed case, preview, approve | An answer with probabilities, for a tiny fraction of a cent. Run the same case with GPT-6 Luna, and "Compare" shows both |
| 8 to 9 | Back to `claude-opus-5-6` › "Decision check" | Amber rows to look at, the rest under "look right", with how sure it is and the cost |
| 9 to 10 | TIA › Companion, "Apple + Paid Cloud", Claude Opus 5.5, Effort "High", one hard question | The Thought neuron lights with no dip. Leave "Fast mode" off: it costs double |

## Go

Either is ready:

- **The Opus 5.6 intake.** Confirm its prices on the card, press "Mark ready", then "Integrate with the Hub". The box now shows the branch it will be made from.
- **Session 2B**: the Squad party builder and the Test Bench runner.

## Know before you spend

- **Fast mode is new on screen** and off by default, on a Hub seat, in Interact and under TIA's paid brain. It is 2× on Claude and GPT, 1.8× on Gemini. Opus 5.6 has none yet.
- **Decision check on plans** is a switch on the plan and under "How should it run?". Off until you turn it on; then it stays on for later jobs. It sends the plan's words to Google, never file contents.
- Facts TIA gathered before today have no passage to check against. Ask her to look again first.

## Status and links

- CI: run [51380400566](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51380400566) on `f77241a0` was red on 2 of 943 test files, both fixed. The fix has its own run, [51385278016](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51385278016) on `e33b4425`: green, 2 min 2 s. Together they cover every change here.
- Report: [GATE_S2A](docs/build-contract/v6.8.8.12/GATE_S2A.md); gate by gate [BUILD_STATE](BUILD_STATE.md). Nothing here has been checked on your Mac.

## Questions for Ty

1. **GPT-6.2 Sol and Astra: fast mode?** It is off for both. I could not open OpenAI's pages from here, and LocAI's record says "unknown". Search results say 2×. If you confirm it from OpenAI's pricing page, it is a small change.
2. **Grok's priority tier?** Your kickoff says xAI has no public speed option. Its docs do list a priority tier at 2× for Grok 4.7. Leave it out, or add it?
3. From session 1: the Squad has no Researcher or Designer seat. Add those two?
