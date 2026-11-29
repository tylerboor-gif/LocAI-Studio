# LocAI start here — v6.8.8.3 "Home" is closed (the builds before it: v6.8.8.2 "Sleep", v6.8.8.1 "Scan", v6.8.8 "TIA", v6.8.7.5, the Hub build)

**NOT RELEASED · NOT QUALIFIED.** v6.8.8.3 "Home" is built and its close is written: [CLOSEOUT](build-contract/v6.8.8.3/CLOSEOUT.md). v6.8.8.2's close is on the archive branch `archive/build-contracts-to-v6.8.8.3`, same path (`docs/build-contract/v6.8.8.2/CLOSEOUT.md`); v6.8.8.1's close is on `archive/build-contracts-to-v6.8.8.2`; v6.8.8's close is on `archive/build-contracts-to-v6.8.8.1`.
Status and next steps: [RESUME.md](../RESUME.md). Build status: [BUILD_STATE.md](../BUILD_STATE.md). Every section below
is history, not current instructions.

> **v6.8.8.1 close:** `docs/build-contract/v6.8.8/` and v6.8.8.1's GATE_A, GATE_B and GATE_C now live on the archive branch `archive/build-contracts-to-v6.8.8.1`, same paths; links below into them point there.
>
> **v6.8.8 close:** links below into `docs/build-contract/v6.8.6` … `v6.8.7.5`, and into v6.8.8's gate reports other than the plan, Amendment 1, GATE_A, GATE_A2 and CLOSEOUT, point at files that now live on the archive branch `archive/build-contracts-to-v6.8.8` (same paths).

---

# LocAI start here — v6.8.7 work (historical)

> **v6.8.7.3 cleanup:** links below into `docs/qualification/`, `docs/archive/`, `docs/owner-evidence/`, the root-level `V6_*` files and build folders before v6.8.6 point at files that now live on the archive branch `archive/evidence-pre-v6873` (same paths). See `docs/build-contract/v6.8.7.3/GATE_0_CLEANUP.md`.

**CLOSED FOR OWNER GRID · NOT RELEASED · NOT QUALIFIED.** Development baseline: `d6603f984cf3991a61c6c18b35b6b515eb170ab7` (v6.8.6.6 owner-accepted development baseline with exceptions; its 411 executed / 404 PASS / 7 FAIL receipt is unchanged). The historical qualified baseline remains v6.8.6 (344/344 at the recorded source). App version 6.8.7 is a Hands pilot: a supervised rehearsal on a local practice site only. It cannot reach a real website or make a purchase, and Gate 8 (real booking) is DEFERRED / NOT RUN. Raw failures stay failures; no milestone grid has been run on this version.

Current branch: `claude/v6.8.7-sol-hands`, draft PR #107. The candidate is the branch tip; the owner tests by pulling it in GitHub Desktop. Machine-readable pointer: [current.json](qualification/current.json). Handoff and owner-accepted exceptions: [RESUME.md](../RESUME.md). Build status: [BUILD_STATE.md](../BUILD_STATE.md). Closeout record: [CLOSEOUT.md](build-contract/v6.8.7/CLOSEOUT.md). Every section below is retained strictly as historical context, not current instructions.

---

# LocAI start here — superseded v6.8.6.6 work (historical)

**QUALIFICATION IN PROGRESS / NOT RELEASED.** The active v6.8.6.6 back-out is **NOT FULLY QUALIFIED**. The historical qualified baseline remains v6.8.6 (344/344 at the recorded source), not the current candidate. The exact-source macOS native build passed on 14676d9; the subsequent change is authority metadata only, with no new release claim. GitHub milestone attempt 42718586835 stopped at ENTRYPOINT_SCOPE before running product tests. The two named owner exceptions remain recorded in RESUME; raw failures stay failures. This paragraph supersedes older status language below.

Current branch: `claude/ecstatic-noether-xbuqcm`. Machine-readable pointer: [current.json](qualification/current.json). Owner-authorized back-out and its two exact exceptions: [RESUME.md](../RESUME.md). Build status: [BUILD_STATE.md](../BUILD_STATE.md). The section that follows describes the superseded v6.8.6.3 Gate H work and is retained strictly as historical context, not current instructions.

---

# LocAI start here — v6.8.6.3 Gate H

**ENGINEERING CLOSED / NOT FULLY QUALIFIED / KNOWN EXCEPTIONS. NOT RELEASED.** Frozen source `40277d3e50455393a65d4c16815afd56a9dd6c45`; independent qualification is pending. Version remains 6.8.6.3. The v6.8.6.2 development baseline was owner-accepted with exceptions, not a full-grid PASS.

Current work is Gate H closure on `chore/v6.8.6.3-gate-h-closure`. The temporary smoke panel and its obsolete runner were removed; historical smoke and qualification evidence remain. Bounded typecheck/build/focused checks passed. Known exceptions are in the Gate H closure report and #96/#97. The independent planning/review assistant owns final qualification of the exact SHA; this checkpoint is not release approval.
Read, in order: [current build state](../BUILD_STATE.md), [v6.8.6.3 progress](build-contract/v6.8.6.3/PROGRESS.md), [qualification pointer](qualification/current.json), [owner decision register](build-contract/v6.8.6.3/OWNER_DECISIONS.md), [modernization authority](engineering/modernization/AUTHORITY.md), [historical evidence index](engineering/modernization/HISTORY_INDEX.md).

**Do not use historical handoffs as current instructions.** The original v6.8.6 tree is preserved at `9b9152c`, plus a private release archive (download and restore tested; **not an off-account immutable backup**). The 500 inherited claim bindings and the three dynamic expressions remain review debt. These notes retire no test or protection. All 17 permanent suites remain blocking. The protected 344 test paths, the 17 v6.8.6.1 tests, every v6.8.6.2 test and every v6.8.6.3 test are registered in the 6.8.6.3 release manifest.
