# LocAI build authority

v6.8.8.10 is closed on `claude/focused-faraday-4ijoxk` and is a candidate, NOT RELEASED: sessions 1 to 5, then Gate Z.0 and Gate Z in one final pass (close report `docs/build-contract/v6.8.8.10/CLOSEOUT.md`; kickoffs SESSION_1 to SESSION_5 and reports GATE_S1 to GATE_S5 in the same folder). Its one closing CI push is `1fb6e08e` (run 50929018204, named in `RESUME.md`); pull request #129; Ty runs the short walkthrough there, approves the pull request into `main` and merges. The archive branch for this close (house rule 16, `archive/build-contracts-to-v6.8.8.10`) is v6.8.8.11's first session's job (Ty, 12-21). v6.8.8.9 is merged to `main` (PR #128, merge `1a9398ed`); its folder is still in `docs/build-contract/v6.8.8.9/`. v6.8.8.8 is merged to `main` (PR #127). v6.8.8.7 "Everyday" is merged to `main` (PR #126). v6.8.8.6 "Errand" is merged to `main` (PR #125). The Hub has changed LocAI's code twice: Gemini 4 Neon (#122) and GPT-6.2 Sol and Astra (#123). Older build folders are on archive branches (latest `archive/build-contracts-to-v6.8.8.9`, made from `e0e69a4b`).

Always read: `docs/HOUSE_RULES.md` (it wins), `RESUME.md`, `docs/LocAI_CODEMAP.md`.
Only when your gate touches it: `docs/TESTING.md` before writing or registering a test; `docs/DESIGN_RULES.md` before UI work; `docs/PROBE_KIT.md` before touching a probe.

- Rules 17 and 18: push at the end of each gate; Sonnet subagents run tests, write test files and paperwork and read CI, the builder writes code.
- Rule 19: a build that deletes or replaces code retires the tests pinned to it in the same gate.
- Rule 20: while coding, `npx tsc -b` and only the tests you are writing or changing; before a push, `npx tsc -b`, `node scripts/preflight.mjs` and the tests you wrote or edited, plus (a push that runs CI) the test files `node scripts/preflight.mjs --runs-ci` lists under `PUSH_TEST_FILES`. Never run the quick lane in the container; the CI Mac is the lane. One code push per gate; paperwork after a green tip goes up with `[skip ci]`. No plain re-runs, no outer timeouts, no raised test timeouts, no test that depends on today's date.
- Never read `src/utils/hub.ts` whole; open the functions your gate names.
- Never dispatch the grid, merge, or claim owner-Mac acceptance from Linux.
- Keep `BUILD_STATE.md` truthful and `RESUME.md` short. Older build folders live on `archive/build-contracts-to-v<build>` branches at the same paths (latest: `archive/build-contracts-to-v6.8.8.9`).
