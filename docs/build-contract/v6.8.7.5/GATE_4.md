# v6.8.7.5 Gate 4 - report ("Say it")

**Verdict: Gate 4 is built and verified on Linux: one sticky row, a one-box brief, at most two questions from the Lead, a job size from facts, a crew that picks itself, one capability sheet for the Lead, and a plan check that blocks Go. NOT RELEASED · NOT QUALIFIED · Linux-verified only; the screen was exercised by mounted tests in a DOM without layout, not looked at in a real window. Nothing here is owner-Mac acceptance.** Gate 4 was not pushed on its own: Gates 4 and 5 go up together. Next is Checkpoint 2 (see GATE_5).

## What changed, by item

**4.0 One sticky row.** Nothing sits above a selected job's sticky row. Left to right: tabs (Job, Board, Crew, Ledger) · ONE state pill · "Needs you" pills (this job's first and pulsing, other jobs' after) · the primary action · More.
- The old separate pills ("1 blocked · review locked", "Needs your attention", "Needs your review", "Review required", "Plan edited", "Plan corrections", "State check") are now sections of the one pill. The pill is named after the most pressing one and counts the rest ("· 2 more").
- The batch cards and the two local notices (repair staging, local preflight) moved below the row.
- "Accept despite warning" left the artifact header.
- Decide opens its choices in place on the sticky row: Repair again (with its estimate) · Accept anyway · Open artifact. The thread's decision card keeps the same three. Both call `hubCommands`.
- A result that can only be accepted despite a warning also opens "Accept anyway" in place, with the reasons.

**4.1 The brief** (new `src/utils/hubBrief.ts`). ＋ New job opens one box, "What do you want?", with optional acceptance lines (one per line). It is stored on the job as { ask, acceptance[], questions[] } plus which criterion covers each line. `hubCommands.start(brief)` creates the job and begins planning. The old composer is now "Set it up by hand". A job started from the box stays in its conversation; it never reopens the hand set-up.

**4.2 At most two questions.** The Lead's first reply may be {"questions":[...]} instead of a plan (at most two; a third is dropped). They appear in the thread with an Answer box. Answers go through `hubCommands.answer`. When the last one is answered, planning continues with the answers in the goal. The Lead gets one round.
- Limit: on routes where the provider enforces a plan-shaped reply (native JSON schema: some Gemini and xAI Leads), the Lead cannot ask and plans directly.

**4.3 Size** (new `src/utils/hubSize.ts`), from facts only: task count (repairs not counted), the estimate, whether it writes to a repository (a code job or repository output), and whether it needs qualification (build-from-plan or a bench repair).
- Small (3 tasks or fewer and $1 or less): plan, cost, crew line, plan check and one Go, as one reply in the thread. No stage strip.
- Medium: the same, with the plan expandable and "Open the Board".
- Large: the existing stages, unchanged.
- This replaces 3b's stopgap rule. The cost shown is the existing single estimate figure, not a new range.

**4.4 The crew picks itself.** A Lead, a builder that may write, and (when connected) a read-only checker on a different provider from the builder, taken from the role presets in Squad order. A later candidate is preferred only when Ty's own receipts show it is cheaper for that seat.
- One line in the reply: "Claude leads, GPT builds, Gemini checks · change".
- "change" opens the Team editor as a sheet, in place under the sticky row (Esc or ✕ closes).
- The trailing Team tab is gone. More › Team also opens it.

