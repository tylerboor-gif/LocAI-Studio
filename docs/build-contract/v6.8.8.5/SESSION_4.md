# v6.8.8.5 "Intake": session 4 kickoff (2026-12-03)

Saved as given by Ty (formatting restored; wording unchanged). Attached: the diagnostics export of job `job_mx7mlc44_6mv6` ("Integrate gemini-4-neon", 2026-12-03 20:14:56). The export is evidence and stays off git (rule 8).

For a fresh Opus builder. Paste this whole file. Save it as `docs/build-contract/v6.8.8.5/SESSION_4.md` in your first paperwork commit.

## Where things stand

* Branch: `claude/trusting-bardeen-2ywdhk`. `main` is `60b3f1e2` (v6.8.8.4).
* Session 3 Gate 0: code `b3aec46b`, full sandbox CI run 47163028692 green (364 of 364). Paperwork tip `37a19590`.
* Session 3 Gate U: `b01c9640`, run 47165912024 was still going when this was written. Gate C was built and tested but not pushed.
* Before you write code: fetch the branch, confirm Gate U and Gate C are pushed and their runs are green, and read `RESUME.md`, `GATE_0_S3.md`, the Gate U and Gate C reports, and `PLAN.md` ("Session 4, model truth and the rest"). If Gate C is not green, finishing it is your first job.
* Session 3 is all pushed and green, with one later fix: `ea7f582a` (writers keep their workspace fingerprint). Confirm its run 47184671511 is green.
* Ty retested Gate 0 by continuing `job_mx7mlc44_6mv6`. It resumed, worked, and dead-ended. Gate 0 below comes before everything else.

## Gate 0: a task that cannot finish must have a way forward

Source: Ty's export of `job_mx7mlc44_6mv6`, 20:14 UTC 12-03 (ask him for the file; write your rehearsal seat from its tool log). The planner read it with a script, not line by line. Job spend is now $3.39; nothing was pushed, no CI, no PR.

What happened to writer task 1 ("Add exact Neon contract controls and pricing", Opus 5.5):

* It ran turns 3 to 8 after the resume and every one ended with `REMAINING:`. It stopped at "8 turns (66 tool calls)". 8 is the highest choice (`LIMIT_CHOICES.turnsPerTask` is 2, 4, 6, 8), so Ty had no next step.
* Turns 7 and 8 made one tool call each, then wrote about 2,000 tokens of report with `REMAINING:` again. Its first report already listed as remaining things that "belong to other tasks" (lifecycle registry, hub roster, the request test) and things it cannot do (run typecheck). Planner's reading, not proven: since session 3, any `REMAINING:` line means "not done", so a seat that honestly lists another task's work or an unverifiable risk can never finish. Read turns 5 to 8's reports in the export and say whether that is the cause.
* The continuation prompt carries every earlier turn's report whole (`carryText`, `hubJobLimits.ts:307`). The first request of each turn grew 10.5k, 12.7k, 15.2k, 17.8k, 20.3k, 22.8k, 24.8k tokens, and the cache write with it. Six turns cost $2.28.
* The task's stored `result` in the export is still turn 1's report.
* Before turn 7 the spend check refused three times: "Estimated $2.1730; $1.79 remains". The real turns cost $0.17 to $0.60. Ty had to raise the job limit twice and then the seat's own $5 wallet to $10. Each refusal counted as an attempt (9 attempts).
* The "Show me" button in the Needs-you popover opened nothing (`HubShell.tsx:383`).
* Failover did nothing. The job's policy was "Ask me", and `tryAutoFailover` (`hub.ts:5375`) only acts on an interrupted attempt. Ty expected a cost- and turn-aware handover to another seat. It does not exist for a turn cap or a wallet stop.

What to build, as general Hub behaviour and not for this job:

1. What counts as unfinished. A seat's `REMAINING:` must be about its own task. Decide how (for example the seat separates "left in my task" from "for other tasks / cannot verify", and only the first continues the task; the second is carried to later tasks and the Lead). Tell the seat the rule in the turn budget text. Rehearse with this export's reports.
2. A turn cap is never a dead end. When a task reaches its last allowed turn unfinished, the owner gets real choices in the one sticky row: hand the rest to another seat with the notes, send it back to the Lead to re-split, accept what is written and move on, or stop. Propose the set with a default. This is where Ty's "another crew member takes over" lives; say what failover covers today and extend that one mechanism.
3. Carry stays small. Later turns carry the latest report and a short digest of earlier ones, not every report whole. State the before and after first-request size on this export.
4. The per-turn spend check uses what turns cost. A continuing turn is estimated from the task's own measured turns. A refusal is not an attempt. One limit to raise, one press: raising the job limit must not leave a seat wallet below it.
5. "Show me" goes somewhere for every kind of need, or is not shown.
6. The stored result of a continued task is its latest report.
7. Say whether `job_mx7mlc44_6mv6` can go on after this (11 files written, task 2 untouched since morning). Nothing built only for it.

Then Ty runs a fresh Gemini 4 Neon job. Give him steps and cost. If it fails again on a new cause, stop and offer the parked option: a real-model dress rehearsal on the CI VM with a capped key.

## The planner did not do this homework

Usage ran out. Say so in your first report, and have a Sonnet subagent do each reading before the gate that needs it.

1. Gate C's code was never read by the planner.
2. The outside audit's claims about discovery and the registries were not re-checked against the code.
3. The five-cent gap between LocAI's spend figure and Ty's OpenAI console was not traced.
4. Outside facts (provider list endpoints, price modes) were not looked up. Where a gate needs one, look it up from the provider's own page, cite it in the gate report, and mark it "not checked by the planner".

