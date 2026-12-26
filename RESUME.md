# v6.8.8.14 "TIA in your pocket", Gate Z.1: a 3-minute re-check, then the grid and the merge

> **Zero Swift changed.** No Mac app is rebuilt, and macOS asks you for nothing. Nothing in this check costs money.

Your iPhone found three things after the close, and all three are fixed: Apple refused the notices, the screens did not fit your phone, and Results was empty.

## Before you start

1. Pull `claude/zealous-tesla-023iat` in GitHub Desktop, restart LocAI's launcher, and reload LocAI in Chrome. Leave that tab open and **do not open the Hub**: Results has to fill without it.
2. On the iPhone, open TIA. Tap "App updated" if it is offered.

## The re-check (iPhone 16 Pro Max and your Mac)

| Minute | Do | Expect |
|---|---|---|
| 1 | Brain button › This iPhone › **Send test notice from Mac** › lock the phone at once | About 8 seconds later: "This is what a notice from TIA looks like". No `BadJwtToken`. You do not turn notices on again |
| 2 | Look at **Now**, **Generate**, **Results** and **This iPhone** | The top bar stands at the same height on each, clear of the Dynamic Island. More of the planet shows on Now, and it runs to the very bottom with no dark strip |
| 3 | Today › **Results** › **Finished on your Mac** › an accepted page › **Try it here** | It runs, full screen. The result says Accepted and has no Accept or Revise |

**If something is not right:** This iPhone shows Apple's own words about the last notice; paste that line to Claude. For the screens, Phone checks › **Copy the results** now also says how high the screen is and how high TIA is drawn.

## Then the grid, then the merge

1. GitHub › Actions › **LocAI milestone full grid (manual only, NOT release)** › Run workflow.
2. Branch `claude/zealous-tesla-023iat`. Type `AUTHORIZE_FULL_GRID`. Runner: **`locai-sandbox`** (the VM must be on). The SHA:

```
ce2eed177cc444608a7d5cc216824e3afa4f68ef
```

3. When it is green, merge [pull request #133](https://github.com/tylerboor-gif/LocAI-Studio/pull/133) into `main`. If it is not, give Claude the run's link: `node scripts/grid-diagnose.mjs --run <run id>` names the step.

## Know before you go on

- **Each notice now tells Apple your Mac's `ts.net` name**, because Apple asks who sends it. What a notice says stays sealed. To give another contact, put `LOCAI_VAPID_SUBJECT=mailto:you@your-domain.com` in LocAI's `.env`.
- **Results shows the newest twenty:** what waits for you first, then what is over, archived jobs too. A result from before LocAI kept copies says so when you open it.
- **Files are what your Shelf reads:** text, Markdown, PDF and Word.
- **Revise sends the job on at once,** and its workers may cost money under the job's own budget, not under the phone's daily limit.

## Status and links

- CI: green, [51996937955](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51996937955) on `ce2eed17`; 81 of 81 test files. The commit after it changes only papers.
- Close report: [CLOSEOUT](docs/build-contract/v6.8.8.14/CLOSEOUT.md), with Gate Z.1 first. Plan: [PLAN](docs/build-contract/v6.8.8.14/PLAN.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).

## Continue here (v6.9 "First Light")

After the merge: the archive branch `archive/build-contracts-to-v6.8.8.14` from merged `main`, before any trim; then First Light Rev 8 with the mobile intro. The whole list is in the close report, "Carried cleanly to v6.9".

## Questions for Ty

1. **Revise on code from the phone is allowed** (accepting code and rejecting anything are not). Your kickoff kept "accept" on the Mac and named Revise without an exception. Right?
