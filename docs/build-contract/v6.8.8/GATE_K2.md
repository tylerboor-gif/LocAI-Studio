# v6.8.8 Gate K2: probe truth and cleanup - report

**Gate.** Gate K2: the probe tells the truth, and one cleanup. Branch `claude/zealous-lamport-joay5y`. Both slices are built: slice 1 (items 1 to 8) is pushed; slice 2 (item 9) is built in the working tree. The candidate is the branch tip.
**Not verified on Ty's Mac.** Nothing here is owner-Mac acceptance.

## 1. Run one step

- Cause: `probe.mjs` had no way to run a single step, so Ty walked past steps with nothing left to prove.
- Change: `npm run probe -- --stage <s> --only <step id>` (repeatable, or a comma list). The stage's set-up steps (`"setup": true` in the probe list: kit-self-check, locai-launcher, native-apps-build, os-build, senses-sdk27-build) still run. Every other step reads NOT RUN · NOT_SELECTED on the receipt. A step that is not in the stage stops the run before anything runs. Posting replaces the stage's earlier receipt for the same commit (use `--no-post` to keep it).
- Files: `scripts/probe/probe.mjs`, `scripts/probe/kit.mjs` (`onlyProblem`, `isSetupStep`, `runStage` and `produceReceipt` take `only`), `scripts/probe/probe-list.json`, `docs/PROBE_KIT.md`.
- Test: `scripts/probe/open-1.test.mjs`.

## 2. Stage `open-1`

- Steps: kit-self-check, locai-launcher, native-apps-build, talk, talk-waits, light-facts, desk2-where-to-start, afm2-picture-compare. The old stages are unchanged.
- Test: `scripts/probe/open-1.test.mjs`.

## 3. The answer's time

- Cause: `turn-measures.mjs` `firstSoundMs` is the acknowledgment or the answer, whichever came first. On Ty's run turn 1 read 5,696 ms while the answer began 15.8 s after the reply started.
- Change: `talk-waits` reports, per scripted turn, `tNAckMs` and `tNAnswerMs` (from the same close as `tNWaitMs`), and each named wait on the answering record as `tNWait<Name>Ms` (for example `t1WaitRoutingDecisionMs`, summed by name). They share what is left of the receipt's 64 numbers, largest first per sentence, with `waitsLeftOut` counting what did not fit. `firstSoundMs` itself is unchanged (Health uses it).
- File: `scripts/probe/probes/talk-lib.mjs` (`sentenceAnswer`, `namedWaits`).
- Tests: `scripts/probe/k2-probe-truth.test.mjs`; `talk-1.test.mjs` unchanged and passing.

## 4. Side-by-side cannot pass empty

- Cause: `afm2-picture-compare` returned pass MARKED with looks 1 and answered, marked and right all 0. "Every answered answer is marked" held for zero.
- Change: a pass needs at least one marked answer per model. Otherwise the step is not-run with APPLE_DID_NOT_ANSWER, QWEN_DID_NOT_ANSWER, NO_MARKED_APPLE_ANSWER, NO_MARKED_QWEN_ANSWER or NO_MARKED_ANSWER_FROM_EITHER_MODEL. The Workbench row now carries `appleFailed` and one `appleError<Code>` count per error code (numbers only; the code is in the key name). APPLE_DID_NOT_ANSWER carries the detail `appleError` (for example GUARDRAIL_REFUSAL, or NOT_RECORDED). The wait also ends when Apple was put every look and answered none.
- Files: `scripts/probe/probes/afm2-steps.mjs`, `src/utils/tai/bench/pictureCompare.ts`.
- Tests: `scripts/probe/k2-probe-truth.test.mjs`, `tests/live-session/v688-k2-probe-truth.ts`; `afm-2.test.mjs` unchanged and passing. `tests/mounted-ui/v688-p0-workbench-today.tsx`: its expected row gained `appleFailed: 0`.

## 5. "Where do I start?"

- Cause: `desk2-where-to-start` counted only whole-desk looks. On `dc5be44f` the decision said "object" (decidedObject 1) and the step failed DECISION_SAID_NO_DESK_LOOK.
- Change: an attached object look made by the routing decision passes WHERE_TO_START_LOOKED_AT_OBJECT. The metrics `objectLooks`, `tookDeskLook` and `tookObjectLook` say which kind. A "what is this?" look does not count.
- File: `scripts/probe/probes/desk2-lib.mjs`.
- Tests: `scripts/probe/k2-probe-truth.test.mjs`; `scripts/probe/desk-2.test.mjs` (expected metrics gained the three keys).

## 6. Sides receipt

