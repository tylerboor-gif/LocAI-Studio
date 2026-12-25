// ── priceChangeLog.ts (v6.6.6.4 Gate M) — WHAT CHANGED, FROM WHAT, TO WHAT, WHEN
//
// Append-only. When a published list rate in LocAI's pricing tables is found to
// differ from the provider's first-party page, the table is corrected AND the
// old rate is recorded here. Historical estimates and telemetry were computed
// against the old number; without this record, comparing them later would
// silently mix two price regimes.
//
// Never edit or delete an entry. A later correction is a new entry.

export interface PriceChange {
  provider: string;
  model: string;
  field: 'input' | 'cached-input' | 'output';
  /** v6.8.8.5 session 4 (Gate P): the pricing mode the rate belongs to. Absent = standard (the model's ordinary rate).
   *  Before, Opus 5.5's Fast Mode rates ($8/$40) and Grok 4.7's long-context rates (output $12, cached $1 above 200K input
   *  tokens) were logged as plain rows beside the standard ones, so the latest row of a field read as the model's rate and
   *  the integration check called each a mismatch. A mode row is never the standard rate. */
  mode?: 'standard' | 'fast' | 'long-context' | 'batch';
  /** USD per 1M tokens. null = the table had no rate (Unknown). */
  from: number | null;
  to: number | null;
  /** ISO date the discrepancy was verified against the source. */
  changedOn: string;
  source: string;
  /** Which LocAI table was corrected. */
  table: string;
  note?: string;
}

import { GEMINI_EXACT_CONTRACTS } from './geminiArgonContract';
import { EXACT_MODEL_CONTRACTS } from './exactModelContracts';

