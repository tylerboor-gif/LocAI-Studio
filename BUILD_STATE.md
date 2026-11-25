# v6.8.8.2 "Sleep" (IN PROGRESS · NOT RELEASED)

Branch `claude/gifted-mayer-yywhg7`, started from `main` at `90b04da1` (the v6.8.8.1 merge). Plan: [PLAN](docs/build-contract/v6.8.8.2/PLAN.md). Gate reports in `docs/build-contract/v6.8.8.2/`.

**Status: Gate A built and pushed; Gate C in progress.** Linux-checked; the sandbox Mac CI is the full check. Nothing is claimed on Ty's Mac until he runs it.

- **Gate A, measure Apple's private cloud through `fm serve`: built.** The launcher supervises `fm serve`, a streaming client with receipts, the usage log, probe stage `pcc-1`, check-up subject `pcc`. No change to how TIA answers. Waiting for Ty's `pcc-1` run (the stop rule). [GATE_A](docs/build-contract/v6.8.8.2/GATE_A.md)
- **Gate C, leftovers: in progress.** Gates B, D, E follow.
- **Last merged build:** v6.8.8.1 "Scan", merged by Ty at `90b04da1` ([pull request 116](https://github.com/tylerboor-gif/LocAI-Studio/pull/116)).
- **Known failing, not from this build:** `tests/hub-execution/v6875-gate8.ts` and `tests/hub-execution/v6821-contained-profile.ts` (in `KNOWN_FAILING`, for the later Hub build).

The v6.8.8.1 close state is in its [CLOSEOUT](docs/build-contract/v6.8.8.1/CLOSEOUT.md).

## History

The older text of this file (every v6.8.8 gate record, v6.8.7.5 and earlier builds) is kept on the archive branch at the same path, as of `13e5f28a`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/BUILD_STATE.md
