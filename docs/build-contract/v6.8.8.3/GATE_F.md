# v6.8.8.3 Gate F - practice and playbooks: built

**Status: built on Linux, not proven on Ty's Mac.** The probe `practice-0` passed on his Mac, so the rest was built. Its on-device check on his Mac is `practice-1`.

## History (probe first)

The first slice (`d165c856`) was the practice site, the playbook format, the host loop and the probe `practice-0`. It stopped there on purpose (house rule 15).

Ty's `practice-0` receipt on `b34c2d7c`: `RUNS_UNATTENDED`, 3 of 3 runs, 20 steps, 2.1 s, focus never stolen, the commit step never pressed, 0 site posts. It was INVALID only because the report gave him a wrong typed SHA. The planner said use it.

## Ty's step (about 5 minutes)

Pull and restart (no `npm install`), then:

```bash
npm run probe -- --stage practice-1 --sha $(git rev-parse HEAD)
```

It runs on device only. There is no private-cloud call, and it makes about 16 on-device picks at most.

## What was built (`a34af8ff`, `e004bdee`)

- **Stored playbooks.** `.locai/tai/playbooks/<task>.json`. The stock playbook is used until practice changes it. A stored one is validated (`playbookProblems`). Steps may carry other labels.
- **A model pick when a label is missing.** When a step's label is not on the page, Apple's on-device model picks among the page's controls of that role. It is a typed choice. The host validates it: the pick must be one of those controls, and for a row's button it must be the trip's own row. Each pick counts as a retry.
- **Practice in sleep.** One or two randomised runs every pass.
  - Each run uses a LocAI Browser instance of its own (`open -n`, never brought forward) on a loopback port the launcher serves. It never touches Ty's browser or a real site.
  - Practice yields between runs when a conversation starts.
- **A proposal from a failure.** When a run fails or needs more than 2 picks, the private cloud reads the step trace (made-up site names only). It may propose one more label for one step. The label must be grounded: a name that step saw. It never proposes one for the commit step.
- **Replay.** The failing run plus 3 held-out runs. The change is kept only if the failing run passes, the held-out runs pass, and steps plus retries do not grow.
- **The change.** Kind `playbook`, with Undo (it restores the playbook from before; refused if the playbook changed since), the announcement, and the watch. The watch is the pass rate over the next 6 runs; the watchdog undoes the change if the rate drops. A watch's reverted verdict is no longer overwritten.
- **The history.** The practice pass rate shows in the Sleep history.
- **Quiet passes** still practise but make no proposal. This keeps G0.2's rule of no private-cloud call on a quiet pass. It is deliberate.
- **Probe `practice-1`** (`scripts/probe/probes/practice1.mjs`): on device only, no private cloud.
- A step's default label counts as known, so a stock label is never proposed again.

## Tests

- `scripts/tai-native/practice.test.mjs` (extended): the playbook format, stored playbooks, the host loop with a missing label and the validated pick.
- `scripts/tai-store/sleepPractice.test.mjs` (new): the practice pass, yielding, the proposal's grounding, replay, keep and refuse rules, Undo, the watch.
- `tests/live-session/v6883-gate-f.ts` (new, 2 checks): the pill's words for a playbook change, and for one the watch undid.
- Related: `v6882-gate-f.ts` and `v688-p1b-turns.ts` were updated for the new sleep path.
- Run on `e004bdee`: `v6883-gate-f` 2 of 2; the quick lane passed (see [GATE_G](GATE_G.md), G5).

## Not built, not in .3

Real sites, watch-me capture, and mining takeovers (PLAN).

## Found, not changed

On a real Mac the probe's `BUILD_FAILED` path calls `buildNative`, which throws (not returns) for a root with no `package.json`. Harmless on a real checkout. Default: leave.

## Questions for Ty

None new. See `RESUME.md` for the one open question (G4).
