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

## Checkpoint B — workspace and Mini-TAI corrections

Checkpoint A: `06ca09a0d9c11935d4119c94faf6a6caad80eba4`, pushed to the corrective branch. Checkpoint B source: resolve the commit named `checkpoint B`; source and evidence are committed together and safely resumable.

- Companion immersive renderer and independent overlay/dock placement preserved. Mini's expanded composer uses icon-only Stop / distinct power End; collapsed contextual control is nested with Restore / Move / Close, mutually exclusive by reply state. #86 corrected in source; owner visual resmoke pending.
- #93 cancellation hypothesis **reproduced deterministically**: a placement observer calls `place()` during the 560 ms animation; baseline cancelled before detecting unchanged destination. No-op now preserves animation; genuine geometry changes deliberately retarget from the animated rect. Also mark the initial unchanged placement as placed. Existing move curve and obstacle planner preserved. This reproduces a code defect, not proof of which frames in the owner's Mac recording took that path.
- Upper-right ring indicator now uses a legible phone outline, with actual orb geometry fallback for Mini and existing waiting/responding/reduced-motion behavior. No global status strip added.
- Voice Live Readings is first and about two-thirds of the desktop work area, with all existing instrumentation; engines/calibration alongside, Voice Studio below with usable space. Widgets preserved.
- Capabilities discovery and Automations are separate views. Automation list/detail, prominent notification/permission health, asynchronous polling, contextual existing approval workflow, run history, and When → Do → Deliver → Review editor. Saving an edited capability now preserves its saved argument set (baseline silently replaced it with `{}`). Weather egress is explicitly chosen, never silently enabled by the editor.
- Activity retains conversations/actions/approvals/retention/export and adds a dedicated action inspector. Export menu now portals into its active dialog, above content, with menu Escape consumed before preview Escape (#91). Native tools grouped as Calendar, Vision & capture, Files & language, Model & integration tests. Diagnostics panels respect data density and fill available width.
- **Customize disposition:** explicit keyboard-operable Save / Cancel / Reset presentation presets (canvas width, panel spacing), persisted per subspace. Normal view locked. Presets change CSS only; mounted widget identity is tested. No widget hiding, freeform drag/drop or resize engine in this corrective. That conditional board implementation is **DEFERRED**, not claimed delivered. Companion keeps its established graphics customization.

**Owner decision D-CORR-01 (#92, this chat):** “Skip runs missed while LocAI was closed.” This supersedes the old 10-minute scheduled catch-up implementation. Source now uses a live runner lease/epoch and launcher start boundary; missed schedules do not execute on reopening either the window or the launcher. Queued scheduled work cannot be picked up by a replacement window. The 10-minute constant remains only a dispatch deadline for manual/external queued work. A live scheduler's ordinary tick delay is not an outage catch-up. A stale/throttled window lease fails closed as Missed; it cannot extend scheduled authority. Historical beyond-15-minute owner PASS preserved. Additional +5-minute/window-only outage resmoke required.

Validation: `v6863-corrective-workspaces` **3/3**, existing tuning workspace, stage/transcript, dock planner, composer safety, Test Lab navigation, U corrections all PASS. Strict scheduling **3/3** and existing triggers **10/10** PASS. Initial new tests exposed fixture-only missing DOM geometry/events; fixtures corrected; no production assertions removed. Test rewrite R-24: old tuning Stop selector now accepts the one contextual Stop/End accessible name; schedule fixtures now explicitly maintain the live-window lease when simulating online time. Outage tests intentionally do not.

Browser evidence: actual production components over synthetic launcher facts (not hardware), Chromium, light/dark, 1440/800/390, reduced motion. Four workspaces: Voice, Automations, Activity, Native. **24 after checks: no horizontal page overflow or page errors**. Baseline screenshots at 1440 in both themes; [visuals/browser-checks.json](visuals/browser-checks.json), before/after PNGs. Browser fixture lives under `scripts/qualification/fixtures/`; diagnostics screenshot is not represented as a live hardware check. Final Mac visual acceptance, animated ring continuity and touch/keyboard ergonomics remain owner checks.

Typecheck is required again at the final corrective checkpoint. No full grid, release suite, provider inference, hardware or owner credentials used. Remaining C work: actual notification receipts/OS visibility, reminder consumption, brief content, interruption diagnostics/correct-reply cancellation, voice startup, deterministic cold qualification. A4.1 strict remains FAILED.
