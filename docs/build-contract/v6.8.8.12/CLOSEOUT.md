# v6.8.8.12 "Hub overhaul, live CI, Claude 5.6": close

**NOT RELEASED. Candidate.** Built in four sessions (1, 2A, 2B, 3), then Gate Z.0 and Gate Z, on `claude/friendly-clarke-zbn6z5`, from `main` at `a6b29b47` (v6.8.8.11 merged). The close's CI: green, [51475577175](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51475577175) on `9500bac6`, 5 min 49 s, receipt valid (9 passed, 0 failed). The run before it, [51473854840](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51473854840) on `73781b7d`, was red on one test file, fixed; together they cover every change here. Pull request: opened from this branch into `main` (its number is on GitHub). Ty dispatches `milestone-full-grid.yml` once on the candidate and merges; nobody else does either.

Built and checked on Linux. No provider was called by the builder; $0. No Swift file and no `scripts/tai-native/build.mjs` changed in the whole build: no app is rebuilt. Nothing here is owner-Mac acceptance.

## What was built, by session

**Session 1** ([GATE_S1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.12/docs/build-contract/v6.8.8.12/GATE_S1.md); CI run 51275104420 on `75d31655` red on one test, then 51277293445 on `dce8d2ef` green): the New job page rebuilt to Ty's layout; Claude's thinking summary asked for on every adaptive model, and High effort on Opus 5.5 really sent; TIA's mind without the Hub engine; one review card per finished job; the "Needs Ty" list; four intake faults fixed.

**Session 2A** ([GATE_S2A](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.12/docs/build-contract/v6.8.8.12/GATE_S2A.md); 51380400566 on `f77241a0` red on two tests, then 51385278016 on `e33b4425` green): the Branch menu, fast mode per exact model, Grok 4.7's effort, Gemini Decision 2 beside GPT-6 Luna, the Decision check, New models in columns.

**Session 2B** ([GATE_S2B](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.12/docs/build-contract/v6.8.8.12/GATE_S2B.md); 51406388672 on `bc113463` green): GPT-6.2 Fast mode and Grok 4.7 Priority, New models without the lag, facts read by TIA's free deep brain, Squad's party with Designer and Researcher, Test Bench › GitHub Actions.

**Session 3** ([GATE_S3](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.12/docs/build-contract/v6.8.8.12/GATE_S3.md); 51434619204 on `0358db15` red on two tests, then 51437073961 on `c8a3c249` green): a new model's own pages read whole by Claude or Gemini on Ty's choice, one table per New models card, the Hub session chip, click to equip a seat, the live CI monitor, release workflows never started from LocAI.

**Gate Z.0** (this close, below) and **Gate Z**: the version 6.8.8.12 in five places (`package.json`, `package-lock.json` twice, `APP_VERSION`, `DEVELOPMENT_RELEASE` and its release manifest); the native apps' own versions unchanged; the release entry; this report; BUILD_STATE, AGENTS, the code map, TEST_DISPOSITION and RESUME.

## Gate Z.0.1: Claude Opus 5.6 and Claude Sonnet 5.6

Wired in by hand, from the kickoff's facts. The prices, the fast-mode note and both migration guides were read again on Anthropic's pages on 2026-12-24 and agree.

- **Zero integration gaps for both.** `v6884-integration-gaps.ts` passes unmodified and neither is in the grandfather list. Both can be chosen in Interact, Projects, Roundtable, the Hub, Squad and Compare, and TIA's Apple + Paid Cloud lists them first among Claude's models by itself.
- **On the wire,** for every thinking setting and every effort: adaptive thinking with its summary, and the effort always stated, Medium included. Never `disabled`, `between_tools`, a budget, a temperature or `speed`.
- **One record each.** Since v6.8.8.5 a model's record writes its price table row, controls, price log rows and test registration. So `CLAUDE_PRICING`, `REQUEST_SHAPE_TESTS` and the control rules needed no second copy, and got none. The places the kickoff names that do hold a copy (the cache rates, the chat list, the price log) have one, held equal by the tests.
- **`PRICE_SOURCES` has one row per provider,** and only the first is read, so a row per model would never be seen. Anthropic's row is re-dated 2026-12-24, after its whole price table was compared with LocAI's rates (all match), and names both models.
- **What moved for Ty.** Squad shows the 5.6 models in front; Opus 5.5 and Sonnet 5.5 are under "Legacy & older generations". TIA's three pinned paid models start with the 5.6 ones, unless Ty pinned his own. No default changed: TIA's Claude is still Sonnet 5.5 until Ty picks another.

