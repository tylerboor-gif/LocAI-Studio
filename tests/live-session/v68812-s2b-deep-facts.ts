// v6.8.8.12 session 2B (0.3): a new model's pages are read by her active deep brain (analyst/deepAsk.ts), one question per search
// group, under his settings; Apple's on-device model answers only what no deep brain could; the checks in code are the same for
// both; the API documentation is searched and read first; a structured fact takes the shape of its answer. Request bodies are
// taken at each brain's own seam (house rule 22): the paid engines' fetch, /launcher/tai/pcc/chat with purpose `facts`,
// /launcher/tai/local/generate on the seated profile. No network, no Mac, no model, no dates that depend on today. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createDeepAsk, deepReaderNow, APPLE_READER } from '../../src/utils/tai/analyst/deepAsk';
import { preparePacketFor, liveWeb, packetFromAsk } from '../../src/utils/tai/analyst/live';
import { PACKET_LOOKUPS, factKey, PACKET_GROUP_INSTRUCTIONS, type PacketWeb, type RankedPassage, type WebPage } from '../../src/utils/tai/analyst/packet';
import { resetPacketRunsForTests, packetRunFor } from '../../src/utils/tai/analyst/runs';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import type { LocalAsk, TypedQuestion } from '../../src/utils/tai/analyst/verify';
import { docHosts, providerSites, fitsPacketField, packetFor, recordRawCatalog, unconfirmedPrices, __resetDiscoveriesForTests, type PacketField } from '../../src/utils/modelDiscovery';
import { __resetIntakeForTests } from '../../src/utils/modelIntake';
import { setCloudPrefsIsolation } from '../../src/utils/tai/cloudPrefs';
import { setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests, saveGeminiKeyTier, paidModelOf, paidModels, PAID_DEFAULT_MODEL } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { saveDeepFallback } from '../../src/utils/tai/brains/deepChoice';
import { resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { beginLocalTurn, localTurnRunning, resetLocalTurnsForTests } from '../../src/utils/tai/brains/localTurns';
import { seatedLocalModel } from '../../src/utils/tai/localModels';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { resetDispatcherForTests, setDispatchInputsForTests } from '../../src/utils/tai/capabilities/dispatch';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createLocalTextAdapter } from '../../src/utils/tai/localTextAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'models.new_models_space' as const, evidence: 'production-behavior' as const };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (lines: unknown[]) => new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n', { headers: { 'content-type': 'application/x-ndjson' } });
const until = async (ok: () => boolean, label: string) => { for (let i = 0; i < 500 && !ok(); i++) await new Promise(r => setImmediate(r)); assert.ok(ok(), label); };

/* ── the launcher and the providers, scripted: every request is kept ─────────────────────────────────────────────────── */
interface Call { url: string; body: any }
const calls: Call[] = [];
/** How each brain answers, from the request's system text and prompt. */
type Reply = (system: string, prompt: string) => string;
let replies: Reply = () => '{}';
let pccLimited = false, pccDown = false, localStatus: () => Record<string, unknown> = () => ({ state: 'ready', configured: { profile: seatedLocalModel().key, pythonExists: true, modelExists: true } });
let localGenerate: ((c: Call, signal: AbortSignal) => Promise<Response>) | null = null;
const localText = (text: string) => ndjson([{ type: 'text', text }]);
const sseEvent = (type: string, data: Record<string, unknown> = {}) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
const claudeStream = (text: string) => new Response(sseEvent('message_start', { message: { usage: { input_tokens: 10, output_tokens: 0 } } })
  + sseEvent('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) + sseEvent('content_block_delta', { index: 0, delta: { type: 'text_delta', text } }) + sseEvent('content_block_stop', { index: 0 })
  + sseEvent('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 8 } }) + sseEvent('message_stop'), { headers: { 'content-type': 'text/event-stream' } });
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : undefined, c = { url, body };
  calls.push(c);
  if (url === '/launcher/tai/pcc/account') return pccDown ? json({}, 500) : json({ routes: { pcc: { limited: pccLimited ? { line: 'at its limit' } : null } }, down: false });
  if (url === '/launcher/tai/pcc/chat') return ndjson([{ type: 'text', text: replies(body.messages[0].content, body.messages[1].content) }, { type: 'done' }]);
  if (url === '/launcher/tai/local/status') return json(localStatus());
  if (url === '/launcher/tai/local/launch') return json({ ok: true });
  if (url === '/launcher/tai/local/generate') return localGenerate ? localGenerate(c, init!.signal!) : localText(replies(body.messages[0].content, body.messages[1].content));
  if (url.startsWith('/launcher/')) return json({}, 404);
  if (body?.messages && /claude/.test(String(body.model))) return claudeStream(replies(String(body.system?.[0]?.text ?? body.system), JSON.stringify(body.messages)));
  if (body?.model && /gemini/.test(String(body.model))) return json({ id: 'v1_fixture', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: replies(JSON.stringify(body.system_instruction ?? ''), JSON.stringify(body.input ?? '')) }] }], usage: {} });
  return json({}, 404);
}) as typeof fetch;
const paidCalls = () => calls.filter(c => !c.url.startsWith('/launcher/'));
const pccCalls = () => calls.filter(c => c.url === '/launcher/tai/pcc/chat');
const localCalls = () => calls.filter(c => c.url === '/launcher/tai/local/generate');
const launches = () => calls.filter(c => c.url === '/launcher/tai/local/launch');

