# v6.8.8.4 "Turn" in progress, session 2 (NOT RELEASED)

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Candidate: the branch tip (house rule 14). Never merged by a builder; the milestone grid has not been dispatched. Detailed state: [BUILD_STATE](docs/build-contract/v6.8.8.4/BUILD_STATE.md). Plan: [PLAN](docs/build-contract/v6.8.8.4/PLAN.md). Session 2 kickoff, which wins over PLAN: [SESSION_2](docs/build-contract/v6.8.8.4/SESSION_2.md).

**Status:**
- Session 1 done: Gates 0, A and B built on Linux with tests. Sandbox CI green on `6e245872`.
- Checkpoint 1 run by Ty on his Mac, on `ca59b344`, on 11-30:

  | Check | Result |
  |---|---|
  | turn-1 | Fail, SENTENCES_SPLIT: 6 of 6 found, 1 split, 7 replies (before: 5 of 6, 1 split, 8 replies) |
  | practice-1 | Pass, PRACTICE_PASSES: 4 of 4 |
  | TV conversation | One long sentence heard whole and answered once |
  | Smart Turn trial | 13 closes scored; the model would have held 2 of the 6 early closes; stays a trial |

- Session 2 in progress: Gate A5 (the Checkpoint 1 corrective) first, then Gate C, then stop for Checkpoint 2.
- Not verified on Ty's Mac beyond the Checkpoint 1 results above.

**Last closed build:** v6.8.8.3 "Home", closed as a candidate on `claude/adoring-mccarthy-efele7` (one PR to `main` for Ty to merge). Folder: `docs/build-contract/v6.8.8.3/` ([CLOSEOUT](docs/build-contract/v6.8.8.3/CLOSEOUT.md)).

**Last merged build:** v6.8.8.2 "Sleep" at `7ada15d6`.

**Known failing:** only the two Hub tests in `KNOWN_FAILING` (`tests/hub-execution/v6875-gate8.ts`, `tests/hub-execution/v6821-contained-profile.ts`). Gate C is due to rewrite or retire them. Nothing was added to `KNOWN_FAILING` or `HELD_TESTS`.

## History

v6.8.8.2's folder and v6.8.8.3's Gate 0 and A to E reports are on `archive/build-contracts-to-v6.8.8.3`, same path: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.2/CLOSEOUT.md. v6.8.8.1's folder and v6.8.8.2's superseded gate reports are on `archive/build-contracts-to-v6.8.8.2`, same path: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.2/docs/build-contract/v6.8.8.1/CLOSEOUT.md

The older text of this file (every v6.8.8 gate record, v6.8.7.5 and earlier builds) is on the archive branch `archive/build-contracts-to-v6.8.8`, same path, as of `13e5f28a`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/BUILD_STATE.md
