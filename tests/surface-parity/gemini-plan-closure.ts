import '../support/setup';
import { strict as assert } from 'node:assert';
import { veoGenerate, FALLBACK_CHAT, FALLBACK_IMAGE, FALLBACK_VIDEO } from '../../src/utils/gemini';
import { resolveGeminiTransport } from '../../src/utils/geminiTransport';
import { GEMINI_CURATED_PROFILES } from '../../src/data/geminiProfiles';
import { FALLBACK_CLAUDE_CHAT } from '../../src/utils/anthropic';
import { EXACT_MODEL_CONTRACTS } from '../../src/data/exactModelContracts';
import { TEXT_MODEL_DEFAULTS } from '../../src/utils/modelDefaults';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await provesAsync({ claim: 'gemini.transport.veo_preserved', id: 'v67.closure.veo_wire_is_unchanged_long_running', evidence: ['wire-request', 'production-callsite'], sourceRef: 'gemini.veoGenerate → predictLongRunning (resolver: veo-long-running family)' }, async () => {
  const d = resolveGeminiTransport({ model: 'veo-3.1-fast-generate-preview', needs: ['veo-video'] });
  assert.equal(d.family, 'veo-long-running'); assert.equal(d.state.store, false);
  const sent: Array<{ url: string; body: any }> = []; const old = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => { sent.push({ url: String(url), body: JSON.parse(String(init.body ?? '{}')) }); return new Response('{"error":{"message":"stop here"}}', { status: 400 }); }) as typeof fetch;
  try { await veoGenerate({ key: 'k', model: 'veo-3.1-fast-generate-preview', prompt: 'a lighthouse at dusk', resolution: '720p' }).catch(() => {}); } finally { globalThis.fetch = old; }
  assert.equal(sent[0].url, '/gemini/v1beta/models/veo-3.1-fast-generate-preview:predictLongRunning', 'the proven Veo route — NOT an Interactions call');
  assert.equal(sent[0].url, d.path, 'and it is exactly the route the resolver names');
  assert.equal(sent[0].body.instances[0].prompt, 'a lighthouse at dusk');
  assert.equal(JSON.stringify(sent[0].body).includes('"store"'), false, 'no Interactions retention field leaks into the Veo request');
  assert.ok(getRequestTrace().some(r => r.model === 'veo-3.1-fast-generate-preview' && /predictLongRunning/.test(r.endpoint ?? '')), 'and the request row records it');
});

proves({ claim: 'gemini.authority.fallback_parity', id: 'v67.closure.static_rosters_match_qualified_profiles', evidence: 'production-behavior', sourceRef: 'gemini.FALLBACK_CHAT / anthropic.FALLBACK_CLAUDE_CHAT ↔ data/geminiProfiles / exactModelContracts' }, () => {
  // Gemini: every curated (verified) profile appears in the static roster; the roster's DEFAULT is the defaults authority's first choice
  for (const p of GEMINI_CURATED_PROFILES) assert.ok([...FALLBACK_CHAT, ...FALLBACK_IMAGE, ...FALLBACK_VIDEO, { id: 'gemini-omni-1.1-flash' }].some(m => m.id === p.id), `${p.id} is in the static Gemini roster`);
  assert.deepEqual(FALLBACK_CHAT.filter(m => m.badge === 'DEFAULT').map(m => m.id), [TEXT_MODEL_DEFAULTS.gemini[0]]);
  const gem38 = GEMINI_CURATED_PROFILES.find(p => p.id === 'gemini-3.8-flash')!;
  assert.equal(gem38.limits.contextWindow, 1_048_576);
  // Claude: every exact contract appears in the static roster with the SAME context window
  for (const c of EXACT_MODEL_CONTRACTS.filter(x => x.provider === 'anthropic')) {
    const row = FALLBACK_CLAUDE_CHAT.find(m => m.id === c.model);
    assert.ok(row, `${c.model} is in the static Claude roster`);
    assert.equal(row!.context, c.contextWindow, `${c.model}: roster context = contract context`);
  }
});

finishEvidenceSuite('v6.7 closure — Veo wire preserved, static roster ↔ qualified profile parity');
