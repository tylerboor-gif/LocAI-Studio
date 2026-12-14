Repeat this line first, then begin: "v6.8.8.9 session 2: Qwen's first turn made fast, when she calls a tool measured, every brain visible. I push at the end of every gate and wait for nothing. No Swift, no model download, no private-cloud or paid call from here, nobody on Ty's Mac."

# v6.8.8.9 SESSION 2: the seat made fast, honest and visible

## START

- Continue on `claude/gifted-bardeen-lzshfb` from `b85ddd33` (session 1's PAUSE, check green). Do not branch from `main`.
- Read, in this order: `AGENTS.md`, `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.9/GATE_S1.md`, `docs/build-contract/v6.8.8.9/PLAN.md`.
- Save this message as `docs/build-contract/v6.8.8.9/SESSION_2.md`, unchanged. Replace `PLAN.md` with the attached plan, unchanged.

## WHAT TY'S RUN SHOWED (12-14, on `b85ddd33`)

- `replay-qwen`: short list 17 of 18, Mac history 7 of 8, nothing unparsed or dropped, median 2.3 s, 40 tokens a second. Parser on his Mac: `qwen3_coder`.
- Conversation replay under Qwen: 24 of 30, 0 private-cloud calls. The private cloud's number is 27. The run took 18 minutes (`runMs` 1,088,523).
- Why it was slow, from his two conversation exports:
  - The first turn of each conversation read the whole prompt: `cachedPromptTokens` 0, `promptProcessingMs` 12,590 and 12,911, for 3,106 and 3,229 prompt tokens. That is about 250 tokens a second. Her first sound came 16.9 and 23.7 s after he stopped speaking.
  - A second turn had 2,560 of 3,246 tokens cached and still spent 3,224 ms reading the rest.
- The six misses: `wait` called on "Who am I?" and "Who are you again?" (and on f2, which the script does not check). `remember` called on "Name anything you remember about me." A look-up offered and not made (e1). "I've got that down" said with nothing kept (l1), and m1 after it.
- "Type milk and eggs in notes." Qwen called `on_this_mac` correctly. Her hands refused ("offers no text insertion she can use"). On his next ask she did not try again, and in a new conversation she said "I can't type for you", because the failed exchange was carried into it.

Ty's rulings (12-14): keep going with Qwen, no model download yet. Retire the Qwen model card. Give the seat Qwen's tint. Add a tools-and-commands skill to the check-up.

## HOW THE SESSION RUNS

- One code push at the end of each gate. Do not wait for CI. A Sonnet sub-agent reads the last run while you work. Paperwork-only and merge commits carry `[skip ci]`.
- At 65% of your context, stop at the gate you are on, push, and write "Continue here". Gates are in priority order. What is left opens session 3.
- A question for Ty never stops you. Write it in `RESUME.md` with your default and carry on.
- Made-up data only. No private-cloud or paid call from the container or CI.
- No Swift. If a row seems to need Swift, stop and write why.
- No word or phrase lists to read what he means. No sentence from the replay script or the command samples in any tool wording or prompt line.
- The private cloud's and the paid brain's requests stay byte for byte what they are on `b85ddd33`. A test proves it for each gate that touches a prompt, a tool or history.
- Unchanged: the on-device reader's tools, wording and yes or no. LocAI Voice. The Pocket worker.

## GATE 0: small rows carried from session 1 (push with Gate A)

- **0.1** The trial switch is recorded when a conversation starts, beside `deepBrain` (`src/utils/tai/turn/sessionSettings.ts:20`, `:30`).
- **0.2** Two holes in the replay's judge. f2 ("Actually, just the first thing.") passes when she calls `wait`. h1 passes when she calls the SM7B "a compact recorder". Give f2 a check that she answered in words, and h1 a check on what the thing is. Re-judge the 12-14 run and write the new number in `GATE_S2.md` (expected 22 or 23). The private cloud's stored runs are re-judged the same way and reported beside it.
- **0.3** CI's log on `150f1353` printed "LOCAI EVALUATIONS PREFLIGHT: FAIL (exit 1)" (Swift cannot resolve module `Evaluations` under the CommandLineTools toolchain). It did not fail the run. Say in `GATE_S2.md` whether it also prints on `main`'s last run. If it is new since `main`, find why.

## GATE A: her first turn is warm, and less is read again each turn (push)

Cause, three parts:
1. The first warm read carries no tools. `src/utils/tai/qwenResponder.ts:197` starts `primeTools` at null and `:457` sets it on the first turn, so the read in `prepare()` (`:308`) is of a prompt the turn never sends.
2. The note that changes each turn sits inside the system message. `src/utils/tai/memory/withHandoverNote.ts:130` fits the note to the turn (`noteFit` kept 0 of 8, then 1 of 8), and the fitted note is part of the slow layer (`slowChars` 806, then 920). Both exports record `warmRead.differs` as `system-slow` at offset 3416, `noteInWarm` false, `noteInRequest` true. Whatever follows a changed system message, the whole conversation included, is read again.
3. After a turn that ran a tool, no warm read runs (`warmRead.state` "none" on the next turn; `:457` `afterTool`).

- **A1** The responder knows the seat's tools before the first turn (the local seat's list when the switch is on, null when off) and the first warm read sends them. With the switch off, the first warm read is byte for byte what it is on `main`.
- **A2** For the local seat, text that changes each turn comes after text that does not. The fitted note travels with the turn's own blocks (`qwenResponder.ts:463`, the blocks that already hold the turn's note, rule and memory), and the system message holds only what is stable across a conversation. Say in `GATE_S2.md` exactly what moved. `warmDifference` (`:89`) also compares tool calls.
- **A3** After a tool turn, the next prefix is read as after any reply, rendered as the next turn will send it, with the call and its result in it.
- **A4 A measure, no setting change.** `replay-qwen` gains a part that asks eight made-up turns of one conversation under prefix-cache checkpoint intervals of 512 (today, `scripts/locai-qwen-worker.py` `APC_CHECKPOINT_INTERVAL_DEFAULT`), 256 and 128. Per interval: median uncached prompt tokens, median prompt-reading ms, MLX peak memory, and whether the snapshots stayed under the 1 GB ceiling. The worker is restarted per interval by the step.
- **A5** The turn's record already holds `cachedPromptTokens` and `promptProcessingMs`. The replay's read-back (`replay` step) reports their medians for first turns and for later turns apart.
- **Tests:** with the switch on, the first prime's messages and tools equal the first turn's up to the turn's own text. A second turn's request starts with the whole of the first turn's request up to its reply. With the switch off, every request equals `main`'s.

