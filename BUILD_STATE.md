# v6.8.8.1 "Scan" (CLOSED AS A CANDIDATE · NOT RELEASED)

Branch `claude/magical-cerf-war41e`, started from `main` at `8fd27e4` (the v6.8.8 merge). **The candidate is the branch tip** (house rule 14). Plan: [PLAN](docs/build-contract/v6.8.8.1/PLAN.md). Close report: [CLOSEOUT](docs/build-contract/v6.8.8.1/CLOSEOUT.md).

**Status: v6.8.8.1 closed as a candidate: owner check run with exceptions; one PR to main, opened at the close, for Ty to merge. Next build: v6.8.8.2 (the sleep framework and overall quality).** Linux-checked; Swift compiled on the sandbox Mac CI. Ty ran the owner check on his Mac on 11-24. The milestone grid has not been run on this build. Nothing here is claimed beyond what Ty saw.

- **Gates:** A to D built. A, the SHARP runner "LocAI Shape" and its probe: Ty's receipt is VALID. B, leftovers: built; B5 redone. C, Scan: passed by Ty's owner check. D, the 3D copy and tickers: passed after the re-check fixes.
- **Owner check, 11-24 (on `c2ec496f`):** the eight fixes pass; scan by voice passes; echo run a passes (F12 proven). **Exceptions, carried to v6.8.8.2:** the typed lookup step failed (a late routing decision, so no lookup and an invented date); a junk "(No information available…)" reply; the Qwen check-up has new misses (n7, r5, r51) and slower routing (about 1.2 s against 1.0 s); a "short on memory" dip during a scan (SHARP's about 5 GB), recorded with no fix.
- **After the owner check:** one last fix push (`e4e639aa`): a larger roll wheel, the C key no longer starts a hand capture, the facts line says "Prices wait for you to confirm", acorn in npm's order. It is not owner-checked.
- **Desk Lab correctives:** the ones moved to the iPhone scan track in v6.8.8 are closed as obsolete (Ty, 11-23); their first values stay as built.
- **Last merged build:** v6.8.8 "TIA" was merged to `main` by Ty at `8fd27e4` ([pull request 115](https://github.com/tylerboor-gif/LocAI-Studio/pull/115)).
- **Known failing, not from this build:** `tests/hub-execution/v6875-gate8.ts` "planning the Hub refuses…" is in `KNOWN_FAILING`, bisected to `1bc1a817`. It fails wherever it runs. A Hub change, for the later Hub build.
- **Repository:** at this close, `docs/build-contract/v6.8.8/` and the superseded gate reports GATE_A, GATE_B and GATE_C moved to the archive branch `archive/build-contracts-to-v6.8.8.1` (house rule 16). `docs/build-contract/v6.8.8.1/` keeps PLAN.md, CLOSEOUT.md and GATE_D.md. Older build folders are on `archive/build-contracts-to-v6.8.8`.

## History

The older text of this file (every v6.8.8 gate record, v6.8.7.5 and earlier builds) is kept on the archive branch at the same path, as of `13e5f28a`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/BUILD_STATE.md
