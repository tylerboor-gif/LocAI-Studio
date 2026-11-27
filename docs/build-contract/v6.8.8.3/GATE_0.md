# v6.8.8.3 Gate 0 - the sleep-1 fix, sleep efficiency, the Mac probes, the inventory

**Status: built on Linux, not released. Nothing here is proven on Ty's Mac.** Branch `claude/adoring-mccarthy-efele7`, from `main` at `7ada15d6` (v6.8.8.2 "Sleep", merged 11-27). Gate 0 adds no features; it measures and fixes two Sleep faults.

## Ty's steps (about 30 min in all, plus the 13 min check-up)

TIP_SHA is the branch tip's full 40-character SHA, named in the builder's report (house rule 14: the candidate is the tip; this file cannot carry its own commit's SHA). On the Mac: `git rev-parse HEAD`.

1. **Pull and restart (about 3 min).** Pull the branch tip in GitHub Desktop and restart LocAI. `package.json` and the lock did not change in this gate, so no `npm install`.
2. **`npm run probe -- --stage sleep-1 --sha TIP_SHA`** (under a minute). The receipt now carries the counts, in five results.
3. **`npm run probe -- --stage g0 --sha TIP_SHA`** (about 10 min). `g0-activity-stuck` asks him to open TIA Activity once. `hands-0` waits for him at the keyboard three times (window visible, minimised, covered) and prints THIS STEP IS WAITING FOR YOU before each.
4. **Decision Lab › TIA's models › Skills › Full check-up** (about 13 min). Export the CSV for the planner; it is .3's baseline.
5. **Send the planner** the receipts' links (they post to #101 after he approves the exact post) and the CSV.

## G0.1 The sleep-1 receipt

- **Cause.** Metric names like `memories.live` do not match the receipt's `^[a-z][a-zA-Z0-9_]{0,47}$` (`scripts/probe/receipt.mjs`, `METRIC`), so `sanitizeResult` dropped every one. One result also exceeded `MAX_METRICS` (64).
- **Fix.** camelCase names. Five results: `sleep1-memories`, `-turns`, `-friction`, `-learning`, `-passes`, each at most 64 metrics. The dry run is read once. `sleep1-dry-run.mjs` stays as the shared library, because the quick lane fails on a deleted scripts file.
- **Tests.** `scripts/probe/sleep-1.test.mjs`: every metric of the real dry run survives `buildReceipt`; leaf coverage, with an explicit exception list.

## G0.2 Sleep efficiency

**Bug 1, the repeated tries.** Cause, named from code (the kickoff's [S] guess was half right): the drafted lesson's id is `lesson:<fields>:<text>`, where text is the turn's prompt, so it is stable. The leak was that a draft was never checked against `tried`. `mineFriction`'s `draftable` excluded only this pass's own candidates' turns, so the same turns came back every pass. Also: the draft step spent a private-cloud call before any check; the drafted id named the drafter's chosen field; a rule lesson skipped as tried left its turn draftable; and the "3 drafted lessons a night" cap was per pass.

Fix: a stable `candidateKey` (signal, intent, field where known, source turn ids; drafts by signals, intent and turn). `tried` is keyed by it (old id entries still honoured). Drafts are filtered before any call. A failed draft is remembered. Claimed turns are never drafted. The cap is 3 per 24 h, counting journal draft rows plus the pass's rule lessons. `pcc` journal rows now carry `stepId`/`step`; `done` rows carry `candidateKey`. Files: `scripts/tai-store/sleepLearn.mjs`, `scripts/tai-store/sleep.mjs`.

**What the 15 calls were spent on.** From code, inferred [S]: five passes x three `draft` steps x one private-cloud lesson call = 15, the night's `PCC_CALLS_PER_NIGHT`. Nothing else in those passes calls the private cloud (consolidation planned no steps; the note step calls only when memory changed). `g0-sleep-learning` reads it from his journal (`pcc24hDraft`, per pass `pNPccDraft`, `pNRetries`) to confirm. **Not yet confirmed on his Mac.**

**Bug 2, quiet passes.** A quiet pass (no turn record newer than the last pass that mined, `state.lastMined.at`) plans no learn or draft steps and makes no private-cloud calls (merges then keep the stronger memory's own words, Ty's Gate D ruling). Fit and watch still run. `lastMined` is not advanced. The plan summary says `quiet: true`.

**Item 3, intent `unknown`.** Causes:
- (a) A turn answered from the held placeholder while the routing decision was late (`decisionLate`, `src/utils/tai/brains/hybridBrain.ts`) recorded no intent, and the landed decision's intent was never written. Now it is (`onRoute({ intent })` when it lands).
- (b) `unknown` is also a legal value of the typed decision itself (`router/intents.ts`); the router writes it for a guardrail refusal or a schema-invalid decision.
- (c) Rules-tier turns with no decision ("ask Qwen", "ask Apple", a job running) have no intent and stay so.

Fix: `replayCanJudge`. A turn with no intent or `unknown` whose decision was refused or schema-invalid is never a lesson candidate nor drafted; it is counted as `unjudgeable` (seen). A valid typed `unknown` can still teach. The watchdog no longer counts missing-intent turns as `unknown`. `sleep-1`'s turns result reports `weekIntentMissing`, `weekIntentUnknown`, `weekIntentMissingLate` and `weekNoIntentTier*`, which name the records on his Mac. The second kept lesson (11-26 12:53, intent unknown, rules-proposed, `needs_fresh_information: true`) can only have come from an apple-model decision with intent `unknown` (a refused or invalid decision carries no `needs_fresh_information`), so it was a judgeable typed `unknown`: it stays.

**Tests.** `scripts/tai-store/sleep-g0.test.mjs` (Ty's night reproduced: 3 calls over five passes instead of 15, none after the first); edits to `sleep-learn-pass.test.mjs` and `sleepLearn.test.mjs`; `tests/live-session/v6882-gate-c.ts` (the late decision's intent).

## G0.3 The Mac stage `g0`

A dry read each; counts and codes only.

| Step | What it reads | What it decides in .3 |
|---|---|---|
| `g0-memory-life` | Retired memories by reason and source, inferred from the learned log (`memory.mjs lifeRows`), because the store keeps no reason column (`reasonColumn: false`). Reasons: fade, superseded, guards (the sleep pass's reground: grounding and invented specifics), verifiedOrOwner (a verified memory deleted through the delete route: LocAI's verifier, `capabilities/phase2.ts forgetVerifiedEventMemories`, and Ty's own Delete both log `deleted` by `owner`, so they cannot be told apart), owner, sleep (by step), other, notRecorded. Median age at retirement; noticed facts of 30 days; the noticer's reads, proposals, kept, refusals by bucket (grounding, invented, explicitOnly, category, modelUnavailable, cap hit). The noticer's refusals are kept only in memory (last 20 sessions since LocAI started): `noticerRefusalsStored: false`. | Whether .3 adds a reason column and stores the noticer's refusals; whether fade retires what Ty would keep. |
| `g0-sleep-learning` | Last five passes: private-cloud calls by step kind, candidates by kind and who drafted (private cloud, Apple on device; the rest are rules), re-tries by stable key (older passes by turn), kept, quiet. 24-h totals first. | `PCC_CALLS_PER_NIGHT`; whether drafting earns its calls. |
| `g0-sleep-watch` (split from sleep-learning to stay within 64 metrics) | Lessons and pins standing, each one's turns seen of 25, friction before and after, proven, undos by Ty and by the watchdog. | Whether the two 11-26 lessons are proving out. |
| `g0-cutoffs` | The week's cut-off turns by the echo judge's verdict on the late words; how the reply ended (barge-in, Stop = `interrupt-control`, session stopped); replaced (the late revision restarted or joined it); her playback running; reply length. The cut reply is counted apart from its restart. Pin evidence. Facts are recorded from this build on (`turnTimings.ts CutOffFacts`, `appleSpeechAdapter.ts`), so a week of use is needed before the split means anything; older cut-offs read `notRecorded`. | Whether cut-offs are fair evidence for a pin. |
| `g0-activity-stuck` | The "actions TIA ran are not in this list yet" queue lives in the page's browser storage (`capabilities/pendingActivity.ts`), so the page now writes a counts-and-codes row (suite `activity-pending`) and records each retry's failure code (`failureCode`: the activity client's code, else timeout, network or unknown). Ty opens TIA Activity once (that retries; it only writes records). | The cause of the 8 stuck records (carried item 4). |
| `hands-0` | The native executor (`HandsExecutor.swift`) acts only on `/hands-native-simulation.html` (`handsFixtureURL`) in the practice Chrome profile, and that rehearsal is one five-step flow. The three parking scenarios (standard, owner hand-off, lost confirmation) exist only in the page's own pilot (`hands/pilot.ts`), which the native executor does not drive. Gate 0 adds no features, so hands-0 runs the native flow with the window visible, minimised and covered: completed, verified steps, time, owner-input pauses, failure code. Codes: RUNS_UNATTENDED, NEEDS_A_VISIBLE_WINDOW, DID_NOT_COMPLETE. | Whether practice can run unattended overnight. |

**Tests.** `scripts/tai-store/g0Diagnostics.test.mjs`, `scripts/tai-store/g0-route.test.mjs`, `scripts/probe/g0.test.mjs`, `tests/live-session/v6883-g0-diagnostics.ts` (registered in `src/utils/bench/suites.ts`), and one case in `tests/live-session/v6874-floor.ts`.

## G0.4 Inventory

[GATE_0_INVENTORY.md](GATE_0_INVENTORY.md): nine items, read from code at `7ada15d6`, every count counted, nothing run in a browser. Most decision-relevant:

- **Habits do not reach the answer prompts.** `learnedNow()` is read in three places only: Apple's routing decision (lessons text), recall's score floor, and a record field. Neither the deep seat's nor Apple's answer instructions call it (item 8.5). Pins and the handover note do reach the model.
- **The big stage's scroll owner** is `main.tl-workspace.tl-stage-host[data-tl-scroll]` (`76-tai-workspaces.css:4`). By static reading no ancestor lacks a bounded height; the chain breaks one level down, at `.tai-panel`, which has a `min-height:560px` floor and is `height:auto` on narrow or short windows (item 5). The scroll-start height is not established.
- **Hub spend has no per-session total.** The top-bar chip has no Hub case and falls through to xAI's `sessionSpend`; Hub spend is recorded per job (item 7).
- **The planner's duplicate counts differ from the code:** D6 (private cloud) is 5 places and 7 mount sites (planner 4; `PccQuotaLine` alone is 4 mounts); D8 (desk and vision permissions) is 6 places (planner 4); D10 (spend) is 7 places (planner 6, and which six is not established) (item 3).
- **Forge's one test dependency:** `tests/mounted-ui/about-locai.tsx:44` checks that `ForgeImage.tsx` exists. No other test imports a Forge file; the five Forge files (2,040 lines) are imported only by `App.tsx` (item 6.1).

## Checks

Linux, before the push: `npm run typecheck` clean; the touched script tests 133 pass, 0 fail (sleep-1, sleep-g0, sleepLearn, sleep-learn-pass, sleep, sleepDream, g0Diagnostics, g0-route, `scripts/probe/g0.test.mjs`); `v6883-g0-diagnostics`, `v6874-floor`, `v6882-gate-c` and `v6863-launcher-boundary` pass; `npm run check:artifacts` OK; `npm run test:quick -- --pre-push`: PRE-PUSH PASS (the boot check and 74 test files; 10 NOT RUN, need macOS). The rest of the selection (123 files) and the Swift checks are the sandbox Mac CI's, on the tip; its verdict is in the builder's report, not here (this file cannot carry its own run).

## Found, not changed (questions for Ty)

Defaults are taken until he answers.

1. `frictionOf` reads `route.lateDecision`, but the turn record stores `decisionLate` (`hybridBrain.ts` held placeholder), so the late-decision signal comes only from the `late-decision` wait. **Default:** leave until .3 (fixing it changes what sleep learns before the baseline).
2. A late revision that restarts or joins a turn leaves two reply records with `cutOff`, so sleep's cut-off friction may count one cut-off twice. **Default:** leave; `g0-cutoffs` measures it (`cutReplies` against `cutOffs`).
3. hands-0 and the three parking scenarios: should .3 give the native fixture the three scenarios? **Default:** no change in Gate 0.
4. A quiet pass also makes no private-cloud merge (merges keep the stronger memory's words). **Default:** keep.
5. The nightly draft cap is now 3 per 24 h across passes (it was 3 per pass). **Default:** keep (Ty's Gate S answer said "a night").

## What each result decides in .3

- `g0-memory-life`: a reason column and stored noticer refusals; whether fade retires what Ty would keep.
- `g0-sleep-learning`: `PCC_CALLS_PER_NIGHT`; whether drafting earns its calls.
- `g0-sleep-watch`: whether the two 11-26 lessons are proving out.
- `g0-cutoffs`: whether cut-offs are fair evidence for a pin.
- `g0-activity-stuck`: the cause of the 8 stuck records.
- `hands-0`: whether practice can run unattended overnight.
- Check-up CSV: .3's baseline.
