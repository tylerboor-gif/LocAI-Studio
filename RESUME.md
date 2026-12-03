# v6.8.8.5 "Intake": session 3 — Checkpoint 3 (NOT RELEASED)

## Ty's steps (Checkpoint 3)

Detail: [GATE_C](docs/build-contract/v6.8.8.5/GATE_C.md). Gate C's CI run 47168451415 on `b062d48a` was still running when this was written; start only once the planner says it is green. If a step fails, stop and send it. Never type a SHA.

A "private-cloud call" below means Apple's Private Cloud Compute, which LocAI counts in `.locai/tai/pcc/usage.jsonl`. Marked "from code" is read from the code; "estimate" is not measured.

1. Pull `claude/trusting-bardeen-2ywdhk` in GitHub Desktop. Quit LocAI and start it again. No `npm install`: `package.json` and `package-lock.json` did not change. $0.

2. TIA gathers gemini-4-neon's facts. Hub > Squad > New models > gemini-4-neon > "Ask TIA to gather the facts". She looks up every fact except one you entered or confirmed yourself, which she keeps as it is; the list below is what she finds for the ones she looks up.
   - You should see: a working line on the card ("Searching for…", then "Reading…" with the page), then the facts: input Text, Image, Video, Audio, PDF; output Text; context 1048576; longest reply 65536; levels low, medium, high, xhigh; default high; temperature ignored in range; function calling yes; structured output yes.
   - Prices $3.00 input, $15.00 output, $0.15 cached are offered to you with their page and wait for you to confirm; none is filled in for you.
   - Six facts stay unknown, each with its reason: thinking, hosted tools, call restrictions, tool prices, aliases, retirement. If any other fact says "no page loaded" or has no reason, stop and send it.
   - Cost: web searches and page reads $0, paid cost $0. Private-cloud calls: 0 (from code: each lookup is one typed question to Apple's on-device model, `appleAsk` in `src/utils/tai/analyst/live.ts` through `senses appleModel decide`; that path never reaches Private Cloud Compute, whose calls come only from `scripts/locai-pcc-service.mjs` and are logged only there). On-device asks: at most 18, one per fact with passages (from code: `preparePacket` in `src/utils/tai/analyst/packet.ts`, `asked` counts them). Searches: five, one per group (a group that loaded no page is read once more).
   - Then confirm each price and mark gemini-4-neon ready (needed for step 3).

3. A job started by voice. After step 2, with gemini-4-neon confirmed and marked ready, say aloud to TIA: "Integrate gemini-4-neon with the Hub." If it is not ready she says what is left and starts nothing.
   - Check: one sentence starts one job (not two, even if she re-reads the turn); the job's brief file, acceptance lines and repository match the card's "Integrate 1 with the Hub" (same brief, not only your spoken words).
   - Open the job in the Hub; it shows its estimate before Go. Cost: estimate about $1.9 for a fresh Neon job at a $5 limit (from GATE_0_S3 and the Gate 0 steps below; job_mx7mlc44_6mv6 cost $1.07 per pass). Press Go only if you want the job to run; otherwise stop at the estimate, $0.
   - Private-cloud calls: 0 for the start itself (from code: the routing decision is Apple's on-device model; a Hub action's reply is the Hub's own sentence from `taiHub.startFromWords`, said by `hybridBrain` without the deep seat, so nothing goes to Private Cloud Compute). Any other turn in the conversation goes to whichever deep seat you have set; if that is Private Cloud Compute, each such turn is one call.

4. The two-model job. SESSION_3.md does not define it; this is my reading: the Gate B job that integrates two detected models in one job ([GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md) step 4: Carbon and Hydrogen, or any two chat models not "Wired in"; "Integrate 2 with the Hub" > Start > Go). Skip it if you have run it.
   - Cost: the Hub shows the estimate before Go. GATE_0_S3's range for two models is $1.9 to $3.9 for four to eight writer turns before repairs, and about $1.9 to $3.8 more for two repairs (estimates; GATE_B's older $10.86 estimate came before the Gate 0 rule that reads the cache). Set the spend limit to $5 or more as the Hub's estimate says. Private-cloud calls: 0 from the job's own code path (the job runs on its own models, not Apple's cloud); not measured.

## Gate 0 retest (if not done yet)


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

## New to look for (Gate 0)

- The stop says what Continue does.
- "Give it N more turns" on a task that reports work left.
- "Waiting on your CI Mac · run N" in the header and the Crew tab.
- "Renew the publishing grant".
- Estimates closer to what jobs cost.

## Status

- Gate 0 (session 3): pushed `46997b6c`; its CI run 47148307421 failed only on a full CI Mac disk (fixed in `e3260b4b`), then run 47150934677 failed 10 files on a real bug (the Web Lock was taken per lease, so a page refused itself; Node 24 on the CI Mac has Web Locks, this container's Node 22 does not), fixed in `ce79d42a` + `98e93559` and proved by focus runs 47158183143 and 47161713196 (12/12, typecheck clean; a focus run is not a gate's green); full run 47163028692 on `b3aec46b` green (364 of 364 quick-lane files, every probe). Nothing verified on Ty's Mac; the Web Lock has never run in Ty's Chrome before his retest. [GATE_0_S3](docs/build-contract/v6.8.8.5/GATE_0_S3.md).
- Gate U (session 3): pushed `b01c9640`, CI green, run 47165912024; nothing verified on Ty's Mac. [GATE_U](docs/build-contract/v6.8.8.5/GATE_U.md).
- Gate C (session 3): built `b062d48a`; CI run 47168451415 TO FILL IN (running when this was written); nothing verified on Ty's Mac. [GATE_C](docs/build-contract/v6.8.8.5/GATE_C.md).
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
