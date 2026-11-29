# v6.8.8.3 "Home" closed, waiting for Ty's verification (NOT RELEASED · candidate)

Branch `claude/adoring-mccarthy-efele7`, from `main` at `7ada15d6` (v6.8.8.2 "Sleep", merged 11-27). Candidate: the branch tip, named by its SHA in the pull request (house rule 14; nothing is pushed after it is named). Close report: [CLOSEOUT](docs/build-contract/v6.8.8.3/CLOSEOUT.md), with Ty's verification list at the top. Plan: [PLAN](docs/build-contract/v6.8.8.3/PLAN.md). Corrective: [CORRECTIVE](docs/build-contract/v6.8.8.3/CORRECTIVE.md), then [RESUME_AFTER_G2](docs/build-contract/v6.8.8.3/RESUME_AFTER_G2.md), which wins over CORRECTIVE where they differ; CORRECTIVE wins over PLAN. Gates: [F](docs/build-contract/v6.8.8.3/GATE_F.md) and [G (corrective G1 to G5)](docs/build-contract/v6.8.8.3/GATE_G.md). Gate 0, A to E reports and the inventory are on the archive branch `archive/build-contracts-to-v6.8.8.3`, same paths.

**Status:** closed, waiting for Ty's verification. All gates (0, A to E, the corrective G1 to G5, F) are built on Linux with tests. Version 6.8.8.3. Sandbox CI on `b787fdb5` was green (run 46187809294: 8 pass, 1 not run, NEEDS_FULL_XCODE; the quick lane passed 220 of 220 on the last green run). Nothing is claimed on Ty's Mac beyond the two earlier receipts below. The milestone grid has not run.

**Next:** Ty's verification list (top of CLOSEOUT), then his merge of the one PR. The next build is v6.8.8.4; CLOSEOUT's carried list is its starting point.

**Question for Ty (one):** G4 asks `request` on every turn via the facts call, because hold, waiting, save, deeper and qwen need it, not only on lookup turns as RESUME_AFTER_G2 worded it. Default: every turn. If he wants lookups only, those five stop working.

**Built since G2b (details in [GATE_G](docs/build-contract/v6.8.8.3/GATE_G.md) and [GATE_F](docs/build-contract/v6.8.8.3/GATE_F.md)):**
- **G3:** a turn the browser's 1,400 ms bound closed stays joinable for 4 s from when her reply was audible. His continuation is judged by her words, not timing, then joined and answered once. Live memory learns the joined text. The noticer keeps one distilled sentence, never a raw quote.
- **G4:** variant d. `request` and `continues_topic` left the routing decision for a small on-device facts call beside it (router version 8); an unknown intent falls back to the keyword rules' intent. `route-1` stays in the kit and is not re-run.
- **G5:** a deleted file runs only the tests that imported it at the base; sandbox CI plans from the last green sandbox run; the lane lists the 20 slowest files; house rule 19 added. No test needed deleting.
- **F:** stored playbooks, a model pick when a label is missing (host-validated), practice in sleep in its own LocAI Browser on loopback, a private-cloud label proposal replayed on held-out runs, change kind `playbook` with Undo, announcement and watch, the pass rate in the Sleep history, probe `practice-1` (on device only).
- **Not proven:** Ty's voice check (long sentence with a pause), `practice-1`, and the routing target (47 of 61 at about 1.25 s).

**Ty's receipts on `b34c2d7c` (PR #101):** INVALID only because the builder's report gave him a wrong full SHA (first 8 characters right, the rest invented). The planner says use them.
- `practice-0`: RUNS_UNATTENDED. 3 of 3 runs completed, 20 steps, 2.1 s, focus never stolen, commit step never pressed, 0 site posts.
- `route-1` (same numbers as his earlier run on `b6b23d59`), of 61 cases:

  | Variant | Right | Unknown | Median |
  |---|---|---|---|
  | a | 43 | 16 | 1,497 ms |
  | b | 44 | 14 | 1,358 ms |
  | c | 45 | 16 | 1,396 ms |
  | d | 47 | 10 | about 1,255 ms |
  | e | 46 | 12 | about 1,200 ms |

  Missed in every variant: r18, r32, r33, r36, r37, r44, r45, r48, r49, r50, r51, r57, r60, r61. G4 takes variant d. Ty is not asked to re-run `route-1`.
