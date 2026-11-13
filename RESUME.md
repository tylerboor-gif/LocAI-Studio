# v6.8.7.2 — Check-Up

**IN DEVELOPMENT · NOT RELEASED · NOT QUALIFIED.** Base: `main` at `1033685ba3f80160417e8ba742660066788e2977` (the
v6.8.7.1 merge). Branch `claude/determined-goodall-sby9f7`.
Plan: [build plan](docs/build-contract/v6.8.7.2/LocAI_v6_8_7_2_CHECK_UP_BUILD_PLAN_2026-11-12_FINAL.md) (revision 3).
**Ty's corrections (2026-11-12):**
- Ty has full Xcode, so Evaluations stays the Gate 2 engine. Memory work is out of this build.
- **New-model intake lives in the Hub, as a sub-space of the Squad tab** (a pill in the Squad page's header row), not
  as a Decision Lab lens. D1's "New models" lens and D12's "lens page" both mean that Squad pill.

## State at handoff (2026-11-13)

| Gate | State |
|---|---|
| 0 Ground | **Done and pushed** (`4d5c669`, `04f3c3a`). Report: [GATE_0](docs/build-contract/v6.8.7.2/GATE_0.md). sandbox-ci run [43336528495](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/43336528495) was in progress at handoff; **read its log** (see "Continue here" step 1). |
| 1 Four models | **Mostly done; this push is work in progress** (see "Open work, Gate 1"). |
| 2 Evaluation engine | **Groundwork pushed.** See "Open work, Gate 2". |
| A, 3–7 | Not started. Some Gate 3 pieces exist already: the sampler `scripts/tai-native/health.mjs`, the live route `/tai/insights/health`, and stored samples. |

### What exists (so a fresh session doesn't redo it)
- **Leftover fixes (Gate 0):**
  - WebCrypto check: per-route counts and a keychain item check before and after the run.
  - Takeover: owner input wins (app and twin).
  - Hidden readers read on readiness, reporting `readOn` and `readyState`.
  - Qwen's time is split into queue, prompt tokens and prefill.
  - apple-bridge: the full wait line now reaches the receipt.
  - Details are in GATE_0.md.
- **D10 exact counts:**
  - `appleModel.countTokens` in LocAI Senses (SDK 27).
  - `src/utils/tai/context/appleCounts.ts` (`packContextExact`), used by appleBrain, webLookup and shelfReader.
- **D13 Ollama removed:** [OLLAMA_INVENTORY](docs/build-contract/v6.8.7.2/OLLAMA_INVENTORY.md).
- **D14 blocks:** `Verdict`, `Meter`, `Trend`, `Donut`, `Tabs` and `Segmented` in `src/components/ui`. Test:
  `tests/mounted-ui/v6872-insight-blocks.tsx`.
- **Gate 2:**
  - `scripts/tai-native/evals.mjs`: the D5 contract under `/tai/evals/*`, mounted in `locai-tai-services.mjs`. It yields
    to voice.
  - Twin: `fixture-evals.mjs`.
  - Skills and datasets: `scripts/tai-native/evals/skills.json` and `datasets/*.json` (nine skills; a drift test ties
    them to suiteData).
  - LocAI's checker for the keyword rules: `src/utils/tai/insights/localChecker.ts`.
  - The Swift package `scripts/tai-native/evals` (`LocAIEvalsCore` plus one test per skill). It is **not compiled yet**:
    the first compile is the sandbox Mac or the `evals-package-build` probe.
  - Telemetry: `kind: 'evaluation'` and a `samples` table with retention.
  - Probes: `insights-apple-count`, `insights-hardware-sample`, `evals-package-build`. The last is in the `ci` and
    `sandbox-ci` stages.
- **Gate 1 (this push):**
  - Exact contracts and prices for `claude-fable-5-2` and `gpt-6.1-terra`. Tests:
    `tests/exact-models/v687-fable52-terra-contracts.ts` and `tests/provider-wire/v687-fable52-terra.ts`, both passing.
  - Terra's `none` effort sends `reasoning:{effort:'none'}` and no temperature.
  - Fable's thinking blocks are never replayed across turns. This was verified, and the contract restrictions say so.
  - Gemini contracts: `GEMINI_CARBON`, `GEMINI_HYDROGEN`, `GEMINI_EXACT_CONTRACTS` and `geminiExact()` in
    `src/data/geminiArgonContract.ts`. Every former Argon-only site now uses `geminiExact()`.
  - Gemini prices: Carbon is effective-dated (11-30 and 12-01), and Hydrogen is $1.50 / $7.50 / $0.075.
  - Gemini profiles, thinking ladders (Hydrogen defaults to high; xhigh is Unknown), catalog rows, and tools refused
    for Carbon and Hydrogen.
  - Envelope replay is withheld when the model changes.
  - The Hydrogen free-tier notice: `src/utils/geminiTierNotice.ts` and `src/components/GeminiTierNotice.tsx`, mounted
    in App. It is asked once per key fingerprint.

## Continue here (in order)

1. **Read the sandbox-ci log** for the newest run on this branch:
   - the `LOCAI EVALUATIONS PREFLIGHT` line;
   - the `LOCAI SDK DUMP` blocks for `Evaluations` and the Foundation Models protocol;
   - the receipt (native builds, browser-sim with the new WebCrypto metrics, quick lane).

   Put the pre-flight result and the selected toolchain in the table below. Fix whatever the receipt finds.
2. **Finish Gate 1:**
   - `tests/exact-models/gemini-capability-authority.tsx`: add `gemini-4-carbon` and `gemini-4-hydrogen` to its
     independent official id list (its matrix keys must match).
   - `tests/pricing/canonical-registry.ts`: Carbon and Hydrogen are `verifiedOn` 2026-11-12, so date-exclude them there
     the way Argon is handled. Don't weaken the assertion.
   - `src/data/priceChangeLog.ts`: append `from:null` entries for Carbon (both periods) and Hydrogen.
   - Add `tests/provider-wire/v6872-gemini-carbon-hydrogen.ts`. It covers:
     - request shape (thinking_level default, no sampling, max_output_tokens);
     - tools refused and stale toggles dropped with a trace note;
     - Carbon priced on 2026-11-30 vs 2026-12-01, and no repricing of older receipts;
     - the Hydrogen notice (asked once, remembered, a refusal sends nothing, a paid tier skips it);
     - envelopes withheld on a model switch, and a served snapshot (`-001`) treated as the same model;
     - selectable on hub, interact, projects, roundtable and squad;
     - discovery `supported` only because a contract and a price exist.
   - Register the new test in `suites.ts`. Run the quick lane and push.
   - Optional: a model-information block for Carbon and Hydrogen in `GeminiChatConfigPanel.tsx` using `Disclosure`
     (Argon's uses a raw `<details>`).
3. **Gate 2:**
   - Using the SDK dump, wrap `runSkill` in Apple's `Evaluation` / `ModelJudgeEvaluator` / `ToolCallEvaluator` under
     `#if canImport(Evaluations)`, and set the engine label to `apple-evaluations`. Until then it is `locai-checker`.
   - Fix the compile errors the VM reports.
   - Add the insights-a Evaluations probes: framework runs; a three-sample Apple eval; the judge returns a score; a
     three-sample Qwen eval.
   - Define the `insights-a` stage:
     - native builds, `browser-sim-mac`, `browse-takeover`, `browse-fresh-answer`;
     - an apple-bridge-only probe;
     - `insights-apple-count`, `insights-hardware-sample`, `evals-package-build`;
     - request shapes for the four models;
     - the eval probes.
4. **Owner Checkpoint A** (plan text). Then continue with Gates 3–7.

## Pre-flight: Apple's Evaluations framework

| Where | Toolchain | Result |
|---|---|---|
| Sandbox Mac (`sandbox-ci` step "Evaluations pre-flight") | in the run log | not read yet |
| Ty's Mac | — | not run yet (the plan's Terminal check) |

## Questions for Ty

1. **The four-model reference file** (`LocAI_v6.8.7.2_FOUR_MODEL_REFERENCE_2026-11-12.md`) wasn't attached. Gate 1
   used the plan's table. Without the file, these are set conservatively:
   - Hydrogen's limits are 1,000,000 context and 64,000 output.
   - No tools are offered for Carbon or Hydrogen.
   - Fable 5.2's hosted tools, and both Anthropic and OpenAI batch pricing, are Unknown.

   Please attach the file so these can be confirmed.

## Owner-accepted exceptions (carried unchanged from v6.8.7.1)

1. Native Hands on real Chrome was not demonstrated on Ty's Mac (LocAI Browser replaces it).
2. Gate 8 real parking booking: deferred, not run.
3. Shortcut creation: deferred.
4. Apple model retained-history and image-token accounting: unknown.
5. Model eval case 1 (arithmetic): both models missed it; informational only.
6. R3's stricter assertion in `v686-iphone-senses.ts`, and display capture cropped to the window.
7. Exceptions inherited from v6.8.6.6.
8. **apple-bridge `v683.b.apple_end_to_end`** fails only on Ty's Mac. It is carried into this build; Gate 0 made its
   timeout detail reach the receipt.

**Inherited:** five Linux-only script test failures (`brand-check`, `check-auth-invariant`, `grok-pwa-plugin`,
`with-app-env`, `write-atomic`).

**Environment only:**
- `gallery-radial-preview` needs commit `94815e99`, which a shallow clone lacks. It fails the same way without this
  build's changes.
- `tai-senses` and other Swift files are NOT RUN without `swiftc`.

Full text: [v6.8.7.1 RESUME at close](docs/build-contract/v6.8.7.1/RESUME_AT_CLOSE.md#owner-accepted-exceptions).

## Escalations for the one milestone run

- **E1:** `src/utils/bench/suites.ts` (new tests); `scripts/quick-lane.mjs` (the full timed-out wait line);
  `vite.config.ts` (Ollama proxy removed).
- **E2/E3:**
  - `hub.ts`, `ledger.ts`, `telemetry.mjs`, `api.ts` (Terra `none` effort);
  - pricing: `exactModelContracts.ts`, `anthropic.ts`, `openai.ts`, `geminiPricing.ts`, `priceChangeLog.ts`;
  - 85 tests deferred by E4 in Gate 0.
- **UNCOVERED:** `scripts/diagnostics/tai-lifecycle.mjs`, `src/utils/enrichment.ts`.
- **E3 native:** `fixture-broker.mjs`, `Senses/AppleModelModule.swift` (`countTokens`), `Browser/*`.
