# v6.8.8.1 "Scan" (IN PROGRESS · NOT RELEASED · NOT QUALIFIED)

Branch `claude/magical-cerf-war41e`, started from `main` at `8fd27e4` (the v6.8.8 merge). **The candidate is the branch tip** (house rule 14). Plan: [PLAN](docs/build-contract/v6.8.8.1/PLAN.md); the plan is the kickoff. The release name "Scan" is the planner's default. Linux-checked; Swift compiled on the sandbox Mac CI. Nothing here is accepted on Ty's Mac. The milestone grid has not been run on this build.

- **Gates:** A to D built. A: the SHARP runner "LocAI Shape", its setup and its probe `desk-scan-1`; Ty ran the probe on 11-24 (VALID, `SCANNED_BOTH`; way (b) chosen) ([GATE_A](docs/build-contract/v6.8.8.1/GATE_A.md)). B, leftovers: B5 redone 11-24 ([GATE_B](docs/build-contract/v6.8.8.1/GATE_B.md)). C and D pushed. **Ty's owner check, part 1, was run 11-24 on `3f1c5a53`:** scan by chip and scan by voice 3.1 passed (171,808 Gaussians, 100 frames a second, hands 19 a second; measuring switch 84 to 100 frames a second); setup needed `npm install`; he asked for eight fixes. The eight fixes are being pushed now ([GATE_D, Re-check fixes](docs/build-contract/v6.8.8.1/GATE_D.md#re-check-fixes-ty-1124)). The new owner check is in [CLOSEOUT](docs/build-contract/v6.8.8.1/CLOSEOUT.md#tys-owner-check), waiting for Ty on the new branch tip. Close not started.
- **Gate A stop rule:** did not trigger; Ty judged (b) good.
- **Desk Lab correctives:** the ones moved to the iPhone scan track in v6.8.8 (D1, D1R and D2 first values, U3 step 4) are closed as obsolete (Ty, 11-23); their first values stay as built.
- **Last closed build:** v6.8.8 "TIA" was merged to `main` by Ty at `8fd27e4` ([pull request 115](https://github.com/tylerboor-gif/LocAI-Studio/pull/115)). Close report: [CLOSEOUT](docs/build-contract/v6.8.8/CLOSEOUT.md). Ty's final-check results are not written there; none are claimed here.
- **Known failing, not from this build:** `tests/hub-execution/v6875-gate8.ts` "planning the Hub refuses…" is in `KNOWN_FAILING`, bisected to `1bc1a817`. It fails wherever it runs. A Hub change, for the later Hub build.
- **Repository:** build folders v6.8.6 to v6.8.7.5 and v6.8.8's superseded gate reports are on the archive branch `archive/build-contracts-to-v6.8.8` (house rule 16). `docs/build-contract/v6.8.8/` keeps the plan, Amendment 1, GATE_A, GATE_A2 and CLOSEOUT. The hygiene allowlist has no folder limits.

## History

The older text of this file (every v6.8.8 gate record, v6.8.7.5 and earlier builds) is kept on the archive branch at the same path, as of `13e5f28a`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/BUILD_STATE.md
