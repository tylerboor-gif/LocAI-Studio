# v6.8.4.2 R2 — Gate A economic receipt diagnosis and correction

ENGINEERING CANDIDATE / OWNER REVIEW PENDING / INDEPENDENT QUALIFICATION PENDING / NOT OFFICIALLY RELEASED.

Base delivery: `7efae6d7dd05f9db1b0d46768499a12fe7c7ba3d`; frozen R1 product: `65897796749b12256e15cf429dd1dc557660a946`. Original qualification remains **FAIL: 257 executed / 254 passed / 3 failed / zero skipped, reused, unknown or unrun**. No original result is changed by these engineering checks.

## Evidence corrects the initial failure location

The single instrumented, provider-free execution recorded four distinct request IDs in the job and role wallets, with reserved → dispatched → settled transitions, four returned protocol economic/provider correlations, and a known total of **0.0204 USD** from the scripted usage. At the assertion boundary the cached wallet had all four operations; the canonical Ledger had only planning, planning-repair and verifier. After existing budget and Ledger flushes, the durable wallet, cached wallet and Ledger all had four operations with the same identities. Storage/projection errors were absent. Exact identities and event-state summary: `GATE_A_TRACE_SUMMARY.json`; full trace and temporary instrumentation diff remain external.

The instrumented execution exits 0 because its diagnostic `finally` drains projection between the wallet assertion and the subsequent Ledger assertion. That is not presented as an original-test PASS. An unchanged, uninstrumented control reproduces the original failure. A control changing assertion messages only identifies **CANONICAL LEDGER operations at protocol completion** as the failing assertion; the **DURABLE WALLET** assertion passes. The prior qualification report's wallet-location attribution was incorrect; its FAIL and all original evidence remain untouched. This is delayed canonical Ledger publication (category C at the projection boundary), not evidence that a fourth wallet request was absent, dropped, or free.

A budget-flush-only production trial did not repair the unchanged test and was fully reverted. No production financial code change is justified. Production Hub/sender/Gemini engine/broker/wallet/Ledger bytes remain identical to R1.

## Smallest correction and strengthened regression

The test first asserts all four wallet operations immediately at protocol return, **before any diagnostic await**. It then explicitly awaits existing `flushBudgetWrites` and `flushLedgerProjections` before asserting the four canonical Ledger records. No sleep, invented receipt, price change or weaker four-operation assertion.

Additional assertions require four distinct durable admissions, settled states, exact protocol economic/provider IDs, matching canonical Ledger IDs and individual amounts, exact reconciled totals, durable stored receipt identities, and byte-preserving wallet rehydration/reprojection without duplicates or rewritten historical receipts.

Focused results: seven directly implicated files have uncached PASS receipts (six unaffected cases in `gate-a-after`, plus the final strengthened structured-protocol file in `gate-a-repaired`). They cover canonical cost authority, durable/interrupted Hub economics, strict wallet hydration, retained Ledger history, Hub cold hydration and protocol repairs. The initial expanded-test fixture's duplicate imports and an invalid Ledger provider-ID field assertion are preserved as failed engineering attempts, corrected without changing production assertions or authority. No full grid or provider call occurred.

External evidence: `/workspace/artifacts/LocAI-v6.8.4.2-R2-engineering/`. Gate B and C remain pending at this checkpoint. Separate R2 delivery documentation will record exact pushed checkpoint SHAs and final identity.
