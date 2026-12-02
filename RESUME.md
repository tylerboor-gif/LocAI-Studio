# v6.8.8.4 "Turn" merged to main at bad3468c; Ty's verification still open (NOT RELEASED)

## Ty's steps

Detail, minutes and private-cloud call counts (about 50 min, about 57 calls): [CLOSEOUT](docs/build-contract/v6.8.8.4/CLOSEOUT.md). Never type a SHA. If a step fails, stop and send the output.

1. Pull `main` in GitHub Desktop, run `npm install` (the lock changed), restart LocAI.
2. Probes, each its own command, `npm run probe -- --stage X --sha $(git rev-parse HEAD)`: `turn-1` (about 6 private-cloud calls), `practice-1`, `memory-1`, `sleep-1`, `pcc-1` (about 10 private-cloud calls), `build-0`.
3. The full check-up (about 41 private-cloud calls): routing at least 47 of 61; export it.
4. One voice conversation with pauses; one typed.
5. Hub > Squad > New models: on a model marked ready, the card and the "Integrate with the Hub" button's hover text say it cannot finish until v6.8.8.5. Do not press Start.
6. Releases shows v6.8.8.4 with its label.
7. Dispatch the milestone grid once, on the candidate SHA named in the PR ("LocAI milestone full grid (manual only, NOT release)", `AUTHORIZE_FULL_GRID`, runner `locai-sandbox`, VM on). If step 1 to 6 find a fault, the fix makes a new candidate and the grid runs on that one.
8. Pull `main` (PR #120 is merged), quit LocAI, `npm install`, restart. Grid run 46799722763: see the run.

## Status

- Voice turn-taking works on Ty's Mac (12-01): turn-1 read 6 of 6 sentences, 0 echo turns answered, 1 interruption stopped in 2 ms, median first sound 2,087 ms.
- build-1 passed on his Mac: staging from the commit, the publishing grant, the push, the sandbox check on the CI Mac and the draft pull request (#119, closed by Ty).
- The first real Hub job (a typo fix) stopped at the writer: $0.05 spent, nothing pushed. The Hub's repository job is not finished; it is carried to v6.8.8.5. "Integrate with the Hub" cannot finish until then, and its own text says so.
- Gemini 4 Neon was not integrated (its job was not run).
- Merged to `main` at `bad3468c` (PR #120). Nothing here is verified on Ty's Mac beyond his results in CLOSEOUT.

## Next

v6.8.8.5. Its first gate is a test that runs the real job engine and the real writer tool loop against a scripted provider at the wire, in CI. Ty is not asked to try a Hub job again until it is green. Its carried list, starting with the typo job's three faults, is in [CLOSEOUT](docs/build-contract/v6.8.8.4/CLOSEOUT.md).

## Questions for Ty

None open.

Answered (Ty, 12-02): the two session-5 claims were registered (`src/utils/bench/planIntent.ts`, the build-1 row in `docs/TEST_DISPOSITION.md`); preflight passes and the grid can run.

Housekeeping (this branch): the three old master docs moved to `archive/build-contracts-to-v6.8.8.4`; `docs/LocAI_CODEMAP.md` is the one orientation file; `AGENTS.md` and `docs/LocAI_START_HERE.md` are short pointers. Left on purpose: `src/pages/Releases.tsx` (v6.7-era release note, a shipped string) still names `LocAI_ARCHITECTURE`; changing it is a src/ behaviour edit, so it is carried to v6.8.8.5.

`scripts/plan-evidence-retirement.py` (manual workflow `evidence-retirement-plan.yml`) did not run clean here: the container blocks its `gh release download` (GraphQL), and with the manifest fetched over REST it still stops at the exemption hash check for `src/utils/bench/report.ts`, the same on `main` at `bad3468c`. Not caused by this branch; carried to v6.8.8.5.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md` and `docs/build-contract/v6.8.8.4/CLOSEOUT.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, and the quick lane's own computed list for the diff (`scripts/quick-lane.mjs --base <last green>`), not a hand-picked set. Sandbox CI is the full check. Never run the full selection in the container.
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Superseded gate reports and older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.4/docs/build-contract
