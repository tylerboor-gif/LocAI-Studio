# Gate U (session 3): one sticky row, one clear next step for every stopped job

Code push: commit b01c9640, on `claude/trusting-bardeen-2ywdhk`. CI: run 47165912024 on b01c9640, green (sandbox-ci VALID, 14 probes pass, quick lane 116 of 116). Nothing here was tried on Ty's Mac. Kickoff: Gate U in [SESSION_3](SESSION_3.md).

## What was asked

Ty's ruling: notifications left, buttons right, all on one row of the sticky bar. A stop's sentence must not push the buttons out of line. Remove "The Lead is planning" under the title. Right-justify the spend-limit selector. A no-change, stopped or blocked job each offers one clear next step. Carried: the two slowest tests, and the flaky `v6862-capability-surfaces.tsx`.

## What was built

- The sticky row is one line: "Needs you" on the left, the buttons on the right.
- A stop's or a decision's sentence now sits in the job's "Needs you" pill popover, with "Show me".
- A job whose publishing grant ended and a job whose tasks are blocked now get a pill. Cause: `needsYou()` (src/utils/hubShell.ts) emitted none for them, so their reason lived only in a hover text.
- "The Lead is planning" is gone from under the title while planning. The spend-limit selector is right-justified.
- A no-change job opens its decision at once, with no close. A blocked job's "Resolve N blocked tasks" opens the job state at Blocked.
- Carried, every assertion kept:
  - `owner-decision.tsx` 102 s to 6 s. Cause: eleven jobs each waited an 8 s runtime timeout; the runner now gets that verdict at once.
  - `gemini-surfaces-projects-ledger.tsx` 95 s to 1 s. Cause: a source scan ran RegExp.test on every line of 1,047 files under the evidence harness; an indexOf now skips lines that cannot match.
  - `v6862-capability-surfaces.tsx` flaky from two races. A fixed 40 ms wait is now a bounded wait for what the next line reads. A shutdown hang came from `scripts/tai-native/supervisor.mjs` `stop()` leaving an app that was still starting alive; the supervisor now withdraws the token, ends the process and tells the waiters. No test-side workaround. 40 of 40 runs, and 4 in parallel under load, pass.

## Tests

- `tests/mounted-ui/v6885-s3-gate-u.tsx` fails on 46997b6c.
- `scripts/tai-native/supervisor-stop.test.mjs` hangs on the old supervisor.
- Rule 19 rewrites: `v688-gate0b`, `v6875-say-it` (listed in TEST_DISPOSITION).

## What Ty should look at when he next opens a job

- The sticky row is one line: "Needs you" left, buttons right, on old jobs and new.
- Click the "Needs you" pill: the stop's sentence and "Show me" are there, not above the buttons.
- A job whose grant ended, or with blocked tasks, now shows a pill; "Resolve N blocked tasks" lands on Blocked.
- A job that changed nothing opens its decision straight away.
