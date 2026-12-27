# v6.9 "First Light", session 3: a 5-minute check on your Mac

> **Zero Swift changed: no Mac app is rebuilt.** Nothing here costs money. Sessions 1 and 2 have their own checks in [GATE_S1](docs/build-contract/v6.9/GATE_S1.md) and [GATE_S2](docs/build-contract/v6.9/GATE_S2.md) if you have not done them.

## Before you start (1 minute)

Pull `claude/loving-wright-aojtfz` in GitHub Desktop, **restart LocAI's launcher** (it has two new addresses for the progress bar) and reload LocAI in Chrome.

## The check

| Minute | Do | Expect |
|---|---|---|
| 1 | Hub › **Test Bench**, then Squad, Global Ledger and Decision Lab | New run, Runs, Report and GitHub Actions stand beside the title, as on the other pages. On GitHub Actions nothing lies on Workflow or Branch |
| 2 | Mac in the light theme: look at **Run workflow** and at any red notice or Cancel button. Then open a chat with code in it | A deeper blue and a deeper red, easy to read. Preview, Copy and Download on the code are proper buttons |
| 3 | Test Bench › **GitHub Actions**: pick a finished run, then the slow one of 12-26 ("Apple takes this Mac's notices") | "It took …" and how many test files. The slow one says 3m 38s and that it waited about 57 min in queue, not an hour of work. The first look reads eight runs at a time, so older ones fill in over a minute or so |
| 4 | Start **LocAI sandbox CI** with `tests/ui-honesty/test-bench-ux.tsx` in **focus**, and watch it | It runs for about a minute. The size shows about half a minute in. The bar counts steps, because only one focus run is on record; from the next one on it goes by time |
| 5 | Watch the next real push there | "About 3–9 min left", what it is judged by, and a bar that moves every second and stops at 95% until GitHub says that it is done |

**If something is not right,** tell Claude the minute and what you saw.

## Know before you go on

- **The time left is a range, and it is sometimes passed.** The same number of files has taken your CI Mac 8 minutes one day and 13 the next. About one run in five ends up "Taking longer than usual".
- **The size of a run shows only for runs of this branch's new workflow file.** A branch without it shows the usual time of its last five runs, which is wider.

## Status and links

- CI: green, [52130753629](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52130753629) on `e9065b9c`. The commit after it changes only papers.
- Report: [GATE_S3](docs/build-contract/v6.9/GATE_S3.md). Plan, as you sent it: [PLAN](docs/build-contract/v6.9/PLAN.md). Kickoff: [SESSION_3](docs/build-contract/v6.9/SESSION_3.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- Not merged, no milestone grid: those are yours, at the build's end. `package.json` stays 6.8.8.14 until Gate Z.

## Continue here

Session 4, from [PLAN](docs/build-contract/v6.9/PLAN.md). No Swift. What sessions 1 to 3 left is under "Not done and not claimed" in their reports.

## Questions for Ty

None.