const reset = () => {
  calls.length = 0; replies = () => '{}'; pccLimited = false; pccDown = false; localGenerate = null;
  localStatus = () => ({ state: 'ready', configured: { profile: seatedLocalModel().key, pythonExists: true, modelExists: true } });
  localStorage.clear(); setCloudPrefsIsolation(null); resetPaidBrainForTests(); setPaidBrainAllowed(false); resetPccAccountForTests(); resetLocalTurnsForTests(); saveDeepFallback('cloud-pro-ask'); saveDeepBrain('pcc');
};
const choosePaid = (model = PAID_DEFAULT_MODEL, key = 'made-up-key') => {
  setPaidBrainAllowed(true); setPaidKeysForTests(() => key); saveGeminiKeyTier(true);
  const m = paidModelOf(model)!; setPaidChoice({ model: m.id, level: m.defaultLevel, maxOutput: 2048 });
};
const Q: TypedQuestion = { instructions: 'Read the passages.', schema: { name: 'T', fields: [{ name: 'a', kind: 'string', description: 'the fact.' }, { name: 'a_source', kind: 'enum', choices: ['W1', 'not_found'], description: 'where.' }] }, prompt: '[W1] A page\n<<<\nIt holds 400,000 tokens.\n>>>' };
const ANSWER = '{"a":"400,000","a_source":"W1"}';

