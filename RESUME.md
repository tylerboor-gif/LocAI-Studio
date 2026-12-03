# v6.8.8.5 "Intake": session 4 in progress (NOT RELEASED)

## Ty's steps: a fresh Gemini 4 Neon job

Detail: [GATE_0_S4](docs/build-contract/v6.8.8.5/GATE_0_S4.md). If a step fails, stop and send it. Never type a SHA. A "private-cloud call" is a call to Apple's Private Cloud Compute, which LocAI counts in `.locai/tai/pcc/usage.jsonl`.

0. Gate 0 (run 47212924038) and Gate M (run 47218995995) are green. Pull now: the Neon job is told to write Gemini 4 Neon once, as one record in `src/data/geminiArgonContract.ts`, plus its request-shape test. Pull `claude/trusting-bardeen-2ywdhk` in GitHub Desktop. Quit LocAI and start it again:
   ```bash
   npm run dev
   ```
   No `npm install`: the package files did not change. Paid $0; private-cloud calls 0.

1. Hub > Squad > New models > gemini-4-neon > "Integrate with the Hub" > Start. Look at the estimate before Go. Set the spend limit to $5 (one raise later carries the seat wallets with it). Go. Paid: estimate $1 to $3 (an estimate: the last Neon run spent $3.39 over 8 writer turns without finishing, writing 11 files; this one writes one record and a test; turns cost $0.16 to $0.52). Private-cloud calls: 0 (the job runs on its own seats).

2. Expected new behaviour to look for:
   - A writer's report ends with REMAINING (its own work) and FOR LATER (other tasks' work, checks it cannot run). The task finishes when only FOR LATER is left.
   - A writer that changes nothing for two turns stops with "Accept what is written" first.
   - At the turn limit the stop offers Accept / Hand the rest to ... / Send the rest to the Lead / more turns / Stop.
   - "Show me" in the Needs-you popover goes to the task.
   - A raised spend limit raises the seat's wallet too; no "Estimated $2.17" refusal.

3. Pass or fail: send the pull request link before merging, and export diagnostics (Hub > the job > Export diagnostics > Export safe diagnostics, and the full one if you are willing: it now carries each turn's report).

4. If it fails again on a new cause: stop. The planner's parked option is then offered: a real-model dress rehearsal on the CI VM with a capped API key.

Session 3's Checkpoint 3 steps (TIA gathers facts, voice start, the two-model job) stay valid: [GATE_C](docs/build-contract/v6.8.8.5/GATE_C.md).

## The old job (job_mx7mlc44_6mv6)

It can go on. Press "Renew the publishing grant" (macOS dialog), then "Accept what is written" on task 1, then task 2 continues from its notes. About $1 to $2 more (estimate); $3.39 of $7 spent. Recommended: the fresh job instead.

## Status

- Session 4 Gate 0: pushed `63298714`; run 47208138835 red (four spend tests: the Hub's bound was smaller than the broker's on the wire), fixed in `d4f1356b`; focus run 47212021699 green; full run 47212924038 on `a25272cf` green (358 of 358); nothing verified on Ty's Mac. [GATE_0_S4](docs/build-contract/v6.8.8.5/GATE_0_S4.md).
- Session 4 Gate M (one record per model; Q11 built): pushed `c7ee7c36`; run 47216073580 red on one test (`v6885-gate-b-wire-fields.ts` used Hydrogen as a model not wired in; Gate M wired it), rewritten under rule 19 in `d92a0de1`; focus run 47218689374 green; full run 47218995995 on `2095af69` green (321 of 321); nothing verified on Ty's Mac. [GATE_M](docs/build-contract/v6.8.8.5/GATE_M.md).
- Session 3 (Gates 0, U, C and the resume fingerprint fix): built and CI green; nothing verified on Ty's Mac. See [BUILD_STATE](BUILD_STATE.md).
- v6.8.8.4 is merged to `main` at `bad3468c` and is the base.

## Questions for Ty

Each has the builder's default. Q6 to Q9 from session 2 stand (detail in [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md)): keep one-passed-one-failed offering no draft; keep "unknown" blocking Mark ready; no default spend limit growth with models.

- Q10 to Q12 answered: Q10 yes; Q11 built in Gate M; Q12 keep.
- Q13 answered (Ty, 12-03): Antigravity is an execution environment a Gemini seat can choose in the Hub, on Gemini's spend path (the seat's wallet and the job's limit). Builder's plan (Gate D): offer it on Gemini seats; it has no documented hard cost bound, so it asks for your unknown-cost approval before its first run (as other unpriced environments do) unless Google documents a cap; its two missing capabilities (a network allowlist LocAI sets, binary file input) are shown beside the choice; checked once against your live account before it is offered. Google: inference at Gemini list rates, environment compute not billed in preview (Google's page, read 12-03, not checked by the planner).
- Q14. The outside audit is not in the repo; send it or say where. Default: check the discovery and registry claims found in the code and list them in Gate D's report.
- Q15. Gate 0's idle stop is two turns with no change after a change (`IDLE_TURNS_STOP` = 2). Default: keep.
- Q16. The five-cent gap: send the second export and the OpenAI console figure per job, with job id and date. Default: trace from the one export and say what is unproven.
- Q17. `docs.x.ai` does not resolve from this cloud session, so Grok 4.7's page was not read. Add `docs.x.ai` to the environment's allowed hosts or paste its pricing table. Default: Grok 4.7 keeps its record's rates, marked not re-checked this session.

## Carried

- `src/pages/Releases.tsx` (v6.7-era release note, a shipped string) still names `LocAI_ARCHITECTURE`; changing it is a src/ behaviour edit.
- `scripts/plan-evidence-retirement.py` (manual workflow `evidence-retirement-plan.yml`) did not run clean: the container blocks its `gh release download` (GraphQL), and with the manifest fetched over REST it still stops at the exemption hash check for `src/utils/bench/report.ts`, the same on `main` at `bad3468c`. Not caused by this branch.
- Gate B's own list: [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md) "Carried".

## Continue here

- Session 4 is in progress: Gates 0 and M pushed; next gates P, G, D, X (see [SESSION_4](docs/build-contract/v6.8.8.5/SESSION_4.md)).
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md` and `docs/build-contract/v6.8.8.5/PLAN.md`. v6.8.8.5's folder is `docs/build-contract/v6.8.8.5/`; PLAN.md is the plan. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Never the quick lane in the container; the CI Mac is the lane.
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code. Never read `src/utils/hub.ts` whole.
- Superseded gate reports and older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.4/docs/build-contract
