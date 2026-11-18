# v6.8.7.5 Gate 2 - report

**Verdict: Gate 2 (the conversation on screen) is built and mostly verified on Linux, with one open problem: the new mounted test `tests/mounted-ui/v6875-hub-thread.tsx` is intermittent (see Holds). NOT RELEASED · NOT QUALIFIED. Nothing here is owner-Mac acceptance.** The screen was exercised by mounted tests, not looked at in a real window, in light or dark. There is no owner checkpoint after Gate 2; the planner writes the Gate 3 kickoff for Opus.

## What changed

- **One conversation component (`src/components/HubThreadView.tsx`, new).** It renders `jobThread(job)` for everyone, one member or one task, with a reply box and three buttons: Send after turn, Steer now, Ask now (the estimate shows on Ask). Every button calls `hubCommands`; availability and the "why not" come from `commands.state`. Entries are compact: tool calls as chips, long replies fold to their first lines with "Show all", one line per check. A member's open question shows an answer box. It also exports `WaitingMark` ("Waiting on you").
- **Four placements of that one component.** Job tab (new, first and default; reply goes to the Lead by default, with member chips). Peek (the face of the worker popover in `HubWorkerInspector.tsx` and of the Task Inspector; the existing settings sit behind a "Settings" button that swaps the face). Dock ("Pin beside the Board" moves the thread into the Board's right column; "Unpin" restores it). Room (the Crew tab: `CrewRoom` gets "Everyone" plus one row per member on the left and the selected thread on the right; the per-member turn columns remain below and follow the selection).
- **Tabs** are now Job, Board, Crew, Ledger, with Team kept as a trailing, quieter tab.
- **"Waiting on you"** shows on the member (Board lane and Room row), the task card, the Crew tab, the job in the left list, and as Hub attention.
- **Styles:** new `src/styles/82-hub-thread.css`, imported in `src/index.css`. No dropdowns or carets were added.
- **`HubWorkspace.tsx`:** hooks and calls only (tab list, default view, mounts of `HubThreadView`, `WaitingMark` placements). Right rail, header and action row are untouched (Gate 3).
- **Registration:** the new test is added to `V6875_REGRESSIONS` in `src/utils/bench/suites.ts`. Claim ids (v6875.hub.job_tab_first, v6875.hub.thread_send_modes, v6875.hub.waiting_on_you_shown, v6875.hub.thread_three_sizes) are not registered anywhere in this repo, so none were added.

## What was verified, and where

- **Linux container only.** Mounted tests (react-test-renderer / react-dom), typecheck, design-rules check, script tests.
- **Not verified:** no real window, no light or dark look, no live provider turn, nothing on the owner's Mac.

## Existing tests touched (none had an assertion weakened)

Job is now the default tab, so tests that expected the Board first now select it.

1. `tests/support/fixtures.ts`: new shared helper `openBoardTab(renderer, { ifPresent? })`.
2. `tests/artifact-runtime/website-preview.tsx`: selects the Board tab after mounting.
3. `tests/mounted-ui/hub-artifact-presentation.tsx`: selects the Board tab after mounting (two mounts: one test-renderer, one react-dom).
4. `tests/mounted-ui/v6834-inspector-ownership.tsx`: selects the Board tab after mounting.
5. `tests/mounted-ui/mission-control-composition.tsx`: its shared mount helper selects the Board tab; the worker-inspector check clicks "Settings" before reading the settings face.
6. `tests/mounted-ui/mission-control-polish.tsx`: its shared mount helper selects the Board tab; the tab-order assertion now expects Job, Board, Crew, Ledger, Team (was Team, Board, Crew, Ledger).
7. `tests/planner-routing/decisioning-provenance.tsx`: finds the Team tab by /Team/ (was /Team|Crew/ taking the first match, which is now Crew).

## Test results

- **Quick lane (`npm run test:quick`, plans against origin/main): ESCALATED, not a pass.** 39 changed files; 214 protected tests ran, 69 were deferred. Every test that ran passed. The only FAIL lines are three "NOT RUN: Swift toolchain missing" lines (needs macOS). Not run (needs macOS): `tests/live-session/tai-senses.ts`, `tests/live-session/v686-mic.ts`.
- **Run alone (47 files: the new test, the Gate 1 engine test, the touched tests above, and every other test that mounts the Hub screen):** all exit 0 except two:
  - `tests/provider-wire/runtime-ii-network-edge.tsx` fails `runtime_edge.fault_budget`: the known Hold below.
  - `tests/mounted-ui/v6875-hub-thread.tsx` is intermittent: see Holds.
- `tests/hub-execution/v6875-conversation-engine.ts` passes.
- `node --test scripts/quick-lane.test.mjs`: 17 pass, 0 fail.
- `node scripts/check-design-rules.mjs`: PASS.
- Bench-integrity registration tests (`permanent-suites`, `full-release-execution`, `qualification-efficiency`): pass.
- `npx tsc --noEmit -p .`: passes.

## Escalations for the one milestone run

- **E1:** `src/utils/bench/suites.ts` reads as a broad change (registration list), not as REGISTERED.
- **E3:** `src/utils/hub.ts` (Gate 1's change, still in the branch diff) is protected; 265 protected tests were selected.
- **E4:** selection 661 s against a 240 s budget; 214 ran, 69 deferred, including `tests/mounted-ui/v6875-hub-thread.tsx` and `tests/planner-routing/decisioning-provenance.tsx` ("test file changed") and several that import or read `HubWorkspace.tsx`. These were run alone (above).

## Holds

1. **`tests/mounted-ui/v6875-hub-thread.tsx` is intermittent (about 2 failures in 12 runs alone).** When it fails, the process dies with an uncaught `TypeError: Cannot read properties of undefined (reading 'settings')` thrown from `fullSendState` via `spendingAuthority`, `jobCeilingHit`, `runJob`, after the first three checks have passed (during the peek/dock/room check). Reading: a background `runJob` continues after the test has torn down or replaced the job, so it reads a job that no longer exists. Not investigated further and not fixed (test files and non-test source are out of scope for this close-out). This needs a builder fix before the milestone run: the test should stop or await its job, or `runJob` should tolerate a vanished job.
2. **`tests/provider-wire/runtime-ii-network-edge.tsx` fails `runtime_edge.fault_budget`** ("Expected actual to be strictly unequal to ..."). It fails identically on the Gate 0 tip `a2c5d190`, so Gate 2 did not cause it. It likely relates to Gate 0's two-sends retry rule (F3), but that is unconfirmed. What is unknown: whether the test's expected send count needs to change or the retry rule is wrong.

## Notes for Ty

- **(a) Team is kept as a trailing tab** so its contents stay reachable until Gate 4 turns it into a sheet.
- **(b) On the Task Inspector and the worker popover, the old settings are now one click away behind "Settings".** The face shows the conversation first.
