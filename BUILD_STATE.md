# v6.8.8.3 corrective under way (G1 to G5 and F built; CI, then Z · NOT RELEASED)

Branch `claude/adoring-mccarthy-efele7`, from `main` at `7ada15d6` (v6.8.8.2 "Sleep", merged 11-27). Candidate: the branch tip (named in the builder's report, from `git rev-parse HEAD`). Plan: [PLAN](docs/build-contract/v6.8.8.3/PLAN.md). Corrective: [CORRECTIVE](docs/build-contract/v6.8.8.3/CORRECTIVE.md), then [RESUME_AFTER_G2](docs/build-contract/v6.8.8.3/RESUME_AFTER_G2.md), which wins over CORRECTIVE where they differ; CORRECTIVE wins over PLAN. Gates: [0](docs/build-contract/v6.8.8.3/GATE_0.md), [A](docs/build-contract/v6.8.8.3/GATE_A.md), [B](docs/build-contract/v6.8.8.3/GATE_B.md), [C](docs/build-contract/v6.8.8.3/GATE_C.md), [D](docs/build-contract/v6.8.8.3/GATE_D.md), [E](docs/build-contract/v6.8.8.3/GATE_E.md), [F](docs/build-contract/v6.8.8.3/GATE_F.md), [G (corrective G1, G2)](docs/build-contract/v6.8.8.3/GATE_G.md). Inventory: [GATE_0_INVENTORY](docs/build-contract/v6.8.8.3/GATE_0_INVENTORY.md).

**Status:** Gates 0 and A to E are built on Linux with tests. Corrective G1, G2 and G2b are built and pushed (sandbox CI on `b34c2d7c` green, run 46171912908). G3, G4, G5 and Gate F are now built and pushed too. On `e004bdee` typecheck is clean, the touched tests pass and the quick lane `--pre-push` passed (136 files, 6 NOT RUN needing macOS, 7m20s). Nothing is claimed on Ty's Mac beyond the two receipts below. The milestone grid has not run.

**Next, in order:** read CI on the closing push, then Z (version, notes, CLOSEOUT, archive, PR).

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
- **0:** the `sleep-1` receipt fixed, sleep efficiency, the Mac probe stage `g0`, the code inventory. [GATE_0](docs/build-contract/v6.8.8.3/GATE_0.md)
- **A:** Forge, the 'ty' chrome, the xAI Welcome overlay and the GPT/Gemini/Kimi home pages removed; the store records `interact`; the check-up asks Apple, the router and the private cloud. [GATE_A](docs/build-contract/v6.8.8.3/GATE_A.md)
- **B:** TIA is a top-bar tab with a sidebar of nine pages; Test Lab left the Hub; the stage does not scroll. [GATE_B](docs/build-contract/v6.8.8.3/GATE_B.md)
- **C:** duplicates removed, one look, Activity and Conversations rebuilt. D5 (the Hub job limits) is unchanged. G2b changes the rail's order. [GATE_C](docs/build-contract/v6.8.8.3/GATE_C.md)
- **D:** one Account spine for every provider; saved layouts reset once; the Hub's chip shows its own spend. [GATE_D](docs/build-contract/v6.8.8.3/GATE_D.md)
- **E:** memory health (the cause of six days without facts named from code, not confirmed on the Mac), sleep's budget 40, the sleep history view, lessons hold on variations, working habits. [GATE_E](docs/build-contract/v6.8.8.3/GATE_E.md)
- **F:** the practice site, the playbook format, the host loop and `practice-0` (passed on Ty's Mac), then practice in sleep and playbook changes (see Built since G2b). [GATE_F](docs/build-contract/v6.8.8.3/GATE_F.md)

**Answered by Ty (CORRECTIVE, "Answers to your earlier questions"):** the noticer rule is accepted; the Hub job limits editor stays on TIA's page; screenshots go on the PR, not in git.

**Last merged build:** v6.8.8.2 "Sleep" at `7ada15d6`. Its folder stays in `docs/build-contract/v6.8.8.2` for now.

**Not verified by Ty:** all of it. He looked at G2 visually and gave notes; he has not accepted any gate. His two receipts (`practice-0`, `route-1`) are the only Mac results. Everything else, including the noticer fix and its cause, the sleep history, the new Activity, Conversations, Abilities and Memory, and the check-up's new subjects, is Linux-checked only. No screenshots are in git (house rule 8).

**Known failing:** only the Hub tests in `KNOWN_FAILING` (`tests/hub-execution/v6875-gate8.ts`, `tests/hub-execution/v6821-contained-profile.ts`), for a later Hub build. The earlier failures were fixed in G1 (the two migration tests, tail-words, talk-1). Nothing was added to `KNOWN_FAILING` or `HELD_TESTS`.

## History

Gates A to E's reports and v6.8.8.1's folder are on the archive branch `archive/build-contracts-to-v6.8.8.2`, same path: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.2/docs/build-contract/v6.8.8.1/CLOSEOUT.md

The older text of this file (every v6.8.8 gate record, v6.8.7.5 and earlier builds) is on the archive branch `archive/build-contracts-to-v6.8.8`, same path, as of `13e5f28a`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/BUILD_STATE.md
