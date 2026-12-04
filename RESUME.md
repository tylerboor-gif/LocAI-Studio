# v6.8.8.5 "Intake": session 4 in progress (NOT RELEASED)

## Ty's steps: Gemini 4 Neon from the Hub's own work

Gates F1, P, N, T and F2 are green on CI (T run 47374459325; F2 run 47377976784) (F1 run 47364776072, 68 of 68; P run 47368889148, 314 files; N run 47371697275, 308 files). Your draft pull request [#122](https://github.com/tylerboor-gif/LocAI-Studio/pull/122) opened from F1 on your Mac, and Gate N's merge completed it: GitHub marked it merged at 16:03 UTC. Nothing of P or N is tried on your Mac yet. If a step shows something not written here, stop and send a screenshot. A "private-cloud call" is a call to Apple's Private Cloud Compute.

1. GitHub Desktop: Fetch origin, then Pull origin on `claude/trusting-bardeen-2ywdhk`. Quit LocAI and start it again:
   ```bash
   npm run dev
   ```
   No `npm install`: no package file changed. Paid $0; private-cloud calls 0.

2. Interact > pick **Gemini 4 Neon** (its line should read "Reasoning · thinking always on: Low/Medium/High/xhigh (High default) · context 1,048,576 · output ≤65,536 · no temperature", the Hub's own words). Send one short message, e.g. "Say hello in five words." It needs your paid Gemini key: the Hub recorded its tier as unknown, so LocAI treats Neon as paid-only. Paid: about $0.01 to $0.05 for that message (an estimate: $3 per 1M tokens in, $15 per 1M out, thinking on at High; a short reply with its thinking is a few thousand tokens). The receipt says "derived from token counts" (Gate P). Private-cloud calls 0.

3. Hub > Squad > New models: say what the **gemini-4-neon** card reads now, and send a screenshot. Paid $0.

4. The Neon job: you can leave it. If you press **Accept**, send what it says. Expected: it still says the checks were "NOT EXERCISED", because that job's verdicts were saved without the revision they judged (Gate T's cause, fixed for new jobs in the next push). Its work is merged either way. Paid $0.

From now on, pulling the branch or a push of mine no longer cancels a job's draft.

## Next paid checkpoint (after Gate T is on your Mac)

GPT-6.2 Sol and GPT-6.2 Astra in one job, started from the New models card. TIA gathers each model's facts first (free; the private-cloud call count comes with Gate T's report, measured, not guessed); you confirm prices and mark both ready. The estimate from real turns and the spend limit to pick come with Gate T's report.

## Status

- Session 4 Gate T (a verdict bound to the change it judged; one statement of who checked what): pushed `c920a17f`, `21b5c2ab`; run 47374459325 green (375 files).
- Session 4 Q18 (Neon cached input $0.15) and Gate F2 ("Carry onto the new tip…": a new job carries a change onto the target's current tip): pushed `52846487`; run 47377976784 green.
- Session 4 Gate T (a verdict bound to the change it judged; one statement of who checked what; H14 attachments): pushed `c920a17f`, `21b5c2ab`; CI run pending; nothing verified on Ty's Mac. [GATE_T](docs/build-contract/v6.8.8.5/GATE_T.md).
- Session 4 Gate P (price-log modes; Grok 4.7 re-read; "derived from token counts"): pushed `d3b1613d`, `bbc3f1e1`; run 47368889148 green (314 files).
- Session 4 Gate N (the Hub's Neon work merged into Gate M's shape; PR #122 completed by the merge): pushed `aeb043fb`; run 47371697275 green (308 files).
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
- Q18 answered (Ty, 12-04): Neon's cached input is $0.15 per 1M (Google's pricing page as recorded 12-03); in Neon's record.
- Q19 answered (Ty, 12-04): F2 design A, "Carry onto the new tip", is built in this session.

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
