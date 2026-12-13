# LocAI build authority

v6.8.8.8 is in progress on `claude/keen-faraday-rs7esi`: session 10 is at PAUSE 1, waiting on Ty's run in `RESUME.md` (kickoff `docs/build-contract/v6.8.8.8/SESSION_10.md`, report `GATE_S10.md` with Track 2's `GATE_S10_TRACK2.md`); session 9A's report is `GATE_S9A.md` (with `GATE_S9A_TRACK2.md`); session 9's report is `GATE_S9.md` (with `GATE_S9_TRACK2.md`); session 8's report is `GATE_S8.md` (with `GATE_S8_TRACK2.md`); session 7B is closed at Gate L (report `GATE_S7.md`, section "Session 7B"); session 6's report is `GATE_S6.md`; sessions 1 to 5's reports left the folder in session 9A to keep it under the size limit and are at commit `286dd812` (same paths; the archive branch is made from it at the close). v6.8.8.7 "Everyday" is merged to `main` (PR #126). v6.8.8.6 "Errand" is merged to `main` (PR #125). The Hub has changed LocAI's code twice: Gemini 4 Neon (#122) and GPT-6.2 Sol and Astra (#123). Older build folders are on `archive/build-contracts-to-v6.8.8.7` (v6.8.8.6's folder and v6.8.8.7's session 1 to 4 gate reports; earlier ones are on the earlier archive branches).

Always read: `docs/HOUSE_RULES.md` (it wins), `RESUME.md`, `docs/LocAI_CODEMAP.md`.
Only when your gate touches it: `docs/TESTING.md` before writing or registering a test; `docs/DESIGN_RULES.md` before UI work; `docs/PROBE_KIT.md` before touching a probe.

- Rules 17 and 18: push at the end of each gate; Sonnet subagents run tests, write test files and paperwork and read CI, the builder writes code.
- Rule 19: a build that deletes or replaces code retires the tests pinned to it in the same gate.
- Rule 20: while coding, `npx tsc -b` and only the tests you are writing or changing; before a push, `npx tsc -b`, `node scripts/preflight.mjs` and the tests you wrote or edited, plus (a push that runs CI) the test files `node scripts/preflight.mjs --runs-ci` lists under `PUSH_TEST_FILES`. Never run the quick lane in the container; the CI Mac is the lane. One code push per gate; paperwork after a green tip goes up with `[skip ci]`. No plain re-runs, no outer timeouts, no raised test timeouts, no test that depends on today's date.
- Never read `src/utils/hub.ts` whole; open the functions your gate names.
- Never dispatch the grid, merge, or claim owner-Mac acceptance from Linux.
- Keep `BUILD_STATE.md` truthful and `RESUME.md` short. Older build folders live on `archive/build-contracts-to-v<build>` branches at the same paths (latest: `archive/build-contracts-to-v6.8.8.7`).
