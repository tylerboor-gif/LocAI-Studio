# v6.8.8.12 session 2A: report

Kickoff: [SESSION_2A](SESSION_2A.md). Branch `claude/friendly-clarke-zbn6z5`, from `b799985f`. `package.json` stays 6.8.8.11. No Swift file and no `scripts/tai-native/build.mjs` change. No provider was called; $0. Built and checked on Linux: nothing here is owner-Mac acceptance.

| Item | State | Where |
|---|---|---|
| 0.1 Discard draft | DONE, for all three of its buttons | `src/utils/hubMissionControl.ts` `selectionAfterDiscard`, `HubWorkspace.tsx` `afterDiscard` |
| 0.2 One "Needs you (N) ▸" | DONE | `HubShell.tsx` `NeedsYouPill`; in the title row, on a draft and on an open job |
| 0.3 The status pill's answer checks what was seen | DONE: Accept, Accept with note, Accept + Lead Review, Reject, Revise | `hubCommands.ts` `decide`, `hubReviewCard.ts` `pendingCards` |
| 0.3 "What it may use" menus | DONE, in the Hub, Projects and Roundtable | `ExecutionControl.tsx` |
| 0.4 Branch | DONE, with one limit below | `scripts/github/gitCopy.mjs`, `scripts/heal/session.mjs`, `scripts/github/publisher.mjs`, `src/utils/repositoryBranches.ts`, `src/components/BranchSelect.tsx` |
| 0.5 Thought's first frame | DONE in code; the cause is not measured on a Mac | `TaiDelivery.tsx` |
| A1 Grok's effort | DONE | `api.ts` `xaiEffort`, `modelCapabilities.ts` |
| A2 Fast mode per model | DONE; two models left off, see below | `src/utils/fastMode.ts`, `src/data/fastModeRecords.ts`, `FastModeControl.tsx` |
| B1 Gemini Decision 2 | DONE | `src/utils/governor/geminiDecision.ts`, `cloudDecision.ts`, `cloudAudition.ts` |
| B2 Decision check | DONE, on new models and on plans | `src/utils/decisionCheck.ts`, `modelDecisionCheck.ts`, `hubPlanDecision.ts` |
| B3 New models page | DONE | `NewModelsSpace.tsx`, `src/styles/100-v68812-mission.css` |

## Where the kickoff and the facts differed

The provider pages were read on 2026-12-23. Anthropic's, Google's and xAI's were read directly. OpenAI's could not be reached from here (the network refuses its hosts).

- **OpenAI.** Fast mode is on for GPT-6.1 Sol, GPT-6 Sol and GPT-6 Luna, whose records already price it at 2×. It is **off** for GPT-6.2 Sol and GPT-6.2 Astra: their records say "unknown". Web search summaries say 2× for both, but no page was read, and the kickoff asks for a confirmed contract.
- **Google.** Priority costs 1.8× on every listed model. Carbon, Neon and Hydrogen have it. **Argon is not on Google's list**, so it is off there.
- **xAI.** "Grok 4.7 Fast" is Grok Build only, as the kickoff says. But xAI's public API does have a paid priority tier (`service_tier: "priority"`, 2×). It is not wired, because the kickoff rules it out. See the question in RESUME.
- **Anthropic.** As the kickoff says. Fast mode is general on Opus 5.5, Fable 5.2 and Mythos 5.2 now; only Opus 5 is still a research preview.
- **Gemini Decision 2.** As the kickoff says, plus: a `score` question takes its levels as a list; a choice needs 2 to 255 options; a safety block arrives in two forms, both handled.
- **No screen offered fast mode before.** The switch is new on a Hub seat, in Interact's rail and under TIA's paid brain. It is off by default, and picking another model turns it off again.

## Money

- A fast request is reserved and estimated at its fast price, and a Hub plan's estimate doubles with a fast seat.
- The bill follows what the provider says ran: Anthropic's `usage.speed`, the `service_tier` of OpenAI and Google. A turn that ran as standard is billed as standard.
- A Decision check has its own ceiling of $0.02 and is refused above it. It is written to the Global Ledger and is not part of the job's budget.

