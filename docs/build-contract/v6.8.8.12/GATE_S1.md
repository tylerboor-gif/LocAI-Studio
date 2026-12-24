# v6.8.8.12 session 1: report

Kickoff: [SESSION_1](SESSION_1.md). Branch `claude/friendly-clarke-zbn6z5`, from `main` at `a6b29b47` (v6.8.8.11 merged, PR #130). `package.json` stays 6.8.8.11. No Swift file and no `scripts/tai-native/build.mjs` change. No provider was called; $0. Built and checked on Linux: nothing here is owner-Mac acceptance.

| Item | State | Where |
|---|---|---|
| Start: PR #130 merged, `main` reads 6.8.8.11 | DONE | merge `a6b29b47` |
| Archive branch (house rule 16) | DONE | `archive/build-contracts-to-v6.8.8.11` at `a6b29b47`; v6.8.8.10's folder and v6.8.8.11's superseded kickoffs and reports (12 files, each identical there) left this branch, their links point to the archive |
| 0.1 Claude's thinking shown | DONE, and wider than the kickoff | `src/utils/anthropic.ts:345`, `:785` |
| 0.1b High effort on Opus 5.5 | DONE (found on the way) | `src/utils/anthropic.ts:833` |
| 0.2 No flicker in the stage's corner | DONE | `src/components/TaiJobs.tsx:120`, `src/styles/97-v68810-stage-drawer.css:27` |
| 0.3 `approval-resolvers` waits for the page | DONE | `tests/ui-honesty/approval-resolvers.tsx:18`; 18 of 18 with six copies at once |
| A1 Her mind without the Hub's engine | DONE | `src/utils/modelNames.ts`, `controls/seam.ts` `HubHistory`, `controls/hostApp.ts:35` |
| A2 One review card per finished job | DONE, one gap below | `src/utils/hubReviewCard.ts:33`, `hubCommands.ts:386` and `:402`, `HubWorkspace.tsx:828` |
| A3 "Needs Ty" | DONE | `src/utils/needsTy.ts`, `hubNeeds.ts:34`, `standing/needs.ts`, `capabilities/dispatch.ts:362`, `standing/live.ts:124` |
| A4 Intake pre-flight | DONE; four faults found and fixed | below |
| B New job, set up by hand | DONE | `src/components/HubNewJob.tsx`, `src/utils/hubNewJob.ts`, `src/styles/99-v68812-new-job.css` |

## Where the kickoff and the code differed

- **0.1.** Opus 5.5 and every Fable were sent **no** `thinking` field at all: LocAI's records call them always-thinking. Adding `display` only where adaptive thinking was already sent would have left the neuron dark on Opus 5.5. They are now sent adaptive with its summary, which Anthropic accepts and prices the same.
- **0.1b.** "High" was left out of the request as if it were every Claude model's default. Opus 5.5's default is medium, so High on Opus 5.5 ran at medium. It is sent now, everywhere LocAI calls Claude. **A Hub seat set to High on Opus 5.5 will think longer and cost more than it did**; seats on their default are sent the same as before.
- **0.1, Chat and Interact.** They have no place that shows a Claude model's thinking, so there was nothing to light up there. The summary now arrives (`onThinking`); only TIA shows it.
- **A1.** The name lookup was one of three routes to `hub.ts`. The other two were her facts tool and the idle clean-up look, which reads job history. All three are cut: from `tai/host.ts`, 530 modules became 444 and the Hub's own files 54 became 8 (small shared ones: prices, model records). `docs/ios-companion/TIA_HOME.md` is not in the repository, so this was measured from the code.
- **A4.** `tests/live-session/ci-model-integration.ts` and `src/utils/integrationBatch.ts` do not exist. The check is `scripts/probe/probes/ci-model-integration.mjs` (9 of 9 files passed), and one job for several models is `modelIntake.ts` `integrationJob`.
- **B.** The form was `Composer` in `HubWorkspace.tsx`, not `HubBuildSheet` or `HubBuildCrew` (those are a ticket's publishing sheet and the recovery panels). It has its own file now; `HubWorkspace.tsx` is 660 lines shorter.

## A4: what would have gone wrong in the live intake, fixed

1. A Claude model wired in by its record alone had its cached input priced at 0.1 of input. Opus 5.6 would have been charged at $0.40 per million where it costs $0.20, and a parity test would have turned the Hub job's CI red. Now read from the record.
2. "Opus 5.6" and "Astra 6.3" were not recognised by TIA (only the whole name). Now they are; a number without a point ("4 neon lights") still names nothing.
3. The rule for GPT-6 records stopped at 6.2. It covers every 6.x with a record.
4. Four tests asserted that TIA's paid list equals today's eight models, so adding Opus 5.6 turned them red. They check Ty's line-up among what is offered.

Rehearsed with both records in a copy of the source: no gap but each model's own request-shape test (the job writes it), and Opus 5.6 is listed first in TIA's paid picker with no edit. Once wired in, neither shows on New models: "Recently added" there is a list kept by hand.

## B: the page

Checked in headless Chromium on Linux, the real app with no launcher and no keys: light and dark at 1720 and 1440 px, light at 2560 and 980; an audio file trimmed, files and a picture attached, seats added, menus, Full Send's confirm, and Draft to Create job (the stored job read back: goal, seats, files held, target).

- **Dropping files is new.** Before, "External input" said drag and drop was not available here. Text, PDF, Word and pictures are held on this Mac until Go, as in the "What do you want?" box; a folder is read file by file (up to 60 looked at, 8 kept). Pictures are new for the box and the thread too: the crew can place one in what it builds, and no model looks at it.
- **Seats** are the Squad's own: V&V / QA, Reviewer, UI / UX Design, and the rest under More. There is no Researcher or Designer seat in the Squad.
- **The strip** stands beside "Mission Control" in the title row, which never scrolls. At 1440 px it takes two lines.
- **The × that closed the form** is gone: picking a job in the list does the same.
- **Also:** a menu near the window's edge opens upward and stays inside (`ui/index.tsx` `Select`); on the Team sheet, the Provider and Model menus no longer lie over the next seat; 116 selectors of the old page and 5 design-rule exceptions removed; none added.

## Tests

New: 9 files (Gate 0: 2, Gate A: 4, Gate B: 3), listed with what each protects in [TEST_DISPOSITION](../../TEST_DISPOSITION.md). Changed: 24 test files, one wire fixture and one script test, each for a reason named there; none deleted.

- Run here by Sonnet agents and the builder, by name: every one of the 430 test files that read a source file this push changes has run in this session, most of them once and not all on the last commit (the kickoff asked for no sweep); the 86 that were new, changed, not yet run or reading the last fixes ran again on the final code. All pass but `v6862-apple-tools` and `v6886-s5b-gate-r-voice`, which need swiftc (the CI Mac runs them).
- Two flaky tests fixed at their cause: `approval-resolvers` (a fixed 30 ms), and `v6875-gate9` (it took a job away while its run was still ending; 4 of 8 failures under load on v6.8.8.11's own code, 12 of 12 passes now).
- `npx tsc -b`, `check:design`, `check-no-artifacts`, `preflight --runs-ci`: pass. Boot check: 63 views, 0 problems.
- CI: run [51275104420](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51275104420) on `75d31655`: red on one of 860 test files, 10 min 54 s. `v6863-launcher-boundary` reads the newest build folder's plan, and a build's first session has none (the archive trim left v6.8.8.12's folder the newest with a kickoff and a report). It reads whichever committed document is there now. The push check could not see it: it lists tests by the source files a push changes, and this was a document. Its fix has its own run (rule 20): [51277293445](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51277293445) on `dce8d2ef`, green, 1 min 21 s, receipt valid, 0 failed. So this session pushed CI twice where the kickoff asked for once. Two files failed beside others and passed alone: `parallel-attempts` (6 of 6 pass here) and `v6882-ui-notes` (fails here too, as v6.8.8.11's close report says; its cause is still not looked for).

## Not done, not proven

- The "What it may use" popover on the New job page still shows the browser's own dropdowns (`src/components/ExecutionControl.tsx`, shared with Roundtable and Projects), not LocAI's.
- Mission Control's owner-decision panel ("Accept", "Revise" in the state pill) does not check the review card's revision and hash; the result card does. Left as it is because Hub jobs on LocAI's own code use that panel and Ty's intake smoke comes next.
- On Ty's Mac: a real thinking summary from Opus 5.5. On Opus 5.6 Anthropic sends each summary when its thinking block ends, so the neuron lights late there, not as it thinks.
- A real notice for a Hub job, its click, and quiet hours holding it.
- The clip cut in Safari, a folder dropped from Finder, and the page beside a pinned rail on the 3440 px display.
- Mini TIA can still stand over the job list at 1440 px, as before.

## For the grid (E1)

`src/utils/bench/suites.ts` (lists only), and the test page `tests/support/new-job-layout/entry.tsx`, which the lane's planner ties to no test (`v68812-b-layout` opens it).
