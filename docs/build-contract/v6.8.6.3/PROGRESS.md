# v6.8.6.3 "Reach" — progress

**Current gate: A (Stage 1).** Gate 0 is done. Next step: Gate A §3.4 (A01, A03, A04), then §3.1, §3.3, §3.2/§3.2b and §3.5; then Gate B; then the Stage 1 smoke panel and STOP.

- Plan status: **Authorized by owner kickoff, Nov 2; staged** (the plan file's own PLACEHOLDER header is superseded by this line). Stage 1 = Gates 0, A, B → STOP for smoke sections A, A2, A3, A4, B. Stage 2 = Gate C, then Gate D from §6.0 (Tailscale probe first) → STOP for C, D0, D. Stage 3 = Gates F, G → STOP for F, G; then Gate H.
- Branch: `claude/elegant-bell-w7ohxz` (session-pinned; logical `feat/v6.8.6.3-reach`). No rebase, no force-push.
- Baseline: `d7af9b9da1c6afc23cc87af0cd10392aa0e9401a` (v6.8.6.2 `main`, owner-accepted development baseline with exceptions).
- Inventory and filled records: [GATE_0_INVENTORY.md](GATE_0_INVENTORY.md).

## Gate status

| Gate | Stage | State | Commit |
|---|---|---|---|
| 0 | 1 | done | see git log ("Gate 0") |
| A | 1 | in progress | |
| B | 1 | pending | |
| S (A, A2, A3, A4, B) | 1 | pending | |
| C, D | 2 | not started | |
| F, G | 3 | not started | |
| H | — | not started (panel removal only when the owner says so) | |

## Decisions

| ID | Decision |
|---|---|
| D-01 | Work on the session branch `claude/elegant-bell-w7ohxz`; `feat/v6.8.6.3-reach` is the logical name. |
| D-02 | v6.8.6.2 recorded as an owner-accepted development baseline with exceptions, on v6.8.6.1's terms ([record](../v6.8.6.2/DEVELOPMENT_BASELINE_ACCEPTANCE.md)); `BUILD_STATE.md`'s stale "qualification not started" is corrected in the first commit. `current.json` keeps the v6.8.6.2 block as `previous_work_v6862`, with its baseline status updated to accepted. |
| D-03 | Version bumped to 6.8.6.3 at Gate 0 (`package.json`, `package-lock.json` top level and `packages[""]`, `APP_VERSION`). |
| D-04 | 6.8.6.3 release manifest (`src/utils/bench/suites.ts`): v6.8.6.1's and v6.8.6.2's focused files carried forward through shared lists (`V6861_REGRESSIONS`, new `V6862_REGRESSIONS`, also used by the 6.8.6.2 manifest, unchanged in content). Every new v6.8.6.3 test is added as it lands. All permanent suites stay blocking. |
| D-05 | Short current handoffs rewritten (`BUILD_STATE.md`, `RESUME.md`, `docs/LocAI_START_HERE.md`) with one lifecycle token, `QUALIFICATION IN PROGRESS / NOT RELEASED`. |
| D-06 | Version artifacts: `docs/V6_8_6_3_CHANGELOG.md`, `docs/V6_8_6_3_ISSUE_STATUS.md`, `HANDOFF.md` (stub until Gate H), `docs/qualification/v6.8.6.3/FINAL_QUALIFICATION.md` (lifecycle placeholder, no result), a v6.8.6.3 row in `src/pages/Releases.tsx`, `current.json`. |
| D-07 | The plan is committed byte for byte (SHA-256 `a340b80c…5ff3`); its status lives in this file. |
| D-08 | **Qwen cancellation design (§3.1, from the code; no cancellation exports exist).** (1) Prefill becomes interruptible at the next 512-token chunk: the worker passes its own KV-cache list to mlx-vlm, whose iteration at every chunk boundary raises a private "cancelled during prefill" signal once the cancel flag is set (mlx-vlm 0.7.8 evaluates `[c.state for c in prompt_cache]` after each chunk). (2) The worker reports its phase (`prefill`/`decode`, start time, prompt tokens) in `/health`; the launcher's grace expiry waits in short steps while the worker answers and reports `prefill`, bounded by a ceiling, and records the extra wait. (3) A new request from the same browser session supersedes a draining one: the launcher waits (bounded) for the drain instead of refusing. (4) A worker stopped by the last-resort safeguard, or one that crashed, restarts automatically and quietly (bounded: at most 3 restarts in 10 minutes), and records why; TAI says one plain line only when a reply was lost. |
| D-09 | **A03 pending-action journal in the browser** (`localStorage`, synchronous, written before execution). The launcher's ledger may be the storage that is failing, so the journal does not depend on it. The record is completed with the final entry after the run; phase 2's append clears it; three failed appends leave it as "unrecorded" with a turn chip and a TAI Activity banner; recovery (host start, Activity open, a timer) appends it later, treating "already exists" as recorded, and never re-runs the action. A record still "running" at recovery (LocAI closed mid-action) is appended with the new status `interrupted` ("outcome unknown; check it"), never re-executed. |
| D-10 | **A04:** cloud settings fail closed. A missing value keeps today's defaults (an intentional saved choice is kept); an **unreadable or corrupt** stored value disables cloud escalation and raises a plain banner until the owner saves a choice. **Zero-egress** is a new switch in the same store (`zeroEgress`), checked at the single lane entry (`runCloudLane`) and in `withCloudLanes`, shown in "What TAI can do" and Diagnostics. |
| D-11 | **`configure` effect class:** changes LocAI's own settings only; policy free; not recorded in TAI Activity; not verified; no chip. `mic.choose` is reclassified. |
| D-12 | **Voice (§3.2/§3.2b):** applying a Qwen voice (and LocAI start, and session start, when one is selected) warms the TTS model; a reply never switches voices. When the chosen voice is not ready, the first sentence waits up to an owner-set limit (default 3 s) with a "TAI's voice is warming up" chip; then TAI speaks in the chosen voice, or the reply stays silent with its text shown. The Apple voice stands in only when the owner turns on "Use the Apple voice while warming up". A speed slider (0.75×–1.5×, default 1.0×) applies to Apple speech (native rate) and to Qwen audio (time-stretch with pitch kept in LocAI Voice). |
| D-13 | **Standing read consents (Gate B):** persisted by the launcher's consent ledger in `.locai/tai/consent/standing.json` (local only), for read senses (`calendar-read`, `spotlight`); they survive restarts and new days and end only when the owner revokes them. Temporary arms stay temporary until the owner taps "Keep this on". `ambient-listening` stays temporary (not a read sense). |
| D-14 | Remote transport: decided at Stage 2 from the owner's Tailscale probe results (owner instruction). |
| D-15 | Trigger schedule storage and morning-brief channels: decided at Stage 3's start. |

## Gate 0 (2026-11-02)

- Records filled from the repo; UNKNOWN where the repo has nothing (Qwen cancellation exports, the audit's final report).
- Validation on the Gate 0 commit: see the commit message (preflight, typecheck, version, authority).
