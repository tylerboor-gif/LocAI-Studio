# Gate B: several models in one job (session 2)

**Gate B: built, CI green: run 47018737811 on `f9e61e91`.** Nothing here is verified on Ty's Mac. Kickoff: [SESSION_2](SESSION_2.md). Previous gate: [GATE_R](GATE_R.md). Base: Gate R's commit `0bb1e0b6`.

## Ty's steps (Checkpoint 2)

Detail and costs: [GATE_B](GATE_B.md), [GATE_R](GATE_R.md); kickoff: [SESSION_2](SESSION_2.md). If a step fails, stop and send the export (step 5). No private-cloud calls. Never type a SHA. Total expected paid spend: about $15 plus a few cents.

0. Start the CI VM (runner `locai-sandbox`). Pull `claude/trusting-bardeen-2ywdhk` in GitHub Desktop, then ($0):

```bash
npm install
```

```bash
npm run dev
```

1. Gemini 4 Neon, a fresh job. Do not open, close or reuse `job_mx6nj1lw_072l`: its publishing grant ended and its branch exists, so it cannot finish (GATE_R). Hub > Squad > New models > gemini-4-neon. Mark ready now needs every field LocAI sends with a request to be known (new in this build), so the card may be back at "not ready": its sentence names the fields still needed. For each, choose it in "Add what you found" and enter the value from vercel.com/ai-gateway/models/google/gemini-4-neon (expect thinking, thinking levels, default thinking level, temperature, function calling, structured output, built-in tools and longest reply, unless you entered them before). If the page does not give one, stop and send the export: "unknown" keeps the model from Mark ready. Then Mark ready > "Integrate with the Hub" > Start > Go. On the sheet set the spend limit to $10; "Approve and Go"; approve the draft dialog. Expected cost about $5.20. Why $10 and not the kickoff's $5: the one-model rehearsal at real size spends $5.20 (job total $5.23), and at $5 the session 1B rehearsal stopped at task 4, before the draft.
2. Send the planner the pull request link before merging. $0.
3. After the planner says so: merge that pull request into `claude/trusting-bardeen-2ywdhk`, pull in GitHub Desktop, `npm install`, restart (`npm run dev`), and send one message to Neon in Interact (a few cents). Then run ($0):

```bash
npm run probe -- --stage hub-build --sha $(git rev-parse HEAD)
```

4. Two models. Before picking: Carbon and Hydrogen each still need "Structured output" (LocAI sends it; their contract does not say). On each card choose "Structured output" in "Add what you found" and enter yes or no from ai.google.dev/gemini-api/docs/models, then Mark ready. If the page does not say, stop and send the export. Picked models that are not ready are named next to the button. Hub > Squad > New models: pick gemini-4-carbon and gemini-4-hydrogen if they do not read "Wired in" (if one is wired in, pick another chat model that is not). "Integrate 2 with the Hub" > Start > Go. Set the spend limit to $15 (the two-model rehearsal spends $9.69, estimate $10.86); approve the draft. Expected cost about $9.70.
5. Export each job's diagnostics, pass or fail: Hub > the job > Export diagnostics > Export safe diagnostics. $0. If a step fails, stop and send the export.

## B1. Several models in one job

- `IntegrationTarget {provider, model}` and `integrationTargets(build)` live in `src/utils/hubCiLane.ts`. `build.integrates` is a list. A job saved before holds one object; `integrationTargets` reads both. The start input, `BriefJobRequest` and `BriefPrefill` carry lists.
- `integrationJob(m | m[])` in `src/utils/modelIntake.ts`. One model: unchanged. Several: the name "Integrate N models: A and B", one file `wire-in-N-models.md` with a section per model, the ask "Plan one writing task per model", and acceptance lines per model (max(3, floor(12/N)) each).
- `src/components/NewModelsSpace.tsx`: "Integrate N with the Hub" makes one job, one grant, one branch and one draft for the picked models that are ready. Models that are not ready are named. Models under "Recently added" that are not wired in can be picked. The old "Send N to Model Integration" button and the `onBatch` prop are gone.
- The hub-build probe row now carries `modelsIntegrated` and `modelsWithoutGaps`. The model counts as proven only if every model is proven on this build.

## B2. Each model has its own outcome

- `requiredChecksFor(job)`: typecheck, build, preflight, and for an integration job `ci-model-integration` plus `ci-model-integration:<model>` per model. The publisher accepts the `:<model id>` form (a-z, 0-9, `.`, `_`, `-`).
- The `ci-model-integration` probe names each model (`model1` to `modelN`, and `modelNResult`: passed, failed or missing) in its detail, on a pass too (at most 12 models). The receipt and the publisher keep that detail.
- `ciFailures` lists the models that did not pass first. A required model check the passing row does not name is a failure (`NO_REQUEST_SHAPE_TEST`), so a repair runs.
- `modelOutcomes` and `jobModelOutcomes` give each model "wired" or "open" with why. The draft and the summary list them ("Models: ...").
- **The draft default.** A job where one model passed and one failed offers no draft. CI is not green while the open model's required check has not passed. The repair works only on the open model: its prompt says "Still open (work only on these)" and "Done (do not read or write their files again)".
- The proven message is tied to the build commit; a reply on a newer build replaces it.

## B3. The cost of several models

