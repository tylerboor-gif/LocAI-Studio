// v6.8.8.5 session 4, Gate N: the Hub's Gemini 4 Neon job (job_mx7mlc44_6mv6) merged into Gate M's one-record-per-model shape.
// Proves, $0 (no provider, no network, every date fixed): every Neon fact the Hub wrote by hand still resolves, now read from the one record
// (src/data/geminiArgonContract.ts GEMINI_NEON): no integration gap and no grandfather entry; $3 in / $15 out from Vercel, dated 2026-12-02,
// Unknown before that date and with no cache rate; the roster line, badge, thinking row, temperature sentence, output cap, request-shape entry
// and curated profile all equal what the record says.
import '../support/fixtures';
import { strict as assert } from 'node:assert';
import { seedIncumbentProfiles, hubIncumbentCatalogs } from '../../src/utils/incumbentProfiles';
import { OPENAI_CHAT_FALLBACK } from '../../src/utils/openai';
import { FALLBACK_CHAT } from '../../src/utils/gemini';
import { FALLBACK_CLAUDE_CHAT } from '../../src/utils/anthropic';
import { FALLBACK_KIMI_CHAT } from '../../src/utils/kimi';
import { integrationGaps, REQUEST_SHAPE_TESTS } from '../../src/utils/modelIntegration';
import { INTEGRATION_GRANDFATHER } from '../../src/data/integrationGrandfather';
import { GEMINI_NEON, geminiExact } from '../../src/data/geminiArgonContract';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { GEMINI_TEXT_PRICING } from '../../src/data/geminiPricing';
import { PRICE_CHANGES } from '../../src/data/priceChangeLog';
import { GEMINI_THINKING_MATRIX, temperatureFor } from '../../src/utils/modelCapabilities';
import { outputCapFor } from '../../src/utils/modelContract';
import { profileFor } from '../../src/utils/modelProfile';
import { proves, finishEvidenceSuite } from '../support/evidence';

seedIncumbentProfiles(hubIncumbentCatalogs({ gpt: OPENAI_CHAT_FALLBACK, kimi: FALLBACK_KIMI_CHAT, gemini: FALLBACK_CHAT, anthropic: FALLBACK_CLAUDE_CHAT }));
const M = 'gemini-4-neon';
const VERCEL = 'https://vercel.com/ai-gateway/models/google/gemini-4-neon';
const NOW = Date.parse('2026-12-03T12:00:00Z');
const claim = 'v6885.s4.gate_n';

proves({ claim, id: 'v6885.s4.gate_n.a_neon_has_no_integration_gap_and_is_not_grandfathered', evidence: 'production-behavior', sourceRef: 'modelIntegration.integrationGaps + integrationGrandfather' }, () => {
  assert.ok(geminiExact(M), 'Neon has its record');
  assert.deepEqual(integrationGaps('gemini', M, NOW), []);
  assert.equal(Object.keys(INTEGRATION_GRANDFATHER).some(k => k === `gemini:${M}` || k.endsWith(`:${M}`)), false, 'Neon needs no grandfather entry');
});

proves({ claim, id: 'v6885.s4.gate_n.b_price_is_3_in_15_out_from_vercel_on_2026_12_02_and_unknown_before', evidence: 'production-behavior', sourceRef: 'exactPricing.exactTextPrice + GEMINI_TEXT_PRICING + PRICE_CHANGES' }, () => {
  const p = exactTextPrice('gemini', M, { date: '2026-12-02' });
  assert.ok(p, 'priced on its verification date');
  assert.equal(p.input, 3); assert.equal(p.output, 15);
  assert.equal(p.cachedInput, 0.15, 'cached input $0.15 per 1M (Q18, owner ruling 2026-12-04)');
  assert.equal(exactTextPrice('gemini', M, { date: '2026-12-01' }), null, 'Unknown before the dated evidence');
  assert.equal(exactTextPrice('gemini', M, { date: '2026-12-10' })?.output, 15);
  const row = GEMINI_TEXT_PRICING.find(r => r.model === M);
  assert.ok(row, 'the Gemini price row exists');
  assert.equal(row.verifiedOn, '2026-12-02');
  assert.equal(row.source, VERCEL);
  assert.equal(row.cacheMode, 'implicit-only');
  assert.ok(row.periods.length > 0 && row.periods.every(x => x.rates.cache === 0.15), 'every period carries the cache rate 0.15');
  const rows = PRICE_CHANGES.filter(c => c.provider === 'gemini' && c.model === M);
  assert.deepEqual(rows.map(c => [c.field, c.to, c.changedOn]).sort(), [['cached-input', 0.15, '2026-12-02'], ['input', 3, '2026-12-02'], ['output', 15, '2026-12-02']]);
  assert.equal(rows.find(c => c.field === 'cached-input')?.source, 'https://aistudio.google.com/docs/pricing');
});

proves({ claim, id: 'v6885.s4.gate_n.c_derived_surfaces_read_the_neon_record', evidence: 'production-behavior', sourceRef: 'gemini.FALLBACK_CHAT, GEMINI_THINKING_MATRIX, temperatureFor, outputCapFor, REQUEST_SHAPE_TESTS, profileFor' }, () => {
  const r = FALLBACK_CHAT.find(m => m.id === M);
  assert.ok(r, 'on the Gemini roster');
  assert.equal(r.role, GEMINI_NEON.rosterLine);
  assert.equal(r.badge, 'PAID');
  assert.deepEqual(GEMINI_THINKING_MATRIX[M], { levels: ['low', 'medium', 'high', 'xhigh'], defaultLevel: 'high' });
  const t = temperatureFor('gemini', M);
  assert.equal(t.supported, false);
  assert.equal(t.basis, 'documented');
  assert.equal(t.reason, GEMINI_NEON.sampling);
  assert.equal(outputCapFor('gemini', M).max, 65536);
  assert.ok(REQUEST_SHAPE_TESTS.some(e => e.models.includes(M) && e.file === 'tests/provider-wire/v6886-gemini-neon.ts'), 'its request-shape test is the Hub\'s v6886 file');
  const prof = profileFor('gemini', M);
  assert.ok(prof, 'a profile exists');
  assert.equal(prof.tools.streaming, 'unknown');
  assert.equal(prof.tools.contextCache, false, 'implicit caching only: no explicit context cache');
  assert.equal(prof.tools.functionCalling, true);
  assert.equal(prof.tools.hostedWebSearch, true);
  assert.equal(prof.providerPositioning, GEMINI_NEON.profile?.positioning);
});

finishEvidenceSuite();
