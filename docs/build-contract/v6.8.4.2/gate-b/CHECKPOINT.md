# Gate B — Ledger history, receipt identity and cold Hub checkpoint

Historical reads use the incumbent `grok-studio/images` store and `ledger:` namespace, with no schema/data migration. `idbVisitPrefixStrict` reads bounded 256-record batches in one consistent readonly transaction. `queryLedgerHistory` filters the persistent records once per query, keeps a bounded top-K heap, and produces bounded summary dimensions from that same snapshot. Cursor v1 orders by timestamp, row ID, then storage key; cursor/filter mismatch is refused. It is an explicitly live read boundary, not a frozen cross-page snapshot. A later correction can refresh amounts. Unknown exposure stays distinct from known partial contribution. Unreadable records report incomplete coverage; failed reads reject rather than claim complete totals. The 4,000-row hot tail is now chronological, independent of lexical timestamp/economic key order.

Hub projection preserves R3's changed-wallet filter. Same-version/same-object projections do not re-emit/persist jobs. Strict atomic comparisons protect persisted receipts that have left the hot ring. No-op economic request replay writes no Ledger/telemetry record and emits no ModelExecution. A legitimate correction preserves the previous exact receipt bytes under an immutable `ledger-revision:` reference, retains the original timestamp and links one new revision; lower incoming confidence cannot downgrade actual evidence. Correction records are not additive charges. Projection failures are diagnostic, not new spend authorization gates. Existing strict wallet admission, ceilings, Governor and prices are untouched.

```mermaid
flowchart LR
  W[Strict durable wallet authority] --> F[Changed Hub wallet filter]
  F --> J[Idempotent job economic projection]
  J --> C[Atomic historical receipt compare]
  C -->|unchanged| N[No write or emission]
  C -->|legitimate correction| R[Preserve prior bytes and causal reference]
  R --> L[Canonical Ledger and execution projection]
  P[Persisted ledger records] --> Q[Read-only bounded query]
  Q --> H[Chronological hot tail]
  Q --> O[Scoped Observatory read model]
```

Focused uncached PASS evidence: new historical Ledger fixture (0/sparse/3,999/4,000/4,001/6,000 records; mixed key order/ties; paging/alias/window sums; evicted receipt replays; one actual correction and downgrade refusal), new 35-job cold-readiness/no-op fixture, incumbent durable Hub economics, interrupted Hub economics, Hub spend truth, and the R3 Gemini Start/Stop wallet-isolation/Free-Paid consent regression. Earlier development failures and the interrupted per-record-cursor transport attempt are preserved externally; no assertions or workload were reduced. Final typecheck passes. No full qualification grid or provider calls.

Fixed 30-job / 6,000-request before/after synthetic comparison against qualified R3: cold hydrate+flush 6,167.84ms → 3,494.47ms; warm ensure 0.008ms → 0.007ms; max RSS 276,844 → 259,532 KiB. All 6,000 Ledger keys and 6,000 telemetry keys retained, known job sum 6 USD unchanged. Initial historical execution re-emissions 2,000 → 0; ten no-op Hub publications add 10 → 0 job emissions; foreign TAI-wallet Hub emissions stay 0. Strict wallet hydration is sequential in bounded 32-reference waves; no authority-bearing transactions are parallelized, and no job is published before all wallet hydration finishes. These are deterministic Node/fake-IDB measurements, not an owner-Mac GUI PASS or proof of every reported #53 stutter cause.

Raw source-specific receipts, source comparison scripts and logs: `/workspace/artifacts/LocAI-v6.8.4.2-engineering/gate-b/`. No historical receipts, owner data, prices, financial records or qualification evidence deleted or relocated. Gate B data invariants pass; proceed to Gate C presentation. Browser cold-route/RAF comparison and owner Mac smoke remain explicitly separate acceptance evidence.
