# v6.8.8.5 "Intake": session 3 — Gate 0 ready to test (NOT RELEASED)

## Ty's steps (Gate 0 retest)

Detail: [GATE_0_S3](docs/build-contract/v6.8.8.5/GATE_0_S3.md). If a step fails, stop and send it. Never type a SHA.

The pull also brings Gate U (the job's sticky row on one line, a stop's sentence in its "Needs you" pill), whose own CI run starts with it; Gate 0's steps do not depend on it.

1. Start the CI VM (runner `locai-sandbox`). Pull `claude/trusting-bardeen-2ywdhk` in GitHub Desktop. Quit LocAI and start it again. No `npm install`: `package.json` and `package-lock.json` did not change in this push. $0.

```bash
npm run dev
```

2. Continue `job_mx7mlc44_6mv6` (Integrate gemini-4-neon). Open it in the Hub. Its stop says LocAI was closed or reloaded while a task ran (that is how this build reads the old run's end), and the button reads "Continue": it says it continues writer task 1 from its notes (turn 2 of 4). Press Continue once; it releases both writer tasks. If the header instead reads "Renew the publishing grant" (the grant set at approval ends about 5:09 pm ET today), press it and approve the macOS dialog; the job then continues by itself. You may walk away: the lease now holds in a hidden or minimized window. Expected: writer 1 then writer 2 continue from their notes, a new commit goes on top of the one already pushed, the header reads "Waiting on your CI Mac · run N" while CI runs (no model is working then, nothing spent), then the draft pull request. Cost: spent so far $1.11 of the $5 limit; each writer turn cost $0.47 to $0.49 on 12-03, so two to four more writer turns cost about $1 to $2, total about $2 to $3, inside $5. If a stop says "Give it N more turns", press it (each turn about $0.48).
   - 2b. If it cannot continue, say what it shows and run a fresh Gemini 4 Neon job at the $5 spend limit: Hub > Squad > New models > gemini-4-neon > Integrate with the Hub > Start > Go. The estimate is now about $1.9; job_mx7mlc44_6mv6's real cost per pass was $1.07.
3. Send the planner the pull request link before merging. $0.
4. Export the job's diagnostics, pass or fail: Hub > the job > Export diagnostics > Export safe diagnostics. $0. If a step fails, stop and send it.

Session 2's Checkpoint 2 steps (the two-model job and the rest) are in [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md).

## New to look for

- The stop says what Continue does.
- "Give it N more turns" on a task that reports work left.
- "Waiting on your CI Mac · run N" in the header and the Crew tab.
- "Renew the publishing grant".
- Estimates closer to what jobs cost.

## Status

- Gate 0 (session 3): pushed `46997b6c`; its CI run 47148307421 failed only on a full CI Mac disk (fixed in `e3260b4b`), then run 47150934677 failed 10 files on a real bug (the Web Lock was taken per lease, so a page refused itself; Node 24 on the CI Mac has Web Locks, this container's Node 22 does not), fixed in `ce79d42a` + `98e93559` and proved by focus runs 47158183143 and 47161713196 (12/12, typecheck clean; a focus run is not a gate's green); full run 47163028692 on `b3aec46b` green (364 of 364 quick-lane files, every probe). Nothing verified on Ty's Mac; the Web Lock has never run in Ty's Chrome before his retest. [GATE_0_S3](docs/build-contract/v6.8.8.5/GATE_0_S3.md).
- Gate U (session 3): pushed `b01c9640`, CI green, run 47165912024; nothing verified on Ty's Mac. [GATE_U](docs/build-contract/v6.8.8.5/GATE_U.md).
- Gate C is next in this session ([SESSION_3](docs/build-contract/v6.8.8.5/SESSION_3.md)).
- Session 2 (Gates 0, R, B): CI green, run 47018737811 on `f9e61e91`. Session 1: all green. See [BUILD_STATE](BUILD_STATE.md).
- v6.8.8.4 is merged to `main` at `bad3468c` and is the base.

## Questions for Ty

Each has the builder's default. Q6 to Q9 from session 2 stand (detail in [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md)): keep one-passed-one-failed offering no draft; keep "unknown" blocking Mark ready; no default spend limit growth with models.

- Q10. TIA speaks up about a new model under "Important". Default: yes, once per model.
- Q11. The repair prompt does not filter a done model's failure lines. Default: leave for session 4.
- Q12. A start TIA hears with no turn id is matched by its words: the same words twice within two minutes give back the first job, not a second. Default: keep.

## Carried

- `src/pages/Releases.tsx` (v6.7-era release note, a shipped string) still names `LocAI_ARCHITECTURE`; changing it is a src/ behaviour edit.
- `scripts/plan-evidence-retirement.py` (manual workflow `evidence-retirement-plan.yml`) did not run clean: the container blocks its `gh release download` (GraphQL), and with the manifest fetched over REST it still stops at the exemption hash check for `src/utils/bench/report.ts`, the same on `main` at `bad3468c`. Not caused by this branch.
- Gate B's own list: [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md) "Carried".

## Continue here

- Session 3 is next. It is written by the planner after Checkpoint 2.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md` and `docs/build-contract/v6.8.8.5/PLAN.md`. v6.8.8.5's folder is `docs/build-contract/v6.8.8.5/`; PLAN.md is the plan. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Never the quick lane in the container; the CI Mac is the lane.
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Superseded gate reports and older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.4/docs/build-contract
