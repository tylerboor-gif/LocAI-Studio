# v6.8.3.2 Gate C1 — explicit Anthropic prompt cache (DEVELOPMENT ONLY — NOT QUALIFIED)

**What changed.** `src/utils/cacheWire.ts::planAnthropicCache` (pure) is applied in the canonical Claude sender per tool-loop round.
- Wire changes **only** under optimizer `apply`. Off/advisory: byte-identical to the v6.8.3.1 sender (golden `tests/provider-wire/fixtures/anthropic-wire-v6831-golden.json`, captured on `c99de3e`, sha256 4fb6f19f…8703, 4 scenarios / 5 bodies).
- Apply marks 5-minute `cache_control` on the system prefix (tools→system hierarchy, so tools+system cache together) and the newest message, never mutating the reused conversation array (≤ 4 markers; no stale markers). Nothing else on the wire changes (asserted by stripping markers and comparing to the golden).
- Marks only when the **exact model's published rates** pay back for the reuse the round can honestly expect (tool loop or continuing conversation): `w + R·r < (1+R)·in`. Validated against every Anthropic exact contract (Opus 5.5: write 1.25×, read 0.05×; Sonnet 5.5: write 1.25×, read 0.10×; both pay back after 1 reuse). One-shot requests, prefixes under the 1,024-token floor, and models without published cache rates are unchanged.
- Admission unchanged: the broker bound already prices every input token at max(input, write 5m, write 1h). Under Hard Stop the cache-marked wire reserves ≥ the standard wire and the settled cost stays within the admitted bound (no speculative discount).
- Receipts: provider-reported reads/writes only; economics records the write premium (positive), read delta (negative), derived benefit (negative on a write-only round) and `cacheDecision`; provider-confirmed discount stays absent.
- Lane status: Anthropic Messages `explicit-cache` → **IMPLEMENTED_DETERMINISTIC** (offline request shape + receipts). Provider-live cache hits: **OWNER-LIVE-PENDING** (paid; needs approval). Batch unchanged (RATE_ONLY).

**Targeted regressions** (not a full grid): provider-wire 43/43, pricing 6/6, exact-models 5/5, hub-execution 14/15, surface-parity 3/3 (Claude-sender consumers), mounted-ui 3/3 (readouts/ledger). New: `tests/provider-wire/anthropic-cache-wire.ts` 5/5. Typecheck 0.
**HX-502 OPEN**: the only failure, same `complete_502-same` case as Gate B. Not modified.
