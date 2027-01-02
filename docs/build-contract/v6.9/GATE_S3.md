# v6.9 session 3: gate report

**NOT RELEASED.** Built on Linux on `claude/loving-wright-aojtfz`, from `4441390a` (session 2). Kickoff: [SESSION_3](SESSION_3.md). Plan: [PLAN](PLAN.md). `package.json` stays 6.8.8.14. **Zero Swift changed**: no `.swift` file and not `scripts/tai-native/build.mjs`; no Mac app is rebuilt. No provider was called; $0.

**CI:** green on the first try, [52130753629](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52130753629) on `e9065b9c`, 4 min 11 s, receipt valid (9 passed, 0 failed); all 142 test files of the lane, measured from session 2's green commit. The commit after it changes only papers.

## Item by item

| Item | State | Where |
|---|---|---|
| **A1** Test Bench's four views stand in the page header | DONE. The floating strip, its rules and both spacing workarounds are gone; the first panel starts 20 px under the header | `src/pages/TestBench.tsx:177`; `31-v6642.css`, `35-v666-corrective.css`, `36-v6661.css`, `42-v6669.css`, `101-v68812-s2b.css` |
| **A1** Mini-TIA clears them | DONE. They are measured as part of the page header | `src/components/tai/useTaiDock.ts:45` |
| **A2** The header audit, six pages | DONE. In the built app at 820, 1,440, 1,720 and 3,440 px, light and dark: no overlap, nothing cut, nothing wider than the page. Titles all start at one edge; every tab is 28 px tall | measured this session; Test Bench's is also a test |
| **A2** One rule for what "chosen" looks like | DONE. Page views: the accent-tinted pill. List filters: the black pill. It was written in two stylesheets and is in one now | `docs/DESIGN_RULES.md:39`, `:60`; `src/styles/78-ui-blocks.css:707` |
| **A2** Tabs that stay in the body | DONE, as ruled: Abilities, Memory, the second row in Check-up, a Hub job's own. Untouched | |
| **A3** Light-theme contrast | DONE. White on the primary button 6.0 to 1 (was 4.1); danger 6.5 on white; the red notice 5.8 (was 3.7). Dark is as it was, 5.2 or better. Five smaller red notices with the same fault are mended with it | `src/styles/78-ui-blocks.css:27`, `:30`, `:346`; `68-tai-native.css`, `46-v676.css` |
| **A3** Preview, Copy, Download on a code block | DONE. 28 px tall, 12 px words, a focus ring, everywhere a code block stands | `src/components/MessageContent.tsx:293` |
| **B1** sandbox-ci says how many test files it runs, before it runs them | DONE. About 2 seconds; neither step can fail the run or hold it longer than 2 minutes | `.github/workflows/sandbox-ci.yml:139`, `scripts/ci-plan-size.mjs:14`, `scripts/quick-lane.mjs:433` |
| **B2** The launcher measures finished runs and keeps them | DONE. At most 8 new runs per look; each is read once, ever | `scripts/github/benchmarks.mjs:59`, `routes.mjs:27` |
| **B2** The going run's size | DONE. At most 256 KiB, from GitHub's own storage only, unpacked in memory | `benchmarks.mjs:92`, `service.mjs:89`, `:131` |
| **B3** Working time apart from waiting | DONE. The big clock is the time the job worked; "waited 3 min 10 s in queue" stands beside it | `src/utils/actionsRuns.ts:75`, `:82` |
| **B3** The estimate, and the bar that goes by time | DONE | `src/utils/actionsRuns.ts:95`, `:114`; `src/components/ActionsRunner.tsx:125` |
| Tests, their registration, the codemap, RESUME's check | DONE; 0 design allowlist entries added | `src/utils/bench/suites.ts`, [TEST_DISPOSITION](../../TEST_DISPOSITION.md) "v6.9 session 3" |

## How good the estimate is

Measured on the last 25 finished push runs, one focus run and the last six milestone grids, each judged by all the others of its kind:

- **Its range held the real time for 20 of 31 runs;** its middle was off by 24% on average. The CI Mac itself varies that much: 652 files took 8.4 minutes, 617 took 13.5.
- So the page says a range ("About 3–9 min left", "Typical 8–14 min · 6 similar runs (464–629 files)"), and about one run in five (6 of 31) will say "Taking longer than usual". That is a fact about the run, not a fault of the page.
- **This session's own CI run was the first to say its size:** 142 files, 29 seconds into the job, and the launcher's reader unpacked it from GitHub while the run was going. The estimate for it was "Typical 2–4 min · 2 similar runs (91–158 files)" (119 to 257 s); it took 251 s.
- The milestone grid reads "Typical 29–39 min · 5 runs".

## What was different from the kickoff, and why

- **A focus run's files are counted too.** A focus run prints the files it was given, so focus runs are also matched by size, among themselves only. When it is not yet known which kind a run started by hand is, no estimate is made.
- **A red run that ended early** (a failed typecheck) is left out when the size is not known: it is not how long a whole run takes.
- **A finished run's time in the list** is its working time as well, once measured. Run 51996937955 read 1 h 0 min for 3 min 38 s of work.
- **Before a run's size is known** the range is that of the last five pushes, which can be wide. It narrows when the size comes, about half a minute into the run.
- **The page asks for a size only for sandbox-ci,** the only workflow that says one.

## Tests

New: `tests/live-session/v69-s3-ci-benchmarks.ts` and `tests/mounted-ui/v69-s3-header-and-contrast.tsx`. Changed under house rule 19: each with its reason in [TEST_DISPOSITION](../../TEST_DISPOSITION.md). Deleted: none.

Run here on Node 24:

- `npx tsc -b`, `check:design` (no new allowlist entry; no count shrank), `check-no-artifacts`, `preflight --runs-ci`: pass. Boot check: 56 views, 0 problems.
- All 103 test files that `preflight` names under `PUSH_TEST_FILES`, the new and changed ones among them: pass. (It also names 9 helper files, which are not tests.)

## Not done and not claimed

- Ty's Mac and the page against the real GitHub through his launcher. The parser and the times were checked here on 32 real runs' jobs and logs, not through his token.
- **Mini-TIA can still lie on Test Bench's run list or its form** when the page is full; her rule for controls covers TIA's pages only. It is older than this session, and she can be moved or closed.
- The milestone grid; the merge.
