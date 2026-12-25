# LocAI build authority

v6.8.8.13 (TIA Home) is merged to `main` (PR #132, merge `1cbf1dfd`; `package.json` 6.8.8.13; close report `docs/build-contract/v6.8.8.13/CLOSEOUT.md`; its session reports are on `archive/build-contracts-to-v6.8.8.13`). v6.8.8.14 "Pocket" (TIA on Ty's iPhone as a free Home Screen app) is in progress on `claude/zealous-tesla-023iat`, from `main` at `1cbf1dfd`; `package.json` stays 6.8.8.13 until its Gate Z; no Swift changes in this build. Plan `docs/build-contract/v6.8.8.14/PLAN.md`. Session 1 (`GATE_S1.md`): `src/pocket/`, served on `:8891` by `scripts/remote/pocket-assets.mjs`; the phone's own key; her body and first screens over TIA Link; a phone's spoken words become its turn and her voice goes back to it (`scripts/remote/link-voice.mjs`, `link-speech.mjs`); five checks for a real iPhone. v6.8.8.12 (PR #131), v6.8.8.11 (#130), v6.8.8.10 (#129), v6.8.8.9 (#128), v6.8.8.8 (#127), v6.8.8.7 "Everyday" (#126) and v6.8.8.6 "Errand" (#125) are merged. The Hub has changed LocAI's code twice: Gemini 4 Neon (#122) and GPT-6.2 Sol and Astra (#123). Older build folders are on archive branches (latest `archive/build-contracts-to-v6.8.8.13`, made from `1cbf1dfd`).

Always read: `docs/HOUSE_RULES.md` (it wins), `RESUME.md`, `docs/LocAI_CODEMAP.md`.
Only when your gate touches it: `docs/TESTING.md` before writing or registering a test; `docs/DESIGN_RULES.md` before UI work; `docs/PROBE_KIT.md` before touching a probe.

- Rules 17 and 18: push at the end of each gate; Sonnet subagents run tests, write test files and paperwork and read CI, the builder writes code.
- Rule 19: a build that deletes or replaces code retires the tests pinned to it in the same gate.
- Rule 20: while coding, `npx tsc -b` and only the tests you are writing or changing; before a push, `npx tsc -b`, `node scripts/preflight.mjs` and the tests you wrote or edited, plus (a push that runs CI) the test files `node scripts/preflight.mjs --runs-ci` lists under `PUSH_TEST_FILES`. Never run the quick lane in the container; the CI Mac is the lane. One code push per gate; paperwork after a green tip goes up with `[skip ci]`. No plain re-runs, no outer timeouts, no raised test timeouts, no test that depends on today's date.
- Never read `src/utils/hub.ts` whole; open the functions your gate names.
- Never dispatch the grid, merge, or claim owner-Mac acceptance from Linux.
- Keep `BUILD_STATE.md` truthful and `RESUME.md` short. Older build folders live on `archive/build-contracts-to-v<build>` branches at the same paths (latest: `archive/build-contracts-to-v6.8.8.13`).
