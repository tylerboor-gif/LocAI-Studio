# v6.8.8.5 "Intake": the close is done; the candidate is named in the pull request (NOT RELEASED)

## Ty's steps

The full list, with every command, time, cost and private-cloud call count, is in [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md) ("Ty's verification list"). If a step shows something not written there, stop and send a screenshot. A "private-cloud call" is a call to Apple's Private Cloud Compute. There is no Accept step: the Accept fix is not proven and the job that could have shown it is merged.

1. **Pull and install (about 5 min, $0, 0 private-cloud calls).** GitHub Desktop: Fetch origin, Pull origin. In Terminal: `npm install`, then `npm run dev`.
2. **Probes (about 18 min, about 16 private-cloud calls, $0).** Each is `npm run probe -- --stage <stage> --sha $(git rev-parse HEAD)` for `turn-1` (about 6 calls), `practice-1`, `memory-1`, `sleep-1`, `pcc-1` (about 10 calls) and `build-0`.
3. **The full check-up (about 15 min, about 41 private-cloud calls, $0).** Run it to the end; routing at least 47 of 61. Export it from Check-up › Skills.
4. **One voice and one typed conversation (about 7 min, $0).**
5. **Hub › Squad › New models (about 3 min, $0, 0 calls).** Send a screenshot: the first live answer for DeepSeek's, Z.ai's and the Antigravity check's addresses, and the two new models wired in.
6. **Releases (about 1 min).** v6.8.8.5 reads as described in CLOSEOUT.

Then the grid and the merge (exactly as [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md) says): dispatch the milestone grid once on the candidate SHA the pull request names ("LocAI milestone full grid (manual only, NOT release)", `AUTHORIZE_FULL_GRID`, runner `locai-sandbox`, VM on), after your list passes. Then press **Merge** on the one pull request to `main` (a merge commit), switch to `main` in GitHub Desktop and Pull origin, quit LocAI, `npm install`, `npm run dev`.

## Questions for Ty

None open. Answered 12-04: Q20 Antigravity's model charge stays as is; Q21 **A**, the job list first with full records when needed, in v6.8.8.6; Q22 keep (the Gate L rehearsal accepts a writing task's estimate up to 4 times its scripted cost, never under). Every answer this build is in CLOSEOUT.

## Status

- v6.8.8.5 "Intake" is closed on `claude/trusting-bardeen-2ywdhk`; the candidate is the branch tip after the version push, its sandbox run named in the pull request (rule 14: nothing is pushed after it is named).
- The Hub changed LocAI's code twice on Ty's Mac: Gemini 4 Neon (#122, merged, answered live) and GPT-6.2 Sol and Astra in one job (#123, passed after four repairs for $5.22, merged into this build as `e4f48845`). Accept on the second could not be pressed, so Gate T's Accept fix is **not proven**.
- The sandbox run of that merge (47450824830 on `e4f48845`) failed on one quick-lane test, `tests/model-discovery/v67-discovery-truth.tsx` (`v67.closure.admission_is_not_listing`); the test's assumption, not the code; fixed by a rule 19 rewrite in the candidate push ([CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md)).
- Nothing else from sessions 3 to 5 was tried on his Mac. Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- v6.8.8.4 is merged to `main` and is the base. Older build folders: `archive/build-contracts-to-v6.8.8.5`.

## Carried

All of it is in [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md), "Carried". First, and the first items of v6.8.8.6: the seven Hub faults of the Sol and Astra job and the unproven Accept. Then the design clean-ups, TIA's fact gathering, the Compare space, the Hub entry change (Q21 A), the five-cent gap, the unseen Gate D addresses, the check-up misses, and the voice carry-overs.

## Continue here

- Next: v6.8.8.6. Its kickoff is its plan; start from CLOSEOUT's "Carried" (first the seven faults and Accept).
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract
