# v6.8.8.4 "Turn" in progress, stopped for Checkpoint 3 (NOT RELEASED)

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Candidate: the branch tip (house rule 14). Never merged by a builder; the milestone grid has not been dispatched. Detailed state: [BUILD_STATE](docs/build-contract/v6.8.8.4/BUILD_STATE.md). Plan: [PLAN](docs/build-contract/v6.8.8.4/PLAN.md). Session 3 kickoff, which wins over PLAN and SESSION_2 where they differ: [SESSION_3](docs/build-contract/v6.8.8.4/SESSION_3.md).

**Status:**
- Sessions 1 and 2 done: Gates 0, A, B, A5 and C built on Linux with tests. Sandbox CI green on `9c1c6295` (run 46470632142).
- Checkpoint 1 (Ty's Mac, `ca59b344`, 11-30): turn-1 failed SENTENCES_SPLIT (6 of 6 found, 1 split); practice-1 passed. Corrective: Gate A5.
- Checkpoint 2 (Ty's Mac, `cdfcc101`, 11-30):

  | Check | Result |
  |---|---|
  | build-0 | Pass, REACHED_THE_GRANT_DIALOG |
  | Typo job from the one box | Staged and planned for $0.05; both Go buttons say "Go · est $0.24" and read as spending when the first press only opens the sheet |
  | turn-1, gain raised | Fail: 5 of 6 found, 2 split, first sound 5,473 ms median |
  | turn-1, gain back | Fail: 5 of 6 found, 1 split, first sound 1,682 ms median |
  | Dependencies | 2 advisories left; cleared by Ty |

- Session 3: Gate A6 (the Checkpoint 2 corrective), Gate D and Gate D3 built on Linux with tests ([GATE_A6](docs/build-contract/v6.8.8.4/GATE_A6.md), [GATE_D](docs/build-contract/v6.8.8.4/GATE_D.md)). Checkpoint 3 not run. Sandbox CI green on `1d2655e6` (run 46528411204: 7 pass, 0 fail, quick lane 430 of 430 ESCALATED E1, evals-package-build not applicable). Next: Ty's Checkpoint 3, then Gate Z.
- Not verified on Ty's Mac beyond the Checkpoint 2 results above.

**Last closed build:** v6.8.8.3 "Home", closed as a candidate on `claude/adoring-mccarthy-efele7` (one PR to `main` for Ty to merge). Folder: `docs/build-contract/v6.8.8.3/` ([CLOSEOUT](docs/build-contract/v6.8.8.3/CLOSEOUT.md)).

**Last merged build:** v6.8.8.2 "Sleep" at `7ada15d6`.

**Known failing:** none. `KNOWN_FAILING` is empty (Gate C rewrote or retired its two Hub tests). Nothing was added to `KNOWN_FAILING` or `HELD_TESTS`.

## History

v6.8.8.2's folder and v6.8.8.3's Gate 0 and A to E reports are on `archive/build-contracts-to-v6.8.8.3`, same path: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.2/CLOSEOUT.md. v6.8.8.1's folder and v6.8.8.2's superseded gate reports are on `archive/build-contracts-to-v6.8.8.2`, same path: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.2/docs/build-contract/v6.8.8.1/CLOSEOUT.md

The older text of this file (every v6.8.8 gate record, v6.8.7.5 and earlier builds) is on the archive branch `archive/build-contracts-to-v6.8.8`, same path, as of `13e5f28a`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/BUILD_STATE.md
