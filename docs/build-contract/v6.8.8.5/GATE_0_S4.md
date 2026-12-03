# Gate 0 (session 4): a task that cannot finish has a way forward

Code push: commit `63298714`, on `claude/trusting-bardeen-2ywdhk` (in-progress commits before it, all [skip ci]: `5075f4f7`, `2edeb9b8`, `e85fdee6`, `16c358c1`). CI: run 47208138835 on `63298714` red (4 spend tests, below); fixed in `d4f1356b` + `3653b75b`; focus run 47212021699 green; full run 47212924038 on `a25272cf` green (see the end). Nothing here was tried on Ty's Mac. Kickoff: [SESSION_4](SESSION_4.md). Previous gate report: [GATE_0_S3](GATE_0_S3.md).

## The planner's homework was not done

Usage ran out. Readings this session were done by Sonnet subagents: the export (by script), the Gate 0 code map, the Gate M map (done, before Gate M), and Gate C's code and discovery (done, for Gate D). Outside facts: none needed for Gate 0.

## What was asked

1. What counts as unfinished: a seat's `REMAINING:` is about its own task only.
2. A turn cap is never a dead end: real choices in the one sticky row, and say what failover covers today.
3. The carry stays small: the latest report and a short digest of earlier ones; before and after size on the export.
4. The per-turn spend check uses what turns cost; a refusal is not an attempt; one limit to raise, one press.
5. "Show me" goes somewhere for every kind of need.
6. The stored result of a continued task is its latest report.
7. Say whether `job_mx7mlc44_6mv6` can go on.

## What the export showed (job_mx7mlc44_6mv6, 12-03 20:14 UTC, read by script)

- Numbering: the 14:14 run was turn 1; the resume at 19:57 started turn 2. Post-resume turns are 2 to 8 (the kickoff says 3 to 8). The turn cap went 4, 6, 8, each raised by Ty.
- Tool calls per turn: 14, 14, 14, 14, 14, 8, 1, 1. The last edit was at 20:01:29, in turn 5. Turns 6, 7 and 8 changed no file: turn 6 was 8 reads and searches in the lifecycle registry and hub roster (task 2's area); turn 7 one search; turn 8 one search (a type-risk check).
- Reports: only turns 1 and 2 (whole) and turn 3 (cut) survive, inside the task's prompt, which the export cuts at 24,000 characters. Turns 4 to 8 are not in the export. The stored `result` is turn 1's report (4,988 characters).
- Turn 1's REMAINING had 6 items; item 6 named the lifecycle registry, hub roster and request-shape test as "other tasks'". Turn 2's REMAINING had 5 items; item 5 was the same other-task work, and its "Risks" section said type-checking may fail (a check it cannot run). Turn 3 said nothing had been run.
- The seat's system prompt carried the job's whole "It is done when" list (six-surface selection, the request-shape test, the completeness test), all of it task 2's.
- First request per turn, input including cache: 8,418, 10,513, 12,696, 15,195, 17,819, 20,270, 22,779, 24,845 tokens. Cache read stayed 4,522 (system); cache write grew 8,170 to 20,319, so the notes were written to the cache again each turn.
- Turn costs: $0.4704, $0.4330, $0.3584, $0.3172, $0.5213, $0.3014, $0.1640, $0.1821. Task 1 total $2.7479 over 67 requests (the estimate was $0.858). Turns 2 to 8 cost $2.28.
- Spend refusals: 20:03:15 "Estimated $2.1730; $1.7945 remains under hub:job"; Ty raised the job limit to $5.38 (the "Review spend ceiling" suggestion), refused at once by the seat's wallet ("$1.9452 remains"); raised to $7, refused by the seat again; the seat wallet ($5) was then raised to $10; turn 8 ran at 20:05:34.
- Attempts = 9: seven `task.started` plus the spend refusals, each of which started a run that counted one attempt.
- Failover: policy "ask" everywhere, `autoFailover` false, no failover events.

## The verdict on the planner's reading

Supported, not proven. Proven: every surviving REMAINING carried another task's item from turn 1 on; any REMAINING line kept the task open; after turn 5 the seat made no edit, searched only task 2's areas and a type risk, and still ended REMAINING (log lines). Not proven: turns 4 to 8's own text is missing, so no later report was read. A second cause was found: the job's "It is done when" list in the seat's goal, which made the whole crew's finish line look like the seat's own.

## What each item changed, and why

**0.1 What counts as unfinished.** Before, REMAINING meant "not done" for any item. Now `SCOPE_RULE` (`hubJobLimits.ts`) tells the seat, in the turn budget, the 2-calls-left note, the refusal and the carry: REMAINING is this task's own work only; other tasks' or the Lead's work and checks it cannot run go under "FOR LATER:". `remainingItems` splits a report's items into mine and later; for reports written the old way, an item that names another task, the Lead, or a check it cannot run counts as later. Only mine keeps the task open. Later items are stored as `task.laterNotes` and carried first to later tasks (`hubCarry`) and to the Lead's re-split. The seat's goal now says "The goal is the whole crew's; other tasks own parts of it." Backstop: a writing task that edited, then changed no file for two turns in a row, stops for Ty (`IDLE_TURNS_STOP` = 2) with "Accept what is written" first. On the real tool log that stop falls after turn 7 and saves turn 8 ($0.18).

**0.2 A turn cap is never a dead end.** The stop offers, on the one sticky row: Accept what is written, Hand the rest to <seat>, Send the rest to the Lead, Give it N more turns (while a higher limit exists), Stop the job. The first is the default (rules in `turnStop`, `hubStops.ts`). A task stopped at 8 turns used to offer only Stop.

**0.3 The carry is small.** The latest report goes whole; earlier ones go short (first line up to 280 characters plus how many of its own items were left). See the table below.

**0.4 Spend from what turns cost.** The refusal was the Hub's own pre-send check (`runHubWorkerTurnInner`), which bounded input at four tokens a character at the highest input rate. The broker had replaced that bound with UTF-8 bytes in v6.8.2.1. The Hub now uses bytes too: a quarter of the old bound, still a hard bound (a token is at least one byte); the output reservation still shrinks to what fits. `costPerTurn` (spent divided by turns) drives the "Review spend ceiling" suggestion and the hand-over and more-turns hints. The per-request check stays a provable bound (house rule: money). A refusal before anything was sent takes its run's attempt back. One limit: every way of raising the job limit (Settings field, "Review spend ceiling", the stop, the sheet) raises every seat wallet below it (never lowers) and re-queues a held task when there is more room than at the refusal.

**0.5 Show me.** `openNeed` routed only by view; for a stop it set the Board, which was already open, and left the popover up. Now per kind: question to the conversation with the answer box focused; decision or no-change to the decision card; stop to the task's card; grant to the Renew button; blocked to the job at Blocked; plan to the plan; result to the task waiting for review. The popover closes first.

**0.6 Stored result.** A continuing turn stores the latest usable report as `result`.

**0.7** See "Can job_mx7mlc44_6mv6 go on" below.

## What failover covers today, and how it was extended

Before: `tryAutoFailover` acted only on an interrupted attempt (provider failure, credential, transport, context ceiling, and a spend refusal under Cost-aware, which interrupts the lease), and never under "Ask me". A turn cap or a wallet stop under "Ask me" was not an interruption, so nothing handed the task on.

Now one mechanism, `handTaskOver` (`evaluateHubReplacements` + `resumeTaskWith`): it is the stop's "Hand the rest to ..." choice, and under Cost-aware `tryAutoFailover` hands a turn-stopped task on by itself. Notes are kept, turns reset, and never back to a seat the task came from. A wallet stop under "Ask me" stays a raise (one press now raises the seats too); under Cost-aware it already failed over (existing path). Hand-over needs another seat that can write; Neon's crew had one writer, so its stop shows Accept / Lead / Stop.

## Carry, before and after (continuation text, characters)

Measured on the export's reports (turns 1 to 3 real; turn 2's report stands in for the missing 4 to 7).

