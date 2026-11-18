# v6.8.7.5 Gate 6a - report ("Checkpoint 2 fixes")

**Verdict: Gate 6a is built and verified on Linux: the checks no longer bleed into each other, the reviewer answers in one turn, there is one time limit, the viewer's cost is shown and charged to the job, the Lead is told the exact model ids, Expand fills the stage, and a blocked check can be run again. NOT RELEASED · NOT QUALIFIED · Linux-verified only; no real provider call; nothing here is owner-Mac acceptance.** Start tip `b06f9924`. Code commit `5a1b5717`, with test moves in `76d00693` and `c694525d`. One protected-area test file, `tests/recovery-review/discard-draft.tsx`, fails after item 10 and still needs its test moved (see Test results). Next is the Checkpoint 2 re-check on the Mac, then Gate 6b in a fresh session.

## What changed, by item

**1. Checks bled into each other.**
- Cause: the acceptance run opened ONE runtime session for every criterion and waited for in-flight host calls only when a check FAILED. Check 2 passed while its last click's `model.invoke` was still running, so it ended at once with empty receipts. Check 3 began 184 ms later in the same session. Check 2's receipt is written when the call settles, so it landed in check 3's slice. Check 3's first request had the same body (same prompt, same model, same action id `hub-<job>`), and the broker's no-silent-re-send guard refused it: "an earlier request to this same model has unreported billing".
- The "$0.00 ceiling": the guard raised its error on the job's wallet `hub:<job>:job`. Under the Advisory posture that wallet's enforced ceiling is 0, so the message named a ceiling that does not exist. `UnknownPricingBudgetError` now says "LocAI did not send this request because ..." when the ceiling is 0. A real ceiling is still named (the v6.8.3.1 economics golden, "$3.00 ceiling", is unchanged).
- Fix: each check opens its own host session. Before a check is judged, `settleCheckCalls` (new `src/utils/acceptanceSettle.ts`) waits for every call it started (up to the host's limit), then cancels anything left and records that in the result's detail. The session is closed and the next check starts clean. A late result cannot reach the next check. The page state map in `runTaskChecks` is unchanged (shared per artifact, as before).

**2. Reviewer cut off.**
- Cause: `runHubWorkerTurn` threw `truncated: max_tokens` before its text was read, so a reply that already held its verdict was thrown away. The review was also called once per reviewer criterion (checks 5 and 6: two turns sending the same ~14,000-token artifact).
- Fix (new `src/utils/hubReviewer.ts`): every reviewer criterion in a run goes in ONE turn. The reply is `{"verdicts":{id:"PASS|FAIL|BLOCKED"},"details":{id:"..."}}`, every verdict before any reason, each reason at most 300 characters. The output cap is 600 + 250 per criterion (was a flat 800). A reply cut off after its verdicts still counts; missing reasons read "The reviewer's reasons were cut off after its verdict; the verdict stands." The truncation error now carries `partialText`. Criteria already PASS or FAIL on the same artifact and contract fingerprints are reused, not bought again.

**3. Two time limits.**
- Found: the host's clock does NOT run while the owner's permission prompt is open. The timer starts only after the permission answer and the spend check. The test shows it: an owner who takes 400 ms to answer a call with a 200 ms limit still gets a completed call; a 400 ms provider reply with a 200 ms limit times out. So Ty's timeout at 30 s was 30 s of the call itself after he answered (provider latency or something inside the sender), not time spent waiting on him. Linux cannot tell which; `latencyMs` on the receipt on the Mac would.
- Fix: one limit. `RUNTIME_DEFAULT_TIMEOUT_MS` is 45,000 ms (was 30,000), and `ACCEPTANCE_LIMITS.hostWaitMs` is that same constant (was a separate 45,000).

**4. Viewer cost.**
- Both causes, named. Display rounding: `RuntimePanel` formatted money with `toFixed(2)`, so a $0.0028 receipt and the session total read "$0.00". Spent amounts now use the Hub's `formatUsd` (0.0028 reads "$0.003"; a true zero still reads $0.00).
- And a missing ledger row: the viewer's `recordSpend` wrote telemetry only, under job id `artifact:<id>`, so owner-play calls never reached the job's Ledger tab. The host now passes the session's job id and the viewer writes a ledger row (`ownerPlayLedgerRow`, new `src/utils/runtimeSpendRow.ts`; space `artifact-runtime`, operation `owner-play`). An unpriced call stays "unknown", never $0.

**5. Model ids.** New `src/utils/hubSelectable.ts`: one test for "selectable" (roster status `selectable` and surface `squad`, the test `liveNeeds` used). The Lead's sheet now has "SELECTABLE MODELS (exact ids ...)" and the `hostAbilities` example says "<exact id from SELECTABLE MODELS>". The plan check fails a `hostAbilities` model that is not selectable (line id `models`). That blocks Go and offers "Ask the Lead to fix it". The live-proof line lists only selectable models outside the crew.

**6. Plan answered in words.** The plan reply has a box before Go: "Send to the Lead · est $X" (`hubCommands.reviseEstimate`, shown before sending), then `hubCommands.revise`. Nothing runs; Go stays Ty's.

**7. Declared model no check called.** `hubProof.uncalledModels` and `uncalledModelsLine`: "No check called grok-4.7, which the plan says the result calls." Shown on the result card's verifier line and on the Ledger tab under "Success criteria".

**8. Expand.**
- Cause, measured in Chromium with the app's own CSS and a rebuilt copy of the viewer's DOM: in the full-window sheet the frame is the only flex child allowed to shrink. The revision summary, the Runtime II panel (up to eight receipts) and the file list kept their full height, so the frame got 168 px of a 900 px window and the page scrolled inside it.
- Fix: the sheet shows only the header (Collapse, Reload), the one-line host status and the frame. The summary, Runtime II panel and file list stay on the stage and return on Collapse. Same measurement after the fix: frame 730 px of the 822 px sheet body. The scratch script is not committed (house rule 8).

**9. Stale header.** Cause: the published Mission Control banner (job name, state chip, scoreboard and spend strip) and the right-rail Job panel followed the selected job and ignored the open box. Fix: while the box is open the banner is empty, and the Job panel, Needs-you strip and batch cards are hidden.

**10. Box first.** With no jobs at all the box is the first screen (it was the hand set-up). "Set it up by hand" stays in the box. There is no Cancel when there is nothing to return to. This answers RESUME question (b).

**11. Neutral examples.** Box placeholders: "Make a one-page site for my bakery with our opening hours and a contact form." and "The opening hours are easy to find / The form says when a message was sent".

**12. Run the checks again.**
- Existing first: `verifySaved` ($0; reviewer and live calls refused) and `repairAgain`. Neither re-runs a blocked check with its reviewer or live call.
- New `src/utils/hubRecheck.ts`: offered when the latest result of a criterion is BLOCKED (the driver's word for "the artifact was not judged"). Owner-judged results are excluded, and so are "not proven" lines where no live call was refused (declined or unavailable: running again changes nothing). FAIL is never offered (that is repair). It is read from the record; no wording is matched.
- Estimate "at most $X": a reviewer turn at the 128,000-character envelope plus live calls (crew model: the page manifest bound per check; model outside the crew: its $0.25 live-proof wallet).
- `verificationDecision` carries `recheck`. The sticky row's Decide and the thread's decision card show "Run the checks again · at most $X" first. `hubCommands.recheck` calls `hub.recheckSavedOutput` (a paid `verifyAndSettleTask`; it sets the engine so it works after an app restart). Stop aborts it. Criteria already PASS or FAIL on this revision are reused.

**13. Box defaults.** New `src/utils/hubBoxDefaults.ts`. The box shows "Standalone · 1 task at a time · Advisory spending, target $2.00 · change". "change" makes a never-run draft with those settings and opens the existing job settings sheet on it. Start turns that draft into the job (`hubCommands.start({ draftId })`); Cancel discards it.

## Where the code lives

- New small files in `src/utils/`: `acceptanceSettle.ts`, `hubReviewer.ts`, `hubSelectable.ts`, `hubRecheck.ts`, `hubBoxDefaults.ts`, `runtimeSpendRow.ts`.
- Hooks only: `hub.ts` (`reviewBatch`, `partialText` on truncation, `recheckSavedOutput`) and `HubWorkspace.tsx` (box open, box draft and settings sheet, uncalled-model line, Job panel gate).
- Changed: `artifactAcceptance.ts`, `artifactRuntimeHost.ts`, `budgetErrors.ts` (protected: money), `hubCapabilitySheet.ts`, `hubCommands.ts` (`reviseEstimate`, `recheck`, `start({draftId})`), `hubNextStep.ts`, `hubPlanCheck.ts`, `hubProof.ts`, `runtimeDeps.ts`, `ArtifactViewer.tsx`, `RuntimePanel.tsx`, `HubSayIt.tsx`, `HubShell.tsx`, `HubThreadView.tsx`.

## New and moved tests

- New: `tests/hub-execution/v6875-gate6a.ts` (items 1, 2, 3, 4, 5, 7, 12; 7 proofs, all pass) and `tests/mounted-ui/v6875-gate6a.tsx` (items 6, 8, 9 and 11, 10 and 13; 4 proofs, all pass). Both are registered in `V6875_REGRESSIONS`.
- Moved: `tests/hub-execution/v6875-say-it.ts`. Its fixture reviewer answers the one-turn shape, and its plan-check case now expects an unselectable model to FAIL (item 5) and checks the live line with a selectable model outside the crew. Nothing weakened.
- Moved: `tests/artifact-runtime/v6875-prove-it.ts` (Gate 5 live-proof consent). The consent path uses selectable models only; a plan naming `model-nobody-sells-9` is now refused at Go (item 5), where before it ran with that model "unavailable".
- Moved: `tests/mounted-ui/v6821-guided-draft.tsx`, `draft-header-pill.tsx`, `mission-crew-waveform.tsx`, `mission-control-composition.tsx`. They mounted the Hub with no jobs and expected the hand set-up; with item 10 the box is first, so they press "Set it up by hand" first. In `draft-header-pill` that press already saves the draft, so Create job turns it into the job (asserted by the job's goal) instead of adding a second one. Each keeps what it asserts.

## Test results (Linux)

Wide run on code `5a1b5717`, each folder file by file:
- hub-execution 22/22. artifact-runtime 11 (`v6875-prove-it` failed on item 5, fixed in `76d00693`, then passed). artifact-contracts 13/13. benchmark-canaries 6/6. planner-routing 8/8. ui-honesty 7/7.
- mounted-ui: 131 run, 126 pass. One was flaky (`v6873-replicator`, "a copy on the stage" timed out once and passed on retry; unrelated area). Five failed: the four item-10 tests above (fixed; each passes alone) and `gallery-radial-preview`, which needs commit `94815e99` that the shallow clone lacked; after `git fetch --unshallow` it passes. Every related file now passes.
- Also passed alone after the change: `v6875-prove-it`, blind-acceptance, blind-acceptance-hub, contained-source-acceptance, `v6821-canary-lifecycle`, `chess-vs-grok`, `chess-owner-path`, `economics-optimization-off`, all 11 artifact-runtime files.

Run on the registered tip (the `suites.ts` registration is the only change on top of `c694525d`):
- **Quick lane: ESCALATED, and one file FAILED. Not a pass.** 112 changed files against `origin/main`; 25 always-on, 215 change-impact selected. E1 (`suites.ts` broad change). E2 (no direct test: `hub-rows.mjs`, `HubJobPanel.tsx`, `HubJobSettings.tsx`, `HubSayIt.tsx`, `HubShell.tsx`, `acceptanceSettle.ts`, `hubBoxDefaults.ts`). E3 (`budgetErrors.ts` and `hub.ts`: 265 protected tests selected). E4 (selection 1243 s over a 240 s budget; 215 ran, 213 deferred). Final line: `FAIL: tests/recovery-review/discard-draft.tsx`.
- **The failing file: `tests/recovery-review/discard-draft.tsx`.** It mounts the Hub with no jobs, so with item 10 the box shows first. Two cases fail: `v6666.i.initial_composer` ("Discard draft is offered on the INITIAL never-run composer", 0 !== 1) and `v6666.i.standalone_no_project_selected` ("Cannot read properties of undefined (reading 'children')"). Run alone once (`node scripts/run-suites.mjs --suite recovery-review discard-draft`): the same two cases fail. It was not in the Gate 6a wide run (that run did not include this folder). It is the same kind of break as the four mounted-ui files moved in `c694525d` (they now press "Set it up by hand" first). Not fixed here: this closing step changes no code. It needs the same test move, or a decision on whether the box should offer Discard draft. It guards "Discard draft" and standalone source honesty (Privacy), so it is Keep per `TEST_DISPOSITION.md`.
- Every other test that ran passed, except the known Swift "NOT RUN" lines (`tests/live-session/tai-senses.ts`, the mic picker; `tests/live-session/v686-mic.ts` is NOT RUN, macOS).
- `npx tsc -b --pretty false`: clean. `node scripts/check-design-rules.mjs`: PASS. `node --test scripts/probe/*.test.mjs`: 343 pass, 0 fail. `npm run check:artifacts`: OK.

## Sandbox CI

The run on the start tip `b06f9924` landed: success (read only, NOT release). No run on the new tip is claimed.

## Not verified

- Anything on the Mac.
- A real Grok or Lead call. Whether the sender reports 0.0028 for a real Grok call (item 4) is Mac only.
- Whether the 30 s timeout (item 3) was provider latency or the sender: only the receipt's `latencyMs` on the Mac says.
- The look in a real window. Item 8 was measured in Linux Chromium with the app's CSS on a reconstructed DOM, not in the app. The mounted tests run in a DOM without layout.

## Questions for Ty

- (a) Saved revisions without a "capabilities" list keep their model access in the viewer. Keep that, or switch it off?
- Former question (b), whether the box is the first screen, is answered by item 10: it is.

## Holds

- **Item 11** (first-open flicker of the chess artifact): HOLD, unchanged. Cause still not named.

## Untouched

Workflows, the milestone grid, the quick lane's selection, `docs/TEST_DISPOSITION.md`, `src/utils/hub.ts` beyond the hooks named above.

## Owner check

1. GitHub Desktop › this branch › Pull origin. Quit and restart LocAI. VM off.
2. Hub › Mission Control › select the chess job › Decide › Run the checks again.
   Approve the amount shown.
3. When it ends, read the result line: check 3 should read "Proven live" and check 5
   should have a verdict.
4. Press Open artifact › Expand: the board should fill the stage with no inner scroll.
5. Press ＋ New job: nothing from another job shows above the box.
6. Terminal, LocAI-Studio folder: npm run probe -- --stage hub-chess --sha <new tip>
   (build part only needs the chess job selected; answer y twice).
