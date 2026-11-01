# v6.8.6.2 — builder handoff

**v6.8.6.2 QUALIFICATION IN PROGRESS (not started) / NOT RELEASED · Track M Gate S Round 3 · OWNER-MAC ROUND 3 PENDING**

Gate S Round 1 ran on the owner's Mac at `9650647`: 6 PASS (1, 2, 7, 9, 10, 11), 3 FAIL (3, 4, 13), 2 MIXED (1b, 12), 1 UNKNOWN (6), 2 BLOCKED (5, 8). The corrective pass covers calendar create/undo and reads, the smoke runner, Qwen cancellation records, Notes prerequisites, switches and persona, presentation, and stall attribution. It is in [PROGRESS.md](PROGRESS.md) under "Gate S Round 1", with root causes, decisions D-18 to D-22 and test rewrites R-05 to R-08. Round 2 ran at `8941602`: 8 PASS (1, 2, 6, 7 kept, 10, 11, 12, 13), 5 FAIL (1b, 3, 4, 5, 9), 1 BLOCKED (8). The final corrective pass (date grounding, the Apple calendar reply checked against the read, navigation receipts, dispatcher latency, Notes read-back, check 9 history, stale memories) is in PROGRESS.md under "Gate S Round 2" (D-23 to D-26). The owner's minimal Round 3 is in [SMOKE_PANEL.md](SMOKE_PANEL.md): 1b, 3, 4, 5, 6, 8, 9, 12, after rebuilding "TAI Read Note"; no native rebuild.

**Not started until the owner accepts Round 3:** Gate H (panel removal, docs, freeze). This handoff is rewritten at Gate H with the frozen SHA, tree hash, source fingerprint, the gate table and the qualifier runbook.

**Verified on the owner's Mac in Round 2:** LocAI Senses calendar module v3 (`createdStatus`, `deleteCreated`), the check-6 preview → create → read-back → delete with exact local times, Apple's Foundation Models tool calls answered by the dispatcher (`sense.calendar.read:ok`), Apple Cloud completion, the smoke runner's sequential turns.

**Still needs the owner's Mac (Round 3):**
- Apple's calendar replies now that every turn carries today's date (the contradiction guard is deterministic; the model's wording is not).
- "TAI Read Note" after the rebuilt recipe, and which kind of failure Round 2 had (the read-back probe).
- Dispatcher-added delay on the owner's Mac with the cached decision path (thresholds unchanged).
- Navigation receipts, check 9's ledger lifecycle, and check 12's no-events-from-memory behavior.
- Qwen cancellation under real prefill load (no recurrence reported in Round 2).

- Logical branch `feat/v6.8.6.2-capability-contract`; git ref `claude/charming-lamport-pm1y90`. Development baseline `fd4606cb3467e008a59b5f21d89c79712e9e57e5` (v6.8.6.1 `main` + Track I). Version 6.8.6.2 (bumped at Gate 0).
- The inventory and the baseline exceptions: [GATE_0_INVENTORY.md](GATE_0_INVENTORY.md); the claims: [CLAIM_MATRIX.md](CLAIM_MATRIX.md); Track I: [TRACK_I_PROGRESS.md](TRACK_I_PROGRESS.md).
