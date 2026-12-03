# Gate M (session 4): one record per model

Code: `ad956e3d` (Gate M, [skip ci]). It was set aside by the revert `e1eb665c`, so Gate 0's full run held Gate 0 only, and brought back by `0eeb1294`. Tests and two fixes: `c7ee7c36` on `claude/trusting-bardeen-2ywdhk`. CI: run 47216073580 on `c7ee7c36`, in progress; result filled in when it ends. Nothing here was tried on Ty's Mac. Kickoff: [SESSION_4](SESSION_4.md). Previous gate report: [GATE_0_S4](GATE_0_S4.md).

## What was asked

One record per model that every other place reads. Every surface that shows or stores a price reads it. The intake brief names the one record. Say how many files a new chat model needs, before and after. Tests: a made-up model added in one place appears on every surface; a model missing a field its wire sends cannot be marked ready. Q11 (Ty: build it): the repair prompt leaves out a finished model's failure lines.

## The map, before any change

A Sonnet subagent read the code at `bad3468c` before Gate M changed anything. Short version:

- Two records already existed, split by provider. `src/data/exactModelContracts.ts` covered Anthropic, OpenAI and xAI, with price, limits, thinking, tools and sources. `src/data/geminiArgonContract.ts` covered Gemini 4 with no price (price lived in `geminiPricing.ts`).
- Everything else restated them. Opus 5.5's price was written in 4 places, its cache-read rate in 2, a tool-search model list by hand in `toolCapabilities.ts`.
- Hydrogen was wrong in two places. Its roster line said "tools not offered yet" and three thinking levels (the record has `xhigh` and tools). `outputCapFor` capped every Gemini id at 65,536 while Hydrogen's record says 64,000.
- The 11 files the Neon job had to write: the Gemini record, `modelCapabilities.ts` (thinking row), `gemini.ts` (roster), `priceChangeLog.ts`, `geminiPricing.ts`, `modelContract.ts` (cap and reasoning rule), `exactPricing.ts`, `pricingRegistry.ts`, `pricingProvenance.ts`, `geminiProfiles.ts`, `modelIntegration.ts` (test registry). Files 7 to 9 were probably symptoms; the job's diffs were not available.
- Readers of price: the money path, the global ledger, Squad, the Hub estimate and the intake page already read through `canonicalTextRates` / `priceFor`. Compare reads `OPENAI_CHAT_PRICING` directly. TIA holds no prices.
- Kimi, DeepSeek, Z.ai and Alibaba have no records. The grandfather list held 44 models with known gaps.

## What was built

The record is the one place:

- Gemini: `src/data/geminiArgonContract.ts` holds the price periods, the roster line, the request-shape test path and the facts.
- Anthropic, OpenAI, xAI: `src/data/exactModelContracts.ts` (the blurb and `requestShapeTest` were added).

Every other place reads the record:

- `geminiPricing` rows; `priceChangeLog` record rows (append-only kept: rows are only added; the hand log is renamed `HAND_CHANGES`).
- The Gemini thinking matrix, the output cap and the reasoning-within-cap rule.
- The Gemini roster line, the curated profiles, the free-tier notice, the request-shape test registry.
- `CLAUDE_PRICING`, `OPENAI_CHAT_PRICING`, `OPENAI_CACHED_INPUT_PRICING` and the xAI `CHAT_MODELS` prices; the rosters append records. The hand tool-search list is gone.
- Intake: `registriesFor` maps every fact gap of a provider with records to its one record file (`RECORD_FILE`). The brief says "Write the model ONCE, as one record in ...; do not edit them by hand".

Files a new chat model needs:

| Provider | Before | After |
|---|---|---|
| Gemini 4 | 11 files + its test + registration (the Neon job, `job_mx7mlc44_6mv6`) | 1 record file + its request-shape test + registration in `suites.ts` (3 files) |
| Anthropic, OpenAI, xAI with a record | about 6 to 8 by hand count (record, roster, price table, price log, test registry, `toolCapabilities`, sometimes `modelCapabilities`) | the same 3 |
| Kimi, DeepSeek, Z.ai, Alibaba | unchanged (no records yet; the per-file list stays) | unchanged |

## Behaviour changes (deliberate)

1. Hydrogen's output cap is its record's 64,000 (was 65,536 for every Gemini id).
2. Carbon's and Hydrogen's roster lines are built from their facts. They said "tools not offered yet", and Hydrogen lacked xhigh.
3. Carbon and Hydrogen profiles now say function calling and Google Search are offered. This closes their grandfathered `contract-profile-disagree` gaps.
4. Argon gets price log rows from its record (closes `no-price-log-row`). `gpt-6.1-sol` and `claude-haiku-5-5` get price log rows too.
5. The grandfather list shrank by those.
6. The Hydrogen free-tier notice is now asked for any Gemini record with a free tier.
7. A Gemini profile says no for a tool its record leaves out, as the integration report reads it (fix in `c7ee7c36`).

No price changed. Proof M2: every moved price returns the same numbers on 2026-11-30 and 2026-12-01. The tables differ from before only in key order and one new row, `claude-haiku-5-5` [0.1, 0.5] in `CLAUDE_PRICING`, the same as its record.

## Q11 (Ty: build it)

`ciRepairEvidence` leaves out a failure line that names only a done model and says how many were left out. A check left with no line goes. A file only those lines named is not shown. Note: this applies whenever a model is done, including a one-model job. It is not tested separately beyond M4.

## "Every surface that shows or stores price reads it"

- The global ledger, Squad and the Hub estimate already read prices through the one resolver (`canonicalTextRates` / `priceFor`). It now reads the records.
- Compare still reads `OPENAI_CHAT_PRICING` directly at `src/pages/Compare.tsx` (about L1040). That table now takes record models from the record, so the numbers are the record's, but the direct read stays. Carried, small.
- TIA holds no prices. Its model ids are separate strings. Carried.

