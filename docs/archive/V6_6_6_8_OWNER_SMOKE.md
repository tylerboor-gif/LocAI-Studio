# v6.6.6.8 Owner Smokes

The builder ran the deterministic suites only (`npm test`, $0). These checks need you, a live provider, or your eyes.

## 1. Header nav and layers (light + dark)
- [ ] Squad and Global Ledger: the nav sits in the header row beside the title, with no second bar below it. Switching views works.
- [ ] Open New Models while scrolled inside a page with a sticky header: the popover is always on top.
- [ ] Open a long-id New Models card and check nothing overflows. On the Leaderboard, try Compact / Standard / Expanded.

## 2. Pricing and estimates
- [ ] Published Pricing: xAI Imagine and OpenAI image/audio models show real prices in their units; `grok-imagine-image-quality-latest` reads "Alias of …"; `gemini-flash-latest` reads Unknown by design.
- [ ] A Gemini audio job shows "Known subtotal … + audio usage unavailable", not "rate unknown", and a $1 ceiling admits the audio request.

## 3. Test Bench
- [ ] With no inputs, Run is disabled and says "Cannot run Full Release: add the Baseline, Build contract."
- [ ] Stage the v6.6.6.8 plan as the primary plan and `docs/build-contract/V6_6_6_8_ADDENDUM_1_AR2_CLARIFICATION.md` as addendum 1. The run report lists both, with hashes.

## 4. Chess vs Grok — proof #2 (live, a few cents)
1. Hub → New Job → preset **Benchmark · Chess vs Grok (Artifact Runtime II)** → Plan → Approve & run. The producer's checks include "Runtime II bridge … exercised through the real host bridge on the deterministic stub".
2. Open the saved artifact. Play e2 → e4, then Move.
3. The permission card appears. Check that it shows:
   - Target `xai/grok-4.7`;
   - "N characters of artifact-supplied text …";
   - the cost estimate;
   - the effective ceiling;
   - the requested manifest.
4. Choose **Allow for this session**. Grok's reply lands as one legal Black move. The Runtime II panel lists the grant and the receipt.
5. Revoke, then make another move. You are asked again; choose Deny. Nothing is sent and the receipt says so.
6. Repair or rebuild into a new revision and open it: a fresh game and no permissions.