## GATE B: when she calls a tool, measured three ways (push)

Cause: her calls parse and run; her judgment of when to call is the gap. `wait` (`src/utils/tai/turn/tools.ts:36`) drew three short follow-up questions. `remember` (`:33`) drew a question that contains the word. Her persona was written when she had no tools: the manifest says `tools: false` (`src/utils/tai/brains/manifests.ts:7`, `:10`), and `src/utils/tai/persona.ts` (`truthfulness`, `compactBoundaries`) says only LocAI acts and offers a capability "or ask for it".

- **B1** A seat may carry its own wording of the tools' descriptions, the tools' rule (`tools.ts:176`) and one persona line, in the tables of `src/utils/tai/router/intents.ts` next to its list. The private cloud's and the paid brain's wording do not change.
- **B2** Three wordings for the local seat:
  - **W0:** today's.
  - **W1:** `wait` and `remember` say what they are for and what they are not for: a question is answered in words, and asking what she remembers is a question. A look-up he asks for is made, not offered.
  - **W2:** W1, and for a seat with tools the persona line says she acts by calling her tools, that LocAI runs them and reports back, and that a tool that could not do something says so for that moment only.
- **B3** `replay-qwen` gains a list `turns-30`: all 30 replay sentences with their history, one ask each, under each wording. Per wording: right of 30 by act, the miss mask, `wait` and `remember` calls where none was wanted, look-ups offered and not made. No private-cloud call. The step prints one line naming the best wording by the rule in B4. `--only-list turns-30` runs it alone.
- **B4 The rule, fixed now:** most right of 30; then fewest unwanted calls; a tie keeps W0.
- **B5** The Conversation replay under Qwen offers one pill per wording ("Deep brain first, short list · W1"), for that run only, through `setArrangementForRun`.
- **Tests:** each wording's request body. The private cloud's and paid brain's bodies unchanged. The pills mounted.

## GATE C: she never says she did what she did not, and a failure is not a standing fact (push)

- **C1** l1: "I've got that down: your brother's name is Oswin" with no `remember` call and nothing kept. `src/utils/tai/capabilities/actionTruth.ts:52-59` holds a claim until something was done on the turn. Find why this claim passed on the local seat, and fix it at the cause for every seat.
- **C2** a4: `remember` ran and her reply was empty. A turn is never left without a spoken line: when a tool ran and she said nothing, LocAI's own line for that tool is the reply, as it is for the private cloud.
- **C3** o2: her words before a call and her answer after it said the same sentence twice. One reply holds a sentence once.
- **C4** A new conversation carries the last exchange and its summary (`src/utils/tai/memory/thread.ts:117`). An exchange whose action was not done (`route.macCommand.outcome` "not-done", or a tool that failed) is not carried and not summarised, as an echo turn is not.
- **C5** In the same conversation, when he asks again for something that failed, she tries again. Measure it in `turns-30`'s companion list `mac-history`: add two made-up cases where the history holds a failed command and he asks again.
- **Tests:** at the engine's seam with the stand-in worker, one per row.

## GATE F: every brain's use in one place (push)

Cause: paid use lives in the browser's storage (`src/utils/tai/brains/paidSpend.ts:7`, `:17`) and only two screens read it. The private cloud's use lives in the launcher (`scripts/locai-pcc-account.mjs`). Ty, 12-14: "I'd like to use them more, but not without that visibility."

