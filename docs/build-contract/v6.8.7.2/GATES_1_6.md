# v6.8.7.2 Gates 1–6 — Four models, insight layer, TAI's models, Routing, New models

Ty's corrections applied: Evaluations stays the Gate 2 engine (Ty has Xcode); memory work is out; **New models is a pill
on the Hub's Squad page**, so the Decision Lab has two lenses (TAI's models, Governor).

## Gate 1 — Four models (D11)

Facts: [Ty's reference](LocAI_v6.8.7.2_FOUR_MODEL_REFERENCE_2026-11-12.md), verified 2026-11-12. Defaults unchanged.

| Model | Contract and price | Notes |
|---|---|---|
| Claude Fable 5.2 | `exactModelContracts.ts`; $8 / $40, read $0.20, writes $10 / $16 | Available 2026-11-09, retirement not before 2027-11-09. Thinking always on, no sampling fields, `tool_choice` auto only; thinking blocks never replayed across an edited prefix or a model switch. 30-day retention stated. Fast mode and Batch rates recorded; neither is exposed (Batch execution is not qualified, like Haiku 5.5). |
| GPT-6.1 Terra | `exactModelContracts.ts`; $1 / $5 (≤272K), $2 / $7.50 above, whole request | Effort `none` sent explicitly; no sampling fields; Responses API for tools. 272,000 and 272,001 proven. |
| Gemini 4 Carbon | `geminiArgonContract.ts` (`GEMINI_EXACT_CONTRACTS`), `geminiPricing.ts` | Effective-dated: $2/$10/$0.10 through 2026-11-30, $4/$20/$0.20 from 2026-12-01; older receipts never repriced. Paid tier only. `thinking_level` low/medium/high, medium default. Tools not offered yet. |
| Gemini 4 Hydrogen | same | $1.50/$7.50/$0.075. Its own ladder (high default); `xhigh` recorded Unknown until its Interactions syntax is confirmed. Free-tier notice once per key (unless the key is known paid); a refusal sends nothing. Tools not offered yet. |

Selectable on Hub, Squad, Interact, Projects and Roundtable; discovery reads `supported` because a contract and a price
exist. Tests: `v687-fable52-terra-contracts`, `v687-fable52-terra`, `v6872-gemini-carbon-hydrogen` (8 proofs), and the
price-change log entries for both Carbon periods and Hydrogen.

## Gate 3 — Insight layer (D2, D10)

- `insights/verdicts.ts` is the one verdict authority (bands in `bands.ts`): verdict word, one sentence, number; "your
  normal" (≥ 20 samples in 14 days, same model/mode/build); the fixed what-to-do table; the headline; what changed.
- `insights/view.ts` turns the launcher's raw summary into what each tab shows. "Now" is the latest five turns,
  compared with the turns before them.
- `GET /tai/insights/summary?range=` (raw aggregates: speed points with model/mode/build, routing shares, per kind of
  request, check-up runs with failures, last check-up, stored hardware samples). `GET /tai/insights/receipts` (probe
  receipts: stage, when, counts, failing checks' titles and codes).

## Gate 4 — TAI's models (D1, D3–D5, D7–D9)

Overview, Health (live once a second only while visible), Skills (estimate before starting, cancel, failures that open
in the Workbench, engine named, judged skills labelled), Turns (one log with inspector, ratings, Add to test set, every
model call, data on this Mac) and Workbench (Ask / Ask both, typed answers as fields). D9 moves: TAI Diagnostics retired
(its links open Health); memory → TAI Activity's third panel; voice reliability and rehearsal sessions → TAI Voice;
vision → What TAI can do; Apple response metrics fold in the conversation. Dead panels removed (`TaiBenchPanels`,
`TaiActivityPanel`, the diagnostics rail stack).

## Gate 5 — Routing (D6)

Who answered (stacked bar), by kind of request (Ty's names; default; re-ask and rating; **the only pin control**),
changes from results (Keep / Undo), routing accuracy (Apple's decision beside the keyword rules), replay. Web answers and
LocAI Browser tasks are counted. Router tests unchanged and passing.

## Gate 6 — New models (D12, as a Squad pill)

Five stages (Spotted → Facts gathered → Ready to wire in → Wired in → Proven); one primary button per stage; the facts
checklist in plain words; "Hand to a builder" exports a brief (registries, tests, Squad parity); backlog filters,
non-chat collapsed, "Not for LocAI" with Undo; Recently added shows the four models. "Wired in" is detected from the
registries; "Proven" needs request-shape tests plus one real reply (the inference broker announces provider and model
only). The top-bar pill counts only new models and opens Squad › New models.

## Gate 2 — the evaluation engine

The contract, twin, storage, nine skills, Xcode toolchain selection (`toolchain.mjs`), `probe` size, and the
`insights-a` stage with `insights-evals`, `insights-apple-bridge` and `insights-model-shapes`.

**Apple's Evaluations.** It is an Xcode developer framework (beside Swift Testing, `Platforms/MacOSX.platform/Developer/
Library/Frameworks`), so only test targets see it; the SDK dump can't. Written against the macOS
`Evaluations.swiftinterface` from Ty's Xcode (Swift 6.4.2, 2026-11-13), in the package's test target
(`Tests/LocAIEvalsTests/AppleEvaluation.swift`), under `#if canImport(Evaluations)` and `#available(macOS 27.0, *)`:

- Each skill is an `Evaluation` over the dataset's samples (`ArrayLoader`); `subject(from:)` runs LocAI's per-sample code
  (`runSample`, one sample at a time so timings and memory readings stay clean) and returns a `ModelSubject`.
- Evaluators: LocAI's rule as a `Metric` for every skill; `ModelJudgeEvaluator` (Apple's on-device model) for the judged
  skills, asked only when the rule part passed; `ToolCallEvaluator` with a `TrajectoryExpectation` for tool use, read from
  the tool session's transcript.
- Grading has one source (`finishJudged`), used by both the framework path and LocAI's checker. The result file says
  `engine: apple-evaluations`; elsewhere (the Command Line Tools, macOS 26) it says `locai-checker`.
- Compiled on Ty's Mac only (no Swift compiler on Linux; the sandbox Mac has no Xcode). `evals-package-build` returns up
  to 12 compiler error lines if it doesn't build.