## Gate Z.0.2: five Hub fixes from `job_my0piuiv_dl2p`

The job's own diagnostics are not in the repository. Causes were traced in the code against the figures in the kickoff.

1. **Searches.** A hit carried 17 whole lines, and LocAI's lines run to 2,000 characters. A result is now `file:line: snippet`, at most 6,000 characters, with how many places matched and how to narrow it. Interact's coding search has the same. The best line of a hit is the one that matches most of the question; it was the first with any one word.
2. **Reservations in a Gemini tool loop.** Two causes, not one. The model's whole 65,536-token reply was held for every step, and the resent conversation was counted at one token a byte. Now a middle step sends its own cap of 16,384 tokens, and what Google already counted is taken as counted, with only the new tool results bounded by their bytes. No cache hit is assumed. A step that runs out before it writes anything is asked again once with the whole allowance. Other providers' loops are as they were, and so is the first call of a turn: it has no count to go on, so its conversation is still counted by its bytes.
3. **One model, one task.** The intake's brief asks for one writing task and at most one short check. The Lead is asked, not forced.
4. **Grok 4.7.** The kickoff's cause was not the cause. The price and the cap were both known. Hard stop refused because xAI's output cap leaves reasoning out: its reference says the cap "does not apply to tokens used for reasoning or function calls". So the refusal was true and its wording was wrong. Calling the cap a maximum would have broken Hard stop. LocAI now holds the real maximum, the model's whole 500,000-token window: **$3.00 a call, $4.40 when the prompt may pass 200,000 tokens**, and gives back what was not used. This is for Hub jobs only: in the Roundtable a Grok seat under Hard stop is still skipped by name, as before. With $4.84 left the job in question would have run. With less than $3.00 left Grok is refused before anything is sent. The kickoff's cause was real on another path, found by the new test: a Grok request that names no cap (a job that is not on code, on Advisory) had no bound at all, because its record says no limit is documented. The Hub now sends xAI's own default, 128,000 tokens, as a real cap, unless the job has approved unknown spend; then nothing is capped, as before.
5. **Recovery.** A refusal over an unknown cost says "Unpriced model / unknown cost" with the reason, and offers "Change the seat's model" instead of raising the limit. Another model on a blocked seat keeps the plan, saves it for free and waits for Go. Go is asked because the approval named the old model (house rule 2). A job that has a plan is never offered "Plan" as its next step.

## Every CI run of the build

| Run | On | Result | Time |
|---|---|---|---|
| [51275104420](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51275104420) | `75d31655` (S1) | Red; 1 of 860 test files | 10 min 54 s |
| [51277293445](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51277293445) | `dce8d2ef` (S1) | Green | 1 min 21 s |
| [51380400566](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51380400566) | `f77241a0` (S2A) | Red; 2 of 943 test files | 16 min 15 s |
| [51385278016](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51385278016) | `e33b4425` (S2A) | Green | 2 min 2 s |
| [51406388672](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51406388672) | `bc113463` (S2B) | Green; 959 test files, 0 failed; the lane's verdict UNCOVERED for two test pages, corrected since | 12 min 0 s |
| [51434619204](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51434619204) | `0358db15` (S3) | Red; 2 test files | 9 min 17 s |
| [51437073961](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51437073961) | `c8a3c249` (S3) | Green; 9 passed, 0 failed | 1 min 37 s |
| [51473854840](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51473854840) | `73781b7d` (Gate Z) | Red; 1 test file, `v6822-roundtable-continuity`; receipt valid (8 passed, 1 failed) | 8 min 25 s |
| [51475577175](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51475577175) | `9500bac6` (Gate Z, the fix) | Green; 290 test files, 0 failed; receipt valid (9 passed, 0 failed) | 5 min 49 s |

