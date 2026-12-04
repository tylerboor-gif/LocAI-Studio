# v6.8.8.5 "Intake": session 4 stopped after Gate D (NOT RELEASED)

## Ty's steps: GPT-6.2 Sol and GPT-6.2 Astra in one job

Everything through Gate D is on the branch and green on CI (D run 47393113667: result filled in when it ends). Neon from the Hub's own work is confirmed on your Mac (12-04). If a step shows something not written here, stop and send a screenshot. A "private-cloud call" is a call to Apple's Private Cloud Compute.

1. GitHub Desktop: Fetch origin, then Pull origin on `claude/trusting-bardeen-2ywdhk`. Quit LocAI and start it again:
   ```bash
   npm run dev
   ```
   No `npm install`: no package file changed this session. Paid $0; private-cloud calls 0.

2. Hub > Squad > New models: find **gpt-6.2-sol** and **gpt-6.2-astra**. On each card press **Ask TIA to gather the facts**. She reads OpenAI's pages with the LocAI Browser and fills the card with what she found, each fact with its page. Paid $0. Private-cloud calls: **0** (she reads the pages with Apple's on-device model, not the private cloud: `src/utils/tai/analyst/live.ts`). If OpenAI's pages do not load, the card says so; send the screenshot.

3. On each card, confirm the input, cached-input and output prices against OpenAI's pricing page, fill anything still empty, and press **Mark ready**. Paid $0.

4. Tick both cards and press **Integrate 2** (one job for both). Look at the estimate before Go. **Set the spend limit to $8.** Go. Approve the sheet and the macOS publishing grant.
   - Estimate: **$3.50 to $6.00 for both models** (an estimate). Basis, from real turns, the Neon job (job_mx7mlc44_6mv6, $5.52 for one model): mapping the facts $0.11; the Lead's planning and closing review about $0.10; writing the record and its test $2.22 for a clean task (its first task cost $2.75 only because it ran 11 attempts before Gate 0's way forward existed); one CI repair $0.34; the checker's reads on Gemini 3.8 Flash cost cents. Since Gate M a model is one record plus one test, so a model's writing costs about $1.50 to $2.50; two models plus planning, mapping, review and at most one repair come to $3.50 to $6.00. $8 leaves room for one more repair without stopping the job.
   - Private-cloud calls: 0 (the job runs on its own seats).

5. While it runs, nothing is asked of you unless a "Needs you" pill appears. The job pushes to its own branch; the CI Mac checks each push. Pulling the build branch or a push of mine no longer cancels its draft.

6. When it ends: press **Open draft PR…** if it is not opened for you, approve the macOS dialog, and **send me the pull request link before merging**, and export diagnostics (Hub > the job > Export diagnostics > the full one). Pass or fail. If it says the target moved and GitHub reports conflicts, the Job tab offers **Carry onto the new tip…** (Gate F2): wait for me before pressing it.

If it fails twice on the same cause: stop, send the export, and the planner's parked option comes next (a real-model dress rehearsal on the CI VM with a capped API key).

## Where session 4 stopped

Done and green on CI, in this order: Gate 0 (a stuck task has a way forward), M (one record per model), F1 (a moved target does not cancel the draft), P (price-log modes; "derived from token counts"), N (the Hub's Neon work merged), T (a verdict is bound to the change it judged; one statement of who checked what), Q18 (Neon's cached rate) and F2 ("Carry onto the new tip…"), G (image and video models through the same intake), D (scheduled discovery for DeepSeek, Z.ai and Alibaba; TIA's new-model notices; Antigravity for Gemini seats). Reports: GATE_0_S4, GATE_M, GATE_F1, GATE_P, GATE_N, GATE_T, GATE_G, GATE_D in `docs/build-contract/v6.8.8.5/`.

Not started: **Gate X** (no code, no agent, nothing in the tree) and **the close**.

## Still open in v6.8.8.5

**Gate X, the rest (scope, from SESSION_4.md and PLAN.md):**
- Hub lag on entry: measure only (Ty's reading: every wallet hydrates at once; the Global Ledger, Lessons Learned and stored legacy jobs may need that). Confirm or correct the reading, put two or three designs with a recommended one in GATE_X, change nothing. Ty decides .5 or .6.
- A Lessons Learned entry per job, written from the job's real outcome, at no extra spend.
- The lock's browser test (`scripts/hub-ownership-browser.test.mjs`) runs only in the container (the CI Mac has no Playwright): propose the cheapest way to run it on the CI VM; default install Playwright there and add it to the native-style conditional lane.
- Small items: issue #63 (Roundtable's ticket banner: a compact pill, and two clear actions, "attach this reply" and "attach the room's findings"); the launcher's one connection (four polls and an event stream onto one stream); the .3 list's toggle rows, the 13 caret folds and the grandfathered checkboxes and selects (`scripts/design-rules-allowlist.json` may only shrink); the check-up misses listed in v6.8.8.4's CLOSEOUT (need Ty's Mac to re-run; carried unless he runs them).
- `tests/live-session/v687-trip-preparation.ts`: its hard-coded 2027 dates made relative.
- Not to build unless Ty says: "Use my own change".

**The close:** CLOSEOUT for v6.8.8.5 (with the carried list: the five-cent gap untraced (Q16); Gate G's not-migrated image/video models and hand-written Generate lists; TIA's chat-only intake and fact gathering; Compare's base64 history images; the unverified Z.ai and Antigravity-check endpoints; the audit's H14 residual and H6 residual (GATE_T)), the milestone grid's steps (Ty dispatches it), and the 11 unmerged branches with a one-line recommendation each. RESUME and BUILD_STATE true at the tip.

**Ty's checkpoints still to run:** this two-model job (above); the same intake launched by TIA (GATE_C's steps); one generative model through intake (after Gate G; steps come with the close).

## Status

- Session 4 Gate G (image and video models through the same intake): pushed `cf0f26f4`→`152f4386`; run 47385812642 green. [GATE_G](docs/build-contract/v6.8.8.5/GATE_G.md).
- Session 4 Gate D (discovery for DeepSeek, Z.ai, Alibaba; TIA's notices; Antigravity for Gemini seats): pushed `3abdab52`; run 47393113667 (result filled in when it ends). [GATE_D](docs/build-contract/v6.8.8.5/GATE_D.md).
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
- Q20. Antigravity's tokens are priced at the seat's model rates, but Google does not report which model its agent ran. Default: keep that basis and say it on the receipt ("priced at the seat's model; the agent's own model is not reported"). ([GATE_D](docs/build-contract/v6.8.8.5/GATE_D.md))

## Carried

- `src/pages/Releases.tsx` (v6.7-era release note, a shipped string) still names `LocAI_ARCHITECTURE`; changing it is a src/ behaviour edit.
- `scripts/plan-evidence-retirement.py` (manual workflow `evidence-retirement-plan.yml`) did not run clean: the container blocks its `gh release download` (GraphQL), and with the manifest fetched over REST it still stops at the exemption hash check for `src/utils/bench/report.ts`, the same on `main` at `bad3468c`. Not caused by this branch.
- Gate B's own list: [GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md) "Carried".

## Continue here

- Session 4 stopped after Gate D (Ty, 12-04). Next: Gate X, then the close (the scope is above, under "Still open in v6.8.8.5").
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md` and `docs/build-contract/v6.8.8.5/PLAN.md`. v6.8.8.5's folder is `docs/build-contract/v6.8.8.5/`; PLAN.md is the plan. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Never the quick lane in the container; the CI Mac is the lane.
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code. Never read `src/utils/hub.ts` whole.
- Superseded gate reports and older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.4/docs/build-contract
