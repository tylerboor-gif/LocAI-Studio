# v6.8.3.2 Gate C — cache and discounted execution lanes (DEVELOPMENT ONLY — NOT QUALIFIED)

Detail: `c1/report.md` (Anthropic explicit cache), `c2/report.md` (Batch lifecycle), `hx502/report.md` (bounded investigation).

## Qualification states per lane (rate ≠ dispatch; offline ≠ provider-live)
| Lane · strategy | Documented | LocAI dispatch | Provider-live |
|---|---|---|---|
| Anthropic Messages · explicit cache (5 m) | yes (exact contracts) | **IMPLEMENTED_DETERMINISTIC**, optimizer `apply` only | OWNER-LIVE-PENDING |
| OpenAI Responses/Chat · implicit cache | yes | SUPPORTED (provider-automatic; usage observed) | observed only via usage when it occurs |
| OpenAI Responses/Chat · Batch | yes (exact Batch rates) | **IMPLEMENTED_DETERMINISTIC** (lifecycle) | OWNER-LIVE-PENDING |
| Anthropic Messages · Message Batches | yes | **IMPLEMENTED_DETERMINISTIC** (lifecycle) | OWNER-LIVE-PENDING |
| OpenAI · Flex | rate only | RATE_ONLY (never sent) | — |
| OpenAI Decisions (Decision Lab / Luna) · Batch | no | UNVERIFIED — shown, not offered | — |
| OpenAI images generations/edits · Batch | documented by provider; no exact LocAI rate row | **UNVERIFIED** — not offered | — |
| OpenAI videos · Batch | Sora retired | UNSUPPORTED | — |
| xAI image/video · Batch | exists, standard price | UNSUPPORTED as a discount | — |
| xAI Grok 4.7 · Batch | model card: unsupported | UNSUPPORTED | — |
| Gemini Interactions · explicit cache / Batch | not on Interactions | UNSUPPORTED | — |
| Gemini generateContent / Veo · Batch, explicit cache | partially documented | UNVERIFIED | — |
| Alibaba text · Batch / context cache | region/model specific; no stacking | UNVERIFIED | — |
| Alibaba Wan video · Batch / cache | documented unsupported | UNSUPPORTED (lane row now matched correctly — was misfiled under text) | — |
| Kimi · Batch | rate rows only | RATE_ONLY | — |
| Z.ai, DeepSeek · Batch | not confirmed | UNVERIFIED | — |
| DeepSeek off-peak; Kimi/Z.ai/xAI implicit cache | yes | SUPPORTED (settlement/observed usage) | — |

**Not claimed:** "all eligible discounted modes implemented" — blocked by OpenAI image Batch (no exact rate row; UNVERIFIED), Gemini Batch/explicit cache and Alibaba Batch (UNVERIFIED for LocAI ids), Flex (RATE_ONLY). Standard paths unchanged for all of them.

## Shared Batch surface
`src/components/BatchOffer.tsx` — one surface-agnostic offer (standard NOW stays the surface's own action; LATER only when the shared lane matrix + exact Batch rate say eligible, never for interactive/tool-dependent work, explicit per-batch consent, quote at batch rates while the budget reserves the full standard bound) and `ProviderBatchesPanel` (state, refresh, cancel, reconcile, settled derived amounts) in Request Trace. Decision Lab hosts the offer first; for its only cloud candidate (Luna on `/v1/decisions`) it truthfully shows Batch UNVERIFIED and no queue control. Any surface with eligible independent Responses/Messages work reuses the same component and `batchLifecycle` (no surface branch in the lifecycle).

## C3 dual-track matrix → where each case is asserted
| Case | Assertion |
|---|---|
| optimization OFF / UNKNOWN / failing optimizer | economics-optimization-off `golden_matches_baseline_all_optimizer_states`, `hub_job_identical_off_failing_advisory` |
| provider returns no cached tokens | economics-optimization-off settlement (`none-observed`), C1 one-shot cases |
| cache write costs more than no reuse | C1 `receipts_and_admission_truth` (write-only round negative benefit); B4 strip |
| cached prefix mutated | C1: planner marks per round from the CURRENT body (no stale markers); provider reports a write, no read → negative benefit (same receipt path) |
| Batch available but deadline urgent / interactive | economics-optimization-off quote (`never auto-queues`), C2 eligibility, BatchOffer refusal |
| Batch failed preflight | C2 Hard Stop preflight (nothing uploaded), 4xx rejection |
| Batch accepted then response lost | C2 `ack_unknown_never_resubmits` (+ durable settlement after reconciliation) |
| mixed tool charges unknown | golden `hosted-tools-strict/permitted` |
| Hub strict cap near boundary | golden `hub-near-cap-refused`; C1 `hard_stop_reserves_no_discount` |
| Roundtable advisory target exceeded but metered | golden `roundtable-advisory-crossed` |
| approved cost-aware failover, scope unchanged | `tests/recovery-review/cost-aware-failover.ts` (unchanged, passing) |

## Targeted regressions (final Gate C tree; not a full grid)
provider-wire 44/44 · pricing 6/6 · hub-execution 15/15 (incl. HX-502 with its fix) · artifact-runtime 9/9 · artifact-contracts 11/11 · recovery-review cost-aware-failover 1/1 · mounted-ui 5/5 (batch-offer, economics-readouts, decision-lab, ledger-visuals, global-ledger) · bench-integrity 14/14 → **105/105**. Typecheck 0.

## HX-502
Root cause found and fixed under the agreed bounded investigation (delayed successful reply raced a fixed 50 ms sleep → bounded condition wait, same requirement). **OPEN until the single final full grid confirms**; still never reused.

## C4 — owner live-smoke menu (paid; each needs separate approval; none run)
Projected from exact contract rates; run each under a Hard Stop budget at the stated ceiling.
| # | Check | Projected | Hard Stop ceiling | Expected trace |
|---|---|---|---|---|
| L1 | Anthropic explicit cache pair: optimizer `apply`, Claude Sonnet 5.5, ~3k-token system prompt, one client-tool round trip (2 requests, ≤400 output) | ≈ $0.017 (write 2.5k @ $2.50 + read 2.5k @ $0.20 + output) | $0.05 | round 1 `cacheWriteTokens` > 0; round 2 `cachedInputTokens` > 0; economics write premium + / read delta −; `cacheDecision` set |
| L2 | OpenAI Batch: 2 tiny GPT-6 Luna Responses children via BatchOffer on an eligible host | < $0.001 (standard bound ≈ $0.0002) | $0.01 | upload → accepted → completed within 24 h; 2 child rows derived at Batch rate; durable request settled |
| L3 | Anthropic Message Batch: 2 tiny Sonnet 5.5 children | ≈ $0.001 (standard bound ≈ $0.0022) | $0.01 | in_progress → ended; results by custom_id; settled once |
| L4 | Cancel L3-style batch mid-flight | ≤ L3 | $0.01 | canceled children unknown/no usage; processed children billable |
Image Batch: **not offered** (UNVERIFIED) — no live check until an exact rate row and lane exist.
Free owner checks carry over from the plan (TAI screenshots etc.) at Gate D/E.
