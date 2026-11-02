# v6.8.6.2 — current build state

**v6.8.6.2 QUALIFICATION IN PROGRESS / NOT RELEASED (NOT QUALIFIED; qualification run not started) · final corrective reissue delivered (Gate H prepared) · owner acceptance (final replay: check 8) and smoke-panel removal PENDING · qualification NOT STARTED.**

- **Work:** v6.8.6.2 Track M (Gates 0, A–H, S) per `docs/build-contract/LocAI_v6_8_6_2_CAPABILITY_CONTRACT_VERIFICATION_ACTIVITY_LEDGER_BATCH_INTEGRATION_BUILD_PLAN_2026-10-29.md` (amended). Track I (Gate I, batch model integration) is already merged on this branch.
- **Branch:** `claude/charming-lamport-pm1y90` (session-pinned; logical name `feat/v6.8.6.2-capability-contract`). No rebase, no force-push.
- **Development baseline:** `fd4606cb3467e008a59b5f21d89c79712e9e57e5` = v6.8.6.1 `main` merge `9b8a9643492b431c66de9007ca4267ce62980393` (PR #81) plus Track I. `main` is an *owner-accepted development baseline with exceptions*, not a fresh full-grid PASS: [acceptance record](docs/build-contract/v6.8.6.1/DEVELOPMENT_BASELINE_ACCEPTANCE.md). The exceptions are listed and assessed in [GATE_0_INVENTORY.md](docs/build-contract/v6.8.6.2/GATE_0_INVENTORY.md).
- **Identities (corrective candidate, Gate H final SHA, qualifier runbook):** [HANDOFF.md](docs/build-contract/v6.8.6.2/HANDOFF.md).
- **Current gate and exact resume step:** [docs/build-contract/v6.8.6.2/PROGRESS.md](docs/build-contract/v6.8.6.2/PROGRESS.md).
- **Validation in this phase:** `node scripts/preflight.mjs`, `node scripts/check-version.mjs`, typecheck, production build, per-gate focused tests and Linux Swift simulations. No full grid, no release suites, no paid calls.
- **Owner Mac:** Gate S Rounds 1–4 done (`9650647`, `8941602`, `f31b105`, `9fea995`); the final corrective reissue is done; the final replay (check 5 to seed, then check 8) is pending ([SMOKE_PANEL.md](docs/build-contract/v6.8.6.2/SMOKE_PANEL.md)), then Gate H step 0 (panel removal, [HANDOFF.md](docs/build-contract/v6.8.6.2/HANDOFF.md)). The four v6.8.6.1 owner-Mac items stay pending and carried forward.
- **Authority:** [owner decision register](docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md), [qualification pointer](docs/qualification/current.json), [modernization authority](docs/engineering/modernization/AUTHORITY.md). Historical handoffs are history, not instructions.