const OPENAI_PRICING_PAGE = 'https://developers.openai.com/api/docs/pricing';
const HAND_CHANGES: readonly PriceChange[] = [
  /* v6.6.6.4 live refresh, 2026-09-22. gpt-5.3-codex is offered on the Code
     tab but had no row in openai.ts, so every estimate and settlement for it
     was Unknown. The first-party page lists it under Specialized models. */
  { provider: 'gpt', model: 'gpt-5.3-codex', field: 'input', from: null, to: 1.75, changedOn: '2026-09-22', source: OPENAI_PRICING_PAGE, table: 'openai.ts OPENAI_CHAT_PRICING', note: 'Was Unknown (no table row). Standard tier; Fast mode is $3.50.' },
  { provider: 'gpt', model: 'gpt-5.3-codex', field: 'output', from: null, to: 14, changedOn: '2026-09-22', source: OPENAI_PRICING_PAGE, table: 'openai.ts OPENAI_CHAT_PRICING', note: 'Was Unknown (no table row).' },
  { provider: 'gpt', model: 'gpt-5.3-codex', field: 'cached-input', from: null, to: 0.175, changedOn: '2026-09-22', source: OPENAI_PRICING_PAGE, table: 'openai.ts OPENAI_CACHED_INPUT_PRICING', note: 'Was Unknown (no table row).' },
  /* v6.6.6.5 Gate B — first-class exact contracts, 2026-09-23. Each row was
     absent (Unknown) before; the rate now comes from the provider's own page. */
  { provider: 'anthropic', model: 'claude-opus-5-5', field: 'input', from: null, to: 4, changedOn: '2026-09-23', source: 'https://platform.claude.com/docs/en/models/opus-5-5/overview', table: 'anthropic.ts CLAUDE_PRICING', note: 'Was Unknown (live-discovered, inherited family guesses).' },
  { provider: 'anthropic', model: 'claude-opus-5-5', field: 'output', from: null, to: 20, changedOn: '2026-09-23', source: 'https://platform.claude.com/docs/en/models/opus-5-5/overview', table: 'anthropic.ts CLAUDE_PRICING' },
  { provider: 'anthropic', model: 'claude-opus-5-5', field: 'cached-input', from: null, to: 0.20, changedOn: '2026-09-23', source: 'https://platform.claude.com/docs/en/models/opus-5-5/overview', table: 'anthropic.ts claudeCacheReadMultiplier', note: '0.05× input (not the 0.1× default).' },
  { provider: 'gpt', model: 'gpt-6-sol', field: 'input', from: null, to: 2, changedOn: '2026-09-23', source: OPENAI_PRICING_PAGE, table: 'openai.ts OPENAI_CHAT_PRICING' },
  { provider: 'gpt', model: 'gpt-6-sol', field: 'output', from: null, to: 10, changedOn: '2026-09-23', source: OPENAI_PRICING_PAGE, table: 'openai.ts OPENAI_CHAT_PRICING' },
  { provider: 'gpt', model: 'gpt-6-sol', field: 'cached-input', from: null, to: 0.20, changedOn: '2026-09-23', source: OPENAI_PRICING_PAGE, table: 'openai.ts OPENAI_CACHED_INPUT_PRICING' },
  { provider: 'gpt', model: 'gpt-6-luna', field: 'input', from: null, to: 0.10, changedOn: '2026-09-23', source: OPENAI_PRICING_PAGE, table: 'openai.ts OPENAI_CHAT_PRICING' },
  { provider: 'gpt', model: 'gpt-6-luna', field: 'output', from: null, to: 0.50, changedOn: '2026-09-23', source: OPENAI_PRICING_PAGE, table: 'openai.ts OPENAI_CHAT_PRICING' },
  { provider: 'gpt', model: 'gpt-6-luna', field: 'cached-input', from: null, to: 0.01, changedOn: '2026-09-23', source: OPENAI_PRICING_PAGE, table: 'openai.ts OPENAI_CACHED_INPUT_PRICING' },
  { provider: 'xai', model: 'grok-4.7', field: 'input', from: null, to: 2, changedOn: '2026-09-23', source: 'https://docs.x.ai/developers/grok-4-7', table: 'types.ts CHAT_MODELS', note: 'Rate corroborated by sources citing xAI\'s model page.' },
  { provider: 'xai', model: 'grok-4.7', field: 'output', from: null, to: 6, changedOn: '2026-09-23', source: 'https://docs.x.ai/developers/grok-4-7', table: 'types.ts CHAT_MODELS' },
  // ── v6.6.6.6 Gate E — owner-frozen plan inputs (verified 2026-09-23) ─────
  { provider: 'anthropic', model: 'claude-opus-5-5', field: 'input', from: null, to: 8, changedOn: '2026-09-23', mode: 'fast', source: 'https://platform.claude.com/docs/en/build-with-claude/fast-mode', table: 'exactModelContracts.ts fastMode', note: 'Fast Mode input (was Unknown). speed:"fast" + beta fast-mode-2026-02-01; cache/residency modifiers stack.' },
  { provider: 'anthropic', model: 'claude-opus-5-5', field: 'output', from: null, to: 40, changedOn: '2026-09-23', mode: 'fast', source: 'https://platform.claude.com/docs/en/build-with-claude/fast-mode', table: 'exactModelContracts.ts fastMode', note: 'Fast Mode output (was Unknown).' },
  { provider: 'xai', model: 'grok-4.7', field: 'output', from: 6, to: 12, changedOn: '2026-09-23', mode: 'long-context', source: 'https://docs.x.ai/developers/models/grok-4.7', table: 'costs.ts xaiLongPromptMultiplier (>200K)', note: 'Long-context OUTPUT was billed at the standard $6; now $12 above 200K input tokens.' },
  { provider: 'xai', model: 'grok-4.7', field: 'cached-input', from: 0.5, to: 1, changedOn: '2026-09-23', mode: 'long-context', source: 'https://docs.x.ai/developers/models/grok-4.7', table: 'exactModelContracts.ts longContext', note: 'Long-context (>200K) cached input.' },
  /* v6.7 — Claude Sonnet 5.5 (released 2026-09-28): absent (Unknown) before; rates from the provider's own page, 2026-09-29. */
  { provider: 'anthropic', model: 'claude-sonnet-5-5', field: 'input', from: null, to: 2, changedOn: '2026-09-29', source: 'https://platform.claude.com/docs/en/models/sonnet-5-5/overview', table: 'anthropic.ts CLAUDE_PRICING', note: 'Was Unknown. $2 / MTok input; 5-min cache write $2.50, 1-hour $4, cache read $0.20; Batch 50%.' },
  { provider: 'anthropic', model: 'claude-sonnet-5-5', field: 'output', from: null, to: 10, changedOn: '2026-09-29', source: 'https://platform.claude.com/docs/en/models/sonnet-5-5/overview', table: 'anthropic.ts CLAUDE_PRICING', note: 'Was Unknown. $10 / MTok output; 1M context at standard rates.' },

  /* v6.8.7 — Claude Fable 5.2 and GPT-6.1 Terra: absent before; owner facts verified 2026-11-12. */
  { provider: 'anthropic', model: 'claude-fable-5-2', field: 'input', from: null, to: 8, changedOn: '2026-11-12', source: 'https://platform.claude.com/docs/en/about-claude/pricing', table: 'anthropic.ts CLAUDE_PRICING' },
  { provider: 'anthropic', model: 'claude-fable-5-2', field: 'output', from: null, to: 40, changedOn: '2026-11-12', source: 'https://platform.claude.com/docs/en/about-claude/pricing', table: 'anthropic.ts CLAUDE_PRICING' },
  { provider: 'anthropic', model: 'claude-fable-5-2', field: 'cached-input', from: null, to: 0.2, changedOn: '2026-11-12', source: 'https://platform.claude.com/docs/en/about-claude/pricing', table: 'anthropic.ts claudeCacheReadMultiplier', note: 'New model; 0.025× input.' },
  { provider: 'gpt', model: 'gpt-6.1-terra', field: 'input', from: null, to: 1, changedOn: '2026-11-12', source: 'https://developers.openai.com/api/docs/pricing', table: 'openai.ts OPENAI_CHAT_PRICING' },
  { provider: 'gpt', model: 'gpt-6.1-terra', field: 'output', from: null, to: 5, changedOn: '2026-11-12', source: 'https://developers.openai.com/api/docs/pricing', table: 'openai.ts OPENAI_CHAT_PRICING' },
  { provider: 'gpt', model: 'gpt-6.1-terra', field: 'cached-input', from: null, to: 0.05, changedOn: '2026-11-12', source: 'https://developers.openai.com/api/docs/pricing', table: 'openai.ts OPENAI_CACHED_INPUT_PRICING' },
  /* v6.8.7.2 — Gemini 4 Carbon and Hydrogen: absent before; owner facts verified 2026-11-12. Carbon's announced
     2026-12-01 rate is effective-dated: usage is priced by the date it happens and older receipts are never repriced. */
  { provider: 'gemini', model: 'gemini-4-carbon', field: 'input', from: null, to: 2, changedOn: '2026-11-12', source: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-4-carbon', table: 'geminiPricing.ts GEMINI_TEXT_PRICING', note: 'Paid API only. Rises to $4 on 2026-12-01.' },
  { provider: 'gemini', model: 'gemini-4-carbon', field: 'output', from: null, to: 10, changedOn: '2026-11-12', source: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-4-carbon', table: 'geminiPricing.ts GEMINI_TEXT_PRICING', note: 'Thinking tokens bill as output. Rises to $20 on 2026-12-01.' },
  { provider: 'gemini', model: 'gemini-4-carbon', field: 'cached-input', from: null, to: 0.10, changedOn: '2026-11-12', source: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-4-carbon', table: 'geminiPricing.ts GEMINI_TEXT_PRICING', note: 'Implicit cache only.' },
  { provider: 'gemini', model: 'gemini-4-carbon', field: 'input', from: 2, to: 4, changedOn: '2026-12-01', source: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-4-carbon', table: 'geminiPricing.ts GEMINI_TEXT_PRICING', note: 'Announced; new usage only.' },
  { provider: 'gemini', model: 'gemini-4-carbon', field: 'output', from: 10, to: 20, changedOn: '2026-12-01', source: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-4-carbon', table: 'geminiPricing.ts GEMINI_TEXT_PRICING', note: 'Announced; new usage only.' },
  { provider: 'gemini', model: 'gemini-4-carbon', field: 'cached-input', from: 0.10, to: 0.20, changedOn: '2026-12-01', source: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-4-carbon', table: 'geminiPricing.ts GEMINI_TEXT_PRICING', note: 'Announced; new usage only.' },
  { provider: 'gemini', model: 'gemini-4-hydrogen', field: 'input', from: null, to: 1.50, changedOn: '2026-11-12', source: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-4-hydrogen', table: 'geminiPricing.ts GEMINI_TEXT_PRICING', note: 'Standard paid tier. A free tier exists (Google may use free-tier content).' },
  { provider: 'gemini', model: 'gemini-4-hydrogen', field: 'output', from: null, to: 7.50, changedOn: '2026-11-12', source: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-4-hydrogen', table: 'geminiPricing.ts GEMINI_TEXT_PRICING' },
  { provider: 'gemini', model: 'gemini-4-hydrogen', field: 'cached-input', from: null, to: 0.075, changedOn: '2026-11-12', source: 'https://ai.google.dev/gemini-api/docs/pricing#gemini-4-hydrogen', table: 'geminiPricing.ts GEMINI_TEXT_PRICING', note: 'Implicit cache only.' },
  /* Gemini 4 Neon: absent before; rates read from Vercel AI Gateway on 2026-12-02 (wire-in-gemini-4-neon.md). Cached-input
     price was not found, so there is NO cached-input row — cached tokens stay Unknown, never priced from a neighbour. */
  { provider: 'gemini', model: 'gemini-4-neon', field: 'input', from: null, to: 3, changedOn: '2026-12-02', source: 'https://vercel.com/ai-gateway/models/google/gemini-4-neon', table: 'geminiPricing.ts GEMINI_TEXT_PRICING', note: 'Per 1M input tokens. Cached-input price unknown.' },
  { provider: 'gemini', model: 'gemini-4-neon', field: 'output', from: null, to: 15, changedOn: '2026-12-02', source: 'https://vercel.com/ai-gateway/models/google/gemini-4-neon', table: 'geminiPricing.ts GEMINI_TEXT_PRICING', note: 'Per 1M output tokens.' },
  /* v6.8.8.5 session 4 (Q18, Ty 12-04): the cached-input rate the Hub had not found, from Google's pricing page as recorded
     on 2026-12-03; dated with the period it belongs to. */
  { provider: 'gemini', model: 'gemini-4-neon', field: 'cached-input', from: null, to: 0.15, changedOn: '2026-12-02', source: 'https://aistudio.google.com/docs/pricing', table: 'geminiArgonContract.ts GEMINI_NEON pricing', note: 'Implicit caching only. Read from the page recorded 2026-12-03 (tests/live-session/fixtures/gemini-4-neon); owner confirmed 2026-12-04 (Q18).' },
  /* v6.8.8.10 s3 (Gate A1): Gemini Live 1, absent before. Paid Live endpoint text rates from Google AI Studio, verified
     2026-12-16 (geminiPricing.ts GEMINI_LIVE_1_PRICING holds its audio, image and video rates beside these). */
  { provider: 'gemini', model: 'gemini-live-1', field: 'input', from: null, to: 0.75, changedOn: '2026-12-16', source: 'https://aistudio.google.com/docs/pricing', table: 'geminiPricing.ts GEMINI_LIVE_1_PRICING', note: 'Was Unknown (new model). Per 1M text input tokens on the Paid Live endpoint; audio $3, image and video $1.' },
  { provider: 'gemini', model: 'gemini-live-1', field: 'output', from: null, to: 4.5, changedOn: '2026-12-16', source: 'https://aistudio.google.com/docs/pricing', table: 'geminiPricing.ts GEMINI_LIVE_1_PRICING', note: 'Was Unknown (new model). Per 1M text output tokens, thinking included; audio output $12.' },
  { provider: 'gemini', model: 'gemini-live-1', field: 'cached-input', from: null, to: 0.0375, changedOn: '2026-12-16', source: 'https://aistudio.google.com/docs/pricing', table: 'geminiPricing.ts GEMINI_LIVE_1_PRICING', note: 'Implicit caching only (95% off). Audio $0.15, image and video $0.05.' },
  /* v6.8.8 Gate 0 (issue 52) — Claude Sonnet 5.5's cache read was priced at the 0.1× default; Anthropic's table says 0.05×. */
  { provider: 'anthropic', model: 'claude-sonnet-5-5', field: 'cached-input', from: 0.2, to: 0.1, changedOn: '2026-11-19', source: 'https://platform.claude.com/docs/en/about-claude/pricing', table: 'exactModelContracts.ts claude-sonnet-5-5 pricing.cachedInput; anthropic.ts claudeCacheReadMultiplier', note: 'Cache hits and refreshes $0.10 / MTok on $2 input = 0.05×; LocAI had $0.20 (over-stated).' },
  /* v6.8.8.6 — GPT-6.2 Sol: absent (Unknown) before. Rates and sources from wire-in-2-models.md, Sol section only:
     $2 input / $10 output from Ty (owner), 2026-12-04; $0.10 cached input from the GPT-6.2 Sol model page, read 2026-12-04. */
  { provider: 'gpt', model: 'gpt-6.2-sol', field: 'input', from: null, to: 2, changedOn: '2026-12-04', source: 'Ty (owner), 2026-12-04', table: 'exactModelContracts.ts gpt-6.2-sol pricing.input', note: 'Was Unknown (new model). Per 1M input tokens.' },
  { provider: 'gpt', model: 'gpt-6.2-sol', field: 'output', from: null, to: 10, changedOn: '2026-12-04', source: 'Ty (owner), 2026-12-04', table: 'exactModelContracts.ts gpt-6.2-sol pricing.output', note: 'Was Unknown (new model). Per 1M output tokens.' },
  { provider: 'gpt', model: 'gpt-6.2-sol', field: 'cached-input', from: null, to: 0.10, changedOn: '2026-12-04', source: 'https://developers.openai.com/api/docs/models/gpt-6.2-sol', table: 'exactModelContracts.ts gpt-6.2-sol pricing.cachedInput', note: 'Was Unknown (new model). Read 2026-12-04.' },
  /* v6.8.8.6 — GPT-6.2 Astra: absent (Unknown) before. Rates and source from wire-in-2-models.md, Astra section only:
     $8 input / $40 output / $0.40 cached input, all from the GPT-6.2 Astra model page, read 2026-12-04. Nothing from GPT-6.2 Sol. */
  { provider: 'gpt', model: 'gpt-6.2-astra', field: 'input', from: null, to: 8, changedOn: '2026-12-04', source: 'https://developers.openai.com/api/docs/models/gpt-6.2-astra', table: 'exactModelContracts.ts gpt-6.2-astra pricing.input', note: 'Was Unknown (new model). Per 1M input tokens. Read 2026-12-04.' },
  { provider: 'gpt', model: 'gpt-6.2-astra', field: 'output', from: null, to: 40, changedOn: '2026-12-04', source: 'https://developers.openai.com/api/docs/models/gpt-6.2-astra', table: 'exactModelContracts.ts gpt-6.2-astra pricing.output', note: 'Was Unknown (new model). Per 1M output tokens. Read 2026-12-04.' },
  { provider: 'gpt', model: 'gpt-6.2-astra', field: 'cached-input', from: null, to: 0.40, changedOn: '2026-12-04', source: 'https://developers.openai.com/api/docs/models/gpt-6.2-astra', table: 'exactModelContracts.ts gpt-6.2-astra pricing.cachedInput', note: 'Was Unknown (new model). Read 2026-12-04.' },
  /* v6.8.8.12 Gate Z.0 — Claude Opus 5.6 and Claude Sonnet 5.6: absent (Unknown) before. Anthropic's pricing table, read 2026-12-23. */
  { provider: 'anthropic', model: 'claude-opus-5-6', field: 'input', from: null, to: 4, changedOn: '2026-12-23', source: 'https://platform.claude.com/docs/en/about-claude/pricing', table: 'exactModelContracts.ts claude-opus-5-6 pricing.input', note: 'Was Unknown (new model). 5-minute cache write $5, 1-hour $8; Batch 50% on input and output. Read 2026-12-23.' },
  { provider: 'anthropic', model: 'claude-opus-5-6', field: 'output', from: null, to: 20, changedOn: '2026-12-23', source: 'https://platform.claude.com/docs/en/about-claude/pricing', table: 'exactModelContracts.ts claude-opus-5-6 pricing.output', note: 'Was Unknown (new model). 1M context at standard rates. Read 2026-12-23.' },
  { provider: 'anthropic', model: 'claude-opus-5-6', field: 'cached-input', from: null, to: 0.20, changedOn: '2026-12-23', source: 'https://platform.claude.com/docs/en/about-claude/pricing', table: 'exactModelContracts.ts claude-opus-5-6 pricing.cachedInput', note: 'Was Unknown (new model). 0.05× input. Read 2026-12-23.' },
  { provider: 'anthropic', model: 'claude-sonnet-5-6', field: 'input', from: null, to: 2, changedOn: '2026-12-23', source: 'https://platform.claude.com/docs/en/about-claude/pricing', table: 'exactModelContracts.ts claude-sonnet-5-6 pricing.input', note: 'Was Unknown (new model). 5-minute cache write $2.50, 1-hour $4; Batch 50% on input and output. Read 2026-12-23.' },
  { provider: 'anthropic', model: 'claude-sonnet-5-6', field: 'output', from: null, to: 10, changedOn: '2026-12-23', source: 'https://platform.claude.com/docs/en/about-claude/pricing', table: 'exactModelContracts.ts claude-sonnet-5-6 pricing.output', note: 'Was Unknown (new model). 1M context at standard rates. Read 2026-12-23.' },
  { provider: 'anthropic', model: 'claude-sonnet-5-6', field: 'cached-input', from: null, to: 0.10, changedOn: '2026-12-23', source: 'https://platform.claude.com/docs/en/about-claude/pricing', table: 'exactModelContracts.ts claude-sonnet-5-6 pricing.cachedInput', note: 'Was Unknown (new model). 0.05× input. Read 2026-12-23.' },
  /* v6.8.8.13 s5 (B1) — GPT-6.3 Astra: absent (Unknown) before. OpenAI's model page, read 2026-12-24. */
  { provider: 'gpt', model: 'gpt-6.3-astra', field: 'input', from: null, to: 8, changedOn: '2026-12-24', source: 'https://developers.openai.com/api/docs/models/gpt-6.3-astra', table: 'exactModelContracts.ts gpt-6.3-astra pricing.input', note: 'Was Unknown (new model). Per 1M input tokens. Above 272K input tokens the whole request is $16; a 30-minute cache write is $10 ($20 above 272K); Fast is 2×. Read 2026-12-24.' },
  { provider: 'gpt', model: 'gpt-6.3-astra', field: 'output', from: null, to: 40, changedOn: '2026-12-24', source: 'https://developers.openai.com/api/docs/models/gpt-6.3-astra', table: 'exactModelContracts.ts gpt-6.3-astra pricing.output', note: 'Was Unknown (new model). Per 1M output tokens; $60 above 272K input tokens; Fast is 2×. Read 2026-12-24.' },
  { provider: 'gpt', model: 'gpt-6.3-astra', field: 'cached-input', from: null, to: 0.40, changedOn: '2026-12-24', source: 'https://developers.openai.com/api/docs/models/gpt-6.3-astra', table: 'exactModelContracts.ts gpt-6.3-astra pricing.cachedInput', note: 'Was Unknown (new model). $0.80 above 272K input tokens. Read 2026-12-24.' },
];

/** The rate a table held for a model at a moment in time — for re-pricing history honestly. */
/** v6.8.8.5 session 4 (Gate M): a record's dated rates the hand log does not hold become log rows, from the record. The log
 *  stays append-only: rows are only ever added (a new record, or a new period in one), never rewritten. */
function recordRows(): PriceChange[] {
  const out: PriceChange[] = [];
  for (const c of GEMINI_EXACT_CONTRACTS) {
    if (!c.pricing) continue;
    let prior: { input?: number; output?: number; cache?: number } = {};
    for (const period of c.pricing.periods) {
      const on = period.from ?? c.pricing.verifiedOn ?? c.verifiedOn;
      for (const [field, key] of [['input', 'input'], ['output', 'output'], ['cached-input', 'cache']] as const) {
        const to = period.rates[key];
        if (to == null) continue; // Gate N: not published = no row (Unknown), never 0
        if (HAND_CHANGES.some(h => h.provider === 'gemini' && h.model === c.id && h.field === field && h.changedOn === on)) continue;
        out.push({ provider: 'gemini', model: c.id, field, from: prior[key] ?? null, to, changedOn: on, source: c.pricing.source, table: 'geminiArgonContract.ts (the model record)', note: 'Written from the model record.' });
      }
      prior = { input: period.rates.input, output: period.rates.output, cache: period.rates.cache };
    }
  }
  /* The other records (exactModelContracts.ts): a rate the log has no row for at all gets one, as of the record's date. */
  const logName = (p: string) => (p === 'openai' ? 'gpt' : p);
  for (const c of EXACT_MODEL_CONTRACTS) {
    for (const [field, to] of [['input', c.pricing.input], ['output', c.pricing.output], ['cached-input', c.pricing.cachedInput]] as const) {
      if (to == null || HAND_CHANGES.some(h => h.provider === logName(c.provider) && h.model === c.model && h.field === field)) continue;
      out.push({ provider: logName(c.provider), model: c.model, field, from: null, to, changedOn: c.verifiedOn, source: c.sources[0] ?? '', table: 'exactModelContracts.ts (the model record)', note: 'Written from the model record.' });
    }
  }
  return out;
}
export const PRICE_CHANGES: readonly PriceChange[] = [...HAND_CHANGES, ...recordRows()];

/** Gate P: a row of the model's ordinary rate (not a Fast, long-context or batch row). */
export const isStandardRow = (c: PriceChange): boolean => !c.mode || c.mode === 'standard';
export function rateAsOf(provider: string, model: string, field: PriceChange['field'], currentRate: number | null, at: string): number | null {
  const later = PRICE_CHANGES.filter(c => isStandardRow(c) && c.provider === provider && c.model === model && c.field === field && c.changedOn > at)
    .sort((a, b) => a.changedOn.localeCompare(b.changedOn));
  return later.length ? later[0].from : currentRate;
}