## Tests

| Session | New test files | Changed |
|---|---|---|
| 1 | 9 | 26 |
| 2A | 14 | 17 |
| 2B | 14 | 22 |
| 3 | 7 | 22 |
| Sessions 1 to 3 together (a file counted once) | 44 | 59 |
| Gate Z.0 | 6 | 9 |

Counted from git, `tests/` and `*.test.mjs` under `scripts/`, without the helpers in `tests/support/`. No test file was deleted in the whole build. Each is listed with its reason in [TEST_DISPOSITION](../../TEST_DISPOSITION.md).

Gate Z.0, run here on Node 24:
- The 6 new files and every changed one pass. So does `v6884-integration-gaps.ts`, unmodified.
- 178 test files, every one that reads the code this gate changed most closely (reservations, the Hub's next step, the intake, searches, model records, the release) and the always-on ones: all pass on the final code or on the commit just before its last correction, after which the 37 that read that correction ran again.
- Before that, 93 files that read the model lists, prices and pages the two new models touch: 88 passed at once, and the five that named the newest Claude models were corrected and pass.
- `npx tsc -b`, `check:design`, `check-no-artifacts`, `preflight --runs-ci`: pass. Boot check: 63 views, 0 problems. No design-rule exception added in the whole build.
- The push check lists more files than that; the kickoff asked for no sweep that size, so the rest are the CI Mac's.
- What was red on the CI Mac: the Grok change also reached the Roundtable, whose own money test says such a seat is refused because its cap is not proven. Nothing was sent there either, but for another reason. The change is the Hub's only now, and that test is unmodified. The push check would have shown it. So this close pushed CI twice where the kickoff asked for once.
- The tests found two bugs in this gate's code, both fixed: a search hit in a file with Windows line ends lost its words, and a Grok request without a cap was still refused.

## E1: what the milestone grid answers

`src/utils/bench/suites.ts` (lists and the version), `package.json` and `package-lock.json` (the version), and the test pages the lane's planner once tied to no test (`tests/support/new-job-layout/entry.tsx`; its test opens it). The grid has not run for this build.

## Not done

**For v6.8.8.13 or v6.9**
- Hard stop with Grok is safe but heavy: $3.00 held for a call that costs cents. A lighter rule would mean accepting that a call may pass the limit. That is Ty's to decide (RESUME).
- Claude's, GPT's and Kimi's tool loops still hold each step's whole allowance and count a resent conversation by its bytes; so does the first call of a Gemini turn.
- Work the plan carried before and this build did not touch: `MediaModule.swift` first-permission timeouts, and `DesktopBridgeModule.swift` still saying "Abilities › This Mac" (both Swift).
- "Fix with the Hub" from the Work Queue has no Branch menu.
- GPT-6.3 Astra is not wired in: its facts have not been read.

**After v6.9:** the Hub harness overhaul (Ty).

## Not proven on Ty's Mac

- A real message to Opus 5.6 or Sonnet 5.6, and whether the account may use them. Opus 5.6 needs 30-day data retention.
- The five Hub fixes in a real job: how many steps pass 16,384 tokens and are asked twice, and whether the Lead plans one task.
- On both 5.6 models a thinking summary arrives when a stretch of thinking ends, so the Thought neuron lights late.
- Session 3's check, a real Fast or Priority turn, a real Decision check, a workflow started or cancelled from Test Bench, a notice's click, the clip cut in Safari.
- `v6882-ui-notes` fails under this container's Node 24 and passes on the CI Mac (known since v6.8.8.11; cause not looked for).

## The archive (house rule 16)

To be made in the next build's first session from the merged candidate, as v6.8.8.11's was: `archive/build-contracts-to-v6.8.8.12`, with every build folder at the same paths. Until then this folder keeps the kickoffs and every gate report. Earlier folders: `archive/build-contracts-to-v6.8.8.11`.

## Questions for Ty

In [RESUME](../../../RESUME.md).
