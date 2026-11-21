# v6.8.8 Gate K2: probe truth and cleanup - report

**Gate.** Gate K2: the probe tells the truth, and one cleanup. Branch `claude/zealous-lamport-joay5y`. Slice 1 (items 1 to 8) is built and pushed by the builder (candidate: the branch tip). Item 9 is in progress.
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

In progress (second slice).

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