## Rules that changed how sessions go [T]

* The only firm rule: nobody works on Ty's Mac. The CI VM is the exception. Everything else here is a default he can change.
* No one-off fixes. Every change must improve the Hub or TIA as a whole.
* Nothing is cut from this session. One item, Hub lag on entry, is measure-only (see Gate X).
* Testing: typecheck as you go; before a push `npx tsc -b`, preflight, and the tests you wrote. The CI Mac is the lane. Paperwork commits carry `[skip ci]`. No plain re-runs. Use the `focus` input to prove a fix for a red run before a full run.
* Pushing: a finished gate does not wait behind another gate. If two gates are built and tested, push them together and say which commits are which. Hold a push only when it would cancel a run that is the proof Ty is waiting on, and tell him how long.
* Rehearsal seats are written from a real export's tool log, not from how a model should behave.
* Walk each decision point as a real model, a hidden page and a slow clock would hit it. Two faults this build were readable in the code before any money was spent.
* Questions go inline with a default. Ty's silence means the default.
* State paid costs and private-cloud call counts in every step you give Ty.

## Answers to your open questions

* Q10 (TIA speaks up about a new model under "Important", once per model): yes.
* Q11 (repair prompt does not filter a finished model's failure lines): build it in this session, in Gate M's push or the small-items push.
* Q12 (same start heard twice within two minutes returns the first job): keep.

## Gate M: one source for a model's facts

This is the gate that makes the intake job cheaper and safer. The Neon job had to write 11 files.

* Starting points, found by grep and not read: `src/data/` holds `exactModelContracts.ts`, `geminiPricing.ts`, `geminiProfiles.ts`, `modelLifecycleRegistry.ts`, `priceChangeLog.ts`, `integrationGrandfather.ts`, `alibabaContracts.ts`, `xaiVideoContracts.ts`. Model ids are also named in about 24 non-test files, among them `modelCapabilities.ts`, `toolCapabilities.ts`, `modelDefaults.ts`, `hubCost.ts`, `ticketEstimate.ts`, `imageCapabilities.ts`, `tai/modelConfig.ts`, `tai/brains/manifests.ts`, `senders.ts`, `gemini.ts`.
* A subagent maps every place a model's price, limits, defaults, tools and parameters are stated, and which are restated. Report the map before changing anything.
* Then one record per model that the rest read from. Every surface that shows or stores price, receipts or telemetry reads it: the global ledger, Squad, Compare, the Hub estimate, TIA.
* The intake brief (`modelIntake.ts`, `wireFields.ts`) names the single record as the place to write. Say in the gate report how many files a new chat model now needs, before and after.
* Tests: adding a made-up model in one place makes it appear on every applicable surface; a model missing a field its wire sends cannot be marked ready.

## Gate P: prices

* The price log's modes: Fast Mode and long-context rates (Opus 5.5, Grok 4.7). Rates come from the providers' own pages.
* Trace the five-cent gap. Use the two exports Ty has sent; ask him for the OpenAI console figure per job if you need it. Report the cause. Do not adjust a number to make it match.
* The receipt says "derived from token counts" wherever a derived figure is shown.

## Gate G: generative models through the same intake

Ty's goal says the same rules apply to new generative models.

* A shared contract for image and video models. Today an image or video id is classed as chat unless its name says so.
* The intake card, brief and "Mark ready" work for a generative model with the fields its wire sends.
* Compare's lag with generative models: measure, fix if the cause is in this gate's code.
* Rehearsal: one job that integrates one chat model and one generative model.

## Gate D: discovery and Antigravity

* Scheduled discovery for Alibaba, DeepSeek and Z.ai, on the same path the other providers use. A newly found model reaches the New models card and TIA's notice (Gate C).
* The Antigravity lane, as PLAN.md describes it.

## Gate X: the rest

* Hub lag on entry: measure only. Ty's reading is that every wallet hydrates at once, and that the global ledger, Lessons Learned and stored legacy jobs may need that. Measure it, confirm or correct that reading, and put two or three designs in the gate report with a recommended one. Change nothing. He decides whether the fix is in this build or v6.8.8.6.
* A Lessons Learned entry per job, written from the job's real outcome, at no extra spend.
* The lock's browser test (`scripts/hub-ownership-browser.test.mjs`) runs only in your container, because the CI Mac has no Playwright. Propose the cheapest way to run it on the CI VM; default is to install it there and add it to the native-style conditional lane.
* Small items from PLAN.md: issue #63, the launcher's one connection, the .3 list's toggle rows, 13 caret folds, grandfathered checkboxes and selects, the check-up misses in CLOSEOUT.
* `tests/live-session/v687-trip-preparation.ts` has hard-coded 2027 dates. Make them relative.
* Not to build unless Ty says: "Use my own change".

## Checkpoints for Ty (give him exact steps and costs)

1. A two-model job in one run (GATE_B's steps, refreshed for what changed).
2. The same intake launched by TIA.
3. One generative model through intake, after Gate G.

For each: he sends the PR link before merging and exports diagnostics pass or fail. If a job fails twice on the same cause, stop and tell him the planner's parked option: a real-model dress rehearsal on the CI VM with a capped API key.

## Close

* Write CLOSEOUT for v6.8.8.5 and the steps for the milestone grid (Ty dispatches it).
* List the 11 unmerged branches with a one-line recommendation each. The 39 merged ones are in the project's branch tidy doc; Ty deletes them.
* Leave RESUME.md and BUILD_STATE.md true at the tip. The planner updates the map.
