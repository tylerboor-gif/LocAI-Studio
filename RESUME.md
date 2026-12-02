# v6.8.8.5 "Intake": session 1 done (Gate 0, Gate A); stop for Checkpoint 1 (NOT RELEASED)

## Ty's steps

Detail, costs and times: [GATE_A](docs/build-contract/v6.8.8.5/GATE_A.md). No private-cloud calls. Paid: the two jobs only, $2 each. Never type a SHA. If a step fails, stop and send the export.

0. Start the CI VM (runner `locai-sandbox`). Pull `claude/trusting-bardeen-2ywdhk` in GitHub Desktop, then:

```bash
npm install
```

```bash
npm run dev
```

1. The typo job from the Hub's one box: "LocAI's code" on; "Fix a typo in a code comment in src/utils/hubCost.ts"; Start ("Not ready to start: ..." means change the seat it names); the plan; Go opens the sheet (dialog 1); limit $2; reload during the CI wait and continue; the draft (dialog 2). Close the pull request and delete its branch on GitHub. At most $2.
2. Only if step 1 reached the draft: Hub > Squad > New models > Gemini 4 Neon > "Integrate with the Hub" > Start ($2; $6 if run again). Merge its pull request into this branch (not `main`). Pull, then:

```bash
npm install
```

```bash
npm run dev
```

Send one message to Neon in Interact, then:

```bash
npm run probe -- --stage hub-build --sha $(git rev-parse HEAD)
```

3. For each job, pass or fail: Hub > the job > Export diagnostics > Export safe diagnostics.
4. Note any lag or stutter while a job runs with the VM on.

## Status

- Gate 0 green: run 46903751670 on d9bd3369. Quick lane 61 s. Preflight 625 tests. [GATE_0](docs/build-contract/v6.8.8.5/GATE_0.md).
- Gate A: run 46918862246 (green, 16m48s: 15:47:20Z to 16:04:08Z) on `271955e3`. [GATE_A](docs/build-contract/v6.8.8.5/GATE_A.md). Built on Linux with tests; nothing verified on Ty's Mac.
- v6.8.8.4 is merged to `main` at `bad3468c` and is the base.
- The four native simulations ran as named checks on run 46914450356 (`b1d5fc86`, which changed `scripts/tai-native/`: bargein 149 scenarios, ambient 44, voice-input 26, shortcuts 22, all passed) and also ran and passed with the same counts on 46918862246 (they compare against the branch's last green run, `d9bd3369`, the same base as the quick lane; `b1d5fc86` was red, so that span still holds the `scripts/tai-native/` change).

## Next

Session 2 is written by the planner after Checkpoint 1: several models in one job, the three older paths retired. See [PLAN](docs/build-contract/v6.8.8.5/PLAN.md).

## Questions for Ty

Each has the builder's default. Detail in [GATE_A](docs/build-contract/v6.8.8.5/GATE_A.md).

- Q1. Keep the per-request Keychain read of the publisher token (seconds each), or hold it in memory for one action? Default: keep as is.
- Q2. A checker FAIL or BLOCKED still opens a draft marked "Offered as a draft, not ready". Keep, or no draft? Default: keep.
- Q3. Trim the Lead's web-page material on repository jobs in session 2? Default: yes.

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
