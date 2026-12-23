# v6.8.8.12 session 2B: report

Kickoff: [SESSION_2B](SESSION_2B.md). Branch `claude/friendly-clarke-zbn6z5`, from `1d949061`. `package.json` stays 6.8.8.11. No Swift file and no `scripts/tai-native/build.mjs` change. No provider was called; $0. Built and checked on Linux: nothing here is owner-Mac acceptance.

| Item | State | Where |
|---|---|---|
| 0.1 GPT-6.2 Sol and Astra, Fast mode | DONE | `src/data/exactModelContracts.ts:226`, `:264` |
| 0.1 Grok 4.7 Priority | DONE; Grok 4.7 Fast stays off | `exactModelContracts.ts:377`, `src/utils/fastMode.ts:54`, `src/utils/api.ts:1298` `tierBilled`, `executionReservation.ts:40`, `FastModeControl.tsx` |
| 0.2.1 Quick box | DONE | `HubNewJob.tsx:98` `DraftStrip`, `HubWorkspace.tsx:256` |
| 0.2.2 Decision check in the box, and its judge | DONE | `HubSayIt.tsx:127`, `src/utils/decisionCheck.ts:50`, `PlanDecisionCheck.tsx:14` `JudgeSelect` |
| 0.2.3 One notice on an open job, a compact spend strip | DONE | `HubWorkspace.tsx:424`, `src/utils/hubNextStep.ts:168`, `src/utils/hubSpendTruth.ts:68` |
| 0.3.1 New models lag | DONE; a second cause found | `NewModelsSpace.tsx:269`, `modelIntake.ts:83`, `src/styles/84-hub-next-step.css` |
| 0.3.2 Facts read by her deep brain | DONE | `src/utils/tai/analyst/deepAsk.ts`, `packet.ts:108`, `modelDiscovery.ts:596` `fitsPacketField` |
| 0.3.3 Mini TIA says she is looking something up | DONE | `src/components/tai/ResearchPill.tsx`, `TaiCompanion.tsx:981` |
| A1 Designer and Researcher | DONE; old jobs and presets still resolve | `src/utils/hub.ts:1406`, `:1449`, `HubNewJob.tsx:146` |
| A2.1 Party, "Send party to a new job", crews for job presets | DONE | `src/components/SquadParty.tsx:31`, `:79`, `hub.ts:1509`, `:1519` |
| A2.2 Today's models first, Legacy fold | DONE; 23 in front, see below | `src/components/SquadBench.tsx`, `src/utils/modelSheet.ts:93` `benchOf` |
| A2.3 Real figures and honest skills | DONE; "Proven" is narrow, see below | `modelSheet.ts:41`, `:115` |
| B1 Launcher routes, workflow reader, the token message | DONE | `scripts/github/workflows.mjs`, `service.mjs:185`, `routes.mjs`, `src/utils/githubClient.ts` |
| B2 Test Bench › GitHub Actions | DONE | `src/components/ActionsRunner.tsx`, `src/utils/actionsRuns.ts`, `src/pages/TestBench.tsx` |

## Where the kickoff and the facts differed

- **Why New models lagged.** The kickoff's cause was right, and there was a second one. The "next step" pulse was written for any element marked `is-next`, and every card on that page marks its current step that way: over 300 shadow animations that never stopped. The pulse now belongs only to the buttons it was made for.
- **Front of the bench: 23 models, not 14 to 18.** The rule is the newest of each line, in each of 8 providers. The other 44 are under "Legacy & older generations"; search finds them.
- **"Proven" exists for two skills only, Tools and Cache.** Tools comes from Hub tasks that finished with tools, Cache from recorded calls. LocAI keeps no record per run for the other five, so they say Documented at best. There is a fourth state, **Not verified**, for a skill LocAI's record says nothing about.
- **Grok's Priority on long requests.** xAI's page doubles every rate. LocAI reads that as double the long-context rate too, the dearer reading.
- **New models had no search field.** The kickoff asked to keep it, so there is one now.
- **`tests/v666-bench.ts` does not exist**, and no other test held its boundary. `v68812-s2b-actions-runner.tsx` does now: Test Bench is bundled for the browser, with no `node:*` import and nothing from `scripts/github/`.

