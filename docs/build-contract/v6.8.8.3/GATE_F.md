# v6.8.8.3 Gate F - practice and playbooks: PROBE FIRST (the probe and the pieces it needs; the rest is not built)

**Status: built on Linux, not proven on Ty's Mac.** Builder's commit `d165c856` (the probe and its pieces); tests and this report are on top of it. **Gate F is "probed, not built" beyond the first slice, on purpose (house rule 15):** the plan says to probe first and, if `practice-0` fails, to stop. It has not run on Ty's Mac, so what depends on its answer is not built.

## Ty's step (about 5 min)

1. Pull and restart (no `npm install`).
2. Run `npm run probe -- --stage practice-0 --sha <tip>`. No owner step and no spend: it builds LocAI Browser if needed, starts it with loopback pages allowed, serves the made-up practice parking site on `127.0.0.1`, and drives three randomised runs with the host's own playbook loop, never bringing the browser forward and never pressing the commit step. It reads which app is in front before and after.
3. The receipt (posted to issue #101, read with `npm run probe:verify`) says `RUNS_UNATTENDED` (pass), `FOCUS_STOLEN` or `DID_NOT_COMPLETE`, with runs completed, steps, time, whether focus was stolen, whether the window became visible or active, and owner-input pauses. **That receipt decides whether the rest of Gate F is built.**

## What was built

- **The practice site** (`scripts/tai-native/practice-site.mjs`): a made-up airport parking site on a loopback port, every page headed "Practice only" (`PRACTICE_NOTE`). The three scenarios of the parking rehearsal (`hands/pilot.ts`): a standard booking, an owner hand-off (sign-in), and a lost confirmation. **Randomised from a seed** (`practiceRun`, deterministic: the same seed gives the same run): dates that cross a month end, the preferred lot sold out (the trip's lot is then the fallback), a price or a date on the review page that differs from the trip, buttons with other names, and an extra confirmation step. The trip is a synthetic `TripDraft` (the shape of `tripPreparation.ts`: a stand-in site, airport `PRC`, vehicle `PRACTICE-CAR`); none of Ty's data is used. The flow is plain GET forms, so every step before the last is an Interact step; "Pay and book" and the sign-in form are POSTs, and **the site answers any POST with 405**: it commits nothing, as `commitRules.ts` refuses it in code anyway. `practicePage` builds each page; `practiceHandler` serves GET only.
- **The playbook format** (`PARKING_PLAYBOOK`, `playbookProblems`): steps are `{ intent, target: { role, label }, action: press | type | select | scroll, valueFrom: tripDraft.<field>, verify, tier: read | interact | commit }`. Intent checkpoints, not selectors (the dates match the trip, the right lot, the total before commit). `playbookProblems` refuses a step with no intent, a target without a role and a label, a label that is a selector, an action or tier outside the lists, a `valueFrom` that is not a TripDraft field, and **a commit step that is not the last step**. The stock playbook is valid. The path for a stored playbook (`.locai/tai/playbooks/<task>.json`) is named; nothing writes there yet.
- **The host loop** (`scripts/tai-native/practice-run.mjs`, `followPlaybook`): observe, find each step's control by role and label (exactly one, enabled), act through LocAI Browser, verify the checkpoint, and **stop at the commit step: it is found but never pressed.** It reads the page's own text and checks the total, the dates and the lot against the TripDraft; on a run where the site shows a different price or date it must catch it (`STOPPED_MISMATCH_CAUGHT`). The hand-off scenario stops at the sign-in and hands it to Ty (`HANDED_TO_TY`); a password is never typed. LocAI Browser's `stale-observation` (the owner moved something) pauses it (`OWNER_INPUT`) with no retry. A missing label stops it (`LABEL_NOT_FOUND`).
- **Probe stage `practice-0`** (`scripts/probe/probes/practice0.mjs`, `probe-list.json`: `kit-self-check`, `practice0`). **It passes on the Linux twin** (`createNativeSupervisor({ mode: 'fixture', browserLoopback: true, platform: 'linux' })`): `RUNS_UNATTENDED`, with `runs` 3, `completed` 3, `steps` 20, `commitPressed` false, `sitePosts` 0, `focusStolen` false, `appActive` false, `windowFocused` false, `ownerInputPauses` 0, and per run `run1Completed` to `run3Steps` (6, 7 and 7 steps) and the time (about 150 ms in all on the twin). Its 21 metrics fit the receipt (at most 64, valid names; the test builds the receipt and checks every metric survives). **That is a Linux twin: it says the loop and the site work, nothing about LocAI Browser's real window on Ty's Mac.** The twin reports `windowVisible: true` (the probe fails only on focus taken, not on visibility); the real answer for a window that is never brought forward is exactly what Ty's run shows.

## NOT built (waiting for `practice-0`'s receipt from Ty's Mac)

- the launcher serving the practice site (`practiceHandler` exists; nothing mounts it at `/practice/` yet);
- practice in sleep (one or two randomised scenarios a pass, yielding when a conversation starts, never in Ty's browser profile);
- the model choosing a control when a label does not match (a typed choice, with the host validating each step through `validateTag`);
- playbook changes proposed from a step trace, with replay on three held-out scenarios (kept only if the failing one now passes, the held-out ones stay green, and steps and retries do not grow);
- the change kind `playbook` applied, with Undo, the announcement and the watch. **Only the kind's name is allowed** (`ALLOWED_CHANGES` in `sleep.mjs` has `playbook`); nothing writes one;
- the practice pass rate in the sleep history. **The history already has a `practice` field on every pass; it is always empty**, and `SleepHistory` shows it only when it is not.

If `practice-0` fails on the Mac, Gate F stays "probed, not built" and the closing report says so (PLAN: stop Gate F, report, go to Gate Z).

## Tests

New (behaviour only): `scripts/tai-native/practice.test.mjs` (9; script tests, run with `node --test`):
- `practiceRun` is deterministic per seed and varies across 200 seeds (month ends, sold out, mismatch price and date, extra step, renamed buttons), and the trip is synthetic;
- `practicePage`: "Practice only" on every page, plain GET forms with the run's own button names, a sold-out lot, a price and a date mismatch on the review page, POST forms only for sign-in and pay, and what a query carries is escaped;
- the site serves GET and **refuses POST with 405** (and 404 elsewhere), the hits record it;
- `playbookProblems`: `PARKING_PLAYBOOK` is valid; a commit step must be last; a label is not a selector; every other shape fault is named with its step number; and `stepValue` and `findControl` (not found, ambiguous, disabled, the right lot's button);
- `followPlaybook` against the browser twin: standard runs (several seeds, including sold out and an extra step) **stop at the commit step with the numbers matched, the commit never pressed and the site's `hits` with no POST**; a mismatch run (price and date) is caught, and a run that claims no mismatch on a page that has one is `CHECKPOINT_WRONG`; the hand-off stops at the sign-in with no password typed; owner input (`stale-observation`) pauses it; and the other stop codes (`OPEN_…`, `OBSERVE_FAILED`, `ACT_…`, `LABEL_NOT_FOUND`, `PLAYBOOK_INVALID`, `PLAYBOOK_ENDED_WITHOUT_STOP`);
- the probe returns `RUNS_UNATTENDED` on the twin, is `not-run` off the Mac and off the twin, its metrics fit the receipt (at most 64, valid names, all numbers or flags, every one survives `buildReceipt`), and `practice-0` is in `probe-list.json`.

## Found, not changed

- On a real Mac the probe's `BUILD_FAILED` path calls `buildNative`, which throws (not returns) for a root with no `package.json`; harmless on a real checkout. **Default:** leave.

## Questions for Ty

None new. Run `practice-0`, and the rest of Gate F is built or marked not built from its receipt.
