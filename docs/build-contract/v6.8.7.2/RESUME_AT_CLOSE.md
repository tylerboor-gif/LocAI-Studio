# v6.8.7.2 — Check-Up

**CLOSED AND MERGED into `main` (`25e25e69`, the baseline v6.8.7.3 was built on) · NOT RELEASED · NOT QUALIFIED.** Base: `main` at `1033685ba3f80160417e8ba742660066788e2977` (the
v6.8.7.1 merge). Branch `claude/determined-goodall-sby9f7`.
Plan: [build plan](docs/build-contract/v6.8.7.2/LocAI_v6_8_7_2_CHECK_UP_BUILD_PLAN_2026-11-12_FINAL.md) (revision 3).
Model facts: [four-model reference](docs/build-contract/v6.8.7.2/LocAI_v6.8.7.2_FOUR_MODEL_REFERENCE_2026-11-12.md) (Ty's, verified 2026-11-12).
**Ty's corrections (2026-11-12):**
- Ty has full Xcode, so Evaluations stays the Gate 2 engine. Memory work is out of this build.
- **New-model intake lives in the Hub, as a sub-space of the Squad tab** (the "New models" pill in the Squad page's
  header row), not as a Decision Lab lens. The Decision Lab has two lenses: TAI's models and Governor.

## State

| Gate | State |
|---|---|
| 0 Ground | Done ([GATE_0](docs/build-contract/v6.8.7.2/GATE_0.md)). |
| 1 Four models | Done. Fable 5.2, Terra, Carbon, Hydrogen through the shared authorities; wire tests per transport. |
| 2 Evaluation engine | Done on Linux: Apple's `Evaluation` / `ModelJudgeEvaluator` / `ToolCallEvaluator` in the package's test target, written against Ty's Evaluations interface. **First compile is on Ty's Mac** (Checkpoint A). |
| A | **Read** 2026-11-13 (`insights-a` 10/3, `insights-b` 16/4 on `afc1c884`). Fixes pushed; Ty re-runs `insights-a` (see Continue here). |
| 3 Insight layer | Done: `verdicts.ts`, `bands.ts`, `view.ts`, the sampler, `/tai/insights/summary`. |
| 4 TAI's models | Done: lenses; Overview, Health, Skills, Turns, Workbench; the D9 moves; the Apple metrics fold. |
| 5 Routing | Done: who answered, by kind of request with the one pin control, changes from results, accuracy, replay. |
| 6 New models | Done: Squad › New models; the stepper; facts checklist; builder brief; backlog clearing; Proven after one real reply. |
| 7 Close | Done: version 6.8.7.2, release notes, [GATE_7](docs/build-contract/v6.8.7.2/GATE_7.md) with the hands-on list, `insights-b`. |

## Continue here

1. **Ty re-runs Checkpoint A** on the new tip: pull, restart LocAI, `npm run probe -- --stage insights-a --sha $(git rev-parse HEAD)`,
   then "receipts are in". Expect `evals-package-build` BUILT with `engineIsAppleEvaluations: true` and `insights-evals`
   EVALUATIONS_RAN. Before it: delete "LocAI Browser WebCrypto Master Key" in Keychain Access (left by an earlier build).
2. Owner Checkpoint B (`insights-b` and the hands-on list in GATE_7).

### Checkpoint A receipts (afc1c884) and what changed

| Failure | Cause | Fix |
|---|---|---|
| `insights-evals` APPLE_NO_RESULT; `insights-checkup-quick` PROBE_THREW | `/tai/evals/result` returns stored rows keyed `suiteId`; both probes looked for `skillId` (the Decision Lab reads the summary route, so it worked) | Route adds `skillId`; probes read either; fixtures use the store's shape |
| `evals-package-build` `evaluationsImported: false` | The check read a compiler warning a cached build doesn't repeat | The build probe runs the package's `engineCheck` test: FRAMEWORK_NOT_USED unless a check-up would use Apple's Evaluations |
| `browser-sim-mac` KEYCHAIN_ITEM_FROM_EARLIER | An item from an earlier build is still in the login keychain | Owner action: delete it, run again |
| `insights-apple-bridge` | Carried exception 8 | — |

Ty's notes (2026-11-13), all addressed: tools for Fable 5.2 (Opus 5.5's set), Carbon and Hydrogen (Gemini 4 set without
computer use; Google's pages unreadable from here, so the first live call with each tool proves it); Hydrogen xhigh (sent as
`thinking_level: "xhigh"`, unconfirmed until a live send); the Hydrogen notice and Accounts › Gemini say chats use the
Gemini API key (the Live Free key is voice only); Turns filters labelled; Skills meaning and misses shown open; a turn opens
in its TAI Activity conversation; Apple no longer offers the calendar instead of answering (turn wording; one recalled
memory may still be worth checking in TAI Activity › Memory); New models: how facts are gathered (no model call), counts
match the cards, the card switch is "Pick this model" for batch actions.