- **F1** The launcher keeps paid use beside the private cloud's, on `locai-pcc-account.mjs`'s pattern (`scripts/locai-paid-account.mjs`, a file under `.locai/tai/`). The browser's rows are moved once and then read from the launcher. Numbers only: when, model, dollars, what it was for.
- **F2** The local seat's use is kept the same way: turns, tokens, $0.
- **F3** One table, used wherever the private cloud's use shows today (`src/components/PrivateCloudUse.tsx`, `src/components/insights/InsightsHealth.tsx`, the chip, Activity, Today, Check-up): a row per brain with turns today, dollars today and this month, and what is left where there is a limit. No new screen and no new layout: the existing component gains rows.
- **F4** A paid turn's receipt in the conversation export carries the same fields a private-cloud turn's does.
- **Tests:** the store, the one-time move, each screen mounted with all four brains.

## GATE E: the Qwen card retired, the seat named and tinted (push)

- **E1** First, list every file that names the mode `qwen-local` or `qwen-text` or the card `qwen` (32 in `src`, three in `scripts`: `locai-tai-services.mjs`, `tai-store/telemetry.mjs`, `tai-store/noticer.mjs`) and say what each needs. The list goes in `GATE_S2.md`.
- **E2** The Qwen card (`src/utils/tai/modelConfig.ts:94`) leaves the side rail. A saved choice of it becomes the Apple + deep brain card with Deep brain set to Qwen. Its settings sections stay reachable on that card. Stored conversations and telemetry that name the old mode still read. Code and tests that only served the card go together (rule 19).
- **E3** The Deep brain selector's third choice reads from the profile: "On this Mac: Qwen 3.5 4B" (`src/utils/tai/brains/deepSeat.ts:83`, `scripts/local-models.json`). His stored value does not change.
- **E4** The tint follows the brain in the seat. `src/utils/tai/brainAccent.ts:16-24` switches only for the paid card's provider today. With Deep brain set to the model on this Mac, the card, the side rail and the chip take the `qwen` accent, as they take Claude's or Gemini's.
- **Not in this gate:** putting the paid brain into the same selector. That waits for session 5's settings mock-up.

## GATE G: a check-up that costs nothing, and one that checks tools (push)

Cause: both check-up buttons ask the private cloud about 41 questions (`scripts/tai-native/evals.mjs:36` `DEFAULT_SUBJECTS`, `:181` `planRun`; `src/components/insights/InsightsSkills.tsx:82-83`). No skill tests choosing a tool or a Mac command.

- **G1** A third button, "On this Mac only": Apple on this Mac, its routing, and Qwen when "Also check Qwen" is on. Its line says 0 private-cloud calls before he presses it.
- **G2** A skill "Uses her tools": the short list's 18 cases and the Mac history's cases from `scripts/probe/probes/replay-readers-lib.mjs`, judged by the same judge. Subjects: Qwen (free, in every size) and the private cloud (in Full only, its calls counted in the plan line).
- **Tests:** the plan for each button and its call count. The skill's rows mounted.

## PAUSE: one stop for Ty

Write `RESUME.md` in plain words with exact clicks. Every step states minutes, private-cloud calls and dollars. Say at the top that no Swift changed and that no check-up is needed. About 20 minutes, 0 private-cloud calls, $0:

1. Pull and restart (2 min).
2. `npm run probe -- --stage replay-1 --only replay-qwen --sha $(git rev-parse HEAD)` (say the real minutes; aim under 8). It prints the best wording.
3. Deep brain on Qwen, switch on. Conversation replay with the pill of the wording the probe named. Export. (State the minutes you expect; the 12-14 run took 18.)
4. Then: `npm run probe -- --stage replay-1 --only replay --sha $(git rev-parse HEAD)` (seconds).
5. A look at the use table with all brains, the "On this Mac only" button's line, and the tint. One screenshot of each.

Before the PAUSE: a sub-agent runs the whole manifest in the background from Gate C on. Its result is in `GATE_S2.md`.

## GATE L: after the pause, by the numbers

- The wording B4 names becomes the local seat's live wording.
- If the replay under it is 27 of 30 or better, with no action he did not ask for and no false "I kept it", the switch loses "(trial)" and Qwen's tools are on whenever Qwen is the Deep brain. If not, nothing else changes and `GATE_S2.md` says what missed.
- The checkpoint interval changes only if A4 shows a smaller one cuts prompt reading and stays under the ceiling.

## THE SESSION'S BAR

A first turn with cached prompt tokens above zero and prompt reading under 3 s (12.6 s on 12-14). Later turns under 1.5 s. The replay under the best wording, with its time. No reply that claims an action that did not run. Only a safety fault stops the close.

## NOT IN THIS SESSION

- Any model download. Training. The night's teacher. The word matches around the seat (`qwenConductor.ts`).
- Her hands' refusal in Notes, and recording why hands refuse (Swift; session 4).
- The paid brain in the Deep brain selector, the settings layout (session 5). Documents (session 3).
- The on-device reader. The private cloud's or the paid brain's wording. LocAI Voice. The version, the grid, the merge.
