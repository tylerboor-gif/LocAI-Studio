# v6.8.7.5 Gate 3 - report

**Verdict: Gate 3 (the shell: one next step, everything else a click away) is built and verified on Linux. The Gate 2 Hold (`runtime-ii-network-edge`) is closed (Item 0). Checkpoint 1 (hub-1, about 10 minutes of Ty's time) comes next. NOT RELEASED · NOT QUALIFIED. Nothing here is owner-Mac acceptance.** The screen was exercised by mounted tests and a headless-browser measurement, not looked at in a real window, in light or dark.

## What changed

- **Item 0, the Hold is closed.** The Runtime II bridge check (`verifyRuntimeBridge`, `src/utils/runtimeContract.ts`) now reports a host denial with code `spend-policy` as inconclusive ("blocked before the provider call; artifact behavior was not judged"), not failed. Only that code. `hub.ts` passes the inconclusive flag through at the one call site. `verifierVerdict` and the test are unchanged. `tests/provider-wire/runtime-ii-network-edge.tsx` passes alone (all 10 cases).
- **The job's right rail is gone.** `RailPanel` and `OutcomeCard` are deleted from `HubWorkspace`. In their place:
  - **A "Job settings" sheet** (`src/components/HubJobSettings.tsx`): build crew, project, output, folder, roles at once, review, spending posture, execution, job ceiling, run memory, scope. Segmented buttons, chips and switches; no dropdowns.
  - **The header** carries a status sentence (the old Outcome card, for every phase) and a one-line settings summary such as "Advisory · target $2.00 · one at a time · review at the end" that opens the sheet. Advisory or Hard stop comes from the broker's enforced spending authority.
- **One primary action in the header** (`src/utils/hubShell.ts`, `primaryAction`, from `jobActions`): Cancel planning / Stop / Reopen / Save Plan / Plan with Lead / Approve & run (Go) / Run (Go) / Review / Accept / Open artifact / Plan.
- **Everything else is in a "More" sheet** anchored under the header (`src/components/HubShell.tsx`): Stop for approved-but-not-started work, Regenerate, Verify saved output, Send it back, Revise setup, Revise plan, Start over, Discard draft, Chain a job, Lead review, Diagnostics, Archive/Unarchive, plus the result's actions (Inspect files, Verification, Lineage, Accept with exceptions, Create revision) and a chip row to choose which result.
  - Every job action calls `hubCommands`. `hubCommands` gained `plan`, `savePlan`, `acceptOne`, `verifySaved`, `reviseSetup`, `revisePlan`, `startOver`, `discardDraft`, `archive`, `unarchive`; each wraps the function the header called before.
  - Buttons that only open a sheet (Diagnostics, Chain, Lead review, Send back, Regenerate) open it; the sheet's own button does the work, as before.
- **"Needs you" strip** at the top of Mission Control, across all non-archived jobs: questions waiting, plans waiting for Go, results waiting for judgement. Derived from holds and phases (`needsYou` in `hubShell.ts`); no new store. A chip opens its job.
- **Artifact viewer "Host" line** (`src/components/ArtifactHostLine.tsx`): the last three runtime receipts in plain words (what the page asked for, target, outcome code).
  - Finding: the runtime host records a receipt without telling the screen (`pushReceipt` in `artifactRuntimeHost.ts` does not bump the host version), so the Host line re-reads receipts every second. The host itself was not changed. The older Runtime II panel has the same staleness; not changed here, for a later gate.
- **Ledger subscription moved** from `HubWorkspace` to the Ledger tab (H06). The mounted test shows a ledger row no longer re-renders the Hub while the Ledger tab is closed, and fails if the old subscription is put back (the builder checked).
- **Build crew's "If a worker stops"** is now a segmented control (`src/components/HubBuildCrew.tsx`), its row a div; the design allowlist shrank. Not converted (shared with other screens, noted for a later gate): ExecutionControl's allowance/network selects (they appear in the Job settings sheet only when an execution environment is set), and SpendingPosture's two checkboxes inside its Full Send disclosure.
- **Team stays the trailing tab; Board card height is untouched.**
- **Probe stage `hub-1`** (two parts, one "y" each):
  - `hub-talk` reads the selected job's conversation counts (go, steer, queue, ask, askReplied, accept, notes sent/delivered/undelivered/delivered-once, member questions asked/answered/open). The row is written only for a job that has a conversation.
  - `hub-host` reads the Host line's codes; code `HOST_<CAPABILITY>_<OUTCOME>`, expected `HOST_STATE_WRITE_UNDECLARED`.
  - Rows are in `src/utils/hubProbeRows.ts` (counts and codes only). Probes: `scripts/probe/probes/hub-talk.mjs`, `hub-host.mjs`, `hub-rows.mjs`; stage in `probe-list.json`; `docs/PROBE_KIT.md` updated; `scripts/probe/hub-1.test.mjs`.
  - Honest limit: "delivered once" counts notes marked delivered with a recorded time and turn; a second delivery of the same note is not separately detectable from the stored record.
- **Registration:** `tests/hub-execution/v6875-hub-shell.ts` and `tests/mounted-ui/v6875-hub-shell.tsx` are in `V6875_REGRESSIONS` in `src/utils/bench/suites.ts` (confirmed present).

## Bottom edge, re-measured

Headless Chromium, Vite dev server, fixture job with 6 tasks, Board showing:

| Window | hub / page / jobs bottoms | gaps | reachesEdge |
| --- | --- | --- | --- |
| 1920x1080 | 1080 | 0 | true |
| 1440x900 | 900 | 0 | true |
| 1280x720 | 720 | 0 | true |

The header showed one primary and More, the status sentence, and no job settings in the settings rail.

## What was verified, and where

- **Linux container only.** Mounted tests, typecheck, design-rules check, script tests, one headless-browser measurement.
- **Not verified:** no real window, no light or dark look, no live provider turn, nothing on Ty's Mac.

## Existing tests touched (assertions kept; each now opens More or follows the moved control)

1. `tests/support/fixtures.ts`: new helpers `openMore`, `openMoreDom`.
2. `tests/mounted-ui/mission-control-composition.tsx`: Revise setup / Revise plan are in More; the header has one primary and More.
3. `tests/mounted-ui/mission-control-polish.tsx`: Diagnostics is in More.
4. `tests/mounted-ui/hub-product-truth.tsx`: Revise setup/plan, Diagnostics (twice), Archive/Unarchive via More.
5. `tests/mounted-ui/hub-artifact-presentation.tsx`: result actions in More; result chosen by chips instead of a native select.
6. `tests/hub-execution/owner-revision-reconciliation.tsx`: Revise plan via More.
7. `tests/mounted-ui/v6834-inspector-ownership.tsx`: Inspect files via More.
8. `tests/recovery-review/clear-draft.tsx`: Discard draft via More.
9. `tests/ui-honesty/lifecycle-actions.tsx`: Stop counted in the header and in More (Stop for approved work that has not started moved to More).
10. `tests/mounted-ui/app-root.tsx`: Build crew's recovery row is a div; same help text asserted.

## Test results

- **Quick lane (`npm run test:quick`, plans against origin/main): ESCALATED, not a pass** (exit 3). 61 changed files; 215 protected tests ran, 73 were deferred. Every test that ran passed. The only FAIL lines are three "NOT RUN: Swift toolchain missing" lines (needs macOS). Not run (needs macOS): `tests/live-session/tai-senses.ts`, `tests/live-session/v686-mic.ts`.
- **Run alone, 21 files, all exit 0:** the two new tests (`v6875-hub-shell.ts`, `v6875-hub-shell.tsx`); the ten changed tests above (minus the helper file); `runtime-ii-network-edge.tsx` (the Hold, now passing); `v6875-hub-thread.tsx`, `v6875-conversation-engine.ts`, `v6875-hub-edge.ts`, `runtime-ii-reissue.ts`, `runtime-verifier-truth.tsx`, `chess-vs-grok.ts`; and the bench-integrity registration tests `permanent-suites`, `full-release-execution`, `qualification-efficiency`.
- `node --test scripts/probe/probe.test.mjs scripts/probe/hub-0.test.mjs scripts/probe/hub-1.test.mjs`: 130 pass, 0 fail.
- `node --test scripts/quick-lane.test.mjs`: 17 pass, 0 fail.
- `node scripts/check-design-rules.mjs`: PASS.
- `npx tsc --noEmit -p .`: clean.

## Escalations for the one milestone run

- **E1:** `src/utils/bench/suites.ts` reads as a broad change (registration list), not as REGISTERED.
- **E3:** `src/utils/hub.ts` differs from main (Gates 1 and 3); 265 protected tests were selected.
- **E4:** selection 683 s against a 240 s budget; 215 ran, 73 deferred. E2 also noted: `HubJobSettings.tsx` and `HubShell.tsx` have no direct test (44 transitive tests each ran or were selected), and `scripts/probe/probes/hub-rows.mjs` (1 transitive). The changed and related tests were run alone (above).
- Not run (needs macOS): `tests/live-session/tai-senses.ts`, `tests/live-session/v686-mic.ts`.

## Holds

None open. The Gate 2 Hold (`runtime-ii-network-edge`) is closed by Item 0.

## Notes for Ty

- **(a) The right column is now free.** The docked thread uses it on the Board.
- **(b) Stop for approved work that has not started yet is in More.** When work is running, Stop is the main button.