## Money

- A look-up TIA starts herself never spends on your key. `prepare.model-packet` is shown as free, and with a paid deep brain it would have cost money. Only the button on the New models card may use the paid brain, and then the button names it.
- On Apple's private cloud each look-up asks about 5 questions. They count as checks (purpose `facts`), not as conversation.
- A Priority or Fast request is reserved at double and billed by what the reply says ran. xAI's own cost figure wins when it is sent.
- A seat with Researcher uses its provider's web search, which that provider bills.

## How it works, where it matters

- **A swapped seat applies to every later job**, the crew that picks itself included. "Reset" puts LocAI's choice back. A job preset can have its own crew, and that wins for that preset.
- **Your own preset named "Designer" or "Researcher"** is kept as "Designer (yours)".
- **Facts.** Provider API pages are read before marketing pages. A sentence is refused where a field wants a figure or a list. Her answer to you always goes first when her local brain is shared.
- **GitHub Actions.** The list of workflows is read from this Mac's own folder. Only a workflow that is there and can be started by hand can be started, on a branch, with the inputs it declares. The token stays in the launcher. The page asks GitHub again every 5 seconds only while something is queued or running and you are looking at it.
- **A workflow runs on the branch's last pushed commit**, not on what is on your Mac.

## Measured in headless Chromium, 79 made-up models

| New models | Before | After |
|---|---|---|
| Open at 1720 px | 252 ms | 116 ms |
| Open at 1440 px | 283 ms | 132 ms |
| Elements on the page | 9,662 | 1,305 |
| 36 progress ticks at 1720 px | 3,613 ms | 85 ms |
| 36 progress ticks at 1440 px | 4,285 ms | 116 ms |

Also viewed, light and dark: Squad and GitHub Actions at 820, 1440 and 1720 px, New models and Mission Control at 1440 and 1720 px. Nothing overflows.

## Tests

New: 14 files (Gate 0: 5, Gate A: 4, Gate B: 5). Changed: 24 older ones, each for a reason named in [TEST_DISPOSITION](../../TEST_DISPOSITION.md); none deleted.

- **One privacy test was changed.** "Nothing in the analyst reaches a paid or private cloud" now lets exactly one file through, `deepAsk.ts`, for the model facts only, because the kickoff asks for it.
- **One security test was changed.** The launcher's list of allowed GitHub Actions addresses has the new reads, and two writes: start and cancel.
- Run on the final code: every new and changed file, all pass. The push check lists several hundred more; the kickoff asked for no sweep that size, so those are the CI Mac's.
- `npx tsc -b`, `check:design`, `check-no-artifacts`, `preflight --runs-ci`: pass. Boot check: 63 views, 0 problems. No design-rule exception added; one dropped.
- `v6853-dock-placement` once missed its 4 ms budget by 0.6 ms beside other tests, and passed alone.
- CI: run [51406388672](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51406388672) on `bc113463`: green, 12 min 0 s. Receipt valid, 8 passed, 0 failed, 1 "not run". 959 test files.
- **The "not run" one is the quick lane's own verdict, UNCOVERED.** It could not see that two test pages (`squad-layout/entry.tsx`, `actions-layout/entry.tsx`) belong to their layout tests. Both tests ran on that Mac and passed. They name their page now, and the plan has nothing uncovered.
- **One test failed beside others and passed alone:** `v68812-s2a-new-models` read the Decision check's rows after a fixed wait. It waits for the answer now: 4 of 24 failed under load here before, 0 of 36 after.
- Those three corrections are tests only and went up with the skip marker, because the kickoff asks for one CI run. The next run covers them.

## Not done, not proven

- Anything on a Mac: the lag there, Mini TIA's pill, her deep brain's facts for Opus 5.6.
- A real Fast turn on GPT-6.2, a real Priority turn on Grok, a real answer from either judge.
- A real start or cancel on GitHub, and whether your token may do either.
- Only `sandbox-ci` runs on your CI Mac. The other workflows ask for GitHub's own runners, which their files say stopped starting in November.
- The live intake of Opus 5.6, the version bump, CLOSEOUT, pull request, grid and merge.