/* LocAI Browser with web pages on: one search result and its page. */
const webOn = () => {
  resetDispatcherForTests();
  setDispatchInputsForTests(() => ({ asOf: Date.now(), native: { apps: {} }, consent: { capabilities: [{ id: 'browser-read', kind: 'standing', armed: true }] }, shortcuts: { version: 1, shortcuts: [], listedAt: null, folderMissing: null }, cloud: { appleCloud: false, autoEscalate: false, macgptShare: false }, reserved: {}, navigator: true }) as never);
  setNativeTransportForTests((async (url: string) => {
    const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (url.endsWith('/tai/native/consent')) return ok({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
    if (url.endsWith('/tai/native/web/search')) return ok({ ok: true, engine: 'fixture', attempts: [], results: [{ title: DOC.title, url: DOC.url, snippet: '' }] });
    if (url.endsWith('/tai/native/web/fetch')) return ok({ docs: [{ docId: 'd1', url: DOC.url, title: DOC.title, origin: '', text: DOC.text, chars: DOC.text.length, fullChars: DOC.text.length, truncated: false, method: 'article', textSha256: 'x', fetchedAt: AT, loadMs: 1, fetchMs: 1 }], ms: 1 });
    return ({ ok: false, status: 404, json: async () => ({}) }) as Response;
  }) as typeof fetch);
};
/* ── the pages ───────────────────────────────────────────────────────────────────────────────────────────────────────── */
const MODEL = 'claude-opus-9-9';
const AT = Date.UTC(2026, 11, 3, 15);
const page = (url: string, title: string, text: string): WebPage => ({ url, title, text, fetchedAt: AT });
const DOC = page('https://platform.claude.com/docs/en/about-claude/models/overview', 'Claude Opus 9.9 (claude-opus-9-9) model overview',
  'claude-opus-9-9: context window 400,000 tokens. Max output 128,000 tokens. Input: text, image. Output: text. Effort levels: low, medium, high. Function calling supported. API pricing per million tokens: claude-opus-9-9 input $3.00, output $15.00.');
const NEWS = page('https://www.anthropic.com/news/claude-opus-9-9', 'Announcing Claude Opus 9.9', 'Claude Opus 9.9 has a 1M context window and is producing 3D models, simulations and more.');
const THIRD = page('https://example.test/opus', 'A blog', 'claude-opus-9-9 costs $1.00 per million input tokens.');
const webOf = (pages: WebPage[]): PacketWeb => ({ pagesOn: async () => true, read: async () => pages, rank: async (_q, ps) => ps.map((p, i): RankedPassage => ({ label: `W${i + 1}`, text: p.text, page: p })) });

setAnalystBackingForTests({ load: async () => null, save: async () => {} });
await loadAnalyst();
setActivityTransportForTests((async () => ({ ok: true, status: 200, json: async () => ({ entry: { id: 'act-1' } }) }) as Response) as typeof fetch);
const fresh = () => { __resetDiscoveriesForTests(); __resetIntakeForTests(); resetPacketRunsForTests(); recordRawCatalog('anthropic', [{ id: MODEL, displayName: 'Claude Opus 9.9' }]); return { provider: 'anthropic' as const, model: MODEL, firstSeenAt: AT, facts: { displayName: 'Claude Opus 9.9' } } as never; };
const factsOf = () => packetFor('anthropic', MODEL)!.facts;
/** An on-device stand-in that knows nothing: what a deep brain did not give stays unknown. */
const appleNothing = () => { const asked: TypedQuestion[] = []; const ask: LocalAsk = async q => { asked.push(q); return { value: '', source: 'not_found' }; }; return { asked, ask }; };

/** The reply a brain gives to one group's question: the given values, each from passage [W1] of the API documentation. */
const answerWith = (values: Partial<Record<PacketField, [string, string]>>): Reply => system => {
  const given = new Map(Object.entries(values).map(([field, v]) => [factKey(field as PacketField), v]));
  const out: Record<string, string> = {};
  for (const [, key] of system.matchAll(/"(\w+)": /g)) if (!key.endsWith('_source')) { const v = given.get(key); out[key] = v?.[0] ?? 'not_found'; out[`${key}_source`] = v?.[1] ?? 'not_found'; }
  return JSON.stringify(out);
};
const GOOD: Partial<Record<PacketField, [string, string]>> = { 'limits.context': ['400,000 tokens', 'W1'], 'limits.maxOutput': ['128,000 tokens', 'W1'], 'modalities.output': ['text', 'W1'], 'modalities.input': ['text, image', 'W1'], 'reasoning.effortLevels': ['low, medium, high', 'W1'] };
const GROUPS = PACKET_LOOKUPS.length;

try {
  proves({ ...C, id: 'v68812.s2b.facts.a_structured_fact_takes_the_shape_of_its_answer', sourceRef: 'modelDiscovery.fitsPacketField / statesField' }, () => {
    const no: Array<[PacketField, string]> = [
      ['modalities.output', 'producing 3D models, simulations and more'], ['limits.maxOutput', '1M context window'],
      ['modalities.input', 'It reads anything you give it.'], ['limits.context', 'A very large context window for long documents.'],
      ['limits.context', '128K output tokens'], ['reasoning.effortLevels', 'Claude thinks harder when the problem needs it'],
      ['reasoning.defaultEffort', 'We tuned the default for the best balance. It is fast.'], ['lifecycle.deprecation', 'Our most capable model yet, built for the future of work'],
    ];
    for (const [f, v] of no) assert.equal(fitsPacketField(f, v), false, `${f}: "${v}" is refused`);
    const yes: Array<[PacketField, string]> = [
      ['modalities.input', 'Text, image, PDF'], ['modalities.input', 'text and images'], ['modalities.output', 'text'],
      ['limits.context', '1,050,000 tokens'], ['limits.context', '1M context window'], ['limits.maxOutput', '128K output tokens'],
      ['reasoning.effortLevels', 'low, medium, high (default), xhigh, max'], ['reasoning.defaultEffort', 'high'],
      ['lifecycle.deprecation', 'Not before October 2027'], ['lifecycle.deprecation', 'none announced'],
    ];
    for (const [f, v] of yes) assert.equal(fitsPacketField(f, v), true, `${f}: "${v}" is kept`);
  });

  proves({ ...C, id: 'v68812.s2b.facts.api_documentation_hosts_are_the_providers_own', sourceRef: 'modelDiscovery.docHosts / providerSites' }, () => {
    assert.deepEqual(docHosts('anthropic'), ['platform.claude.com']);
    assert.deepEqual(docHosts('openai'), ['developers.openai.com']);
    assert.deepEqual(docHosts('gemini'), ['ai.google.dev']);
    assert.deepEqual(docHosts('xai'), ['docs.x.ai', 'docs.grok.com']);
    assert.ok(providerSites('anthropic').includes('claude.com') && providerSites('anthropic').includes('anthropic.com'), 'the announcement stays a provider page');
  });

  await provesAsync({ ...C, id: 'v68812.s2b.facts.documentation_is_searched_first_and_read_first', sourceRef: 'analyst/live.liveWeb.read (docSites, rank)' }, async () => {
    reset(); resetDispatcherForTests();
    setDispatchInputsForTests(() => ({ asOf: Date.now(), native: { apps: {} }, consent: { capabilities: [{ id: 'browser-read', kind: 'standing', armed: true }] }, shortcuts: { version: 1, shortcuts: [], listedAt: null, folderMissing: null }, cloud: { appleCloud: false, autoEscalate: false, macgptShare: false }, reserved: {}, navigator: true }) as never);
    const searches: string[] = [], fetched: string[][] = [];
    setNativeTransportForTests((async (url: string, init?: { body?: string }) => {
      const body = init?.body ? JSON.parse(init.body) : {};
      const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
      if (url.endsWith('/tai/native/consent')) return ok({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
      if (url.endsWith('/tai/native/web/search')) { searches.push(body.query); return ok({ ok: true, engine: 'fixture', attempts: [], results: [THIRD, NEWS, DOC].map(p => ({ title: p.title, url: p.url, snippet: '' })) }); }
      if (url.endsWith('/tai/native/web/fetch')) { fetched.push(body.urls); return ok({ ok: true, docs: [] }); }
      return ({ ok: false, status: 404, json: async () => ({}) }) as Response;
    }) as typeof fetch);
    await liveWeb('owner-intent', ['anthropic.com', 'claude.com'], ['platform.claude.com']).read('Claude Opus 9.9 context window').catch(() => []);   // no page is returned: only the order matters here
    assert.match(searches[0]!, /site:platform\.claude\.com$/, `the documentation is asked first: ${searches.join(' | ')}`);
    assert.deepEqual(fetched[0], [DOC.url, NEWS.url, THIRD.url], 'and its page is read first, then the provider\'s, then any other');
    setNativeTransportForTests(null);
  });

  /* ── who reads ── */
  proves({ ...C, id: 'v68812.s2b.facts.who_would_read_by_his_settings', sourceRef: 'analyst/deepAsk.deepReaderNow' }, () => {
    reset();
    assert.deepEqual(deepReaderNow(), { kind: 'pcc', label: 'Apple’s private cloud', paid: false });
    choosePaid(); assert.deepEqual(deepReaderNow(), { kind: 'paid', label: paidModelOf(PAID_DEFAULT_MODEL)!.label, paid: true });
    setPaidBrainAllowed(false); assert.equal(deepReaderNow()!.kind, 'pcc', 'Paid brain off: the card may stay chosen, it does not read');
    choosePaid(PAID_DEFAULT_MODEL, ''); assert.equal(deepReaderNow()!.kind, 'pcc', 'no key');
    choosePaid(); setCloudPrefsIsolation({ prefs: { zeroEgress: true } }); assert.equal(deepReaderNow(), null, 'Zero-egress: neither the card nor the cloud');
    saveDeepBrain('qwen'); assert.equal(deepReaderNow()!.kind, 'local', 'the model on this Mac may still read');
    setCloudPrefsIsolation({ raw: '{not json' }); assert.equal(deepReaderNow()!.kind, 'local', 'unreadable cloud settings keep it on this Mac');
    saveDeepBrain('pcc'); setCloudPrefsIsolation({ raw: '{not json' }); assert.equal(deepReaderNow(), null, 'on the private cloud\'s seat, unreadable settings leave no deep brain');
    setCloudPrefsIsolation(null);
  });

  await provesAsync({ ...C, id: 'v68812.s2b.facts.private_cloud_call_is_counted_as_facts', sourceRef: 'analyst/deepAsk → browser/queryWriter.pccAskText → /launcher/tai/pcc/chat' }, async () => {
    reset(); replies = () => ANSWER;
    const d = createDeepAsk({ mayPay: true });
    assert.deepEqual(await d.ask(Q), { a: '400,000', a_source: 'W1' });
    assert.equal(pccCalls().length, 1);
    const b = pccCalls()[0]!.body;
    assert.equal(b.purpose, 'facts', 'a check in the launcher\'s account, never a turn');
    assert.match(b.requestId, /^facts-/); assert.equal(b.maxTokens, 1200); assert.equal(b.temperature, 0);
    assert.deepEqual(b.messages.map((m: any) => m.role), ['system', 'user']); assert.match(b.messages[0].content, /^Read the passages\. Reply with one JSON object/); assert.equal(b.messages[1].content, Q.prompt);
    assert.equal(d.reader(), 'Apple’s private cloud'); assert.equal(paidCalls().length, 0); assert.equal(localCalls().length, 0);
  });

  await provesAsync({ ...C, id: 'v68812.s2b.facts.local_model_call_is_on_the_seated_profile', sourceRef: 'analyst/deepAsk → scribe/minutesBrains.createQwenCompletion(profile)' }, async () => {
    reset(); saveDeepBrain('qwen'); replies = () => ANSWER;
    const key = seatedLocalModel().key;
    let asked = 0;
    localStatus = () => ({ state: 'ready', configured: { profile: ++asked > 2 ? key : 'another-local-model', pythonExists: true, modelExists: true, profiles: [{ key, pythonExists: true, modelExists: true }] } });
    const d = createDeepAsk({ mayPay: true });
    assert.deepEqual(await d.ask(Q), { a: '400,000', a_source: 'W1' });
    assert.deepEqual(launches().map(c => c.body), [{ profile: key }], 'the launcher held another model: the seated one is loaded');
    const b = localCalls()[0]!.body;
    assert.equal(b.maxTokens, 1200); assert.equal(b.messages[1].content, Q.prompt); assert.match(b.messages[0].content, /JSON object/);
    assert.equal(d.reader(), seatedLocalModel().label); assert.equal(pccCalls().length, 0); assert.equal(paidCalls().length, 0);
  });

  await provesAsync({ ...C, id: 'v68812.s2b.facts.paid_card_call_is_on_his_key_at_its_lowest_level', evidence: ['wire-request', 'production-behavior'], sourceRef: 'analyst/deepAsk → brains/paidBrain.paidAsk → geminiTurn / sendClaudeMessage' }, async () => {
    reset(); choosePaid(); replies = () => ANSWER;
    assert.deepEqual(await createDeepAsk({ mayPay: true }).ask(Q), { a: '400,000', a_source: 'W1' });
    assert.equal(paidCalls().length, 1); const g = paidCalls()[0]!.body;
    assert.equal(g.model, PAID_DEFAULT_MODEL); assert.equal(g.generation_config.max_output_tokens, 4000); assert.equal(g.generation_config.thinking_level, 'low');
    assert.match(JSON.stringify(g.system_instruction), /Read the passages/); assert.match(JSON.stringify(g.input), /400,000 tokens/);
    assert.equal(pccCalls().length, 0);
    reset(); const claude = paidModels().find(m => m.provider === 'anthropic')!; choosePaid(claude.id); replies = () => ANSWER;
    assert.deepEqual(await createDeepAsk({ mayPay: true }).ask(Q), { a: '400,000', a_source: 'W1' });
    const c = paidCalls()[0]!.body; assert.equal(c.model, claude.id); assert.equal(c.max_tokens, 4000);
  });

  await provesAsync({ ...C, id: 'v68812.s2b.facts.nothing_leaves_this_mac_when_his_settings_say_so', sourceRef: 'analyst/deepAsk.readyReader (Zero-egress, Paid brain off, no key)' }, async () => {
    for (const [name, set] of [
      ['Zero-egress with a paid card chosen', () => { choosePaid(); setCloudPrefsIsolation({ prefs: { zeroEgress: true } }); }],
      ['unreadable cloud settings', () => { choosePaid(); setCloudPrefsIsolation({ raw: '{not json' }); }],
    ] as const) {
      reset(); set();
      const d = createDeepAsk({ mayPay: true });
      await assert.rejects(d.ask(Q), /no deep brain is ready/, name);
      assert.equal(paidCalls().length + pccCalls().length, 0, `${name}: nothing sent`); assert.equal(d.reader(), APPLE_READER);
    }
    reset(); choosePaid(); setPaidBrainAllowed(false); replies = () => ANSWER;
    await createDeepAsk({ mayPay: true }).ask(Q); assert.equal(paidCalls().length, 0, 'Paid brain off: no paid call'); assert.equal(pccCalls().length, 1);
    reset(); choosePaid(PAID_DEFAULT_MODEL, ''); replies = () => ANSWER;
    await createDeepAsk({ mayPay: true }).ask(Q); assert.equal(paidCalls().length, 0, 'no key: no paid call'); assert.equal(pccCalls().length, 1);
    reset(); choosePaid(); setCloudPrefsIsolation({ prefs: { zeroEgress: true } }); saveDeepBrain('qwen'); replies = () => ANSWER;
    await createDeepAsk({ mayPay: true }).ask(Q); assert.equal(paidCalls().length + pccCalls().length, 0); assert.equal(localCalls().length, 1, 'the model on this Mac reads');
    setCloudPrefsIsolation(null);
  });

  await provesAsync({ ...C, id: 'v68812.s2b.facts.apple_answers_when_no_deep_brain_is_ready', sourceRef: 'analyst/deepAsk.readyReader' }, async () => {
    for (const [name, set] of [['private cloud at its limit', () => { pccLimited = true; }], ['the account unreadable', () => { pccDown = true; }]] as const) {
      reset(); set();
      const d = createDeepAsk({ mayPay: true }); await assert.rejects(d.ask(Q), /no deep brain is ready/, name);
      assert.equal(pccCalls().length, 0); assert.equal(localCalls().length, 0, `${name}: the model on this Mac is used only where he chose that`); assert.equal(d.reader(), APPLE_READER);
    }
    reset(); pccLimited = true; saveDeepFallback('cloud-pro-qwen'); replies = () => ANSWER;
    await createDeepAsk({ mayPay: true }).ask(Q); assert.equal(localCalls().length, 1, 'he chose "then the model on this Mac"');
    reset(); saveDeepBrain('qwen'); localStatus = () => ({ state: 'failed', configured: { profile: seatedLocalModel().key, pythonExists: false, modelExists: false } });
    await assert.rejects(createDeepAsk({ mayPay: true }).ask(Q), /no deep brain is ready/); assert.equal(localCalls().length, 0);
  });

  await provesAsync({ ...C, id: 'v68812.s2b.facts.two_failures_in_a_row_end_the_deep_brain_for_the_run', sourceRef: 'analyst/deepAsk.createDeepAsk (failed >= 2)' }, async () => {
    reset(); choosePaid(); replies = () => 'I could not find that.';
    const d = createDeepAsk({ mayPay: true });
    await assert.rejects(d.ask(Q), /not in the asked shape/); await assert.rejects(d.ask(Q), /not in the asked shape/);
    await assert.rejects(d.ask(Q), /did not answer/);
    assert.equal(paidCalls().length, 2, 'a paid call that fails is not paid for again and again'); assert.equal(d.reader(), APPLE_READER);
    reset(); choosePaid(); let n = 0; replies = () => (n++ % 2 ? ANSWER : 'no');
    const e = createDeepAsk({ mayPay: true });
    for (let i = 0; i < 3; i++) { await assert.rejects(e.ask(Q)); await e.ask(Q); }
    assert.equal(paidCalls().length, 6, 'a good answer between two bad ones starts the count again');
  });

  /* ── the whole run ── */
  await provesAsync({ ...C, id: 'v68812.s2b.facts.one_question_per_search_group_documentation_first', sourceRef: 'analyst/live.preparePacketFor (default deep) → packet.preparePacket (deep, docHosts)' }, async () => {
    reset(); replies = answerWith(GOOD);
    const d = fresh();
    const run = await preparePacketFor(d, { web: webOf([NEWS, DOC]) });   // the announcement ranks first; no ask, no deep: the default
    assert.equal(run.state, 'done', run.text);
    assert.equal(pccCalls().length, GROUPS, `one question for each of the ${GROUPS} searches, not one per fact`);
    for (const c of pccCalls()) {
      assert.equal(c.body.purpose, 'facts'); assert.ok(c.body.messages[0].content.startsWith(PACKET_GROUP_INSTRUCTIONS));
      const prompt: string = c.body.messages[1].content;
      assert.ok(prompt.indexOf('platform.claude.com') > -1 && prompt.indexOf('platform.claude.com') < prompt.indexOf('anthropic.com/news'), 'the documentation\'s passage is [W1]');
    }
    const limits = pccCalls()[0]!.body.messages[0].content;
    for (const f of PACKET_LOOKUPS[0]!.fields) assert.ok(limits.includes(`"${factKey(f)}"`) && limits.includes(`"${factKey(f)}_source"`), `${f} is asked in the group's one question`);
    assert.equal(run.result!.asked, GROUPS);
    const f = factsOf();
    assert.deepEqual([f['limits.context'].value, f['limits.maxOutput'].value, f['modalities.output'].value], [400_000, 128_000, 'text']);
    assert.equal(f['limits.context'].sourceUrl, DOC.url);
  });

  await provesAsync({ ...C, id: 'v68812.s2b.facts.apple_answers_each_fact_when_the_group_fails', sourceRef: 'packet.preparePacket: askSafely(deep) null → ask per field' }, async () => {
    reset(); replies = () => 'Here is what I think.';
    const apple = appleNothing(), deep = createDeepAsk({ mayPay: true });
    const run = await preparePacketFor(fresh(), { web: webOf([DOC]), deep, ask: apple.ask });
    assert.equal(run.state, 'done', run.text);
    assert.equal(pccCalls().length, 2, 'two answers not in the asked shape, then no more calls');
    const fields = PACKET_LOOKUPS.flatMap(g => g.fields).filter(x => factsOf()[x].by === 'tia');
    assert.equal(apple.asked.length, fields.length, 'Apple\'s on-device model is asked each fact on its own');
    assert.equal(run.reader, undefined);
  });

  await provesAsync({ ...C, id: 'v68812.s2b.facts.a_group_answer_is_still_checked_in_code', sourceRef: 'packet.preparePacket: readJson choices, verifyAnswer, priceOf, providerPage, not-provider-page' }, async () => {
    reset();
    replies = answerWith({ 'limits.context': ['999,000 tokens', 'W1'], 'limits.maxOutput': ['128,000 tokens', 'W9'], 'modalities.output': ['producing 3D models, simulations and more', 'W1'],
      'pricing.input': ['$3.00', 'W1'], 'pricing.output': ['$77.00', 'W1'] });
    let apple = appleNothing();
    let run = await preparePacketFor(fresh(), { web: webOf([DOC, THIRD]), ask: apple.ask, deep: createDeepAsk({ mayPay: true }) });
    let f = factsOf();
    assert.equal(apple.asked.length, 0, 'the group answered');
    assert.equal(f['limits.context'].status, 'unknown', 'an invented number is not kept');
    assert.equal(f['limits.maxOutput'].status, 'unknown', 'a passage that was not offered is not a citation');
    assert.equal(f['modalities.output'].status, 'unknown', 'a sentence is not a list of kinds');
    assert.equal(f['pricing.output'].status, 'unknown'); assert.equal(f['pricing.output'].candidate, undefined, 'a price the page does not show');
    assert.equal(f['pricing.input'].candidate?.sourceUrl, DOC.url, 'a price on the provider\'s page is offered for him to confirm');
    assert.equal(f['pricing.input'].status, 'unknown'); assert.deepEqual(unconfirmedPrices(packetFor('anthropic', MODEL)!), ['pricing.input']);
    assert.ok((run.result!.dropped['number-not-in-passage'] ?? 0) >= 2, JSON.stringify(run.result!.dropped));
    /* A price read on another site: the group's question holds only the provider's passages where it has any; with none of its own
       the third-party page is offered and its price is refused. */
    reset(); replies = answerWith({ 'pricing.input': ['$1.00', 'W1'] });
    apple = appleNothing();
    run = await preparePacketFor(fresh(), { web: webOf([THIRD]), ask: apple.ask, deep: createDeepAsk({ mayPay: true }) });
    f = factsOf();
    assert.equal(f['pricing.input'].candidate, undefined); assert.equal(f['pricing.input'].status, 'unknown');
    assert.ok((run.result!.dropped['not-provider-page'] ?? 0) >= 1, JSON.stringify(run.result!.dropped));
  });

  /* ── his own turn comes first ── */
  await provesAsync({ ...C, id: 'v68812.s2b.facts.the_local_model_gives_way_to_his_turn', sourceRef: 'analyst/deepAsk local → brains/localTurns.besideHisTurns' }, async () => {
    reset(); saveDeepBrain('qwen');
    let stopped = 0;
    localGenerate = async (_c, signal) => (localCalls().length === 1
      ? new Response(new ReadableStream({ start(ctl) { signal.addEventListener('abort', () => { stopped++; ctl.error(new DOMException('a', 'AbortError')); }); } }))
      : localText(ANSWER));
    const d = createDeepAsk({ mayPay: true });
    let answer: unknown = null; const work = d.ask(Q).then(v => { answer = v; });
    await until(() => localCalls().length === 1, 'she is reading on the local model');
    const release = beginLocalTurn();
    await until(() => stopped === 1, 'his turn ends her request at once');
    for (let i = 0; i < 50; i++) await new Promise(r => setImmediate(r));
    assert.equal(localCalls().length, 1, 'and she waits while his turn runs'); assert.equal(answer, null);
    release(); release();
    assert.equal(localTurnRunning(), false, 'ending the mark twice counts once');
    await work;
    assert.equal(localCalls().length, 2); assert.deepEqual(answer, { a: '400,000', a_source: 'W1' });
    assert.deepEqual(localCalls()[1]!.body.messages, localCalls()[0]!.body.messages, 'the same question, from the start');
  });

  await provesAsync({ ...C, id: 'v68812.s2b.facts.his_turn_on_the_local_model_marks_itself', sourceRef: 'qwenResponder.respond → brains/localTurns.beginLocalTurn' }, async () => {
    reset();
    const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'a'.repeat(64), contextTokens: 16384, fixture: false };
    let finish: (() => void) | null = null;
    const launcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
      if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
      if (!path.endsWith('/generate')) return json({ ok: true });
      return new Response(new ReadableStream({ start(ctl) {
        const emit = (p: Record<string, unknown>) => ctl.enqueue(new TextEncoder().encode(JSON.stringify({ ...p, requestId: body.requestId }) + '\n'));
        emit({ type: 'started', identity }); emit({ type: 'context', promptTokens: 4, droppedMessages: 0 }); emit({ type: 'text', text: 'Hello.' });
        finish = () => { emit({ type: 'metrics', outputTokens: 2, promptTokens: 4 }); emit({ type: 'completed', metrics: { completionMs: 1, firstVisibleTextMs: 1 } }); ctl.close(); };
      } }));
    }) as typeof fetch;
    const c = new TaiSessionController({ adapters: { 'qwen-text': () => createLocalTextAdapter(createQwenResponder({ fetchImpl: launcher })) } });
    try {
      await c.start('qwen-text');
      assert.equal(localTurnRunning(), false);
      const turn = c.say('Say hello.');
      await until(() => !!finish, 'his turn is being answered');
      assert.equal(localTurnRunning(), true, 'marked while his turn has the model');
      finish!(); await turn;
      await until(() => !localTurnRunning(), 'and the mark ends with the reply');
    } finally { await c.stop(); }
  });

  /* A capability that says it is free must not spend on his key. */
  await provesAsync({ ...C, id: 'v68812.s2b.facts.the_free_capability_spends_nothing_on_his_key', sourceRef: 'capabilities/declared prepare.model-packet (cost free) → analyst/live.packetFromAsk → preparePacketFor' }, async () => {
    reset(); choosePaid(); replies = () => '{}';
    const cap = DECLARED_CAPABILITIES.find(x => x.id === 'prepare.model-packet')!;
    assert.equal(cap.cost.basis, 'free'); assert.match(cap.description, /Free\./);
    fresh(); webOn();
    const started = await packetFromAsk('Claude Opus 9.9');   // TIA's ask, as a model calls it
    assert.equal(started.evidence.started, true, started.value);
    const key = `anthropic:${MODEL}`;
    await until(() => packetRunFor(key)?.state !== 'running', 'the run ends');
    assert.equal(packetRunFor(key)!.state, 'done', packetRunFor(key)!.text);
    assert.ok(Object.keys(factsOf()).some(f => factsOf()[f as PacketField].by === 'tia'), 'the run read pages');
    const paid = paidCalls().filter(c => c.body?.model === PAID_DEFAULT_MODEL);
    assert.equal(paid.length, 0, `a tool offered to a model as free made ${paid.length} paid calls on his key`);
  });
} finally { setCloudPrefsIsolation(null); setAnalystBackingForTests(null); setActivityTransportForTests(null); setDispatchInputsForTests(null as never); }
finishEvidenceSuite('v6.8.8.12 s2B — her deep brain reads a new model\'s pages');
