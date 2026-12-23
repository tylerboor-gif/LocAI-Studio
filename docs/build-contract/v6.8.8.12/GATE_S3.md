# v6.8.8.12 session 3: report

Kickoff: [SESSION_3](SESSION_3.md). Branch `claude/friendly-clarke-zbn6z5`, from `ec11092f`. `package.json` stays 6.8.8.11. No Swift file and no `scripts/tai-native/build.mjs` change. No provider was called; $0. Built and checked on Linux: nothing here is owner-Mac acceptance.

| Item | State | Where |
|---|---|---|
| 0.1 Notices for old Hub jobs | DONE; the trigger was one step earlier, see below | `src/utils/hubNeeds.ts:45`, `src/utils/tai/standing/live.ts:128`, `:148`, `src/utils/needsTy.ts:66` |
| 0.2 `Hub session` chip | DONE; Decision Lab counts too | `src/utils/hubSessionSpend.ts`, `src/components/HubSessionChip.tsx`, `src/App.tsx:954` |
| 0.3 Release workflows blocked | DONE; three are blocked, not two | `scripts/github/workflows.mjs:46`, `service.mjs:201`, `ActionsRunner.tsx:48` |
| A1.1 Its own page first | DONE | `src/utils/modelDiscovery.ts:679`, `analyst/live.ts:102`, `analyst/packet.ts:246` |
| A1.2 Reader choice, one whole-page call | DONE | `src/utils/factReader.ts`, `analyst/wholeRead.ts:107`, `brains/paidBrain.ts:223` |
| A1.3 Arrows, and questions handed back | DONE | `modelDiscovery.ts:627`, `:618` |
| A2 Mark ready | DONE for chat models; image and video models unchanged | `src/utils/modelIntake.ts:139`, `:424` |
| A3 One strip, one table | DONE | `src/components/NewModelsSpace.tsx:225`, `:155`, `modelIntake.ts:443` |
| B1.1 Three tabs; roles, presets, files kept | DONE | `HubAccount.tsx:56`, `src/components/SquadEditors.tsx` |
| B1.2 Click to equip | DONE | `SquadParty.tsx:62`, `SquadBench.tsx:31` |
| B2.1 Watching, 20 s and 5 s | DONE | `ActionsRunner.tsx:17`, `:192` |
| B2.2 Live monitor | DONE; the live tail has a limit GitHub sets, see below | `ActionsRunner.tsx:86`, `:120`, `src/utils/actionsRuns.ts:53` |

## Where the kickoff and the facts differed

- **Why a backup set off notices.** Hub jobs are read from storage when something first asks for them, which can be long after LocAI opens. So old jobs "arrived" while the Save dialog had the focus. What waits at that first read is now marked as old: it is listed, never announced. Seeding at mount alone would not have been enough.
- **Three workflows are blocked.** `repository-modernization.yml` uploads files to a published release. `historical-archive.yml` publishes from a script, so only its name shows it.
- **Anthropic's price page repeats itself.** For Opus 5.6 its Batch row ($2 / $10) and its Fast mode row ($8 / $40) read word for word like the standard row ($4 / $20). LocAI reads the heading above the table, and refuses the other two.
- **The reader costs about $0.05 with Claude Sonnet 5.5 and about $0.04 with Gemini 4 Hydrogen**, by LocAI's own estimate, not $0.01 to $0.03. Most of it is the answer, a quote for each of 18 facts. The button shows the figure before you press it.
- **`Peek live tail`.** GitHub gives a job's log out only when the job has ended. While it runs the page says so, and the steps stay live.
- **Tool calling no longer holds back Mark ready.** An older rule of yours made it essential. The new kickoff's list leaves it out. It stays on the card, and the brief asks the builder to find it.

## How it works, where it matters

- **The reader is your choice, apart from TIA's voice.** Claude, Gemini or Local (free), one setting for all cards, Local until you choose. Zero-egress blocks the paid two. TIA's "Paid brain" switch has no say, as with Decision check.
- **Local can no longer spend.** Before, gathering with a paid Companion card chosen used your key. That path is gone.
- **Every fact is held against the page.** The reader quotes the page's words; LocAI finds them there before it keeps anything. It refuses another model's row, a cache write, Batch or Fast price, a number not in the quote, and a question handed back as an answer.
- **When the model's own page does not open,** LocAI searches once for free, and the reader may use its provider's web search. An address it finds is opened by LocAI before its words count.
- **A reader that fails changes nothing on the card,** and the card says what it cost.
- **Notices:** one per job, with all its reasons. In front of LocAI, none until it has been without the keyboard for 5 seconds. Behind another tab or minimized: at once.
- **Squad:** your own roles are seats in the party. A built-in role or preset opens as a copy. An old link to "Presets & Repository" opens Squad.

## Checked on the real pages

LocAI's own page reader was run in headless Chromium on Anthropic's Opus 5.6 page and price page and xAI's Grok 4.7 page (2026-12-23). Their text is now a test fixture. With a correct answer from the reader, Opus 5.6 ends with $4 / $20, $0.20 cached, 1M context, 128K output, "Adaptive (always on)", default effort medium, text and images in, text out, and only the prices left to confirm. OpenAI's address could not be opened from here (this session's network), and Google's pages answered but drew no text here.

## Tests

New: 7 files (Gate 0: 2, Gate A: 3, Gate B: 2). Changed: 22 older ones, each for a reason in [TEST_DISPOSITION](../../TEST_DISPOSITION.md); none deleted.

- **One privacy test was changed, and is tighter.** Nothing in the analyst reaches a paid cloud, except the one call for a reader you named.
- **The tests found two bugs in this session's code, both fixed.** Gemini was sent no web search when a model's page did not open. A fact's date could show the next day.
- **Google's search price is not certain.** Its reply does not say whether a search was free under your quota, so LocAI counts it at full price.
- Run on the final code: every new and changed file, and 14 more on money, privacy and boundaries, all pass. The push check lists 394; the kickoff asked for no sweep that size, so the rest are the CI Mac's.
- `npx tsc -b`, `check:design`, `check-no-artifacts`, `preflight --runs-ci`: pass. Boot check: 63 views, 0 problems. No design-rule exception added. The lane's plan has nothing uncovered.
- Viewed in headless Chromium, light and dark: New models, Squad and GitHub Actions at 1440 and 1720 px, a made-up run going and a failed one. Nothing overflows.
- **CI, first run:** [51434619204](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51434619204) on `0358db15` was red on 2 test files. `wholeRead.ts` sends text to a model and was missing from the instruction registry; the push check would have shown it. Squad's layout page kept a role from one window size to the next, because the CI Mac shares one browser profile.
- **CI, the fix:** [51437073961](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51437073961) on `c8a3c249`: green, 1 min 37 s, 9 passed, 0 failed, nothing uncovered. Together the two runs cover every change here.

## Not done, not proven

- A real reading by Claude or Gemini, and what it really costs.
- The Save dialog and a macOS notice on your Mac.
- A real start or cancel on GitHub from Test Bench.
- The live intake of Opus 5.6, the version bump, CLOSEOUT, pull request, grid and merge.
