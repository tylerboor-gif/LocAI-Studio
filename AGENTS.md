# LocAI build authority

v6.9 "First Light", session 4 of 5 done, session 5 and Gate Z next, on `claude/loving-wright-aojtfz`, from `main` at `992bd7eb`; `package.json` stays 6.8.8.14 until Gate Z. Plan `docs/build-contract/v6.9/PLAN.md`; kickoffs `SESSION_1.md` to `SESSION_4.md`, reports `GATE_S1.md` to `GATE_S4.md` beside it. All Swift for sessions 1 to 4 is in session 1, Gate A: sessions 2, 3 and 4 change none. v6.8.8.14 "TIA in your pocket" (TIA on Ty's iPhone as a free Home Screen app, `src/pocket/`) is merged (PR #133, merge `992bd7eb`; close report `docs/build-contract/v6.8.8.14/CLOSEOUT.md`), as are v6.8.8.13 (#132), v6.8.8.12 (#131), v6.8.8.11 (#130), v6.8.8.10 (#129), v6.8.8.9 (#128), v6.8.8.8 (#127), v6.8.8.7 "Everyday" (#126) and v6.8.8.6 "Errand" (#125). The Hub has changed LocAI's code twice: Gemini 4 Neon (#122) and GPT-6.2 Sol and Astra (#123). Older build folders are on archive branches (latest `archive/build-contracts-to-v6.8.8.14`, made from `992bd7eb`).

Always read: `docs/HOUSE_RULES.md` (it wins), `RESUME.md`, `docs/LocAI_CODEMAP.md`.
Only when your gate touches it: `docs/TESTING.md` before writing or registering a test; `docs/DESIGN_RULES.md` before UI work; `docs/PROBE_KIT.md` before touching a probe.

- Rules 17 and 18: push at the end of each gate; Sonnet subagents run tests, write test files and paperwork and read CI, the builder writes code.
- Rule 19: a build that deletes or replaces code retires the tests pinned to it in the same gate.
- Rule 20: while coding, `npx tsc -b` and only the tests you are writing or changing; before a push, `npx tsc -b`, `node scripts/preflight.mjs` and the tests you wrote or edited, plus (a push that runs CI) the test files `node scripts/preflight.mjs --runs-ci` lists under `PUSH_TEST_FILES`. Never run the quick lane in the container; the CI Mac is the lane. One code push per gate; paperwork after a green tip goes up with `[skip ci]`. No plain re-runs, no outer timeouts, no raised test timeouts, no test that depends on today's date.
- Never read `src/utils/hub.ts` whole; open the functions your gate names.
- Never dispatch the grid, merge, or claim owner-Mac acceptance from Linux.
- Keep `BUILD_STATE.md` truthful and `RESUME.md` short. Older build folders live on `archive/build-contracts-to-v<build>` branches at the same paths (latest: `archive/build-contracts-to-v6.8.8.14`).