- `src/utils/hubCarry.ts`: a later task carries notes from earlier done tasks (1,500 characters each, 6,000 in all) and the files they read, not the raw tool results.
- `modelOfTask` matches the whole model id, so `gpt-6.1` does not collide with `gpt-6.1-terra`.
- `estimateByModel(job)` gives the estimate per model and for shared work (only with two or more models). The job line shows "(model $x, model $y, shared $z)".

## B4. Retired

- Presets `selfbuild-locai` and `repair-ticket-backlog` removed (a saved draft that names one still loads).
- Deleted: `src/utils/integrationBatch.ts`, `src/utils/integrationBatchPlan.ts`, `src/components/IntegrationBatchCard.tsx`, `src/components/IssueJobPublishing.tsx`, and the "Hub Model Integration preset" route.
- "Repair with Hub" with one ticket now goes to `requestTicketJob` (the one path); several tickets open the plain seed.
- **Saved batch jobs from before** (`HubJob.integrationBatch`) still load and their wallet holds recover (`recoverBatchWalletHolds` stays), but nothing drives them any more.

## B5. Every parameter

- `src/utils/wireFields.ts`: for each wire (responses, chat-completions, anthropic-messages, gemini-interactions, qwen-chat), the params its request builder sends. Mark ready needs every one of them.
- `src/utils/modelIntake.ts`: 18 fields in 8 groups (Price, Size, Thinking, Sampling, Tools, Input and output, Calling it, Lifecycle). Each is known (with its source), unknown (with the reason) or not yet. They all go into the brief under "Every parameter, by group".
- The card shows the grouped list (`data-nm-params`), every field can be entered by hand, and nothing hides behind a caret.
- **Q3 done:** the Lead's sheet on a repository job leaves out the web-page material (page check shapes, host-script criteria, host abilities, selectable models, page limits). The sheet is under 70% of the plain length.

## B6. Rehearsal at real size

Two models in one job, in `tests/hub-execution/v6885-gate-l-rehearsal.ts`. Model A passes CI. Model B fails CI once and is repaired once, alone ($0.03 of its spend).

| | Spend | Estimate |
|---|---|---|
| Model A (passes CI) | $4.30 | $4.81 |
| Model B (fails CI once, one repair) | $4.45 | $4.81 |
| Shared | $0.94 | $1.25 |
| Total | $9.69 | $10.86 |

Job total $9.72, 130 requests. Estimate over spend: 1.12. The single-model case at real size: spend $5.20, job total $5.23, estimate $5.90.

The model ids are invented (gemini-4-neon, gemini-4-xenon) and the writers are scripted. So this proves the prompt, the scope and the routing, not what a real model would choose.

## A mistake to record

The paperwork commit `33de106b` (`[skip ci]`) also carried Gate B's file deletions, which were already staged. `33de106b` alone does not build. `f9e61e91` completes it.

## Tests

Listed in [TEST_DISPOSITION](../../TEST_DISPOSITION.md), section "v6.8.8.5 session 2, Gate B". In short: new `v6885-gate-b-models.ts`, `v6885-gate-b-wire-fields.ts` and `scripts/probe/ci-model-integration.test.mjs`; the two-model case added to the rehearsal; a test file and two golden files deleted; many rewritten for the list and the retired paths. `tests/model-discovery/batch-integration.tsx` was trimmed to its two wallet proofs, not deleted, because `recoverBatchWalletHolds` stays.

## Could not prove

- "Repair with Hub" with one ticket going to `requestTicketJob` (`src/App.tsx`): not reachable without mounting App.
- What real providers reply.

## CI

Run 47018737811 on `f9e61e91` (sandbox CI on the CI Mac): success, 12m36s, receipt VALID.
- Passed: kit self-check, typecheck (0 errors), build, native apps build, browser sim (32 of 32), Swift tests (16 of 16), preflight (635 tests), design lint, and ci-model-integration. That row's detail names each model on a pass now: claude-fable-5-2, gpt-6.1-terra, gemini-4-carbon, gemini-4-hydrogen and gemini-4-argon all passed (4 files).
- Not applicable: the evals package (needs full Xcode) and the four native simulations (native code unchanged since `0bb1e0b6`).
- Quick lane: 404 files, 403 passed, 0 failed, 13 deferred, 473 s. Verdict ESCALATED (E1): `suites.ts` changed beyond a regression list and code files were deleted. That is expected for this gate; per docs/TESTING.md the build's one milestone run answers it. Not dispatched from here.
- One file failed beside other lane processes and passed alone: `tests/mounted-ui/v6862-capability-surfaces.tsx` (TAI surfaces; it imports nothing Gate B changed). The log has no assertion text, so the cause is not known and it is not put in `SERIAL_TESTS` without a reason. Carried.
- Slowest: `owner-decision.tsx` 97.8 s, `gemini-surfaces-projects-ledger.tsx` 75.3 s, `creative-closing-review.ts` 49.1 s, `probe.test.mjs` 34.7 s, the rehearsal 34.0 s.

## Carried

- `earlierTaskNotes` stops at the first note that does not fit (whole blocks).
- `recordCiRun` replaces the receipt with the same gate id, so a red run's evidence is lost.
- `diffByFile` could split a hunk on a removed line reading `-- a/`.
- The two slowest tests: `tests/recovery-review/owner-decision.tsx`, `tests/surface-parity/gemini-surfaces-projects-ledger.tsx`.
- `tests/mounted-ui/v6862-capability-surfaces.tsx` failed beside other lane processes on run 47018737811 and passed alone; cause unknown (no assertion text in the log).
