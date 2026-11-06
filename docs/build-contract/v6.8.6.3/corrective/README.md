# Stage 3 corrective candidate — v6.8.6.3

**Not qualified / not released. Gate H remains unauthorized.** Branch `fix/v6.8.6.3-stage3-corrective-sol`, pinned baseline `6560822421b9def1573e3af207765870d0b007ca` (verified against GitHub branch head). Separate worktree; original branch/evidence preserved. Version unchanged.

## Authority inspected

STAGE3_HANDOFF, PROGRESS, CLAIM_MATRIX, STAGE1_SMOKE_HANDOFF, the current REACH build plan and its decision register D-25–D-36; GitHub #86–#94 including all comments; related #18, #60, #65, #68, #76, #79 and implementation comments. `LOCAI_DESIGN_SYSTEM.md` and `LOCAI_UI_UX_SKILL.md` are not supplied in the pinned tree or uploaded attachments; use existing product tokens/components. The attached directive supersedes earlier stop instructions only within corrective Gates A–D.

## Owner observations preserved (Nov 5)

| Work | Accepted evidence |
|---|---|
| F0 remote/calendar authority | 7/7 PASS, duplicate prevention included |
| Ask TAI | Authenticated ping and conversation PASS |
| iPhone / Watch | Action Buttons PASS; Siri intentionally not a primary interface |
| F calendar | Create/approve PASS |
| G.1 | Trigger execution PASS; visible Mac notification failed |
| G.2 | Quiet hours PASS |
| G.3 | Full shutdown >15 min beyond due: Missed PASS |
| G.4 | Decline PASS; owner independently verified no event removed |
| G.6 | Delivered to iPhone; host-rule retrieval works; content and Mac notification defects |
| U.3 | Manual Stop/End core PASS; presentation rejected |
| Section 9 | Theme/responsive smoke owner PASS, subject to corrective changes |
| Calendar reads | Functional correctness owner PASS |

These remain historical owner PASS records. Changed dependencies get targeted resmokes, never retroactive erasure. F.6 everyday Shortcut revocation remains **DEFERRED**. Tests use isolated temporary stores/devices only. A4.1 strict remains **FAILED**; Apple fallback does not prove Qwen speed.

## Checkpoint A — authority and lifecycle integrity

Source commit: this checkpoint (resolve via `git log --grep='checkpoint A'`). Stable committed/pushed checkpoint; safely resumable. No owner Mac, accounts, devices or everyday credentials accessed.

| Finding | Source and correction | Evidence |
|---|---|---|
| TAI02 stale approval dispatch | `TaiTriggerApprovals.decide` dispatched BEFORE `pending/resolve`. Canonical server claim now precedes dispatcher confirmation; exact stored args used; single-use authorize after queue/duplicate waits. Claim expires at min(original expiry, 2 min). Resolved/expired/cancelled claims cannot dispatch. Restart never retries. | Corrective authority fixture: concurrent taps, stale/expired claim, expiry after waiting, failed action, lost execution/restart |
| #94 durable mismatch | Baseline `pending/resolve` updated only pending. Linked transition now updates run + latest summary; initial execution outcome preserved and append-only approval transitions retained. Activity uses the same approval workflow and dispatcher pipeline; reviewed dispatch retains trigger origin and exact args. | Baseline repro: pending=declined, run=waiting-approval, last=waiting-approval. Corrective decline/reload regression passes |
| TAI03 Pause | Baseline `enable(false)` leaves queued runs; `next` picks them up. Pause now cancels undispatched queued work and invalidates pending/claimed approvals; already-picked runs revalidate before dispatch/delivery. Explicit owner Run now on paused automation remains supported. | Baseline repro picked a paused queued run as running. Corrective queued/claimed/in-progress validation passes |
| TAI04 revoked work | Baseline revoke only settled undecided approvals, leaving inbox turns. Revocation now cancels queued turns and device-origin external runs; relay and dispatcher validate current device/turn before action; remote approvals claimed once at execution boundary. Body-await revocation is also rechecked. | Remote queue and external-run regression; existing Remote/Ask tests pass |
| TAI01 action truth | Baseline accepted executing, failed or unknown as sufficient success evidence, even for unrelated capabilities. Guard now requires matching effect and verified action; calendar wording cannot borrow a memory action's evidence. Otherwise states are corrected explicitly. | Failed/unknown/executing/refused and unrelated verified action regressions pass |

Validation: Node v24.19.0 / Linux, exact lockfile installed with `npm ci --ignore-scripts`; `npm run typecheck` exit 0. New corrective authority **7/7 PASS**; existing triggers **10/10 PASS**; existing hardening, F0 actions, Ask TAI, Remote TAI PASS (raw logs in evidence/). Initial restricted-sandbox HTTP tests were blocked by `listen EPERM`; rerun with authorized loopback networking passed. Not a product failure or hardware PASS.

Test rewrite R-23: original `v6863-triggers` approval assertion used the insecure dispatch-then-resolve sequence. It now exercises `decideTriggerPending`; all policy/side-effect assertions preserved. No prior tests/claims removed.

Remaining risks: a process lost after dispatch is **outcome unknown**, never automatically retried; owner inspects Activity/world before creating another action. Mac native permission enforcement and real owner approval smoke remain hardware obligations. The action-claim guard recognizes explicit action wording; it is evidence reporting, never execution authority. Owner scheduling policy #92 pending; 10-minute implementation preserved.

Next: checkpoint B (workspaces/Mini-TAI), C (delivery/voice), D (bounded qualification/artifacts), then STOP. No merge/tag/publication/version bump/full grid.
