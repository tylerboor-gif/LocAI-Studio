// v6.8.8.12 session 3 (A1): the frontier reader's facts, on the providers' real pages (tests/support/modelPages.ts).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { checkWhole, fitPages, readWhole, wholeQuestion } from '../../src/utils/tai/analyst/wholeRead';
import { factKey, preparePacket, type PacketDeps, type PacketModel, type WebPage } from '../../src/utils/tai/analyst/packet';
import { directModelDocUrls, providerSites, type PacketFact, type PacketField } from '../../src/utils/modelDiscovery';
import { OPUS_PAGE, CLAUDE_PRICES, GROK_PAGE, type PageText } from '../support/modelPages';

const at = Date.UTC(2026, 11, 23, 15), page = (p: PageText): WebPage => ({ ...p, fetchedAt: at });
const M: PacketModel = { key: 'anthropic:claude-opus-5-6', provider: 'anthropic', model: 'claude-opus-5-6', displayName: 'Claude Opus 5.6', providerSites: providerSites('anthropic'), directPages: directModelDocUrls('anthropic', 'claude-opus-5-6') };
const G: PacketModel = { key: 'xai:grok-4.7', provider: 'xai', model: 'grok-4.7', providerSites: providerSites('xai'), directPages: directModelDocUrls('xai', 'grok-4.7') };
const own = page(OPUS_PAGE), prices = page(CLAUDE_PRICES);
const T: Array<[PacketField, string, string, WebPage, string | null]> = [
  ['pricing.input', '$4 / MTok', 'Input $4 / MTok', own, null], ['pricing.output', '$20 / MTok', 'Output $20 / MTok', own, null],
  ['pricing.output', '$20 / MTok', 'Input $4 / MTok Output $20 / MTok 5m cache write $5 / MTok', own, null],
  ['pricing.input', '$5 / MTok', '5m cache write $5 / MTok', own, 'other-price'], ['pricing.cachedInput', '$0.20 / MTok', 'Cache read $0.20 / MTok', own, null],
  ['pricing.cachedInput', '$8 / MTok', '1h cache write $8 / MTok', own, 'other-price'],
  ['pricing.input', '$8', 'Model Claude Fable 5.2: column 2 1M; column 3 128K; column 4 $8 / $40', own, 'wrong-row'], ['pricing.input', '$8', 'column 4 $8 / $40', own, 'wrong-row'],
  ['pricing.input', '$4 / MTok', 'Claude Opus 5.6 For long-running agentic coding and knowledge work: input $4 / MTok; output $20 / MTok', prices, null],
  ['pricing.input', '$2 / MTok', 'Claude Opus 5.6 For long-running agentic coding and knowledge work: input $2 / MTok; output $10 / MTok', prices, 'other-price'],
  ['pricing.output', '$40 USD / MTok', 'Model Claude Opus 5.6: input $8 USD / MTok; output $40 USD / MTok.', prices, 'other-price'],
  ['pricing.input', '$2 / MTok', 'Name Claude Sonnet 5.5: input $2 / MTok; output $10 / MTok', prices, 'wrong-row'],
  ['limits.context', '1M tokens', 'Context window 1M tokens', own, null], ['limits.maxOutput', '128K tokens', 'Max output 128K tokens', own, null],
  ['modalities.input', 'Text and images → text', 'Input → output Text and images → text', own, null], ['modalities.output', 'Input → output Text and images → text', 'Input → output Text and images → text', own, null],
  ['thinking', 'Adaptive (always on)', 'Thinking Adaptive (always on)', own, null], ['reasoning.defaultEffort', 'medium', 'Default effort medium', own, null],
  ['lifecycle.deprecation', 'Not sooner than December 21, 2027', 'Retirement Not sooner than December 21, 2027', own, null],
  ['tools.hosted', 'Which built-in tools the provider runs for it', 'Tools', own, 'not-its-type'], ['limits.context', '2M tokens', 'Context window 2M tokens', own, 'quote-not-on-page'],
];
for (const [f, value, quote, pg, code] of T) { const r = checkWhole(f, { value, quote, page: pg }, M); assert.equal(r.ok ? null : r.code, code, `${f} "${value}" from "${quote}": ${r.ok ? r.value : r.why}`); if (r.ok) console.log(f, '=>', r.value, '|', r.stated); }
for (const [f, value, quote] of [['pricing.input', '$2.00 / 1M tokens', 'Input $2.00 / 1M tokens'], ['pricing.cachedInput', '$0.50 / 1M tokens', 'Column 1 is Cached input tokens; column 2 is $0.50 / 1M tokens.'], ['limits.context', '500,000 tokens', 'Context window 500,000 tokens'], ['modalities.input', 'Text, Image → Text', 'Text, Image → Text'], ['reasoning.effortLevels', 'low, medium, high, xhigh', 'Reasoning efforts; column 2 is low, medium, high, xhigh · default high']] as const) {
  const r = checkWhole(f, { value, quote, page: page(GROK_PAGE) }, G); assert.ok(r.ok, `${f}: ${r.ok ? '' : r.why}`); console.log(f, '=>', r.value);
}
const shown = fitPages([own, prices], M); console.log(shown.map(s => s.text.length));
const cut = fitPages([own, prices], M, 6000); console.log(cut.map(s => s.text.length), cut[1].text.includes('input $4 / MTok'), cut[1].text.slice(0, 200));
const q = wholeQuestion(M, ['pricing.input'], shown); console.log(q.instructions.length, q.prompt.length);

const facts: Partial<Record<PacketField, PacketFact>> = {};
const deps = (over: Partial<PacketDeps>): PacketDeps => ({ model: M, web: { pagesOn: async () => true, open: async urls => [own, prices].filter(p => urls.some(u => p.url === u)), read: async () => { throw new Error('searched'); }, rank: async () => [] }, ask: async () => ({}), now: () => at, facts: () => facts, writeFact: (f, x) => { facts[f] = x; }, writeFinding: async () => true, ...over });
const said: Partial<Record<PacketField, [string, string, string]>> = Object.fromEntries(T.filter(t => t[4] === null && t[3] === own).map(t => [t[0], [t[1], t[2], 'P1']]));
let asked = 0;
const r = await readWhole(deps({ whole: { label: 'Claude', ask: async (question, o) => { asked++; assert.equal(o.search, false); assert.ok(question.prompt.includes('Input $4 / MTok')); return Object.fromEntries(Object.entries(said).flatMap(([f, [v, quote, pg]]) => { const k = factKey(f as PacketField); return [[k, v], [`${k}_quote`, quote], [`${k}_page`, pg]]; })); } } }));
assert.equal(asked, 1); console.log(r.fields.map(f => `${f.field}:${f.state}:${f.value ?? ''}`).join('\n'));
assert.ok(facts['pricing.input']?.candidate?.passage?.includes('Output $20'));
