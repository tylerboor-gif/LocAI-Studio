# v6.8.8.12 session 3: your check (10 minutes), then the Opus 5.6 intake

## Before you start

1. Pull `claude/friendly-clarke-zbn6z5` in GitHub Desktop.
2. **Restart LocAI's launcher.** The workflow blocklist lives there.
3. No Swift changed: no app is rebuilt and macOS asks nothing new.
4. Cost: about $0.05, for one reading of the Opus 5.6 pages by Claude. The Decision check adds under a tenth of a cent.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 0 to 1 | With old jobs waiting in the Hub, click the **⬇** export at the top and leave the Save dialog open a few seconds | No notification at all |
| 1 to 4 | **Hub › Squad › New models**, card `claude-opus-5-6`: pick **Claude Sonnet 5.5** beside "Gather facts", then press it | The button shows its cost first. One table fills in: $4 and $20, 1M context, 128K longest reply, "Adaptive (always on)" |
| | Click a price's source, compare, press **Confirm prices** | **Mark ready** turns green. You typed nothing |
| | **Decision check** | Its rows stand under the buttons |
| 4 to 5 | Look at **Hub session** at the top, then click it | The real spend, split into Jobs, Fact gathering, Decision checks |
| 5 to 7 | **Squad** tab | Three tabs. Your own roles are cards in the party |
| | Click the Implementer card, then a model below, then **Done** | The card takes that model and glows. "Reset" undoes it |
| | **＋ New role**, **＋ New preset**, **Repositories & Backups** | Each opens over the page. Cancel changes nothing |
| 7 to 10 | **Hub › Test Bench › GitHub Actions** | "Watching · 20 s". No "historical archive" in the list |
| | Workflow "LocAI sandbox CI", this branch, `focus` = `tests/provider-wire/v68812-s2b-speed-tiers.ts`, **Run workflow** | It shows by itself, "Watching · 5 s live": a big clock, a moving bar, "Running now" |

## Go

If Mark ready is green, run the live **Claude Opus 5.6 New Model Intake**: "Mark ready", then "Integrate with the Hub". After it, `.12` goes to its Gate Z closeout.

## Know before you spend

- The reader is remembered for every card, and starts on Local (free). Local never uses your key now, even with a paid Companion card chosen.
- If Claude does not answer, the card stays as it was and says what the try cost.
- A model you equip on a seat is used by every later job.

## Status and links

- CI: green. Run [51437073961](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51437073961) on `c8a3c249`: 9 passed, 0 failed. The run before it, [51434619204](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51434619204) on `0358db15`, was red on two test files, both fixed; together they cover every change here.
- Report: [GATE_S3](docs/build-contract/v6.8.8.12/GATE_S3.md); gate by gate [BUILD_STATE](BUILD_STATE.md). Nothing here has been checked on your Mac.

## Questions for Ty

1. **`repository-modernization.yml` is blocked too.** It uploads files to a published release. Keep it blocked, or allow it?
2. **A second notice for the same job** comes only after you answered the first. Is that quiet enough?