## How it works, where it matters

- **Branch.** The list is read from the folder: nothing is fetched and nothing is switched. A job made from a branch you chose copies that branch's commit and its draft targets that branch, even if you switch in GitHub Desktop meanwhile. Shown in the "What do you want?" box with "LocAI's code" on (which every model intake opens) and on the Repository source. **Limit:** "Fix with the Hub" from the Work Queue still uses the branch that is checked out.
- **Decision check on a model** reads the passages TIA took each fact from. LocAI did not keep those before, so facts gathered before this build have none: ask TIA to look again first. Facts entered by hand are named as not checked.
- **Decision check on a plan** asks what each task needs; whether the seat can take it in comes from LocAI's own record of the model. It runs once per plan, and Go never waits for it. It is sent the plan's words and file names, no file contents.
- **Zero-egress** now stops both cloud judges, in Decision Lab too (Luna did not check it before).
- **Grok 4.20** and Groks LocAI has no record of are sent no effort, whatever the seat says.

## Found by the tests and the browser, fixed

1. The new menus opened behind the popover they belong to, and choosing in one closed the state pill. Fixed in the shared `Select` and the chip.
2. A job seeded with a repository staged it a second time without the chosen branch.
3. A Gemini turn asked for Priority whose reply named no tier gave the Hub a receipt of unknown cost.
4. Two questions of the model check shared one name, so every check of a model whose "thinking" is known failed.
5. A card showed in a 24 px strip under the New models bar.
6. A Decision check could run while TIA's cloud settings were damaged; now it counts as Zero-egress.

## Tests

New: 14 files (Gate 0: 4, Gate A: 4, Gate B: 6), and additions to two launcher tests. Changed: 14 older tests, each for a reason named in [TEST_DISPOSITION](../../TEST_DISPOSITION.md); none deleted.

- **One Governor boundary test was changed.** "No production code may use the Governor's judges" now lets exactly one file through, `src/utils/decisionCheck.ts`, because the kickoff asks for it. It also proves that nothing which commands, runs or settles a job knows of the check.
- Run on the final code: the 14 new files, the changed ones, and 172 more that directly read what changed. All pass. The push check listed 463 files; the kickoff asked for no sweep that size, so the rest are the CI Mac's.
- `npx tsc -b`, `check:design`, `check-no-artifacts`, `preflight --runs-ci`: pass. Boot check: 63 views, 0 problems, run before the last fixes. No design-rule exception added; two dropped.
- In headless Chromium, the real app with made-up jobs and models: New models at 820, 1440 and 3440 px, Mission Control at 1440 and 1720 px, light and dark. Selecting a card takes 1 to 4 ms of script. Google was a stand-in.
- CI: run [51380400566](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51380400566) on `f77241a0` was red on 2 of 943 test files, both fixed. The fix has its own run, [51385278016](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51385278016) on `e33b4425`: green, 2 min 2 s. Together they cover every change here.
- What was red: `v6875-gate7-tabs` said a code job's Team sheet has no switch at all, and a seat now has Fast mode; it says "no other switch" now. `v68812-s2a-mission` failed because the page moved on only after a draft's files were deleted, slower on that Mac; for that moment Ty would have seen the empty form. The page now moves on with the draft. All 62 test files that read the Hub page passed after the fix.
- One file, `source-production-contract`, failed beside others and passed alone. Its cause was not looked for.

## Not done, not proven

- On a Mac: the frame when Thought first lights. The layout reads in that frame are gone; whether they were the whole cause is not measured. If a dip remains, the next suspect is the pill's glass blur, drawn over the moving scene.
- A real answer from Gemini Decision 2, a real fast turn on any provider, and Google's own word that a Priority turn was downgraded.
- "Fix with the Hub" from the Work Queue has no Branch menu.
- Claude Mythos 5.2 has a fast price in LocAI and no standard one, so a Mythos turn that ran as standard shows its cost as unknown.
- A repository job set up by hand ends without a draft pull request, as before; there the Branch menu chooses the copy only.
