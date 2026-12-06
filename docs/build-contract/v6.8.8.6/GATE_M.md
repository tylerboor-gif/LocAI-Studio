# v6.8.8.6 session 4 — Gate M: what Ty reads in the morning

Base: `6b2ec3f0` (Gate S). Branch `claude/exciting-lovelace-bouhrn`. Pushed `[skip ci]` at `c2bdc3f6`, together with Gates D and E (they share `sleep.mjs` and `memory.mjs`; see [GATE_D](GATE_D.md)). Built and checked on Linux; the probe stage and the command have not run on Ty's Mac.

## What the kickoff asked

`night-1`: a dry read (no model call, counts and codes only, nothing personal) of each pass since the last time it ran, plus memories made and how many of his conversations the noticer took in or skipped as scripted. One heavy pass on request, with the same caps, that waits, says how long it took and how many private-cloud calls it used, and never runs while a conversation is live. The same facts for the last night in words on Check-up › Health › Sleep, in the existing blocks.

## What was found

- The probe kit already had the dry-read pattern: a stage of probe parts reading `GET /tai/diagnostics/g0?part=...` through `g0-lib.mjs` `runPart`, results as counts, booleans and codes (at most 64 metrics, names `^[a-z][a-zA-Z0-9_]{0,47}$`).
- The noticer's scripted skips were recorded (`memory.mjs` `scriptedSession` writes a `skipped` row to the learned log), but nothing counted conversations taken in against skipped. `noticeLog()` holds only sessions that were processed.

## What was built

- `scripts/tai-store/nightReport.mjs` (pure; a `.d.mts` beside it). Over the last 24 hours: per pass, the steps, changes, private-cloud calls, yields, whether it finished, whether the heavy step ran and its stop code, and the top 3 not-kept codes; totals; changes by kind; memories made by source and kind (handover notes excluded); the noticer's conversations taken in against skipped (by code) and skipped as scripted (`memory.mjs` `scriptedSkips`). Counts and codes only, at most 64 metrics. A value that is not a code (spaces, punctuation) counts as `other`, so free text never reaches a metric name.
- Probe stage `night-1` = `kit-self-check`, `locai-launcher`, `night1` (`scripts/probe/probes/night1.mjs`, reading `GET /tai/diagnostics/g0?part=night`; entries in `scripts/probe/probe-list.json`). About 1 minute, no owner step, 0 private-cloud calls.
- `node scripts/sleep-heavy.mjs` (`scripts/sleep-heavy.mjs`) calls `POST /tai/sleep/run-now {heavy:true}`. It waits with no time limit of its own and prints how long it took, the private-cloud calls, and what the heavier step did. It does not run during a live conversation, while paused, or with idle work off (it says why). A conversation that starts meanwhile stops it. A requested pass mines even when nothing new arrived; candidates already tried are still skipped (question 12).
- Check-up › Health › Sleep: a "The last 24 hours" block in words (`nightWords`), in the existing `ins-sub` and `ins-fine` blocks, above the history. No new layout.

## Tests

- New: `scripts/tai-store/night-report.test.mjs` 16/16; `scripts/probe/night-1.test.mjs` 3/3; `scripts/sleep-heavy.test.mjs` 5/5. `tests/live-session/v6886-s4-gate-em.ts` (7/7) covers the page side of Gates E and M. All pass; `src/utils/bench/suites.ts` registers it.
- Rule 19: the night report's not-kept assertion was updated when `code()` began to count a non-code value as `other` (row in `docs/TEST_DISPOSITION.md`).
- `npx tsc -b` clean; `node scripts/preflight.mjs` passes (it first reported only the then-unregistered `v6886-s4-gate-em.ts`).
- The planned-intent file needs no change: the Gate S and Gate M ids are not declared there, and the preflight lists undeclared claims as inherited, not as a problem.

## Not built or not verified

- The command and the probe have not run on a real launcher with real passes. The time of `node scripts/sleep-heavy.mjs` is an estimate (5 to 12 minutes) until Ty runs it.
- `night-1` reads a store with little in it: Ty has not used her for days, and probe conversations are skipped by her memory-making on purpose, so zeros are expected, not a fault.

## Questions for Ty

| # | Question | Default taken |
|---|---|---|
| 12 | Should a requested heavy pass mine even when nothing new arrived? | Yes |

## The command is `node scripts/sleep-heavy.mjs`, not an npm script

The CI Mac's green run 47609892175 on `44b6bf2f` passed all 273 quick-lane files, but the lane read NOT RUN `ESCALATED`: an
npm script line in `package.json` is a broad change (E1, the milestone lane), and the two new type declarations
(`memoryUse.d.mts`, `nightReport.d.mts`) were reached by no test (UNCOVERED). The script line is gone (`package.json` is as
it was at session start); Ty runs `node scripts/sleep-heavy.mjs`. Each declaration file now has a test that reads it by path
and checks that it declares every export of its module (`gate-d-evidence.test.mjs`, `night-report.test.mjs`).
