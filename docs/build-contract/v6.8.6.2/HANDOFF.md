# v6.8.6.2 — builder handoff

**v6.8.6.2 QUALIFICATION IN PROGRESS (not started) / NOT RELEASED · Track M Gate S Round 2 · OWNER-MAC ROUND 2 PENDING**

Gate S Round 1 ran on the owner's Mac at `9650647`: 6 PASS (1, 2, 7, 9, 10, 11), 3 FAIL (3, 4, 13), 2 MIXED (1b, 12), 1 UNKNOWN (6), 2 BLOCKED (5, 8). The corrective pass covers calendar create/undo and reads, the smoke runner, Qwen cancellation records, Notes prerequisites, switches and persona, presentation, and stall attribution. It is in [PROGRESS.md](PROGRESS.md) under "Gate S Round 1", with root causes, decisions D-18 to D-22 and test rewrites R-05 to R-08. The owner's Round 2 steps are in [SMOKE_PANEL.md](SMOKE_PANEL.md).

**Not started until the owner accepts Round 2:** Gate H (panel removal, docs, freeze). This handoff is rewritten at Gate H with the frozen SHA, tree hash, source fingerprint, the gate table and the qualifier runbook.

**Needs real Mac verification (cannot run in the Linux container):**
- `CalendarModule.swift` v3: persisted created ids, `createdStatus`, `alreadyGone`. `swiftc -parse` is clean on Linux; EventKit exists only on macOS.
- The Foundation Models `Tool` glue. Round 1 check 4 never reached it, because Apple was never asked.
- Real calendar times in the owner's time zone.
- The Notes shortcuts.
- Apple Cloud completion.
- Qwen cancellation under real prefill load.

- Logical branch `feat/v6.8.6.2-capability-contract`; git ref `claude/charming-lamport-pm1y90`. Development baseline `fd4606cb3467e008a59b5f21d89c79712e9e57e5` (v6.8.6.1 `main` + Track I). Version 6.8.6.2 (bumped at Gate 0).
- The inventory and the baseline exceptions: [GATE_0_INVENTORY.md](GATE_0_INVENTORY.md); the claims: [CLAIM_MATRIX.md](CLAIM_MATRIX.md); Track I: [TRACK_I_PROGRESS.md](TRACK_I_PROGRESS.md).
