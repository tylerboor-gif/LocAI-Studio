# v6.8.7.5 Gate 3b - report

**Verdict: Gate 3b (the corrective: one next step, unmissable; the right rail used for the job; the thread reads like a conversation; the artifact stage) is built and verified on Linux. Item 11 (first-open flicker) is a Hold. NOT RELEASED · NOT QUALIFIED. Nothing here is owner-Mac acceptance.** The screen was exercised by mounted tests in a DOM without layout, not looked at in a real window. Ty checks it by eye; no probe is needed for this corrective.

## What changed, by item

**A. One next step, unmissable**
- **1.** The primary button says what the status says: "Plan ready · waiting for your Go" pairs with "Go · est $0.24" (was "Approve & run"). With approval blockers it reads "Go · N blockers first" (greyed). A failed verification gives "Decide".
- **2.** A pulsing ring marks the one next thing to click (Plan, Go, Answer, Decide, Review / Accept, Open artifact), one at a time, from `nextStep` (`src/utils/hubNextStep.ts`) over the header's primary action (which comes from `jobActions`). The matching "Needs you" chip pulses for the selected job. A member's waiting question comes first (its Answer button pulses). Stop, Cancel and Reopen never pulse; a greyed button never pulses. Reduced motion gets a steady outline (`src/styles/84-hub-next-step.css`).
- **3.** A greyed send button says why in words beside the buttons, always visible ("Steer now: Nobody is mid-turn, so there is nothing to steer.").
- **4.** "To" defaults to the member who is mid-turn; to the Lead only when nobody is.

