# v6.8.6 — Apple Cloud, Shortcuts & Senses Parity · PROGRESS

Plan: `LocAI_v6_8_6_APPLE_CLOUD_SHORTCUTS_SENSES_BUILD_PLAN_2026-10-26.md` (owner upload; scope locked).
Logical branch `feat/v6.8.6-apple-cloud-shortcuts`, git ref **`claude/inspiring-goodall-ph6z3n`** (D-01).
Baseline `51306371d2905cb96e11fc3efa49dbebb02e8ec1` (v6.8.5.4, qualified 334/334).

## Current gate

**Gate A complete.** Next: Gate B (Apple Cloud and MacGPT brain lanes).

### Gate A summary
- `scripts/tai-native/Senses/ShortcutsRunner.swift` (Foundation only) + `ShortcutsModule.swift` (module `shortcuts`: list/run/cancel/open), registered in `SensesModules.swift`.
- `scripts/tai-native/shortcuts-sim.mjs` + `tests/support/shortcuts-runner/scenarios.swift`: **Linux simulation, 21/21 scenarios correct** (Swift 6.2, real child processes against `scripts/tai-native/fixture-shortcuts.mjs`).
- Fixture twin `createShortcutsTwin` in `fixture-senses.mjs` (same ops, heartbeats, deadline, SIGTERM→SIGKILL, busy rule, temp files, classification), wired into `fixture-broker.mjs`.
- Launcher: `MODULE_MAX_DEADLINE_MS.shortcuts = 310000` (`supervisor.mjs`); all other modules stay at 120 s.
- `src/utils/tai/senses/shortcuts.ts`: `runShortcut` (lane / owner / smoke-missing authorization checked at execution), `listTaiShortcuts`, `cancelShortcut`, `openShortcut`; 5 s watchdog → `runner-lost`; deadline → `timed-out`; AbortSignal → `cancel`; one active + one waiting; stderr redacted with `redactText`.
- `src/utils/tai/shortcutPrefs.ts`: approvals by exact name (discovered → unapproved; Missing; rename = new).
- Tests: `tests/live-session/v686-shortcuts.ts` (10 checks PASS), `tests/live-session/v686-shortcuts-boundary.ts` (4 checks PASS, source-static). `tai-native-broker.ts` module-list expectation updated for the new module.
- Found and fixed while testing: a run sent right after a cancel got `busy` because the old process was still exiting. The runner now lets one run wait for a run that is already stopping, and the adapter calls `cancel` explicitly on abort before releasing its queue. Covered by sim A21 and the queue test.

## Resume (fresh session)

1. `git fetch origin claude/inspiring-goodall-ph6z3n && git checkout claude/inspiring-goodall-ph6z3n`
2. Toolchain (not committed): repeat the download, GPG check and extract steps from `GATE_0_INVENTORY.md` into `/workspace/.locai-swift`; then `export LOCAI_SWIFTC=/workspace/.locai-swift/swift-6.2-RELEASE-ubuntu24.04/usr/bin/swiftc`.
3. `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci`
4. Continue at the first gate whose box below is unchecked.

## Gates

- [x] Gate 0 — baseline, inventory, branch, toolchain (`GATE_0_INVENTORY.md`)
- [x] Gate A — Shortcuts native module and adapter
- [ ] Gate B — Apple Cloud and MacGPT brain lanes
- [ ] Gate C — deliberating state, spoken bridge, hot-mic precedence
- [ ] Gate D — owner shortcuts: discovery, approval, run, recipes
- [ ] Gate E — microphone picker and echo cancellation
- [ ] Gate F — iPhone-assisted senses
- [ ] Gate G — macOS 27 readiness
- [ ] Gate S — temporary smoke panel → **STOP for owner results**
- [ ] Gate H — closeout → **STOP, ready for Sonnet**

## Decision register

Decisions the plan did not settle. Owner decisions are marked; builder decisions were logged here because the owner was not available to ask.

| ID | Decision | By | Why |
|---|---|---|---|
| D-00 | **Cloud-lane data policy (plan §3) amends the earlier "derived sensory outputs stay local" invariant.** Apple PCC may receive persona, memory recall, current-epoch conversation including sensory-derived text, and the turn. MacGPT receives persona, conversation and turn; memory and sensory-derived text only with "Share memory and what TAI has seen with MacGPT" (off by default). No raw pixels to either lane. | Owner (plan, 2026-10-26) | Explicit owner decision recorded as required. |
| D-01 | Work is pushed to `claude/inspiring-goodall-ph6z3n`, not `feat/v6.8.6-apple-cloud-shortcuts`. | Owner (2026-10-27) | The session can push only to its designated branch. |
| D-02 | MacGPT is a new `TaiSessionMode` `macgpt` with its own model card (Apple voice). | Builder | The model selector is made of model cards that own session modes, and `apple-intelligence` was added the same way. |
| D-03 | Live escalation state travels through the existing `response.route` merge (`route.cloud`), not a new session field. | Builder | Smaller than the plan's suggested field, and it keeps the frozen `sessionController.ts` untouched. |
| D-04 | The launcher deadline cap is 300 s for the `shortcuts` module only. | Builder | The plan sets a 300 s maximum for runs; every other module keeps 120 s. |
| D-05 | Typed run failures (empty, non-UTF-8, non-zero exit, timed-out) come back as a **result** frame carrying `outcome`, stderr and timing, with the receipt class set to error or deadline. Only busy, invalid, launch-failed and cancelled use error frames. | Builder | An error frame carries only a code and a message, so the stderr and timing the receipt needs would be lost. |
| D-06 | Output classification: valid UTF-8 → text (whitespace only → empty); NUL bytes or a media signature (PNG/JPEG/GIF/PDF/ZIP/ISO-BMFF) → non-text; anything else → `non-utf8`. VERIFY what `shortcuts run -o` writes for non-text results. | Builder | The plan lists both "non-text" and "non-UTF-8" outcomes without defining the boundary between them. |
| D-07 | Approval kinds at execution: `lane` (only that lane's reserved name), `owner` (Run freely, or Ask first plus a single-use 2-minute confirmation bound to that name), and `smoke-missing` (only the constant nonexistent name, used by Gate S check 5). | Builder | Satisfies "approval enforced at the point of execution" while still letting Gate S see a real typed failure. |
| D-08 | The executable override `LOCAI_SHORTCUTS_EXECUTABLE` (absolute path to an executable) is honoured by LocAI Senses and reported in the manifest as `executable: override`. | Builder | The plan asks for an overridable path. Reporting it in the manifest keeps the override visible rather than silent. |