- Cause: `desk2-lib` counted six rejection reasons. On Ty's run, 44 of 53 tries had none.
- Change: it also counts `mostlyHand`, `blurry`, `sameView`, `nothingNew` and `noReasonFlag` (a try that found nothing and set no flag: "no-picture" sets none; crop-too-small is already in `tooSmall`). Every failed try now has exactly one place.
- File: `scripts/probe/probes/desk2-lib.mjs`.
- Tests: `scripts/probe/k2-probe-truth.test.mjs`; `scripts/probe/desk-2.test.mjs` (the old fixture try with no reason is now counted as `noReasonFlag` 1; expected updated).

## 7. Hand-over size

- Cause: `pictureFromDataUri` defaulted to `BRIDGE_MAX_PICTURE_BYTES` (200 KB), but one bridge request carries `INLINE_MAX_PICTURE_BYTES` (180 KB). A desk copy of 192 to 200 KB failed when handed to Apple. This is the failure P0 left open.
- Change: the default is the inline limit.
- File: `src/utils/tai/bench/applePicture.ts`.
- Test: `tests/live-session/v688-k2-probe-truth.ts`.

## 8. Cleanup

- (a) Cause: preflight failed on the branch tip; the claims `v688.p0.picture_exchange` and `v688.p0.workbench_and_today` were undeclared. Change: declared in `src/utils/bench/planIntent.ts`, with `v688.k2.probe_truth` for this gate's test. `tests/live-session/v688-k2-probe-truth.ts` is registered in `V688_REGRESSIONS` in `src/utils/bench/suites.ts`.
- (b) Cause: the Workbench picture picker (`ApplePictureTrial.tsx`) was a caret dropdown (the shared Select). Change: it is now the shared Segmented control in its one-line fill form, as the Apple Cloud card uses, with short names (Last look, Circle, Square, Word, Triangles, Arrow, Yours). File: `src/components/insights/ApplePictureTrial.tsx`.
- Test: `tests/mounted-ui/v6874-apple-picture-trial.tsx` (now asserts there is no caret dropdown, and the segment names).

## 9. One row per capability

Ty's directive (2026-11-20, the second version, which replaced the first): one row per capability on TAI › What TAI can do, and no row that contradicts itself.

**Cause.** `TaiReadersPanel` built its rows from `SettingRow` and `Toggle`; `TaiCapabilitiesView` built `tai-capability-row` by hand with raw `locai-pill` buttons. In the second list the Toggle set the capability switch (`setCapabilitySwitch`) while ConsentLine's "Turn off" called `nativeConsentDisarm`, so a row could read On, "Cannot run" and "LocAI: off" together (Find files did). Reminders and Mail had a row in both lists.

**Facts relied on** (`scripts/tai-native/consent.mjs`): `arm()` writes LocAI's own ledger only and never asks macOS, so no switch here raises a macOS prompt. Standing consent exists for exactly `STANDING_READS` (calendar-read, spotlight, reminders-read, mail-read, contacts-read, browser-read). Spotlight needs a folder; mail-read needs an account.

**Change.**
- (a) The shared `SettingRow` (`src/components/ui/index.tsx`) gained `chips` (a line under the label), `helpFull` (help at the row's full width) and `children` (a row's own notes at full width); CSS in `78-ui-blocks.css`. Both lists draw every capability with it, through the new `src/components/TaiCapabilityRow.tsx` (CapabilityChips, capabilityFacts, MacAccessNote, ledgerOf, standingReadOf, inTopList). The Refresh and cloud-banner raw pill buttons became the shared Button.
- (b) The six standing reads get one switch meaning "TAI may use this". It reads On only when the capability switch is set and standing consent is armed, so each row shows what was true before; opening the page changes nothing. On: consent is armed first (if refused, nothing changes), then the switch is set. Off: the switch is cleared first (TAI stops at once), then consent is disarmed. ConsentLine and its "Turn off" are gone. Web pages: one switch covers browser.open, web.search and web.fetch.
- (c) Find files: switching it on opens a sheet to choose folders (one per line, the shared TextArea and Buttons). It is On only once at least one folder is chosen; the row shows "N folders chosen" and a "Change folders" button.
- (d) Mail keeps its per-account switches as the way it is turned on; there is no master switch. "Turn Mail reading off" is gone; the last account off disarms and clears the switch.
- (e) Every other capability keeps one "enabled" switch. Its chip says how it runs (Asks first, Asks every time, Runs freely, Runs on its own). A refusal of LocAI's own (for example the Hub without limits) says "Needs setting up", and the facts say what is missing.
- (f) "Cannot run" appears only when macOS has not granted access (denied, not asked, restricted), in plain words. When macOS can still ask (not asked yet), the one button "Ask macOS for <X> access" (Calendar, Reminders, Contacts) does it, from Ty's click only.
- (g) A capability whose permission is a row in the top list (reminders-read, mail-read, contacts-read, browser-read: sense.reminders.read, sense.contacts.read, sense.mail.read, sense.mail.message, browser.open, web.search, web.fetch) is not listed again below. One LocAI needs keeps "Always on" with no switch.

