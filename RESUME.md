# v6.8.8.5 "Intake": session 2 done (Gates 0, R, B); stop for Checkpoint 2 (NOT RELEASED)

## Ty's steps

Detail and costs: [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md), [GATE_R](docs/build-contract/v6.8.8.5/GATE_R.md); kickoff: [SESSION_2](docs/build-contract/v6.8.8.5/SESSION_2.md). If a step fails, stop and send the export (step 5). No private-cloud calls. Never type a SHA. Total expected paid spend: about $15 plus a few cents.

0. Start the CI VM (runner `locai-sandbox`). Pull `claude/trusting-bardeen-2ywdhk` in GitHub Desktop, then ($0):

```bash
npm install
```

```bash
npm run dev
```

1. Gemini 4 Neon, a fresh job. Do not open, close or reuse `job_mx6nj1lw_072l`: its publishing grant ended and its branch exists, so it cannot finish (GATE_R). Hub > Squad > New models > gemini-4-neon. Mark ready now needs every field LocAI sends with a request to be known (new in this build), so the card may be back at "not ready": its sentence names the fields still needed. For each, choose it in "Add what you found" and enter the value from vercel.com/ai-gateway/models/google/gemini-4-neon (expect thinking, thinking levels, default thinking level, temperature, function calling, structured output, built-in tools and longest reply, unless you entered them before). If the page does not give one, stop and send the export: "unknown" keeps the model from Mark ready. Then Mark ready > "Integrate with the Hub" > Start > Go. On the sheet set the spend limit to $10; "Approve and Go"; approve the draft dialog. Expected cost about $5.20. Why $10 and not the kickoff's $5: the one-model rehearsal at real size spends $5.20 (job total $5.23), and at $5 the session 1B rehearsal stopped at task 4, before the draft.
2. Send the planner the pull request link before merging. $0.
3. After the planner says so: merge that pull request into `claude/trusting-bardeen-2ywdhk`, pull in GitHub Desktop, `npm install`, restart (`npm run dev`), and send one message to Neon in Interact (a few cents). Then run ($0):

```bash
npm run probe -- --stage hub-build --sha $(git rev-parse HEAD)
```

4. Two models. Before picking: Carbon and Hydrogen each still need "Structured output" (LocAI sends it; their contract does not say). On each card choose "Structured output" in "Add what you found" and enter yes or no from ai.google.dev/gemini-api/docs/models, then Mark ready. If the page does not say, stop and send the export. Picked models that are not ready are named next to the button. Hub > Squad > New models: pick gemini-4-carbon and gemini-4-hydrogen if they do not read "Wired in" (if one is wired in, pick another chat model that is not). "Integrate 2 with the Hub" > Start > Go. Set the spend limit to $15 (the two-model rehearsal spends $9.69, estimate $10.86); approve the draft. Expected cost about $9.70.
5. Export each job's diagnostics, pass or fail: Hub > the job > Export diagnostics > Export safe diagnostics. $0. If a step fails, stop and send the export.

## New to look for

- The draft dialog and the job summary list each model's outcome ("wired" or "open", with why). A job where one model passed and one failed offers no draft.
- "Integrate N with the Hub" on New models: one job, one branch, one draft for the picked models.
- The New models card lists every parameter in groups (Price, Size, Thinking, Sampling, Tools, and so on), and marks the ones the transport sends.
- The job's estimate is shown per model and for the shared work, as well as in total.
- A job whose publishing grant ended now says it cannot finish, before any paid turn.

## Status

- Session 1 (Gates 0, A, L): all green; see [BUILD_STATE](BUILD_STATE.md). Checkpoint 1 result (12-02): job 1 found no typo ($0.07); job 2 stopped at the 12-round limit ($0.18); Gate L was the fix.
- Gate 0 (session 2): built `4e2e3d82`, red on run 47004987653, fixed in Gate R's push. [GATE_R](docs/build-contract/v6.8.8.5/GATE_R.md).
- Gate R: CI green, run 47012499138 on `0bb1e0b6`. [GATE_R](docs/build-contract/v6.8.8.5/GATE_R.md).
- Gate B: built, CI green: run 47018737811 on `f9e61e91` (quick lane escalated E1, as expected: `suites.ts` changed and code was deleted; the milestone run at the end of the build answers it). Nothing verified on Ty's Mac. [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md).
- v6.8.8.4 is merged to `main` at `bad3468c` and is the base.

## Questions for Ty

Q1 to Q5 were answered in the kickoff. Each new one has the builder's default. Detail in [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md).

- Q6. A job where one model passed and one failed offers no draft, and the repair works only on the open model. Keep? Default: keep.
- Q7. Step 1's spend limit is $10, not the kickoff's $5 (the one-model rehearsal spends $5.20). Default: $10.
- Q8. Should the job's default spend limit grow with the number of models? Default: no. You set it on the sheet, and the estimate per model is shown.
- Q9. A field LocAI sends that the model's page does not give ("unknown") keeps the model from Mark ready, so it cannot be integrated until someone finds the value. Default: keep (B5 asks for every sent field).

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