**4.5 The capability sheet** (new `src/utils/hubCapabilitySheet.ts`). It is generated from the registries (capability registry, host policy, acceptance driver limits, plan task ceiling, each seat's write permission and tools) and given to the Lead and to the check-writing turn. It states:
- acceptanceCriteria is a top-level list beside tasks.
- Local link and script src tags are inlined, so a check may not select them by href or src.
- A claim about source text is a file check (mechanism "reviewer"), not a page-clicking script.
- The exact `locai.runtime.json` shape, including "capabilities".
- The one page API: `window.locai.state.read` / `write`, `window.locai.invokeModel`, `invokeTool`, `readFile`.
- A plan may declare top-level "hostAbilities" (saveState, models, webSearch, readFiles). The producer is handed the exact manifest text built from it.

**Instruction audit (5H, Hub prompts only).**
- Read: the planning turn's system and user prompts and its bounded-repair expectation (`planJob`); the check-writing (source-blind verifier) prompt; `STRICT_JSON_INSTRUCTION`; `protocolRepairPrompt`; the producer briefing and the verifier briefing in `runJob`; the criterion-reviewer prompt in `runTaskChecks`; the "Ask now" side-turn prompt in `hubCommands`; the `ask_owner` and steer / queued-note wording in `hubThread`.
- Not read: the closing Lead review prompt, the code-job repair brief, the audio and tablature briefs.
- Removed:
  1. The planning prompt's hand-written list of "verify" shapes and its Runtime II sentence (now the sheet).
  2. The acceptance-criteria instruction that appeared twice (once in the plan prompt, once in the repair expectation). Now the sheet, once.
  3. The check-writing prompt's hand-written PROPERTY TYPES / PREVIEW ASSEMBLY / step list (now the sheet).
  4. `RUNTIME_II_AUTHORING_CONTRACT` in `runtimeContract.ts`. Its example manifest had no "capabilities" list while a later line required one, a contradiction. Replaced by the sheet's host section.
  5. The benchmark-only "REQUIRED locai.runtime.json" line (every producer now gets exact text).
  6. `STRICT_JSON_INSTRUCTION` had two unrelated notes spliced into the middle of its one sentence. It is reordered so the reply rule reads whole.
- Kept on purpose: "1-12 tasks, proportional..." stays in the plan prompt (the sheet does not repeat it).

**4.6 The plan check** (new `src/utils/hubPlanCheck.ts`). It is a script, not a model. It shows plain lines in the plan reply:
- every brief line is covered;
- every criterion has a way to be checked;
- dependencies resolve;
- every seat can do what it is assigned;
- no two tasks that can run at once write the same file;
- a model the result calls that the crew does not include is listed (never a failure).

A failed line blocks Go (also as an approval blocker) and offers "Ask the Lead to fix it". That sends the failed lines through revise, which is a paid Lead turn.

## Where the code lives

- Hooks only in `hub.ts` and `HubWorkspace.tsx`: job fields brief / hostAbilities / liveProof; `planJob` prompt assembly, question handling and stored coverage; one approval-blocker line; the sticky-row markup; ＋ New job.
- New UI in `src/components/HubSayIt.tsx` (BriefBox, PlanReply, TeamSheet) and `HubShell.tsx` (JobStatePill, StateSection, DecideInPlace, GoInPlace, Needs-you order). Styles in `src/styles/85-hub-say-it.css`.

## New tests (registered in `V6875_REGRESSIONS`, `src/utils/bench/suites.ts`)

- `tests/hub-execution/v6875-say-it.ts`: one sentence, plan passes the check, runs on one Go; two questions round-trip; a plan missing a brief line is blocked with the line named and fixed through revise; size from facts; the sheet reaches both turns and the old hints are gone; plan-check lines; the brief and the crew pick.
- `tests/mounted-ui/v6875-say-it.tsx`: the sticky row's order and nothing above it; one state pill; Decide in place; ＋ New job opens the box and Start plans; the Lead's questions answered on screen; small has no strip, medium has the Board link, a code job has the full stages; a missing line blocks Go.

## Tests that moved with the UI (each keeps what it asserts; no assertion was weakened)

- `tests/hub-execution/v6875-hub-shell.ts` and `tests/mounted-ui/v6875-hub-shell.tsx`: the More lists now include Team; the Needs-you order now puts the selected job first.
- `tests/hub-execution/v6875-hub-next-step.ts` and `tests/mounted-ui/v6875-hub-next-step.tsx`: strip rule (a three-task non-code job no longer shows the strip); the fixture is a code job.
- `tests/mounted-ui/v6875-hub-thread.tsx`, `tests/mounted-ui/mission-control-polish.tsx`, `tests/live-session/local-model-retirement.tsx`, `tests/planner-routing/decisioning-provenance.tsx`, `tests/mounted-ui/hub-product-truth.tsx`, `tests/mounted-ui/mission-control-composition.tsx`: the Team tab is gone, so they open More › Team through a new shared helper `openTeam` in `tests/support/fixtures.ts`; strip fixtures became code jobs.
- `tests/mounted-ui/hub-toolbar-consolidation.tsx`: the blocked label is read from the one state pill; "blocked" and "attention" are still found by their ids as sections.
- `tests/mounted-ui/v6821-guided-draft.tsx` and `tests/mounted-ui/app-root.tsx`: ＋ New job then "Set it up by hand" reaches the same draft.
- `tests/artifact-runtime/runtime-ii-reissue.ts`: the brief's wording for the exact manifest line.

## Test results (Linux)

Run on the code tip `5f0b5ae2`.
- **Files run one by one (`node scripts/run-suites.mjs`)**: 207 files across `tests/artifact-runtime` (11), `artifact-contracts` (13), `benchmark-canaries` (6), `hub-execution` (21), `planner-routing` (8), `mounted-ui` (130), `ui-honesty` (7) and `bench-integrity` (11). All 207 passed on the first run. None needed a re-run, so none was flaky under load.
- `npx tsc -b --pretty false`: clean.
- `node scripts/check-design-rules.mjs`: PASS.
- `node --test scripts/probe/*.test.mjs`: 343 pass, 0 fail.
- **Quick lane (`npm run test:quick`): ESCALATED, not a pass.** Header: "Quick lane vs origin/main: 97 changed file(s) · 25 always-on · 215 change-impact · ~248 s".
  - E1: `src/utils/bench/suites.ts` is a broad change (the registration list).
  - E2: five files have no direct test and ran their transitive tests (`hub-rows.mjs`: 2; `HubJobPanel.tsx`, `HubJobSettings.tsx`, `HubSayIt.tsx`, `HubShell.tsx`: 46 each).
  - E3: `src/utils/hub.ts` is a protected module; 265 protected tests that reach it were selected.
  - E4: "selection 719 s > 240 s budget; ran 215 protected tests, deferred 83".
  - Every test that ran passed. The only FAIL lines are three "NOT RUN: Swift toolchain missing" assertions (two in `tests/live-session/tai-senses.ts`, one in `v686-mic`'s section); `tests/live-session/v686-mic.ts` is also reported "NOT RUN (needs macOS)". These are the known Linux gaps.
  - The lane ends: "══ Quick lane ══ / ESCALATED: the tests that ran passed, but this change needs a milestone run (E1, E4). Not a pass."
- **Sandbox CI** (self-hosted Mac, NOT release): the run on tip `5f0b5ae2` showed "success" in `gh run list` (read only, nothing dispatched). The run on the tip before it (`89725153`) showed "failure"; its log was not read. This is not owner acceptance.

## Not verified

- Anything on the Mac.
- The look of the screen in a real window (the sticky row, the pill, the sheets, light and dark).
- A real Lead's replies: whether a real Lead asks good questions, writes plans that pass the check, or honours the capability sheet. No live provider turn was run.
- Whether the crew pick reads well against Ty's real accounts.

## Known gaps

- With no jobs at all, the hand set-up still shows first (＋ New job opens the box).
- The Lead cannot ask questions on schema-enforced routes (some Gemini and xAI Leads); it plans directly.
- Gate 4 was not pushed on its own.

## Untouched

Workflows, the milestone grid, the quick lane's selection, `docs/TEST_DISPOSITION.md`.