**Files.** `src/components/TaiCapabilitiesView.tsx`, `src/components/TaiReadersPanel.tsx`, new `src/components/TaiCapabilityRow.tsx`, `src/components/ui/index.tsx` (SettingRow), `src/styles/78-ui-blocks.css`, `src/styles/75-v6862-capabilities.css` (the hand-built row rule removed), new `src/styles/92-v688-k2.css` (imported in `src/index.css`).

**Tests.**
- New `tests/mounted-ui/v688-k2-capability-rows.tsx` (6 proofs; all six fail on the old components and pass on the new): every row is the shared SettingRow and none is listed twice; no row reads On, Cannot run and Off together; one switch arms and sets, clears and disarms; Find files only with a folder; Mail by accounts, no master; Cannot run only for macOS, with the one ask button.
- New `tests/mounted-ui/v688-k2-capability-rows-layout.ts` (headless Chrome at 1440 and 2560 px; spawns `tests/support/capability-rows-layout/run.mjs`): shared SettingRow, chips on one line under the label, facts at full width under label and switch, control at the right edge, nothing spills, rows do not overlap, no sideways scroll, no raw pill, Cannot run only on the macOS-unasked row.
- Changed, none weakened: `tests/mounted-ui/v6862-capability-surfaces.tsx` and `tests/mounted-ui/v6875-gate8.tsx`. The Hub row's refused chip now reads "Needs setting up" (item 9f keeps "Cannot run" for macOS only); both also assert "Cannot run" is absent and still assert the reason is said.

**Owner proof.** None of its own: Ty sees it on TAI › What TAI can do after pulling. Not verified on Ty's Mac.

## Tests that changed and why

- `tests/mounted-ui/v688-p0-workbench-today.tsx`: expected row gained `appleFailed: 0` (item 4).
- `tests/mounted-ui/v6874-apple-picture-trial.tsx`: asserts the Segmented control instead of a dropdown (item 8b).
- `scripts/probe/desk-2.test.mjs`: expected metrics gained three keys; the old no-reason try is counted as `noReasonFlag` (items 5 and 6).
- New: `tests/live-session/v688-k2-probe-truth.ts`, `scripts/probe/open-1.test.mjs`, `scripts/probe/k2-probe-truth.test.mjs`. No test was weakened.

## How to prove it

No owner step of its own. The proof is stage `open-1` after Gate U4: `npm run probe -- --stage open-1 --sha <tip>`.

## Verification

Slice 1 (items 1 to 8), Linux container:

- Typecheck: `npm run typecheck` exit 0.
- Build and boot check: `npm run test:quick -- --pre-push` ran the boot check (its build includes the typecheck): BOOT CHECK PASS, 62 views visited, 0 failed.
- Preflight: `node scripts/preflight.mjs` PREFLIGHT_METADATA_PASS (it failed on dc5be44f for the two undeclared P0 claims).
- Pre-push lane: every test it ran passed except `tests/mounted-ui/gallery-radial-preview.tsx`, which reads commit 94815e99 by `git show` and failed only because this shallow clone lacked it; with that commit fetched it passes (`node scripts/run-suites.mjs --suite mounted-ui gallery-radial-preview`). Four Swift simulations: NOT RUN (needs macOS), neither pass nor fail.
- Tests touched: `node --test scripts/probe/*.test.mjs` 406 of 406; `npm run probe:test` 118 of 118; `tests/live-session/v688-k2-probe-truth.ts`, `tests/mounted-ui/v6874-apple-picture-trial.tsx`, `tests/mounted-ui/v688-p0-workbench-today.tsx` pass.
- The sandbox Mac's CI verdict is read only if it has already landed; the builder never waits for it.

Slice 2 (item 9):

- Typecheck: `npm run typecheck` exit 0.
- Boot check: BOOT CHECK PASS (run by the pre-push lane; its build includes the typecheck), 62 views, 0 failed.
- Preflight: PREFLIGHT_METADATA_PASS. Design rules (`npm run check:design`): PASS.
- Pre-push lane: `npm run test:quick -- --pre-push` PRE-PUSH PASS: the boot check and 204 test files (3 NOT RUN, needs macOS); 397 test files left to the push for sandbox-ci.
- Tests touched: `v688-k2-capability-rows.tsx` (6 of 6; all six fail on the old components), `v688-k2-capability-rows-layout.ts` (headless Chrome, 1440 and 2560 px), `v6862-capability-surfaces.tsx`, `v6875-gate8.tsx`, `v688-gate-c.tsx`, `v688-gate-c-rail-layout.ts`, `v688-u1.tsx`, `v6862-verification.ts`, `v6873-memory-screen.tsx`, `v6861-voice-engines.tsx`, `v6866-look-sources.tsx`: pass.
