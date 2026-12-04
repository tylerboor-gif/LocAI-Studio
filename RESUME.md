# v6.8.8.5 "Intake": session 5, Gate X done (NOT RELEASED)

## Ty's steps

If a step shows something not written here, stop and send a screenshot. A "private-cloud call" is a call to Apple's Private Cloud Compute.

1. **The Sol and Astra job.** When it ends, pass or fail, send me the pull request link and the full export (Hub > the job > Export diagnostics > the full one). Press **Accept** on that job and tell me what it reads.
   - If it stops on the failing roster test (`v6665.b.roster_and_provenance`), send the export first. Do not resolve anything by hand.
   - If GitHub reports conflicts, press **Carry onto the new tip…**. It now shows its cost on the button before you press it. The press pays only for the new job's planning turn (on Neon-sized jobs planning has cost about $0.10). The work waits for its own sheet and Go.
   - Private-cloud calls: 0.

2. **Pull this branch when the job is in.** GitHub Desktop: Fetch origin, then Pull origin. Then:
   ```bash
   npm run dev
   ```
   No `npm install` (no package file changed). Then Hub > Squad > New models and send a screenshot: it is the first live answer for DeepSeek's, Z.ai's and the Antigravity check's addresses. Cost $0; private-cloud calls 0.

3. **Optional, on the CI VM only.** It lets the lock's browser test and the Hub measurement run there. Open Terminal on the VM and run, as one command:
   ```bash
   cd ~/.locai-playwright && node node_modules/playwright/cli.js install --only-shell chromium
   ```
   It downloads Chromium's headless shell (about 100 MB; about 280 MB on disk, under `~/Library/Caches/ms-playwright`) and prints a progress bar ending at 100%. If it says "timed out", the VM cannot reach cdn.playwright.dev and the step is carried to v6.8.8.6. Cost $0; private-cloud calls 0. Tell me when it finished; the next push runs both checks.

## Questions for Ty

Each has a default; silence means the default.

- **Q21. Hub lag on entry.** Measured on Linux with made-up data: about 70% of the wait is reading every job record, archived ones too; wallets are about a tenth ([GATE_X](docs/build-contract/v6.8.8.5/GATE_X.md)). Choose: **A** the job list first, full records when needed (wallets, receipts, Ledger and telemetry unchanged); **B** the same reads in slices (no freeze, same wait); **C** slim the records (rewrites every stored job once). Default: **A, in v6.8.8.6**, measured on the CI Mac before and after.
- **Q22.** The Gate L rehearsal now accepts a writing task's estimate up to 4 times its scripted cost (never under). Default: keep.
- Q6 to Q9 (session 2, detail in [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md)): keep one-passed-one-failed offering no draft; keep "unknown" blocking Mark ready; no default spend limit growth with models.
- Answered: Q10 yes; Q11 built in Gate M; Q12 keep; Q13 Antigravity is a Gemini seat's environment (built in Gate D); Q14 audits attached; Q15 keep `IDLE_TURNS_STOP` = 2; Q16 the five-cent gap is not in this build (carried, untraced); Q17 Grok 4.7's page read, rates match; Q18 Neon cached input $0.15; Q19 "Carry onto the new tip" built; Q20 (Ty, 12-04) the model charge stays as is.

## Status

- **Session 5 Gate X** (the Hub entry lag measured, a Lessons Learned entry per job, Carry's cost on its button, the CI VM's browser lane, Roundtable's banner, price modes, the Sol and Astra items): code `88ceb8e8`, corrective `2513b88d`; runs 47437029890 and 47440124304 green; nothing verified on Ty's Mac. [GATE_X](docs/build-contract/v6.8.8.5/GATE_X.md).
- Earlier gates (0, U, C, M, F1, P, N, T, F2, G, D and the rest): see [BUILD_STATE](BUILD_STATE.md).
- v6.8.8.4 is merged to `main` at `bad3468c` and is the base.

## Still open in v6.8.8.5

- **The close (Gate Z)** waits for the Sol and Astra job: pass or carried. Scope is in [SESSION_5](docs/build-contract/v6.8.8.5/SESSION_5.md) under "Gate Z".
- The CI Mac's Hub entry measurement has not run (Chromium is not on the VM; step 3).
- Ty's checkpoints: the Sol and Astra job; the same intake launched by TIA ([GATE_C](docs/build-contract/v6.8.8.5/GATE_C.md)); one generative model through intake (steps come with the close).

## Carried

- `src/pages/Releases.tsx` (a v6.7-era release note, a shipped string) still names `LocAI_ARCHITECTURE`; changing it is a src/ behaviour edit.
- `scripts/plan-evidence-retirement.py` did not run clean: the container blocks its `gh release download` (GraphQL), and it still stops at the exemption hash check for `src/utils/bench/report.ts`, the same on `main` at `bad3468c`.
- Gate B's own list: [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md) "Carried". Moved to v6.8.8.6 by Ty (12-04): the design clean-ups, TIA's fact gathering, the Compare space. "Use my own change" is not built.

## Continue here

- Session 5 stopped after Gate X. Next: when Ty says the Sol and Astra job is in, the close (Gate Z).
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md` and `docs/build-contract/v6.8.8.5/PLAN.md` and SESSION_5.md (it wins). Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.4/docs/build-contract
