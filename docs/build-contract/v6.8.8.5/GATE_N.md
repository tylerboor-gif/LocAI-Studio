# Gate N (session 4): the Hub's Gemini 4 Neon work lands on the build branch

Code: merge `e1069419` (parents: the build branch at `bbc3f1e1`, and the Hub's `5d128f07`). Tests and rewrites: `aeb043fb`. CI: run 47371697275 green (299 files in the shards plus 9 run alone, 308). Nothing here was tried on Ty's Mac. Orders: [SESSION_4_ADDENDUM](SESSION_4_ADDENDUM.md). Previous gate report: [GATE_P](GATE_P.md).

## Ty's ruling

12-04: the finished Neon work is not thrown away. The builder brings it in. This lifts "do not integrate Gemini 4 Neon by hand" for this one merge only. The builder adds no Neon fact and changes none.

## What was done

`origin/locai/job-job_mx7mlc44_6mv6` was merged into the build branch. The Hub's three commits are in history under their own author, "LocAI AI builder": `5dc2ab75`, `836a5967`, `5d128f07`. Their messages say "WIP / INCOMPLETE". No commit-message rule and no preflight rule refused them. So no workaround was needed.

The merge conflicted in 8 files, because Gate M had moved the same facts into one record. The conflicts were resolved into Gate M's shape: Neon is one record, `GEMINI_NEON` in `src/data/geminiArgonContract.ts`. The hand rows the Hub wrote elsewhere moved into that record, word for word, and the other files read the record.

**PR #122.** Yes: the push completed it. GitHub marked it merged at 16:03 UTC on 12-04, because its head (`5d128f07`) is now in the target. Merge commit on GitHub's side: `e1069419`.

## File by file: the Hub's lines and the builder's resolution

"Hub's" means the lines the Hub wrote in `5d128f07`, kept as written. "Resolution" means the builder's work in the merge.

### `src/data/geminiArgonContract.ts`

- Hub's, unchanged: the facts comment, `GEMINI_NEON_SOURCE_DATES` (three sources with their dates), and every fact in `GEMINI_NEON`. That is the id, label, 1,048,576 context, 65,536 output, thinking levels low/medium/high/xhigh with high as default, tier paid, cache implicit-only, the sources, the needs and tools, the limits text, the entitlement sentence and the unknowns list. Its place in the contract list.
- Resolution: new fields on the record type, which are the places for facts that used to live in other files: `pricing.verifiedOn`, `rosterLine`, `profile`, `sampling`, and an optional cache and storage rate (absent means Unknown). Then Neon's own values in those fields, taken word for word from the Hub's hand rows: the $3 / $15 price from Vercel dated 2026-12-02 (from the Hub's `geminiPricing.ts` row), the roster line (from `gemini.ts`), the profile sentence and the two Unknown tools (from `geminiProfiles.ts`), the temperature sentence (from `modelCapabilities.ts`) and the request-shape test path (from `modelIntegration.ts`). Plus one line so the roster uses a record's own roster line.

### `src/data/geminiPricing.ts`

- Hub's, unchanged: the optional cache rate, the optional storage rate and the optional `source` on a row. Their comments say an absent rate is Unknown, never filled from a neighbour.
- Dropped: the Hub's hand row for Neon. The row is now derived from the record.
- Resolution: the derivation uses the record's own price date, writes a cache mode only when a cache rate is published, and carries the source when it is not Google's page.

### `src/data/geminiProfiles.ts`

- Hub's: the profile's facts: function calling yes, structured output yes, hosted search yes, streaming and context cache Unknown, and the positioning sentence "Thinking model with built-in tools, text output".
- Dropped: the hand entry. The profile is derived from the record, which reads `profile.unknownTools` and `profile.positioning`.
- Wording difference: the derived notes say "Sampling controls are not sent." The Hub's entry said "Temperature is not sent. Sources: ..." and listed the source addresses. The sources are still on the record.

### `src/utils/gemini.ts`

- Hub's: one roster row for Neon (label, badge PAID, role line). Its text now lives in the record's `rosterLine`.
- Resolution: the hand row is dropped. The roster reads the record.

### `src/utils/modelCapabilities.ts`

- Hub's: the thinking row, the temperature policy and the effort policy for Neon.
- Dropped: the thinking row (the matrix reads every record), the effort special case (the record's levels and default give the same ladder, high by default) and the Hub's reason sentence on the effort policy ("Gemini 4 Neon always thinks; ... (Google guide, 3 Dec 2026)"). The effort policy no longer carries that reason sentence.
- Kept as the Hub wrote it, moved: the temperature sentence ("... ignores an in-range temperature and rejects an out-of-range one with a 400, so LocAI sends none. ...") is now the record's `sampling`. One line reads it.

### `src/utils/modelContract.ts`

- Hub's: the reasoning-within-cap rule for Neon, and the output cap of 65,536 for Neon.
- Dropped both. The output cap is the record's `synchronousOutput`. The reasoning rule applies to every Gemini record on the Interactions endpoint. The merge changes nothing else in this file.

### `src/utils/modelIntegration.ts`

- Hub's: one row in the request-shape test list for `tests/provider-wire/v6886-gemini-neon.ts`.
- Dropped: the hand row. The list is derived from the records, and Neon's record names that file.

### `src/data/priceChangeLog.ts`

- Hub's, unchanged: the two Neon rows ($3 input, $15 output, 2026-12-02, Vercel) and the comment that says there is no cached-input row, so cached tokens stay Unknown.
- Resolution: the rows derived from records use the price's own date and skip a rate that is not published (no row, never zero).

### `src/utils/exactPricing.ts`

- Hub's, unchanged: a row priced from a page other than Google's names that page and its date, and says "Cached-input rate not published (Unknown)." when there is no cache rate.
- Resolution: none beyond keeping both sides' lines.

### `src/utils/pricingProvenance.ts`

- Hub's, unchanged: the note that Neon's $3 / $15 come from the Vercel page, verified 2026-12-02, not Google's pricing page, and that its cached-input rate is Unknown.
- Resolution: none.

### `src/utils/pricingRegistry.ts`

- Hub's, unchanged: cached input may be absent, and the source of a row is its own `source` when it has one.
- Resolution: none.

### `src/utils/bench/suites.ts`

- Hub's: the registration of `tests/provider-wire/v6886-gemini-neon.ts`.
- Resolution: both sides had added a line near it. Both lines are kept.

### The tests

- Hub's, kept unchanged: `tests/provider-wire/v6886-gemini-neon.ts` (the request-shape test, 137 lines). Its row in `tests/exact-models/gemini-capability-authority.tsx` (low, medium, high, extra; default high). Its case in `tests/exact-models/v6884-integration-gaps.ts` (zero gaps for Neon). All three pass against the merged record.
- The file name `v6886` breaks no rule. `docs/TESTING.md` has no file-name rule. Preflight checks that a test is registered, not what it is called. Left as is.
- Builder's: `tests/exact-models/v6885-s4-gate-n.ts` (new) and five rule-19 rewrites in `aeb043fb` (below).

### `docs/TEST_DISPOSITION.md`

- Hub's: its section "Gemini 4 Neon integration".
- Resolution: both sections kept, and a new section for Gate N added after the push.

## What changed in wording or behaviour because of the merge

- Hand rules dropped, now derived from the record: the Neon effort special case, the Neon output cap, the Neon reasoning rule and the Neon row in the request-shape test list.
- Wording: profile notes say "Sampling controls are not sent." instead of "Temperature is not sent. Sources: ...". The effort policy no longer carries the Hub's reason sentence.
- The job's own acceptance line c5 said Neon is named by hand in `gemini.ts`, `modelCapabilities.ts` and `modelContract.ts`. After Gate M that cannot hold: the record replaced those hand rows. The Hub's checker passed c5 on its own code, which is correct for the code it saw. It is no longer a true line for the build branch.
- Facts, sources, dates and the unknowns list are the Hub's, unchanged. Nothing was added.

## Proof

- Zero integration gaps for `gemini-4-neon`, and nothing grandfathered.
- The price resolves to the Hub's $3 in and $15 out per 1M tokens, source Vercel AI Gateway, dated 2026-12-02. On 2026-12-01 it is Unknown. No cache mode, no cache rate. Exactly two price-log rows.
- M1 and M2 pass (gate-m: a made-up model added once reaches every surface; prices unchanged).
- `tests/exact-models/v6885-s4-gate-n.ts` (new, Protected: spend and pricing): the roster line, `PAID` badge, thinking row, temperature sentence (`documented`), output cap 65,536, request-shape entry and curated profile all equal the record. Fixed dates only.
- Five rewrites (rule 19), because the real Neon is now priced and wired: `v6885-s4-gate-m.ts` (finds the end of the record list, not a model name), `pricing/canonical-registry.ts` (Neon is Unknown on 2026-12-01 and exact on 2026-12-02), `hub-execution/v6885-gate-b-models.ts` (uses the permanent unwired fixture model), `v6885-gate-l-rehearsal.ts` (the two-model job is compared with its $20 limit) and `live-session/v6885-s3-gate-c1-neon-pages.ts` (the page-reading checks now run on cached input, the one price with no table row). Details in `docs/TEST_DISPOSITION.md`.

## One disagreement, as a question

The Hub recorded Neon's cached-input price as **not found**. LocAI's own saved pages for Neon (`tests/live-session/fixtures/gemini-4-neon`) state **$0.15**. This gate did not settle it, because it adds no Neon fact. Default: keep Unknown until Ty confirms. It is Q18 in [RESUME](../../../RESUME.md).

**Update (12-04): settled.** Ty answered Q18: Neon's cached input is $0.15 per 1M, from Google's pricing page as LocAI recorded it on 12-03 (aistudio.google.com/docs/pricing). It is now in Neon's record (commit `50d0caed`; find it with `git log --oneline --grep Q18`). So every line above that says Neon's cached rate is Unknown or has no cache rate was true when this gate was built and is not true now. Cache storage stays Unknown.

## Ty's step after the green run

All in RESUME's "Ty's steps".

1. GitHub Desktop: Fetch origin, then Pull origin. Quit LocAI and run `npm run dev`. No `npm install`. Paid $0, private-cloud calls 0.
2. Interact: pick **Gemini 4 Neon** and send "Say hello in five words." Paid about $0.01 to $0.05 (an estimate: $3 in and $15 out per 1M tokens, thinking on at High). Private-cloud calls 0. The receipt says "derived from token counts".
3. Hub > Squad > New models: say what the **gemini-4-neon** card reads now. Paid $0.

## CI result

Run 47371697275 on the tip of Gate N: GREEN. Quick lane in shards 299 files, plus 9 run alone: 308. Nothing verified on Ty's Mac.