**B. The right rail is used for the job**
- **5.** The rail shows a Job panel when a job is selected (`src/components/HubJobPanel.tsx`): Next step (status sentence, the same primary button, approval blockers with their resolvers), Crew (one row per member; click opens that member's peek), Checks ("3 of 8 passed"; click opens Verification, or the success criteria before there is an artifact), Money (the same spend status, settled against the limit; click opens Spend details already open), Settings (How it runs / Spending / Crew and recovery; each opens the Job settings sheet at that section), an "Approved setup" row once the job has run (the read-only Retained setup), and Files with Open artifact. It replaces the generic tab note.
- **6.** Removed from the centre: the readiness row under the tabs (spent, plan summary, Acceptance, Recovery, Spend details) and the header's settings one-liner.
- **7.** The stage strip is hidden for a non-code job with two tasks or fewer (repairs do not count). Gate 4 replaces this rule. A small job reaches what the strip's Draft step offered (Retained setup) from the rail's Approved setup row; Team is the Team tab.
- **8.** Recovery advice ("No compatible worker — Lead is read-only") is a neutral note in the Job settings sheet's Crew and recovery section (`RecoveryNote`). The amber Recovery chip is gone with the readiness row.

**C. The thread reads like a conversation**
- **9.** Two or more passing checks in a row fold into one line ("11 checks passed · Show"); each failed check keeps its line.
- **10.** When checks failed and the job waits on Ty, the thread ends with a decision card: one sentence ("5 of 8 checks failed after 1 repair"), Repair again (with its estimate), Accept anyway, Open artifact (when the repair produced one). The header's primary is "Decide" and pulses; "Needs you" shows "checks failed · your call". Repair again is greyed with its reason at the repair limit. New commands: `hubCommands.repairAgain` and `hubCommands.acceptAnyway` (wrapping `requestScopedRepair` and `acceptDespiteWarning`, then continuing the approved run).

**D. The artifact stage**
- **11. HOLD.** See below. Nothing changed.
- **12.** Expand opens the artifact as a full-window sheet (the frame fills the sheet below its header, so the page does not scroll in a small box). Esc (or Collapse) closes the sheet only and focus returns to Expand; a second Esc closes the artifact as before. The same frame throughout (no reload).
- **13.** A permission request from the page (a paid model call) appears inside the stage, anchored at its top edge over the artifact, and pulses. It is no longer shown below the artifact (`RuntimeSessionPanel`'s own cards are off in the viewer; its stand-alone use is unchanged).

**E. Probe**
- **14.** `hub-talk` does not need an accepted job. Ready when the selected job is finished, stopped or paused for Ty's decision. Pass when go >= 1, steer >= 1, notesDeliveredOnce >= 1 and askReplied >= ask >= 1. End state and accept count are metrics only. Not-run code for a job still working: `JOB_NOT_ENDED` (was `JOB_NOT_FINISHED`). `docs/PROBE_KIT.md` updated.

## Hold - item 11 (first-open flicker of the chess artifact)

One focused look (`tests/artifact-runtime/v6875-artifact-stage.tsx`, case `v6875.gate3b.one_frame_load_per_open`): on the first open and on a second open, with and without five Host-line receipts landing, the viewer inserts exactly one iframe and sets exactly one document (srcdoc). Nothing reloads or remounts the frame; a receipt re-renders only the Host line. So the cause is not a frame reload and is not the Host line's receipts.

Not known: whether it is a layout loop (the frame's height follows the page's size reports while the stage height and scrollbars move around the Host line and Runtime panel appearing after load) or a first-load cost (the pinned bytes loading from storage, the reveal timing). Linux's test DOM has no layout engine and does not load frames, so neither can be measured here. Nothing was changed for item 11. Next step: a numbers-only row on the Mac of stage height and content-size reports per second during a first open.

## Tests that moved with the UI (each keeps what it asserts)

- `tests/mounted-ui/v6875-hub-shell.tsx`: the header's settings one-liner moved to the rail (items 5-6). The same facts (Advisory · target $2; one at a time · review at the end; the summary follows the Review choice) are asserted on the rail's Spending and How it runs rows, and the sheet opens from a rail row. "The settings rail carries no job settings" is unchanged.
- `tests/mounted-ui/mission-control-composition.tsx`: (a) the "stages ride the identity row" fixture has a third task (item 7). (b) The approval pill left the centre (item 6): the case asserts no pill and no approval details in the centre, Go still offered, label "Go · est $0.10" (item 1). (c) The layout-history case: the readiness-row assertions became "none of it is in the centre"; the rail versions (spend status with its ceiling, Spend details opening, "1 task to do" on the member row) are in `tests/mounted-ui/v6875-hub-next-step.tsx`. The "Retained failure" fixture has three tasks so its strip shows; "Environment hints" reaches Team through the Team tab (same view) because a job with no tasks shows no strip.
- `tests/mounted-ui/mission-control-polish.tsx`: the header-order fixture has three tasks (item 7).
- `tests/mounted-ui/hub-product-truth.tsx`: mounted with the settings rail; "the spend status is shown exactly once" is asserted in the rail's Money row and across the page; the approval resolvers are clicked in the rail (item 5).
- `tests/ui-honesty/approval-resolvers.tsx`: mounted with the rail; the resolver is found in the rail; the success criterion (owner acknowledgement) is reached through the rail's Checks row.
- `scripts/probe/hub-1.test.mjs`: the item-14 rule change. Accept no longer required; `NOTE_NOT_DELIVERED` now means no steer note was delivered once; `JOB_NOT_FINISHED` became `JOB_NOT_ENDED`; a new case covers finished / stopped / paused and an undelivered queued note.

## New tests (registered in `V6875_REGRESSIONS`, `src/utils/bench/suites.ts`)

- `tests/hub-execution/v6875-hub-next-step.ts`: pure logic: decision sentence and repair limit, next-step order, recipient and reasons, check folding, panel rows, strip rule, Needs-you decision, talk row end state.
- `tests/mounted-ui/v6875-hub-next-step.tsx`: the real Hub with the rail: Go label and pulse (and chip), reduced-motion CSS, the Job panel rows and what each opens, what left the centre, strip rule and Approved setup, To follows mid-turn, reasons in words, checks fold, decision card, Accept anyway, repair limit.
- `tests/artifact-runtime/v6875-artifact-stage.tsx`: full-window Expand, Esc and focus, permission overlay at the top of the stage, one frame load per open (the Hold's evidence).

## Files

New: `src/utils/hubNextStep.ts`, `src/components/HubJobPanel.tsx`, `src/styles/84-hub-next-step.css` (imported in `src/index.css`), the three tests above.
Changed: `src/utils/hubShell.ts`, `src/utils/hubCommands.ts`, `src/utils/hubProbeRows.ts`, `src/components/HubShell.tsx`, `src/components/HubThreadView.tsx`, `src/components/HubJobSettings.tsx`, `src/components/HubSpendStatus.tsx`, `src/components/RuntimePanel.tsx` (`RuntimePermissionOverlay`), `src/components/ArtifactViewer.tsx`, `src/components/HubWorkspace.tsx` (hooks and calls; the readiness row's markup deleted), `scripts/probe/probes/hub-talk.mjs`, `docs/PROBE_KIT.md`, `src/utils/bench/suites.ts` (registration).
Untouched: `src/utils/hub.ts`, workflows, the grid, the quick lane's selection, `docs/TEST_DISPOSITION.md`.

## Test results (Linux)

- **Quick lane (`npm run test:quick`): ESCALATED, not a pass.** Verdict line: "ESCALATED: the tests that ran passed, but this change needs a milestone run (E1, E4). Not a pass." 71 changed files; 215 protected tests ran, 76 deferred (selection 698 s against a 240 s budget). No test file FAILED. The only FAIL lines are three "NOT RUN: Swift toolchain missing" assertions (needs macOS); `tests/live-session/tai-senses.ts` and `tests/live-session/v686-mic.ts` are NOT RUN (macOS).
- **Run alone, all exit 0:** `v6875-hub-next-step.ts`, `v6875-hub-next-step.tsx`, `v6875-artifact-stage.tsx`, `v6875-hub-shell.tsx`, `v6875-hub-shell.ts`, `v6875-hub-thread.tsx`, `mission-control-composition.tsx`, `mission-control-polish.tsx`, `hub-product-truth.tsx`, `approval-resolvers.tsx`, `viewer-stage.tsx`, `runtime-ii-live-wiring.tsx`. All eleven files in `tests/bench-integrity/` also pass alone (including `permanent-suites`, `full-release-execution`, `qualification-efficiency`).
- `node --test scripts/probe/hub-1.test.mjs`: 7 pass, 0 fail. `node --test scripts/probe/*.test.mjs`: 337 pass, 0 fail.
- `node scripts/check-design-rules.mjs`: PASS. `npx tsc -b --pretty false`: clean.
- **Sandbox CI (self-hosted Mac, NOT release):** run 116 on `f982117c` was still queued when checked; no conclusion has landed for `f982117c` or later. Nothing was dispatched.

## Holds

- **Item 11** (first-open flicker): cause not named; see above. Next step is a numbers-only Mac row.

## Notes for Ty

- Next is your by-eye check of Gate 3b in the real window (the pulse, the rail's Job panel, the thread, Expand). Then Gate 4. No probe is needed for this corrective.
