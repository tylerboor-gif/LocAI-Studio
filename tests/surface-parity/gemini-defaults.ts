import '../support/setup';
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { FALLBACK_CHAT } from '../../src/utils/gemini';
import { defaultTextModel } from '../../src/utils/modelDefaults';
import { isGeminiAlias } from '../../src/utils/modelCapabilities';
import { quickAskModels } from '../../src/components/QuickAsk';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'gemini.defaults.pinned_stable', id: 'v67.defaults.roster_default_is_pinned_38', evidence: 'production-behavior', sourceRef: 'utils/gemini.FALLBACK_CHAT + utils/modelDefaults.defaultTextModel' }, () => {
  assert.equal(defaultTextModel('gemini', FALLBACK_CHAT), 'gemini-3.8-flash');
  const defaults = FALLBACK_CHAT.filter(m => m.badge === 'DEFAULT');
  assert.deepEqual(defaults.map(m => m.id), ['gemini-3.8-flash'], 'exactly one DEFAULT, and it is pinned');
  assert.equal(FALLBACK_CHAT[0].id, 'gemini-3.8-flash', 'rails that fall back to models[0] land on the pinned default');
  const aliases = FALLBACK_CHAT.filter(m => isGeminiAlias(m.id));
  assert.equal(aliases.length, 2, 'aliases stay selectable');
  assert.ok(aliases.every(m => m.badge === 'ALIAS' && /dynamic alias/i.test(m.label)), 'and are labelled as dynamic aliases');
  assert.ok(FALLBACK_CHAT.indexOf(aliases[0]) > FALLBACK_CHAT.findIndex(m => m.id === 'gemini-3.1-pro-preview'), 'listed after the pinned models');
});

proves({ claim: 'gemini.defaults.pinned_stable', id: 'v67.defaults.quickask_never_prefers_alias', evidence: 'production-behavior', sourceRef: 'components/QuickAsk.quickAskModels' }, () => {
  const q = quickAskModels(FALLBACK_CHAT);
  assert.equal(q.flash, 'gemini-3.8-flash');
  assert.equal(q.lite, 'gemini-3.5-flash-lite', 'newest PINNED Lite, not flash-lite-latest');
  assert.ok(!isGeminiAlias(q.lite ?? '') && !isGeminiAlias(q.flash ?? ''));
  const aliasOnly = quickAskModels([{ id: 'gemini-flash-latest' } as never, { id: 'gemini-3.6-flash' } as never]);
  assert.equal(aliasOnly.flash, 'gemini-3.6-flash', 'with no 3.8 in the catalogue it still picks a pinned model over the alias');
});

await provesAsync({ claim: 'gemini.defaults.pinned_stable', id: 'v67.defaults.sender_default_model_is_pinned', evidence: 'production-behavior', sourceRef: 'senders.makeRunRoundtableSpeaker → geminiGenerate' }, async () => {
  const urls: string[] = []; const old = globalThis.fetch;
  globalThis.fetch = (async (u: string, init: RequestInit) => {
    urls.push(`${u} ${String(init.body).slice(0, 80)}`);
    // The sender streams, so the stand-in answers as Google does: events, with an ending (v6.8.8.13 s2: a stream without one is a dropped reply).
    return new Response(`data: ${JSON.stringify({ event_type: 'interaction.completed', interaction: { id: 'v1_d', status: 'completed', usage: {} } })}\n\n`, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  try {
    const sender = makeRunRoundtableSpeaker({ geminiKey: 'k', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
    await sender({ speaker: 'gemini', model: '', system: 's', messages: [{ role: 'user', content: 'hi' }], signal: new AbortController().signal, onChunk: () => {}, onCost: () => {} } as never);
    assert.match(urls[0], /\/gemini\/v1\/interactions/, 'the pinned default rides Interactions');
    assert.match(urls[0], /"model":"gemini-3\.8-flash"/, 'and is gemini-3.8-flash when no model was given');
  } finally { globalThis.fetch = old; }
});

/* Growth guard: a page-local alias default cannot come back. The ONLY places an alias id may appear are
   the authorities that classify it and the roster that lists it. */
provesStatic({ claim: 'gemini.defaults.pinned_stable', id: 'v67.defaults.no_page_local_alias_default', sourceRef: 'src/**/* literal scan' }, () => {
  const ALLOWED = new Set(['src/utils/gemini.ts', 'src/utils/modelCapabilities.ts', 'src/utils/geminiTransport.ts', 'src/utils/pricing.ts', 'src/utils/pricingRegistry.ts']);
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (!/\.(ts|tsx)$/.test(f) || ALLOWED.has(p.replace(/\\/g, '/'))) continue;
      const lines = readFileSync(p, 'utf8').split('\n');
      lines.forEach((l, i) => { if (/['"`]gemini-flash(-lite)?-latest['"`]/.test(l)) offenders.push(`${p}:${i + 1}`); });
    }
  };
  walk('src');
  assert.deepEqual(offenders, [], 'alias ids belong to the capability authority and the roster only');
});

finishEvidenceSuite('v6.7 Phase D — pinned Gemini defaults');