## The CI probe fix

`scripts/probe/probes/ci-model-integration.mjs` read only the text of `REQUEST_SHAPE_TESTS`. The test writer found this: with the list derived from records, a Gemini record's test would not have run in CI. The probe now also reads the request-shape tests the records name. Probe tests 33/33.

## Tests

`tests/exact-models/v6885-s4-gate-m.ts`:

- M1: a made-up Gemini record and a made-up Anthropic record, each added once to a copy of `src/`, are on every chat surface with gaps only `test-not-registered`. They are priced from the record, with thinking row, output cap, roster line, profile and log rows. The brief names only the record. Fails before Gate M.
- M2: prices unchanged. Passes before on purpose (money must not move).
- M3: a model missing a field its wire sends cannot be marked ready. Passes before (unchanged behaviour).
- M4: Q11. Fails before.
- M5: the brief names the one record file. Fails before.

Rule-19 rewrites: `tests/exact-models/v6884-integration-gaps.ts` (the per-gap file mapping is now asserted on Kimi, which has no records) and `tests/mounted-ui/v6872-new-models.tsx` (Carbon and Hydrogen are now stage 4 with no gaps; the brief lists the record). See `docs/TEST_DISPOSITION.md`.

Container runs at `c7ee7c36`: gate-m, integration-gaps, new-models, s4-gate0, gemini-plan-closure, gate-l-rehearsal, gemini-profile-authority and pricing/gemini-argon all pass. Probe tests 33/33. Preflight passes. `tsc -b` is clean. 40 other files that read the changed symbols pass unchanged. The full selection was not run here (rule: CI is the lane).

## Audit check (homework 2)

Twenty claims on discovery and the registries, read in code (no run). TRUE now 8, FIXED since 7, PARTLY 3, FALSE now 1, CANNOT TELL 1. Still true, and which gate takes each:

- Alibaba is left out of the scheduled new-model check; DeepSeek and Z.ai have no discovery at all: Gate D.
- Model truth is still hand-kept for Kimi, DeepSeek, Z.ai and Alibaba (`modelDefaults.ts`, `modelProfile.ts`, `providerProfiles.ts`, `pricingRegistry.ts`, `modelCapabilities.ts`): no gate yet; records for them come after Gate D finds them.
- No `status: discovered/benched` flip on the contract: not built, not planned.
- GPT-6.2 Astra, GPT-6.2 Sol and Gemini 4 Neon are detected and not integrated: the Neon job (Ty's steps in RESUME).
- Provider names have 4 spellings (`gpt`/`openai`, `claude`/`anthropic`): carried.
- The consent sheet says "No Anthropic text model is available to do the writing": Gate D (lane work).
- A non-chat model is "unchecked" on four counts; a class comes from the id's name only: Gate G.
- The price log has no mode field: Gate P. `remoteCallPreview` pricing the agent's whole allowance at the output rate was not read: Gate P (cannot tell).
- One Claude cache-read rate: Sonnet 5.5 was fixed to 0.10. Whether the remaining rows are right (`claude-sonnet-5` 0.2, Opus 5.5 0.20, Fable 0.20) needs the provider page: not checked.

Antigravity, as the audits say it. Known issues #26: "Antigravity is not a remote lane. Ty has said he is fine allowing it." Supplement 2.3 says it is missing from a two-item allowlist; the code (`scripts/heal/remote-lane.mjs`) says it lacks two capabilities, a network allowlist LocAI sets and binary file input. Ty's answer (12-03): an execution environment option for Gemini seats in the Hub, on Gemini's spend path. Google's pricing page (aistudio.google.com/docs/pricing, read 12-03, a model-extracted summary, not verbatim): agent inference is "charged at standard Gemini list rates"; environment compute is "not billed during the preview period"; no cap is stated. The planner did not check this. Gate D takes it.

## Residual

- Kimi, DeepSeek, Z.ai and Alibaba have no records.
- Compare's direct `OPENAI_CHAT_PRICING` read; TIA's separate model id strings.
- `modelClassOf` still classes by name: Gate G.
- The price log has no mode field: Gate P.
- Records with Fast Mode rows collide in the log (Opus 5.5's 8/40): Gate P.

## Questions for Ty

- Q16 (the five-cent gap): send the second export and the OpenAI console figure per job, with job id and date. Default: trace from the one export and say what is unproven.
- Q17: `docs.x.ai` does not resolve from this cloud session, so Grok 4.7's page was not read. Add `docs.x.ai` to the environment's allowed hosts or paste its pricing table. Default: Grok 4.7 keeps its record's rates, marked not re-checked this session.

## CI result

Run 47216073580 on `c7ee7c36`: RED on one file of 320. `tests/hub-execution/v6885-gate-b-wire-fields.ts`, proof `v6885.b5.a_sent_field_that_is_not_known_blocks_ready_and_stage_3_until_it_is_filled_in`, used Gemini 4 Hydrogen as a model whose essentials are known but which is not wired in. Gate M closed Hydrogen's last gaps, so it is wired in (stage 4), and the proof's model no longer fit. Rule 19: the proof now uses a made-up Gemini id with no record, every assertion kept (`d92a0de1`, listed in TEST_DISPOSITION). Every other check passed (sandbox-ci VALID; Swift 16 of 16; model integration 4 files, including the records' request-shape tests). Focus run 47218689374 on `d92a0de1` (the four affected files): green.

Full run 47218995995 on `2095af69`: GREEN. sandbox-ci VALID, 10 probes pass, quick lane 321 of 321, Swift 16 of 16, model integration 4 files (the records' request-shape tests among them). Nothing verified on Ty's Mac.

