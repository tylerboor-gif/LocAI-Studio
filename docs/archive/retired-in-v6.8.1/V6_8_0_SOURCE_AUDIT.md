# LocAI v6.8.0 — Phase 0 source audit and Lane A root-cause record

**Frozen plan:** `build-contract/LocAI_v6_8_0_INTELLIGENCE_GOVERNOR_DECISION_LAB_TEST_LAB_BUILD_PLAN_2026-10-07.md`
(SHA-256 `2b96be840d2e637cc1ae4c184a76eddd51804f0282b7a6c9f829cfd7a542b2a8`).
**Visual reference:** `build-contract/LocAI_v6_8_DECISION_LAB_VISUAL_REFERENCE.png`
(SHA-256 `8bfaae6c2873b606e12141e874fe514ee94f21546f14cded855b4cf47d967f18`).

## Baseline identity (verified before any edit)

| Check | Plan | Observed |
|---|---|---|
| ZIP SHA-256 | `8569a3665d4dd912be46b0f1ae13df8f54e3ae874ab3601022335df057517bcb` | identical |
| Normalized source identity | 1,293 files · `cd6089bf…429a` | identical (`scripts/release-package.mjs candidateIdentity`) |
| Package version | 6.7.9.2 | 6.7.9.2 |
| Archive root | `LocAI-studio_v6.7.9.2/` | identical |
| Typecheck | — | clean |

## ⚠️ Failure B — corrected root cause (supersedes plan §3.2's description)

Plan §3.2 described Failure B as *"the planner returned ordinary JSON wrapped in a Markdown code fence."* **That is not
what the baseline source shows, and it is not the authoritative description of the defect.**

- **The planner already tolerated fenced and embedded JSON.** `hubPlanContract.recoverPlanJson` (v6.6.6.1) recovers
  direct JSON, fenced blocks, one embedded object among prose, harmless wrappers, trailing commas and a bare `tasks`
  array. A fenced planner reply did not, and could not, produce the owner's error.
- **The brittle production seam was the source-blind verifier parser.** `artifactAcceptance.parseAcceptanceReply`
  stripped a fence only with an anchored `^```(?:json)?…```$` regex, i.e. only when the *entire* reply was exactly one
  fenced block. Valid JSON accompanied by fencing **and** trailing prose (e.g. a closing sentence after the fence)
  failed the anchor, reached `JSON.parse` with the backticks still present, and produced exactly the observed
  `Unexpected token '`' … "```json …" is not valid JSON`.
- The same anchored parser served reviewer criterion verdicts; the closing review used a separate greedy
  `\{[\s\S]*\}` regex. All three now cross the one shared boundary.

The plan text is retained verbatim in `build-contract/` as the frozen contract; this audit is the authoritative RCA.

## Failure A — reproduced as described

`bindBlindScripts` required the verifier model to echo each `criterionId`; any unknown, duplicate or non-script echo
threw `Verifier named an unknown, duplicate or non-script criterion.` The host already owned the ordered list of
host-script criteria, so this was unnecessary model-owned bookkeeping.

## Further Lane A defects found in the same seam

| Plan item | Baseline reality | Status |
|---|---|---|
| §4.7 preserve the failing reply | Verifier failures reached the generic catch, which kept only the **Lead's** reply. The verifier reply was lost; `planFailure` was not set and was not exported by diagnostics at all. | Reproduced → fixed |
| §4.8 real Retry Planning | The catch logged *"press Retry planning"*, but the button renders only when `planFailure` exists — which that path never set. A promised control did not exist. Failed revisions also lost their instruction. | Reproduced → fixed |
| §4.3 provider-native structure | The plan stage already uses native schema on qualified Gemini routes and xAI `grok-4.7`. The verifier (`sourceBlind`) correctly never received the *plan* schema. | Existing, extended (below) |
| §4.2 refusal to choose | `recoverPlanJson` returned the **first** fenced/embedded object carrying `tasks`, i.e. it silently chose between competing plans. Its balanced-object scanner also treated `'` as a string delimiter, so an apostrophe in surrounding prose ("Here's the plan") could hide the payload. | Reproduced → fixed |

## Lane A fix (frozen at checkpoint `laneA-final`)

