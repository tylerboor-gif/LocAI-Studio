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

const OPENAI_PRICING_PAGE = 'https://developers.openai.com/api/docs/pricing';
export const PRICE_CHANGES: readonly PriceChange[] = [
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
  { provider: 'anthropic', model: 'claude-opus-5-5', field: 'input', from: null, to: 8, changedOn: '2026-09-23', source: 'https://platform.claude.com/docs/en/build-with-claude/fast-mode', table: 'exactModelContracts.ts fastMode', note: 'Fast Mode input (was Unknown). speed:"fast" + beta fast-mode-2026-02-01; cache/residency modifiers stack.' },
  { provider: 'anthropic', model: 'claude-opus-5-5', field: 'output', from: null, to: 40, changedOn: '2026-09-23', source: 'https://platform.claude.com/docs/en/build-with-claude/fast-mode', table: 'exactModelContracts.ts fastMode', note: 'Fast Mode output (was Unknown).' },
  { provider: 'xai', model: 'grok-4.7', field: 'output', from: 6, to: 12, changedOn: '2026-09-23', source: 'https://docs.x.ai/developers/models/grok-4.7', table: 'costs.ts xaiLongPromptMultiplier (>200K)', note: 'Long-context OUTPUT was billed at the standard $6; now $12 above 200K input tokens.' },
  { provider: 'xai', model: 'grok-4.7', field: 'cached-input', from: 0.5, to: 1, changedOn: '2026-09-23', source: 'https://docs.x.ai/developers/models/grok-4.7', table: 'exactModelContracts.ts longContext', note: 'Long-context (>200K) cached input.' },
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
  /* v6.8.8 Gate 0 (issue 52) — Claude Sonnet 5.5's cache read was priced at the 0.1× default; Anthropic's table says 0.05×. */
  { provider: 'anthropic', model: 'claude-sonnet-5-5', field: 'cached-input', from: 0.2, to: 0.1, changedOn: '2026-11-19', source: 'https://platform.claude.com/docs/en/about-claude/pricing', table: 'exactModelContracts.ts claude-sonnet-5-5 pricing.cachedInput; anthropic.ts claudeCacheReadMultiplier', note: 'Cache hits and refreshes $0.10 / MTok on $2 input = 0.05×; LocAI had $0.20 (over-stated).' },
  /* Gemini 4 Neon — wire-in-gemini-4-neon.md, verified 2026-12-02.
     Owner clarification: $3/$15 applies from release through current; no price change or release date supplied.
     `from` equals `to` so the verification date does not falsely make earlier usage Unknown. */
  { provider: 'gemini', model: 'gemini-4-neon', field: 'input', from: 3, to: 3, changedOn: '2026-12-02', source: 'https://vercel.com/ai-gateway/models/google/gemini-4-neon', table: 'geminiPricing.ts GEMINI_NEON_TEXT_PRICING', note: 'USD per 1M tokens. Verified Dec 2, 2026; owner confirms this rate from release through current. Release date not supplied.' },
  { provider: 'gemini', model: 'gemini-4-neon', field: 'output', from: 15, to: 15, changedOn: '2026-12-02', source: 'https://vercel.com/ai-gateway/models/google/gemini-4-neon', table: 'geminiPricing.ts GEMINI_NEON_TEXT_PRICING', note: 'USD per 1M tokens. Verified Dec 2, 2026; owner confirms this rate from release through current. Cached-input rate not supplied.' },
];

/** The rate a table held for a model at a moment in time — for re-pricing history honestly. */
export function rateAsOf(provider: string, model: string, field: PriceChange['field'], currentRate: number | null, at: string): number | null {
  const later = PRICE_CHANGES.filter(c => c.provider === provider && c.model === model && c.field === field && c.changedOn > at)
    .sort((a, b) => a.changedOn.localeCompare(b.changedOn));
  return later.length ? later[0].from : currentRate;
}
