# v6.8.8.5 "Intake": session 1B done (Gate L); stop for Checkpoint 1 again (NOT RELEASED)

## Ty's steps

Detail and costs: [GATE_L](docs/build-contract/v6.8.8.5/GATE_L.md); kickoff: [SESSION_1B](docs/build-contract/v6.8.8.5/SESSION_1B.md). If a step fails, stop and send the export (step 3). No private-cloud calls. Never type a SHA. Do not close or reuse jobs `job_mx6cgjnh_e2i8` and `job_mx6e5hh4_xgr2`; leave them as they are. Paid: the one Neon job, expected up to about $5.20 (from the L7 rehearsal). The rehearsal's job cost $5.17 (every seat reading every file its task names, whole), over $2, so pick $10 (at $5 the rehearsal stopped at task 4, before the draft).

0. Start the CI VM (runner `locai-sandbox`). Pull `claude/trusting-bardeen-2ywdhk` in GitHub Desktop, then ($0):

```bash
npm install
```

```bash
npm run dev
```

1. Hub > Squad > New models > gemini-4-neon. If the card asks for tools: in "Add what you found" choose "Tools (can it call tools? yes or no)", value "yes", where "vercel.com/ai-gateway/models/google/gemini-4-neon". "Integrate with the Hub"; Start. Read the plan and the limits shown (Mission Control > the job > Settings > Limits, and on the sheet). Go; on the sheet set the spend limit to $10 (at $5 the rehearsal stopped at task 4, before the draft); "Approve and Go". Reload the page once during the CI wait. Approve the draft dialog. Expected cost up to about $5.20.
2. Send the planner the pull request link before merging anything. $0.
3. Export the job's diagnostics, pass or fail: Hub > the job > Export diagnostics > Export safe diagnostics. $0.

New to look for: limits shown before Go and changeable; a task that reaches its tool calls continues in a new turn; "Needs you" says "stopped for you" with buttons when a limit you set is reached, "question waiting" only for a real question; planning shows Cancel at once; a no-change job offers "Close · nothing to change" and no draft; the sheet's spend limit is a real stop, and Mission Control's Spending row says the same.

## Status

- Gate 0 green: run 46903751670 on d9bd3369. Quick lane 61 s. Preflight 625 tests. [GATE_0](docs/build-contract/v6.8.8.5/GATE_0.md).
- Gate A: run 46918862246 (green, 16m48s: 15:47:20Z to 16:04:08Z) on `271955e3`. [GATE_A](docs/build-contract/v6.8.8.5/GATE_A.md). Built on Linux with tests; nothing verified on Ty's Mac.
- Gate L: built, CI green: run 46966228760 on `7812483e` (the done run; 46950412028 on `423084b9` failed one test, v688-gate0, whose cause is named and fixed in GATE_L). Nothing verified on Ty's Mac. [GATE_L](docs/build-contract/v6.8.8.5/GATE_L.md).
- Checkpoint 1 result (12-02): job 1 worked and found no typo ($0.07); job 2 stopped at the 12-round limit ($0.18). Gate L is the fix.
- v6.8.8.4 is merged to `main` at `bad3468c` and is the base.
- The four native simulations ran as named checks on run 46914450356 (`b1d5fc86`, which changed `scripts/tai-native/`: bargein 149 scenarios, ambient 44, voice-input 26, shortcuts 22, all passed) and also ran and passed with the same counts on 46918862246 (they compare against the branch's last green run, `d9bd3369`, the same base as the quick lane; `b1d5fc86` was red, so that span still holds the `scripts/tai-native/` change).

## Next

Session 2 is written by the planner after Checkpoint 1: several models in one job, the three older paths retired. See [PLAN](docs/build-contract/v6.8.8.5/PLAN.md).

## Questions for Ty

Each has the builder's default. Detail in [GATE_L](docs/build-contract/v6.8.8.5/GATE_L.md).

- Q1. Keep the per-request Keychain read of the publisher token, or hold it in memory for one action? Default: keep as is.
- Q2. A checker FAIL or BLOCKED still opens a draft marked "Offered as a draft, not ready". Keep, or no draft? Default: keep.
- Q3. Trim the Lead's web-page material on repository jobs in session 2? Default: yes.
- Q4. Keep 16 tool calls a turn and 4 turns a task, or change them after Checkpoint 1's export? Default: keep, and re-size from the export.
- Q5. Seat wallets now follow the job's spend limit set before Go. Keep a separate per-seat amount? Default: follow.

## Carried

- `src/pages/Releases.tsx` (v6.7-era release note, a shipped string) still names `LocAI_ARCHITECTURE`; changing it is a src/ behaviour edit.
- `scripts/plan-evidence-retirement.py` (manual workflow `evidence-retirement-plan.yml`) did not run clean: the container blocks its `gh release download` (GraphQL), and with the manifest fetched over REST it still stops at the exemption hash check for `src/utils/bench/report.ts`, the same on `main` at `bad3468c`. Not caused by this branch.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md` and `docs/build-contract/v6.8.8.5/PLAN.md`. v6.8.8.5's folder is `docs/build-contract/v6.8.8.5/`; PLAN.md is the plan. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, and the quick lane's own computed list for the diff (`scripts/quick-lane.mjs --base <last green>`), not a hand-picked set. Sandbox CI is the full check. Never run the full selection in the container.
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Superseded gate reports and older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.4/docs/build-contract