- **Binding:** probe commands for Ty are always `npm run probe -- --stage <stage> --sha $(git rev-parse HEAD)`, never a typed SHA.

**Corrective G1 (unblock) and G2 (to the locked reference), details in [GATE_G](docs/build-contract/v6.8.8.3/GATE_G.md):**
- G1: the settings rail's host mounts on every TIA stage page (it had escaped into the stage); the E1 migration is re-runnable (two tests were red); tail-words judges where a range began; the `talk` probe is split into `talk` and `talk-turns` (each within 64 metrics); `practice-0` waits for the page URL to change after a press (the `LABEL_NOT_FOUND` cause, proven by Ty's receipt); the new stage `route-1`.
- G2: Activity (strip, one chip row, folded days, inspector on pick, exports; the "Uncertain" scan cause fixed), Conversations (five compact rows), Abilities (group tabs, a card per ability, "Asks first / On her own"), Memory (tabs, Working habits with Undo and Delete), Check-up Skills exports, toggles beside their labels, small defects, `docs/DESIGN_RULES.md`. The `tiaFolds` lint list shrinks only.

**Earlier gates (built on Linux, not proven on Ty's Mac):**
- **0:** the `sleep-1` receipt fixed, sleep efficiency, the Mac probe stage `g0`, the code inventory. [GATE_0](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_0.md)
- **A:** Forge, the 'ty' chrome, the xAI Welcome overlay and the GPT/Gemini/Kimi home pages removed; the store records `interact`; the check-up asks Apple, the router and the private cloud. [GATE_A](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_A.md)
- **B:** TIA is a top-bar tab with a sidebar of nine pages; Test Lab left the Hub; the stage does not scroll. [GATE_B](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_B.md)
- **C:** duplicates removed, one look, Activity and Conversations rebuilt. D5 (the Hub job limits) is unchanged. G2b changes the rail's order. [GATE_C](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_C.md)
- **D:** one Account spine for every provider; saved layouts reset once; the Hub's chip shows its own spend. [GATE_D](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_D.md)
- **E:** memory health (the cause of six days without facts named from code, not confirmed on the Mac), sleep's budget 40, the sleep history view, lessons hold on variations, working habits. [GATE_E](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_E.md)
- **F:** the practice site, the playbook format, the host loop and `practice-0` (passed on Ty's Mac), then practice in sleep and playbook changes (see Built since G2b). [GATE_F](docs/build-contract/v6.8.8.3/GATE_F.md)

**Answered by Ty (CORRECTIVE, "Answers to your earlier questions"):** the noticer rule is accepted; the Hub job limits editor stays on TIA's page; screenshots go on the PR, not in git.

**Last merged build:** v6.8.8.2 "Sleep" at `7ada15d6`. Its folder is on the archive branch `archive/build-contracts-to-v6.8.8.3`, same path.

**Not verified by Ty:** all of it. He looked at G2 visually and gave notes; he has not accepted any gate. His two receipts (`practice-0`, `route-1`) are the only Mac results. Everything else, including the noticer fix and its cause, the sleep history, the new Activity, Conversations, Abilities and Memory, and the check-up's new subjects, is Linux-checked only. No screenshots are in git (house rule 8).

**Known failing:** only the Hub tests in `KNOWN_FAILING` (`tests/hub-execution/v6875-gate8.ts`, `tests/hub-execution/v6821-contained-profile.ts`), for a later Hub build. The earlier failures were fixed in G1 (the two migration tests, tail-words, talk-1). Nothing was added to `KNOWN_FAILING` or `HELD_TESTS`.

## History

v6.8.8.2's folder and this build's Gate 0 and A to E reports are on `archive/build-contracts-to-v6.8.8.3`, same path: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.2/CLOSEOUT.md. v6.8.8.1's folder and v6.8.8.2's superseded gate reports are on `archive/build-contracts-to-v6.8.8.2`, same path: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.2/docs/build-contract/v6.8.8.1/CLOSEOUT.md

The older text of this file (every v6.8.8 gate record, v6.8.7.5 and earlier builds) is on the archive branch `archive/build-contracts-to-v6.8.8`, same path, as of `13e5f28a`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/BUILD_STATE.md
