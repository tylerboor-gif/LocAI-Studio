# v6.8.8.14 "TIA in your pocket": your final check (8 minutes), then the grid and the merge

> **Zero Swift changed.** No Mac app is rebuilt, and macOS asks you for nothing. Nothing in this check costs money, unless you press Revise.

## Before you start

1. Pull `claude/zealous-tesla-023iat` in GitHub Desktop, restart LocAI's launcher, and reload LocAI in Chrome. Leave that tab open.
2. On the iPhone, close TIA in the app switcher and open it again, **twice**. This is the last time: from now on the app offers a new version itself.

## The check (iPhone 16 Pro Max and your Mac)

| Minutes | Do | Expect |
|---|---|---|
| 0 to 1 | Look at **Now**. Open **Generate** and swipe left. Open **Interact** and swipe right | The pills sit clear of the Dynamic Island. Both swipes bring you back to TIA |
| 1 to 3 | Today › **Files** › open a Markdown file and a PDF › **Share or save** | Each opens to look at first. The button says "Shared or saved" only once you did |
| 3 to 5 | Today › **Results** › a finished interactive page › **Try it here** | It runs, full screen. Accept and Revise are under it. For code it says "Accept code on your Mac" |
| 5 to 7 | Brain button › This iPhone › **Notices on this iPhone** › **Send test notice from Mac** › lock the phone at once | About 8 seconds later: "This is what a notice from TIA looks like". Tap it: TIA opens on This iPhone |
| 7 to 8 | On the Mac, press Stop in TIA if a conversation is open. Type to her on the phone, wait for the answer, then close the app | On the Mac the reply says **Answered on iPhone**. Within about 10 seconds the conversation ends by itself |

**If the test notice does not come,** open This iPhone again. It says there why Apple did not take it (a code such as `BadJwtToken`). Paste that line to Claude: the sender is proven against the standard here, but Apple's own service was never asked.

## Then the grid, then the merge

1. GitHub › Actions › **LocAI milestone full grid (manual only, NOT release)** › Run workflow.
2. Branch `claude/zealous-tesla-023iat`. The SHA: the 40 characters of the branch's newest commit (on the pull request, the last commit). Type `AUTHORIZE_FULL_GRID`. Runner: **`locai-sandbox`** (the VM must be on).
3. When it is green, merge the pull request into `main`. If it is not, give Claude the run's link: `node scripts/grid-diagnose.mjs --run <run id>` names the step.

Run it once, after your check passes. Nothing is pushed to the branch after the pull request is opened, unless something has to be fixed.

## Know before you go on

- **Files are what your Shelf reads:** text, Markdown, PDF and Word. Pictures on the Shelf are not listed, because you allowed the Shelf to read only those kinds. A search of the whole Mac still asks on a card at the Mac each time, so the phone does not offer it.
- **Revise sends the job on at once,** and its workers may cost money under the job's own budget, not under the phone's daily limit.
- What sends, deletes or spends in a conversation is still approved at your Mac. Check 2 proved that Face ID can take that over when you want it.

## Status and links

- CI: green, [51843464791](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51843464791) on `8f247836`: 630 test files. One of them passed on its second try; it was the test's own fault and is mended. The grid runs it again.
- Pull request: from this branch into `main`, on GitHub.
- Close report: [CLOSEOUT](docs/build-contract/v6.8.8.14/CLOSEOUT.md). Kickoff: [SESSION_3](docs/build-contract/v6.8.8.14/SESSION_3.md). Plan: [PLAN](docs/build-contract/v6.8.8.14/PLAN.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).

## Continue here (v6.9 "First Light")

After the merge: the archive branch `archive/build-contracts-to-v6.8.8.14` from merged `main`, before any trim; then First Light Rev 8 with the mobile intro. The whole list is in the close report, "Carried cleanly to v6.9".

## Questions for Ty

1. **Revise on code from the phone is allowed** (accepting code and rejecting anything are not). Your kickoff kept "accept" on the Mac and named Revise without an exception. Right?
