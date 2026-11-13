# v6.8.7.2 — Check-Up

**IN DEVELOPMENT · NOT RELEASED · NOT QUALIFIED.** Base: `main` at `1033685ba3f80160417e8ba742660066788e2977` (the
v6.8.7.1 merge). Branch `claude/determined-goodall-sby9f7`.
Plan: [build plan](docs/build-contract/v6.8.7.2/LocAI_v6_8_7_2_CHECK_UP_BUILD_PLAN_2026-11-12_FINAL.md) (revision 3), with
Ty's correction of 2026-11-12: **New-model intake lives in the Hub, as a sub-space of the Squad tab** (a pill in the Squad
page's header row), not as a Decision Lab lens. D1's "New models" lens and D12's "lens page" read as that Squad pill.

## Pre-flight: Apple's Evaluations framework

| Where | Toolchain | Result |
|---|---|---|
| Sandbox Mac (`sandbox-ci`, step "Evaluations pre-flight") | printed in the run log | pending the first run on this branch |
| Ty's Mac | — | not yet run (the plan's Terminal check; Ty has full Xcode) |

Evaluations stays the required engine (Gate 2). The SDK dump (step "SDK dump") prints `Evaluations` and the Foundation
Models language-model protocol between `LOCAI SDK DUMP BEGIN/END` markers; Gate 2 codes against it.

## Gates

| Gate | State |
|---|---|
| 0 Ground | in progress — see [GATE_0](docs/build-contract/v6.8.7.2/GATE_0.md) |
| 1 Four models | not started |
| 2 Evaluation engine | not started |
| A Owner checkpoint | — |
| 3–7 | not started |

## Questions for Ty

1. **The four-model reference file** (`LocAI_v6.8.7.2_FOUR_MODEL_REFERENCE_2026-11-12.md`) wasn't attached. Gate 1 uses
   the plan's table and rules until it arrives; please attach it so it can go in this build's folder.

## Owner-accepted exceptions (carried unchanged from v6.8.7.1)

(1) Native Hands on real Chrome not demonstrated on Ty's Mac (replaced by LocAI Browser). (2) Gate 8 real parking booking:
DEFERRED / NOT RUN. (3) Shortcut creation: deferred. (4) Apple model retained-history and image-token accounting: unknown.
(5) Model eval case 1 (arithmetic) missed by both models; informational. (6) R3's stricter assertion in
v686-iphone-senses.ts and display capture cropped to the window. (7) Exceptions inherited from v6.8.6.6.
(8) **apple-bridge `v683.b.apple_end_to_end`** fails only on Ty's Mac — carried here and worked in Gate 0.
**Inherited:** five Linux-only script test failures (`brand-check`, `check-auth-invariant`, `grok-pwa-plugin`,
`with-app-env`, `write-atomic`) that read files not in this checkout. Full text:
[v6.8.7.1 RESUME at close](docs/build-contract/v6.8.7.1/RESUME_AT_CLOSE.md#owner-accepted-exceptions).

## Escalations for the one milestone run

- E1: `src/utils/bench/suites.ts` (new test files), `scripts/quick-lane.mjs` (full timed-out wait line), `vite.config.ts` (Ollama proxy removed).
- E2/E3 from Gate 0: `hub.ts`, `ledger.ts`, `telemetry.mjs` (protected); 85 tests deferred by E4.
- UNCOVERED: `scripts/diagnostics/tai-lifecycle.mjs`, `src/utils/enrichment.ts` (Ollama lines removed; no test reaches them).
- E3: `scripts/tai-native/fixture-broker.mjs` and `Senses/AppleModelModule.swift` (`countTokens`), `Browser/*` (takeover,
  readers, WebCrypto facts).
