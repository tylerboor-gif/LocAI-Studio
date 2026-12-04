# Gate P (session 4): a Fast, long-context or batch rate is its own mode; a derived figure says how it was derived

Code: `d3b1613d`, `bbc3f1e1`. The first part began as a local commit `4394d62e` ([skip ci], "Gate P as it stands") and was rebased into `d3b1613d` when F1 went first. CI: run 47368889148 green (305 files in the shards plus 9 run alone, 314). Nothing here was tried on Ty's Mac. Orders: [SESSION_4_ADDENDUM](SESSION_4_ADDENDUM.md). Previous gate report: [GATE_F1](GATE_F1.md).

## What was asked

Gate M left five things for this gate: the price log had no mode field; Opus 5.5's Fast Mode rows collided with its standard rows; two combinations of Opus 5.5 were "not documented"; Grok 4.7's page was unread (Q17); and a figure LocAI computes itself did not say so (Q16's five-cent gap).

## What was built

**Price-log modes.** Each price row can now carry a mode: standard, fast, long-context or batch. A row with no mode is standard.

- Four existing rows are tagged. Opus 5.5's Fast Mode input ($8) and output ($40) are `fast`. Grok 4.7's long-context output ($12) and long-context cached input ($1) are `long-context`.
- `rateAsOf` and the integration check's comparison now read standard rows only. Before, the latest row of a field was taken as the model's rate, and the integration check called each mode row a mismatch.
- The grandfather list shrank by four entries: Grok 4.7 `price-restated-mismatch:cached-input` and `:output`, and Opus 5.5 `price-restated-mismatch:input` and `:output`.
- The price-change table in the ledger has a new **mode** column. It reads "Fast Mode", "long context" or "standard".

**Opus 5.5 combinations, from Anthropic's fast-mode page** (platform.claude.com/docs/en/build-with-claude/fast-mode, read 12-03; not checked by the planner). Both were "not documented".

- Fast + Batch is **unsupported**. The page says Fast mode is not available with the Batch API. LocAI refuses it, with the new wording "Fast Mode + Batch is unsupported".
- Fast + long context is **supported**. The page says Fast mode applies across the full context window. Opus 5.5 has no separate long-context tier. The full window is at standard pricing.

**Q17: Grok 4.7 re-read on docs.grok.com.** `docs.x.ai` now redirects there. Read 2026-12-04.

- The rates match the record: input $2.00, cached $0.50, output $6.00 per 1M tokens. Above 200K input tokens: $4.00, $1.00, $12.00.
- What differed: the record said batch was unknown. The page says Batch API is supported, with a 20% discount. So batch is priced at 0.8 on input and output: $1.60 in, $4.80 out.
- The page does not say the discount applies to cached input. So a cached token in a batch quote is priced at the batch **input** rate, $1.60. That is above the $0.50 cached rate. It is an over-estimate, never an under-estimate. This is said in the record's own comment.
- Sources now include `docs.grok.com`. `verifiedOn` is 2026-12-04. The "Batch rate (not published)" unknown is gone.

**Batch rate rounding.** Grok 4.7's 6 x 0.8 read $4.800000000000001. Batch rates are now rounded to a millionth of a dollar per million tokens (`exactPricing.ts`).

**"derived from token counts".** One wording, in one place: `src/utils/costBasis.ts`. Almost every dollar figure in LocAI is LocAI's own arithmetic: the provider's reported token counts times LocAI's dated list price. It is not the provider's bill. The wording says so wherever the figure appears. A provider-reported amount says "actual". A guess before a call still says "est.". It now appears on:

- Hub receipts, the job spend labels and every place that reads `spendTruthLabel`. It used to say "settled · derived".
- The request trace panel's confidence label and its tooltip.
- Interact messages (Chat) and Project messages. They had no label before.
- The Project panel's project total.
- Compare, per pane.
- The Squad page's "jobs · crew spend" card.
- The global ledger's jobs line, which says "actual", "derived from token counts" or "partly actual, partly derived from token counts".
- The price-change table's mode column (not the wording, but the same gate).

Not changed: TIA's time-based figures ("derived from elapsed time"). They are a different kind of figure and keep their own words.

**The cache-write question, ruled out.** The reading of Ty's export found one possible way a cache-write price could drop to the plain input price: if a live-price adapter supplied the rates without a cache-write rate. The only live-price adapter is xAI's, and xAI has no cache-write rate. So the case does not arise. Cache writes are priced at the input rate there, which is right. For OpenAI's `gpt-6.1-sol` the contract carries its own cache-write rate, and the export's one OpenAI call recomputes exactly ($0.043396).

**Q16 (the five-cent gap) is not in this build.** Ty's writers are now Claude, so there is no fresh OpenAI console figure to compare. The reading of the export could not explain five cents from a single $0.0434 OpenAI call. The most likely reason is other OpenAI traffic on the same key that day. CLOSEOUT carries the gap as **untraced**. This gate adds only the honest label.

## Tests

- `tests/exact-models/v6885-s4-gate-p.tsx` (new, Protected: spend and pricing). It uses fixed dates only.
  - P1: `rateAsOf` reads standard rows only (Opus 5.5 4 / 20; Grok 4.7 output 6, cached 0.5), and the four tagged rows are the only ones tagged.
  - P2: no `price-restated-mismatch` for Opus 5.5 or Grok 4.7, and the grandfather file no longer lists them.
  - P3: Opus 5.5 Fast on a 500K input is priced; Fast + Batch is refused. Grok 4.7 batch is 1.6 / 4.8, dated 2026-12-04, and a cached token in batch never costs less than $0.5.
  - P4: the derived wording, "actual" for provider figures, the three basis sentences, and the jobs summary.
  - P5 (mounted): the mode column reads "Fast Mode" twice, "long context" twice, "standard" for the rest.
- Three rewrites (rule 19), all in `docs/TEST_DISPOSITION.md`:
  - `tests/pricing/frontier-pricing.ts` (two assertions): Grok 4.7 batch was refused as unknown, now priced; Opus 5.5 Fast + Batch was refused as "not documented", now as "unsupported". The refusal itself is kept.
  - `tests/provider-wire/economics-optimization-off.ts` (two proofs): the hash-pinned golden is untouched. Two rows changed on purpose and are asserted by name; every other row is compared byte for byte.
  - `tests/mounted-ui/economics-readouts.tsx` (one assertion): the Grok 4.7 batch label now shows the published rate and stays unsupported (LocAI does not send xAI batch).
- About 165 other files that name the changed symbols ran and passed unchanged.

## Cost

Paid $0 and private-cloud calls 0 for the gate. Nothing for Ty to do on his own for P: it rides on his next pull. The Interact receipt in the Gate N step will say "derived from token counts".