- **One shared boundary** — `src/utils/hubStructuredProtocol.ts`: raw JSON, exactly one fenced payload, or exactly one
  embedded object. Two different payloads → `ambiguous` refusal. Never adds braces, never edits values, never supplies
  IDs/permissions/spend. Used by planner recovery (shared scanners), the verifier, reviewer verdicts and closing review.
- **Host-owned verifier identity** — the verifier receives only host-script criteria as numbered positions, **without
  IDs**, and returns `{scripts:[{steps}]}`. `artifactAcceptance.verifierOrderContract` freezes the exact ordered array
  that built the prompt (count + ordered IDs + FNV-1a fingerprint over id/statement/verification/kind/mechanism);
  `bindBlindScripts` binds `order.ids[i] ← scripts[i]` and re-derives the contract from what it is binding. Any host
  re-sort/filter/edit between prompt and binding fails closed as `VerifierOrderError` — a host invariant that is never
  repaired and never attributed to the model. The bound contract and each verifier protocol turn record the order
  fingerprint. Echoed `criterionId`s are ignored. No ID-repair heuristic exists.
- **One bounded repair per stage** (plan stage; verifier stage), carrying only the validation error, the stage's
  protocol expectation and the model's own rejected reply. No loops.
- **Repair spend is its own canonical economics.** Every paid protocol turn carries `operation`
  (`planning`, `planning-repair`, `verifier`, `verifier-repair`), `parentOperation` and `operationReason` on its
  budget-ref provenance, so *every* provider engine records them on the canonical `EconomicRequest` without per-route
  wiring. The durable-budget ledger projection carries them to the Ledger row (readable note, e.g. *"Planning · bounded
  protocol repair"*), and `recordLedger` emits them to telemetry. The original failed turn and the repaired turn are
  distinct requests, rows, telemetry executions and protocol-attempt records (future Governor evidence: per
  provider/model protocol-repair rate).
- **Diagnostics** — `HubJob.protocolAttempts` records every paid protocol turn the moment it returns. Safe export:
  stage, attempt, outcome, phase, normalization, error, repair, provider request IDs, verifier order fingerprint and the
  linked canonical economic requests (operation, state, known USD, usage). Reply bodies only on content opt-in, through
  the existing `redactDeep` boundary.
- **Retry** — `PlanFailurePanel` renders a real priced action that reuses the same job, crew, settings and sources.
  A failed intent revision retries the **same** preserved instruction; otherwise a fresh planning attempt runs on the
  same job (`planAttempts` increments). Non-retryable failures show the reason and no button.

### xAI transport exception (not a second architecture)

xAI's native strict `json_schema` mode would have to express the verifier's polymorphic step union
(`click | type | assert | wait | reload`, with `expected` as string/number/boolean). That has not been qualified on the
provider and cannot be tested for $0, so the verifier on xAI uses strict prompt-only JSON. It still crosses the
identical shared normalization → schema validation → host binding → one bounded repair boundary. Qualified Gemini
planning routes add native `application/json` MIME mode (no schema) for the verifier turn. This is a
**transport-specific** choice only.

### Hub UI polish (§4.9)

- Removed the redundant plain `N tasks · est · ceiling · Unknown execution` line. Its facts remain in the pill row:
  tasks + estimate (summary chip), ceiling (spend status), Unknown authority (Spend details).
- `Contained code job` is now one compact contextual action; its explanation lives in the tooltip/accessible label.
- Centre workspace: the bounded fill chain (`29-v662.css`) already made `.hub-main` the full-height flex item and sole
  vertical scroller; it simply painted no surface, so it appeared to end where its content ended. `47-v680.css`
  paints the **shell** only; children keep content height and long content scrolls inside.

### Evidence

`tests/hub-execution/structured-protocol-boundary.tsx` (9 proofs; provider-shaped transport through the actual Gemini
sender → broker → durable budget → ledger; mounted Retry proofs are owner-required and must stay mounted). Focused
permanent suites green at freeze: hub-execution 11, planner-routing 7, recovery-review 8, mounted-ui 17,
provider-wire 30 files. Two inherited fixtures were updated to the new contract (positional verifier protocol; the
removed pre-run line) — both now assert stronger properties than before.

**Lane A is frozen.** Unrelated historical Hub behavior noticed during later phases is recorded for follow-up, not
fixed in 6.8.0, unless it breaks something 6.8 needs.
