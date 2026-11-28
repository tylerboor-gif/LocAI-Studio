# v6.8.8.3 build state

Branch `claude/adoring-mccarthy-efele7`, from `main` at `7ada15d6`. Candidate: the branch tip, named by its SHA in the pull request (house rule 14). Closed, waiting for Ty's verification: [CLOSEOUT](CLOSEOUT.md). The root `BUILD_STATE.md` is the one source of truth; this is the build folder's summary of it. Order of authority: [RESUME_AFTER_G2](RESUME_AFTER_G2.md), then [CORRECTIVE](CORRECTIVE.md), then [PLAN](PLAN.md).

| Gate | State |
|---|---|
| 0 | Done on Linux. [GATE_0](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_0.md). Waiting for Ty's probes and check-up. |
| A | Done on Linux. [GATE_A](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_A.md). Waiting for Ty's steps. |
| B | Done on Linux. [GATE_B](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_B.md). TIA's own tab. Waiting for Ty's steps. |
| C | Done on Linux. [GATE_C](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_C.md). One thing in one place, one look. G2b changes the rail's order. |
| D | Done on Linux. [GATE_D](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_D.md). Account spine, reset layouts, the Hub chip. Waiting for Ty's steps. |
| E | Done on Linux. [GATE_E](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_E.md). Memory health, the 40-call budget, sleep fixes, the history view, variations, working habits. Waiting for Ty's steps. |
| Corrective | G1, G2 and G2b done and pushed (sandbox CI on `b34c2d7c` green, run 46171912908). G3 (voice joins a capped turn, memory, noticer), G4 (routing variant d, facts call) and G5 (CI plans from the last green run, deleted files, slowest files, rule 19) built and pushed. [GATE_G](GATE_G.md). Quick lane `--pre-push` passed on `e004bdee`. |
| F | Built and pushed: stored playbooks, a model pick for a missing label, practice in sleep, held-out replay, change kind `playbook` with Undo and watch, probe `practice-1`. `practice-0` passed on Ty's Mac earlier. [GATE_F](GATE_F.md). |
| Z | Done. [CLOSEOUT](CLOSEOUT.md). Version 6.8.8.3, release notes, archive branch `archive/build-contracts-to-v6.8.8.3`, folder trimmed (rule 16). Sandbox CI on `b787fdb5` green (run 46187809294). Waiting for Ty's verification, then his merge. |

**Question for Ty:** G4 asks `request` on every turn via the facts call (hold, waiting, save, deeper and qwen need it). Default: every turn.

**Not verified by Ty:** all of it. Ty looked at G2 visually (11-28) and gave notes ("Much better"); nothing is accepted. Built on Linux; his receipts cover `practice-0` and `route-1` only. The milestone grid has not run.