## Pre-flight: Apple's Evaluations framework

| Where | Toolchain | Result |
|---|---|---|
| Sandbox Mac, run 10 (`7152ced`) | `/Library/Developer/CommandLineTools` (Swift 6.4.2, MacOSX27.2.sdk) | **FAIL**: `unable to resolve module dependency: 'Evaluations'`. The Command Line Tools SDK has no Evaluations. The step now selects an installed Xcode and prints which. |
| Ty's Mac (2026-11-13) | Xcode, macOS SDK | **PASS**: a Swift package test target with `import Evaluations` builds and runs. `swift-synthesize-interface` against the SDK can't find `Evaluations`: like Swift Testing it lives in the platform's developer frameworks, which only test targets see. LocAI's package already uses it from its test target. |

LocAI now runs check-ups (and the package-build probe) with an installed Xcode's developer directory when `xcode-select`
points at the Command Line Tools (`scripts/tai-native/toolchain.mjs`); it never runs `xcode-select -s`.

## Questions for Ty

1. **Evaluations interface.** Answered 2026-11-13: Ty attached the macOS `Evaluations.swiftinterface`; Gate 2 is written
   against it.
2. **Hard ceilings (D2).** The plan says "hard ceilings always" but gives no numbers beyond the Struggling bands. Set
   so "your normal" can still help a model that's normally slow: first words 6 s, writing speed 3 words/s, stalls 10,
   skill pass 60%, refusals 30%. A value past these is Struggling whatever your normal is.
3. **Changes from results (D6).** Today the adaptation rule moves a kind of request to Qwen by itself (logged, with
   evidence), and the plan keeps the router tests unchanged. So the Routing tab lists those changes with **Keep** or
   **Undo** (Undo pins Apple, so it doesn't re-trigger). Say if you'd rather adaptation only propose.
4. **Voice reliability.** The old Diagnostics "Reliability & speed" card is about the live voice session, which the
   Decision Lab can't see, so it moved to TAI Voice (a Disclosure) with Rehearsal sessions. Health has speed per model,
   stalls and the speed pass.
5. **Check-up yields to voice (`insights-b`).** No route starts a voice session without the microphone, so
   `insights-checkup-yield` asks you first and always stops the session afterwards; unattended it reports NOT RUN.
6. **Judge agreement.** No record yet pairs Apple's judge grade with your own rating of the same turn, so judged skills
   say "Not enough of your ratings yet".

## Owner-accepted exceptions (carried unchanged from v6.8.7.1)

1. Native Hands on real Chrome was not demonstrated on Ty's Mac (LocAI Browser replaces it).
2. Gate 8 real parking booking: deferred, not run.
3. Shortcut creation: deferred.
4. Apple model retained-history and image-token accounting: unknown.
5. Model eval case 1 (arithmetic): both models missed it; informational only.
6. R3's stricter assertion in `v686-iphone-senses.ts`, and display capture cropped to the window.
7. Exceptions inherited from v6.8.6.6.
8. **apple-bridge `v683.b.apple_end_to_end`** fails only on Ty's Mac; `insights-a` runs it on its own with its wait line.

**Inherited:** five Linux-only script test failures (`brand-check`, `check-auth-invariant`, `grok-pwa-plugin`,
`with-app-env`, `write-atomic`). **Environment only:** `gallery-radial-preview` needs commit `94815e99` (shallow clone);
Swift files are NOT RUN without `swiftc`.

Full text: [v6.8.7.1 RESUME at close](docs/build-contract/v6.8.7.1/RESUME_AT_CLOSE.md#owner-accepted-exceptions).

## Escalations for the one milestone run

- **E1:** `src/utils/bench/suites.ts`; `scripts/quick-lane.mjs`; `vite.config.ts`.
- **Deleted code:** `src/components/TaiBenchPanels.tsx` (replaced by the Workbench and Skills); Ollama files (Gate 0).
- **E2/E3:** pricing and contracts (`exactModelContracts.ts`, `priceChangeLog.ts`, `batchLifecycle.ts`), `inferenceBroker.ts`
  (announces a successful reply for New models' Proven step), `telemetry.mjs`, `locai-tai-services.mjs`, Gate 0's list.