| Turn | Before | After |
|---|---|---|
| 2 | 5,317 | 5,745 (the scope rule's about 600 characters) |
| 3 | 10,436 | 6,199 |
| 4 | 14,685 | 6,713 |
| 5 | 19,891 | 9,219 |
| 6 | 24,908 | 10,501 |
| 7 | 29,660 | 11,518 |
| 8 | 33,810 | 11,933 |

First-request tokens on the real turns: 10.5k (turn 2) to 24.8k (turn 8). The model of the carry says turn 8's would be about 6k tokens smaller (21,877 characters at about 3.5 characters a token). Not measured on a real turn.

## Tests

- `tests/hub-execution/v6885-s4-gate0.ts`: 11 proofs, a to g, each fails on `80b9486c` (the commit before Gate 0's src).
  - `remainingItems` and `judgeTurn` on the real reports; `carryText`; idle counting; `stopOf` choices; `needsYou` task id.
  - e1: a rehearsal seat written from the export's tool log stops after turn 7 with "No progress"; Accept settles it with no seat request; a reload does not reopen it.
  - e2: a seat following the scope rule is done at turn 6, and `laterNotes` reach a later task.
  - e3a: the 88,015-character continuing turn is not refused (old code: refused "Output allowance blocked ... remaining $1.7910").
  - e3b: one press on the job limit raises the seat wallets and re-queues the task; a refusal that sent nothing takes no attempt.
  - f1: `handTaskOver` and Ask me. f2: Cost-aware failover hands a turn-stopped task on by itself.
- Fixture `tests/hub-execution/fixtures/v6885-s4-neon-turn-reports.json`.
- `tests/mounted-ui/v6885-s4-gate0-show-me.tsx`: Show me on a turn-stopped job opens the task's card; on the old code nothing opens.
- The test writer found a src bug: in f2, the older resume loop of `tryAutoFailover` took a turn-stopped task first, keeping its spent turns. Fixed in `16c358c1`.
- Rule-19 rewrites (listed in `docs/TEST_DISPOSITION.md`): gate-l-limits, s3-gate0-turns, gate-l-rehearsal, recovery-review/cost-aware-failover. The last is a protected money test: its near-boundary owner-pause fixture now leaves $0.001 of room instead of $0.05, because the byte bound lets a $0.05-room request through. What it protects is unchanged.
- Ran in the container, each by path: s4-gate0 11/11, show-me 1/1, gate-l-limits 12/12, s3-gate0-turns 11/11, gate-l-rehearsal all, s3-resume-fingerprint 4/4, recovery-bounds 2/2, execution-recovery 12/12, cost-aware-failover 7/7. `npx tsc -b` exit 0. Preflight no failures.
- `tests/provider-wire/hub-spend-authority.tsx` fails 2 proofs in this container on both `80b9486c` and the tip, and passed in CI run 47184671511. Container-only, cause not found; carried.

## Residual risks

- Turns 4 to 8's reports are unknown; the rule was rehearsed with turns 1 to 3's real text and the real tool log.
- The classifier for old-style REMAINING is a word list (NOT_MINE): a seat that writes another task's work in other words keeps its task open until the idle stop or the cap.
- `providerExecution.ts` (hosted execution seats) still bounds input at 4 x characters; not on this path; left.
- Hand-over needs another seat that can write.
- Nothing ran on a real model or on Ty's Mac. The carry saving is modelled, not measured.

## Can job_mx7mlc44_6mv6 go on

Yes, with nothing built for it. On load, task 1 shows the turn stop. The grant ended, so the first press is "Renew the publishing grant" (macOS dialog). The job then continues; task 1 meets its 8 turns again at once (no request, $0) and the stop shows its choices. "Accept what is written" (the default when no other writing seat exists; task 1 wrote 9 files) settles it with no model turn. Task 2 (wrote `geminiProfiles.ts` and `modelIntegration.ts`; its own REMAINING is the request-shape test, the `suites.ts` registration and the zero-gap assertion) continues from its notes. Then push, CI, checker, draft. Spent $3.39 of $7; about $1 to $2 more (estimate). Recommended: the fresh job instead (clean history, the new rules from turn 1); the old one is a fallback.

## Questions for Ty

- Q13. The Antigravity lane is not defined (PLAN.md has one bullet; the code has a `gemini-antigravity` execution environment never checked against a live account). Default: a readiness check against Ty's live account plus one Hub seat that can use it, no new spend path.
- Q14. The outside audit is not in the repo; send it or say where. Default: check the discovery and registry claims found in the code and list them in Gate D's report.
- Q15. Gate 0's idle stop is two turns with no change after a change (`IDLE_TURNS_STOP` = 2). Default: keep.

## CI result

Run 47208138835 on `63298714`: RED. Quick lane 354 of 358; every other check passed (typecheck, build, Swift tests 16/16, preflight 645, model integration 5/5). The four: `tests/surface-parity/moonshot-surface-integration.tsx` ("This request is estimated at $0.5072, but only $0.5000 remains under the $0.50 turn ceiling"), `tests/hub-execution/output-coverage.tsx`, `tests/provider-wire/hub-spend-authority.tsx` (the wire's bound must fit the wallet), `tests/provider-wire/economics-optimization-off.ts` ("the job really dispatched").

Cause: Gate 0.4's bound was the bytes the Hub assembles. The provider's wire body is larger (its own structure, and JSON escaping), and the broker bounds THAT body; so the output allowance the Hub derived passed what the broker then refused, and the job did not send. No money moved: the broker refused before sending. Readable in the code before the push; the container did not show it because `hub-spend-authority.tsx` already failed here for another reason and the other three were not run.

Fix `d4f1356b`: the Hub's bound is twice the assembled bytes plus 8,192 (escaping at most doubles a quote, backslash or newline byte). Job_mx7mlc44_6mv6's turn 8 still fits its $1.79 (the Gate 0 test e3a: the 88,015-character turn is not refused). Tests `3653b75b`: e3b's second raise is $8 (at $7 the larger bound did not fit turn 2); the protected `cost-aware-failover.ts` fixture is back to its original `.95` (unchanged, passes). In the container all seven pass, `hub-spend-authority.tsx` 4/4 (both its proofs now pass here too). Focus run 47212021699 on `e1eb665c` (the seven files): green.

Gate M had been committed (`ad956e3d`, [skip ci]) after the fix; it is set aside by a revert (`e1eb665c`) so the full run holds Gate 0 only, and returns with its own tests and push.

Full run 47212924038 on `a25272cf` (Gate 0 and its fix only): GREEN. sandbox-ci VALID, 10 probes pass, quick lane 358 of 358, Swift tests 16 of 16, model integration 4 files. Nothing verified on Ty's Mac.
