# LocAI build authority

v6.8.8.9 is in progress on `claude/gifted-bardeen-lzshfb`: session 6 is at Stop A with Gates R and E pushed and N and Q continuing from "Continue here" in `GATE_S6.md` (kickoff `docs/build-contract/v6.8.8.9/SESSION_6.md`, report `GATE_S6.md`, plan `PLAN.md`; session 5's report is `GATE_S5.md`); v6.8.8.8 is merged to `main` (PR #127); its close report is `docs/build-contract/v6.8.8.8/CLOSEOUT.md`, and its sessions 1 to 9A's gate reports are on `archive/build-contracts-to-v6.8.8.8` (made from `286dd812`). v6.8.8.7 "Everyday" is merged to `main` (PR #126). v6.8.8.6 "Errand" is merged to `main` (PR #125). The Hub has changed LocAI's code twice: Gemini 4 Neon (#122) and GPT-6.2 Sol and Astra (#123). Older build folders are on `archive/build-contracts-to-v6.8.8.8` (v6.8.8.7's folder but its `TEST_DISPOSITION.md`, and v6.8.8.8's sessions 1 to 9A; earlier ones are on the earlier archive branches, latest before it `archive/build-contracts-to-v6.8.8.7`).

Always read: `docs/HOUSE_RULES.md` (it wins), `RESUME.md`, `docs/LocAI_CODEMAP.md`.
Only when your gate touches it: `docs/TESTING.md` before writing or registering a test; `docs/DESIGN_RULES.md` before UI work; `docs/PROBE_KIT.md` before touching a probe.

- Rules 17 and 18: push at the end of each gate; Sonnet subagents run tests, write test files and paperwork and read CI, the builder writes code.
- Rule 19: a build that deletes or replaces code retires the tests pinned to it in the same gate.
- Rule 20: while coding, `npx tsc -b` and only the tests you are writing or changing; before a push, `npx tsc -b`, `node scripts/preflight.mjs` and the tests you wrote or edited, plus (a push that runs CI) the test files `node scripts/preflight.mjs --runs-ci` lists under `PUSH_TEST_FILES`. Never run the quick lane in the container; the CI Mac is the lane. One code push per gate; paperwork after a green tip goes up with `[skip ci]`. No plain re-runs, no outer timeouts, no raised test timeouts, no test that depends on today's date.
- Never read `src/utils/hub.ts` whole; open the functions your gate names.
- Never dispatch the grid, merge, or claim owner-Mac acceptance from Linux.
- Keep `BUILD_STATE.md` truthful and `RESUME.md` short. Older build folders live on `archive/build-contracts-to-v<build>` branches at the same paths (latest: `archive/build-contracts-to-v6.8.8.8`).
