# v6.8.8.5 "Intake": session 4 in progress (NOT RELEASED)

## Ty's steps: open the Neon job's draft pull request (all $0)

Gate F1 is green on CI (run 47364776072, quick lane 68 of 68); nothing is tried on your Mac yet. If a step shows something not written here, stop and send a screenshot. Never type a SHA. A "private-cloud call" is a call to Apple's Private Cloud Compute (counted in `.locai/tai/pcc/usage.jsonl`).

1. GitHub Desktop: Fetch origin, then Pull origin on `claude/trusting-bardeen-2ywdhk`. Quit LocAI and start it again:
   ```bash
   npm run dev
   ```
   No `npm install`: F1 changed no package file. Paid $0; private-cloud calls 0.

2. Hub > open the job "Integrate gemini-4-neon…" ($5.52 spent). On its Job tab, under "Draft pull request not approved", press **Open draft PR…**. Paid $0; private-cloud calls 0.

3. macOS asks first to **renew the publishing grant** (the job's grant ended on 12-03): approve it. Then macOS shows the **draft pull request**: its body says the target branch moved 35 or more commits since the job was staged from `9b59a30`, that CI checked the job's commit on that older base, and "Exact candidate merge has conflicts" (expected: Gate M changed the same 8 files). Approve it.

4. The Job tab then says "Draft pull request #… is open", that the target moved, and whether GitHub reports conflicts ("not known yet" for a few seconds, then it reads again). **Send me the pull request link. Do not merge it and do not resolve conflicts on GitHub**: Gate N brings the Neon work onto the build branch, and that merge completes the pull request.

5. Then press **Accept** on the job once and send what it says (Gate T reads it). Paid $0.

From now on, pulling the branch or a push of mine no longer cancels a job's draft. If GitHub has commits your folder does not, the draft says "Pull first… press Open draft PR again; the draft is not cancelled": pull, then press it again.

If the draft cannot open for a reason not written here, send the screenshot; Gate N goes ahead either way.

## Next paid checkpoint (after Gates F1 and N are on your Mac)

GPT-6.2 Sol and GPT-6.2 Astra in one job, started from the New models card. TIA gathers each model's facts first (free); you confirm prices and mark both ready. The estimate and spend limit to pick come with Gate N's report.

## Status

- Session 4 Gate F1 (a target that only moved forward does not cancel the draft): pushed `819b773a`; run 47364776072 green (quick lane 68 of 68); nothing verified on Ty's Mac. Orders from [SESSION_4_ADDENDUM](docs/build-contract/v6.8.8.5/SESSION_4_ADDENDUM.md) (it wins over SESSION_4.md): F1, then P, N, T, G, D, X, close.
- Session 4 Gate 0: pushed `63298714`; run 47208138835 red (four spend tests: the Hub's bound was smaller than the broker's on the wire), fixed in `d4f1356b`; focus run 47212021699 green; full run 47212924038 on `a25272cf` green (358 of 358); nothing verified on Ty's Mac. [GATE_0_S4](docs/build-contract/v6.8.8.5/GATE_0_S4.md).
- Session 4 Gate M (one record per model; Q11 built): pushed `c7ee7c36`; run 47216073580 red on one test (`v6885-gate-b-wire-fields.ts` used Hydrogen as a model not wired in; Gate M wired it), rewritten under rule 19 in `d92a0de1`; focus run 47218689374 green; full run 47218995995 on `2095af69` green (321 of 321); nothing verified on Ty's Mac. [GATE_M](docs/build-contract/v6.8.8.5/GATE_M.md).
- Session 3 (Gates 0, U, C and the resume fingerprint fix): built and CI green; nothing verified on Ty's Mac. See [BUILD_STATE](BUILD_STATE.md).
- v6.8.8.4 is merged to `main` at `bad3468c` and is the base.

## Questions for Ty

Each has the builder's default. Q6 to Q9 from session 2 stand (detail in [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md)): keep one-passed-one-failed offering no draft; keep "unknown" blocking Mark ready; no default spend limit growth with models.

- Q10 to Q12 answered: Q10 yes; Q11 built in Gate M; Q12 keep.
- Q13 answered (Ty, 12-03): Antigravity is an execution environment a Gemini seat can choose in the Hub, on Gemini's spend path (the seat's wallet and the job's limit). Builder's plan (Gate D): offer it on Gemini seats; it has no documented hard cost bound, so it asks for your unknown-cost approval before its first run (as other unpriced environments do) unless Google documents a cap; its two missing capabilities (a network allowlist LocAI sets, binary file input) are shown beside the choice; checked once against your live account before it is offered. Google: inference at Gemini list rates, environment compute not billed in preview (Google's page, read 12-03, not checked by the planner).
- Q14 answered: both audits attached; Gate D checks their discovery and registry claims.
- Q15 answered: keep `IDLE_TURNS_STOP` = 2.
- Q16 answered: the five-cent gap is not in this build; CLOSEOUT carries it as untraced.
- Q17: `docs.x.ai` and `docs.grok.com` (it redirects there) added to this environment on 12-04; Grok 4.7's page read; its rates match the record (Gate P).

## Carried

- `src/pages/Releases.tsx` (v6.7-era release note, a shipped string) still names `LocAI_ARCHITECTURE`; changing it is a src/ behaviour edit.
- `scripts/plan-evidence-retirement.py` (manual workflow `evidence-retirement-plan.yml`) did not run clean: the container blocks its `gh release download` (GraphQL), and with the manifest fetched over REST it still stops at the exemption hash check for `src/utils/bench/report.ts`, the same on `main` at `bad3468c`. Not caused by this branch.
- Gate B's own list: [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md) "Carried".

## Continue here

- Session 4 is in progress: Gates 0, M and F1 pushed; next P, N, T, G, D, X, close (see [SESSION_4_ADDENDUM](docs/build-contract/v6.8.8.5/SESSION_4_ADDENDUM.md), which wins over [SESSION_4](docs/build-contract/v6.8.8.5/SESSION_4.md)).
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md` and `docs/build-contract/v6.8.8.5/PLAN.md`. v6.8.8.5's folder is `docs/build-contract/v6.8.8.5/`; PLAN.md is the plan. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Never the quick lane in the container; the CI Mac is the lane.
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code. Never read `src/utils/hub.ts` whole.
- Superseded gate reports and older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.4/docs/build-contract
