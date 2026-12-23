# v6.8.8.12 session 2B: your check (10 minutes)

## Before you start

1. Pull `claude/friendly-clarke-zbn6z5` in GitHub Desktop.
2. **Restart LocAI's launcher.** The GitHub Actions page needs it.
3. No Swift changed: no app is rebuilt and macOS asks nothing new.
4. Cost: under two cents, for the Decision check. If TIA's deep brain is a paid one, gathering facts costs too, and the button says so.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 0 to 2 | **Hub › Squad** | Six party cards. Swap the model on one; it stays after you leave and come back. "Reset" undoes it |
| 2 to 3 | Turn one card off, press "Send party to a new job" | The "What do you want?" box opens with that crew. Nothing starts |
| 3 to 4 | Back in Squad: click **Claude Sonnet 5.5** | Its real context window and prices, and coloured skills. Then open "Legacy & older generations" |
| 4 to 6 | **Hub › Squad › New models** | It opens at once, with 12 cards and "Show all" |
| | On `claude-opus-5-6`: "Ask TIA to gather facts (free)" | Mini TIA pulses with a pill like "Looking up Opus 5.6…". The page stays smooth, and you can talk to her meanwhile |
| 6 to 7 | When she is done, read the facts, then "Decision check" with Gemini Decision 2 | Plain figures and lists, no marketing sentences. Amber rows are the ones to look at |
| 7 to 9 | **Hub › Test Bench › GitHub Actions** | Your recent runs. Click one: a bar and step pills for each job. On a red one, "Show failed log tail" |
| | Workflow "LocAI sandbox CI", this branch, `focus` = `tests/provider-wire/v68812-s2b-speed-tiers.ts`, "Run workflow" | A short run (typecheck and one test) on your CI Mac. Or a clear message that your token needs the `workflow` scope |
| 9 to 10 | **Mission Control › New job › Set it up by hand**, then "Quick box" | Back in the box, your draft kept. "Decision check" is in the box too |

Please don't start the "historical archive" workflows: one of them publishes a release.

## Go

After this check, run the live **Claude Opus 5.6 New Model Intake**: confirm its prices on the card, "Mark ready", then "Integrate with the Hub".

## Know before you spend

- Fast mode is now on GPT-6.2 Sol and Astra, and Grok 4.7 has "Priority". Both cost 2× and are off until you turn them on.
- A model you swap on a Squad card is used by every later job, not just the next one.
- The Researcher seat uses its provider's paid web search.

## Status and links

- CI: run [51406388672](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51406388672) on `bc113463`: green, 12 min. 959 test files ran on your CI Mac, 0 failed; one failed beside others and passed alone. Three test files were corrected after it, no app code; they have no CI run of their own.
- Report: [GATE_S2B](docs/build-contract/v6.8.8.12/GATE_S2B.md); gate by gate [BUILD_STATE](BUILD_STATE.md). Nothing here has been checked on your Mac.

## Questions for Ty

1. **Front of the bench:** 23 models, the newest of each line from 8 providers. You said 14 to 18. Keep it, or name the lines to move under Legacy?
