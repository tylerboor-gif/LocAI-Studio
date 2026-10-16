# v6.8.4.2 R2 — Gate C secondary Spend optimization

The accepted Financial Observatory remains unchanged. Spend now also mounts the existing SavingsStrip below it, collapsed by default. A small child component subscribes to the canonical bounded in-memory Ledger, so hot-tail notifications do not add a new parent subscription or historical query path.

The summary explicitly says **Recent in-memory receipts · [count] rows · partial history**, and its amount says **recorded in this subset**. Expanded help states that this is not complete persisted history, uses its own Space filter, and does not follow Observatory filters. Derived comparative benefit remains separate from provider-confirmed discounts; historical rows without savings records remain Unknown. No new rates, dispatch, optimization authority or history migration.

Focused uncached results: economics-readouts, v6842-financial-observatory and v6842-r1-transaction-rows PASS. An additional economics-readouts receipt verifies all three existing Off/Advisory/Apply modes. The strengthened integration fixture keeps a fourth receipt persisted but outside the three-row hot subset, checks that history still sees it, and verifies its original bytes remain untouched. Existing chart/table/filter/provider-actual/Unknown/keyboard/drilldown assertions remain required and pass.

## Owner smoke — no generation or provider request needed

1. Open Global Ledger → Spend. Confirm the accepted Observatory is still first, with the same filters, charts, attribution and Transaction Explorer.
2. Below it, find the collapsed Optimization line. Confirm its recent in-memory/partial-history scope is visible before expansion. Its count or subtotal may differ from historical totals and is explicitly independent of Observatory filters.
3. Expand it. Inspect derived comparative benefit, cache write premium, Unknown counts and provider-confirmed discount separately. An absent provider-confirmed discount must say none reported.
4. Check the Space and existing Optimizer controls. Leave the original preference restored after inspection; changing a mode is not a request to generate or run a provider call.
5. Collapse the readout, change an Observatory filter, and open an existing receipt. Confirm filtering and drilldown remain unchanged. No owner data deletion, generation or invoice acceptance is requested.

External raw receipts: `/workspace/artifacts/LocAI-v6.8.4.2-R2-engineering/gate-c-after/` and `gate-c-modes/`. Original R1 qualification remains FAIL, immutable. No complete grid, baseline merge or official release. R2 remains ENGINEERING CANDIDATE / OWNER REVIEW PENDING / INDEPENDENT QUALIFICATION PENDING / NOT OFFICIALLY RELEASED.
