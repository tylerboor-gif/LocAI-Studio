// v6.8.8.12 session 3 (A1): who reads a new model's pages is his own choice (utils/factReader.ts), apart from TIA's brain. Claude or
// Gemini sends exactly one paid request holding both pages whole, with the provider's web search only when the model's own page did
// not open; its cost goes to the Hub (one ledger row, onSpend), never to TIA's figures. A free run, and any run TIA starts, never
// pays. Request bodies are taken at the engines' fetch seam; the launcher and the providers are scripted. No network, no Mac, no
// model, no dates that depend on today. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { preparePacketFor, liveWeb, packetFromAsk } from '../../src/utils/tai/analyst/live';
import { factKey, type PacketWeb, type WebPage } from '../../src/utils/tai/analyst/packet';
import { resetPacketRunsForTests, packetRunFor } from '../../src/utils/tai/analyst/runs';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { directModelDocUrls, packetFor, recordRawCatalog, __resetDiscoveriesForTests, type PacketField } from '../../src/utils/modelDiscovery';
import { __resetIntakeForTests } from '../../src/utils/modelIntake';
import { chooseFactReader, chosenFactReader, factReaderNow } from '../../src/utils/factReader';
import { setCloudPrefsIsolation } from '../../src/utils/tai/cloudPrefs';
import { setPaidChoice, resetPaidBrainForTests, saveGeminiKeyTier, paidModelOf, PAID_DEFAULT_MODEL, paidReadiness } from '../../src/utils/tai/brains/paidBrain';
import { PAID_DEFAULT_OF } from '../../src/utils/tai/brains/paidChoice';
import { setPaidBrainAllowed, paidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { paidSpend } from '../../src/utils/tai/brains/paidSpend';
import { getLedger } from '../../src/utils/ledger';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { resetDispatcherForTests, setDispatchInputsForTests } from '../../src/utils/tai/capabilities/dispatch';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { UNWIRED_OPUS as MODEL, UNWIRED_OPUS_NAME as NAME, UNWIRED_OPUS_PAGE as OPUS_PAGE, UNWIRED_CLAUDE_PRICES as CLAUDE_PRICES } from '../support/modelPages';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const W = { ...C, evidence: ['wire-request', 'production-behavior'] as Array<'wire-request' | 'production-behavior'> };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (lines: unknown[]) => new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n', { headers: { 'content-type': 'application/x-ndjson' } });
const until = async (ok: () => boolean, label: string) => { for (let i = 0; i < 500 && !ok(); i++) await new Promise(r => setImmediate(r)); assert.ok(ok(), label); };

/* ── the launcher and the providers, scripted: every request is kept ─────────────────────────────────────────────────── */
const calls: Array<{ url: string; body: any }> = [];
let reply = '{}';
const sseEvent = (type: string, data: Record<string, unknown> = {}) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
const claudeStream = (text: string) => new Response(sseEvent('message_start', { message: { usage: { input_tokens: 9000, output_tokens: 0 } } })
  + sseEvent('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) + sseEvent('content_block_delta', { index: 0, delta: { type: 'text_delta', text } }) + sseEvent('content_block_stop', { index: 0 })
  + sseEvent('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1000 } }) + sseEvent('message_stop'), { headers: { 'content-type': 'text/event-stream' } });
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ url, body });
  if (url === '/launcher/tai/pcc/account') return json({ routes: { pcc: { limited: null } }, down: false });
  if (url === '/launcher/tai/pcc/chat') return ndjson([{ type: 'text', text: '{}' }, { type: 'done' }]);
  if (url.startsWith('/launcher/')) return json({}, 404);
  if (body?.messages && /claude/.test(String(body.model))) return claudeStream(reply);
  if (body?.model && /gemini/.test(String(body.model))) return json({ id: 'v1_fixture', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: reply }] }], usage: { total_input_tokens: 9000, total_output_tokens: 1000 } });
  return json({}, 404);
}) as typeof fetch;
const paidCalls = () => calls.filter(c => !c.url.startsWith('/launcher/'));
const newRows = () => getLedger().filter(r => r.space === 'new-models');

const KEY = `anthropic:${MODEL}`, AT = Date.UTC(2026, 11, 23, 15);
const page = (p: { url: string; title: string; text: string }): WebPage => ({ ...p, fetchedAt: AT });
const own = page(OPUS_PAGE), prices = page(CLAUDE_PRICES);
const webOf = (pages: WebPage[]): PacketWeb => ({ pagesOn: async () => true, open: async urls => pages.filter(p => urls.includes(p.url)), read: async () => [], rank: async () => [] });
const ANSWER = (label: string) => JSON.stringify({ [factKey('limits.context')]: '1M tokens', [`${factKey('limits.context')}_quote`]: 'Context window 1M tokens', [`${factKey('limits.context')}_page`]: label });

setAnalystBackingForTests({ load: async () => null, save: async () => {} });
await loadAnalyst();
setActivityTransportForTests((async () => json({ entry: { id: 'act-1' } })) as typeof fetch);
/** His settings from nothing: both keys in Accounts, Gemini's paid tier, TIA's Companion paid card not chosen, "Paid brain" off. */
const reset = () => {
  calls.length = 0; reply = ANSWER('P1');
  localStorage.clear(); setCloudPrefsIsolation(null); resetPaidBrainForTests(); setPaidBrainAllowed(false); resetPccAccountForTests(); saveDeepBrain('pcc');
  localStorage.setItem('locai-anthropic-key', 'made-up-claude'); localStorage.setItem('grok-studio-gemini-key', 'made-up-gemini'); saveGeminiKeyTier(true);
  __resetDiscoveriesForTests(); __resetIntakeForTests(); resetPacketRunsForTests(); recordRawCatalog('anthropic', [{ id: MODEL, displayName: NAME }]);
};
const target = { provider: 'anthropic' as const, model: MODEL, firstSeenAt: AT, facts: { displayName: NAME } } as never;
const spent: Array<[number | null, string]> = [];
const onSpend = (usd: number | null, provider: string) => { spent.push([usd, provider]); };
const factsOf = () => packetFor('anthropic', MODEL)!.facts;
const userText = (b: any): string => b.messages ? b.messages.map((m: any) => typeof m.content === 'string' ? m.content : m.content.map((x: any) => x.text ?? '').join('')).join('\n') : JSON.stringify(b.input);
const hasPage = (b: any, p: WebPage) => b.messages ? userText(b).includes(p.text.trim()) : userText(b).includes(JSON.stringify(p.text.trim()).slice(1, -1));
const searchTools = (b: any) => (b.tools ?? []).filter((t: any) => /web_search|google_search/.test(String(t.type ?? '') + Object.keys(t).join(' ')));

try {
  proves({ ...C, id: 'v68812.s3.reader.direct_addresses_of_the_four_providers', sourceRef: 'modelDiscovery.directModelDocUrls' }, () => {
    assert.deepEqual(directModelDocUrls('anthropic', 'claude-opus-5-6'), ['https://platform.claude.com/docs/en/models/opus-5-6/overview', 'https://platform.claude.com/docs/en/about-claude/pricing']);
    assert.equal(directModelDocUrls('anthropic', 'claude-sonnet-5-6-20261201')[0], 'https://platform.claude.com/docs/en/models/sonnet-5-6/overview', 'a dated id has the model\'s page');
    assert.equal(directModelDocUrls('anthropic', 'claude-sonnet-5-6-latest')[0], 'https://platform.claude.com/docs/en/models/sonnet-5-6/overview');
    assert.deepEqual(directModelDocUrls('openai', 'gpt-6.2-sol'), ['https://developers.openai.com/api/docs/models/gpt-6.2-sol', 'https://developers.openai.com/api/docs/pricing']);
    assert.deepEqual(directModelDocUrls('gpt', 'gpt-6.2-sol'), directModelDocUrls('openai', 'gpt-6.2-sol'));
    assert.deepEqual(directModelDocUrls('gemini', 'models/gemini-4-neon'), ['https://aistudio.google.com/docs/models/gemini-4-neon', 'https://aistudio.google.com/docs/pricing']);
    assert.deepEqual(directModelDocUrls('xai', 'Grok-4.7'), ['https://docs.grok.com/docs/models/grok-4.7', 'https://docs.grok.com/docs/pricing']);
    for (const odd of ['', 'a/b', '../x', 'model?x=1', 'two words', '-lead']) assert.deepEqual(directModelDocUrls('openai', odd), [], `"${odd}" is not a plain name`);
    assert.deepEqual(directModelDocUrls('mistral' as never, 'mistral-9'), [], 'a provider without such addresses');
  });

  await provesAsync({ ...C, id: 'v68812.s3.reader.a_page_that_is_not_there_is_left_out', sourceRef: 'analyst/live.liveWeb.open' }, async () => {
    const [ownUrl, priceUrl] = directModelDocUrls('anthropic', MODEL);
    const fetched: string[][] = [];
    resetDispatcherForTests();
    setDispatchInputsForTests(() => ({ asOf: Date.now(), native: { apps: {} }, consent: { capabilities: [{ id: 'browser-read', kind: 'standing', armed: true }] }, shortcuts: { version: 1, shortcuts: [], listedAt: null, folderMissing: null }, cloud: { appleCloud: false, autoEscalate: false, macgptShare: false }, reserved: {}, navigator: true }) as never);
    setNativeTransportForTests((async (url: string, init?: { body?: string }) => {
      const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
      if (url.endsWith('/tai/native/consent')) return ok({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
      if (url.endsWith('/tai/native/web/fetch')) { fetched.push(JSON.parse(init!.body!).urls); return ok({ docs: [{ url: ownUrl, code: 'http-404' }, { docId: 'd2', url: priceUrl, title: prices.title, origin: '', text: prices.text, chars: prices.text.length, fullChars: prices.text.length, truncated: false, method: 'article', textSha256: 'x', fetchedAt: AT, loadMs: 1, fetchMs: 1 }], ms: 1 }); }
      return ({ ok: false, status: 404, json: async () => ({}) }) as Response;
    }) as typeof fetch);
    const got = await liveWeb('owner-intent').open!([ownUrl!, priceUrl!]);
    assert.deepEqual(fetched, [[ownUrl, priceUrl]], 'exactly these addresses, no search');
    assert.deepEqual(got.map(p => p.url), [priceUrl]);
    setNativeTransportForTests(null); setDispatchInputsForTests(null as never);
  });

  proves({ ...C, id: 'v68812.s3.reader.local_by_default_and_the_choice_persists', sourceRef: 'utils/factReader' }, () => {
    reset();
    assert.equal(chosenFactReader(), 'local', 'nothing is spent before he chose');
    chooseFactReader('claude'); assert.equal(chosenFactReader(), 'claude'); assert.equal(localStorage.getItem('locai:new-models:reader:v1'), 'claude');
    const r = factReaderNow(); assert.ok(r.id === 'claude' && r.ready); assert.match((r as { about: string }).about, /^about \$\d\.\d\d$/);
    chooseFactReader('gemini'); assert.equal(chosenFactReader(), 'gemini');
    chooseFactReader('local'); assert.equal(chosenFactReader(), 'local');
    assert.equal(paidReadiness().ready, false, 'choosing a reader says nothing about TIA\'s Companion card'); assert.equal(paidBrainAllowed(), false);
  });

  for (const [id, provider] of [['claude', 'anthropic'], ['gemini', 'gemini']] as const) {
    await provesAsync({ ...W, id: `v68812.s3.reader.${id}_one_request_with_both_pages_whole`, sourceRef: 'analyst/live.preparePacketFor → wholeRead.readWhole → brains/paidBrain.paidRead' }, async () => {
      reset(); spent.length = 0; chooseFactReader(id);
      assert.equal(paidReadiness().ready, false); assert.equal(paidBrainAllowed(), false);
      const rowsBefore = newRows().length;
      const run = await preparePacketFor(target, { reader: chosenFactReader(), onSpend, web: webOf([own, prices]) });
      assert.equal(run.state, 'done', run.text);
      assert.equal(calls.filter(c => c.url.startsWith('/launcher/tai/pcc') || c.url.startsWith('/launcher/tai/local')).length, 0, 'no free brain is asked too');
      assert.equal(paidCalls().length, 1, 'exactly one paid request');
      const b = paidCalls()[0]!.body, m = paidModelOf(PAID_DEFAULT_OF[provider])!;
      assert.equal(b.model, m.id);
      /* at its lowest level, with room for every fact and its quote */
      if (provider === 'gemini') { assert.equal(b.generation_config.thinking_level, 'low'); assert.equal(b.generation_config.max_output_tokens, 8000); }
      else { assert.equal(b.output_config?.effort, 'low'); assert.equal(b.max_tokens, 8000); }
      assert.ok(hasPage(b, own) && hasPage(b, prices), 'both pages\' full text');
      assert.deepEqual(searchTools(b), [], 'its own page opened: no web search');
      assert.equal(factsOf()['limits.context'].value, 1_000_000);
      assert.equal(run.reader, m.label);
      /* what it cost: told once, one ledger row in the Hub's space, nothing in TIA's figures */
      assert.equal(spent.length, 1); assert.equal(spent[0]![1], provider); assert.ok((spent[0]![0] ?? 0) > 0, `${spent[0]![0]}`);
      assert.equal(run.usd, spent[0]![0]);
      const rows = newRows().slice(rowsBefore);
      assert.equal(rows.length, 1);
      assert.deepEqual([rows[0]!.operation, rows[0]!.model, rows[0]!.provider, rows[0]!.usd], ['model-facts', m.id, provider, spent[0]![0]]);
      assert.deepEqual([paidSpend().usd, paidSpend().turns], [0, 0]);
    });

    await provesAsync({ ...W, id: `v68812.s3.reader.${id}_searches_only_when_its_own_page_did_not_open`, sourceRef: 'analyst/wholeRead.readWhole → paidBrain.paidRead (search)' }, async () => {
      reset(); const run = await preparePacketFor(target, { reader: id, web: webOf([prices]) });
      assert.equal(run.state, 'done', run.text);
      assert.equal(paidCalls().length, 1);
      assert.equal(searchTools(paidCalls()[0]!.body).length, 1, `the provider's own web search: ${JSON.stringify(paidCalls()[0]!.body.tools)}`);
    });
  }

  await provesAsync({ ...C, id: 'v68812.s3.reader.an_answer_that_cannot_be_read_fails_with_its_cost', sourceRef: 'analyst/live.wholeReaderOf → preparePacketFor (failed)' }, async () => {
    reset(); spent.length = 0; reply = 'I could not find that.';
    const rowsBefore = newRows().length;
    const run = await preparePacketFor(target, { reader: 'claude', onSpend, web: webOf([own, prices]) });
    assert.equal(run.state, 'failed'); assert.match(run.text!, /did not answer \(its answer was not in the asked shape\)\. Nothing on the card changed/);
    assert.equal(spent.length, 1); assert.equal(run.usd, spent[0]![0]); assert.equal(newRows().length, rowsBefore + 1);
    assert.equal(Object.values(factsOf()).filter(f => f.by === 'tia').length, 0, 'no fact changed');
  });

  await provesAsync({ ...C, id: 'v68812.s3.reader.zero_egress_or_no_key_sends_nothing_and_says_why', sourceRef: 'utils/factReader.factReaderNow → preparePacketFor' }, async () => {
    for (const [name, set, why] of [
      ['Zero-egress', () => setCloudPrefsIsolation({ prefs: { zeroEgress: true } }), /Zero-egress/i],
      ['no key', () => localStorage.removeItem('locai-anthropic-key'), /key in Accounts/],
    ] as const) {
      reset(); spent.length = 0; set();
      let opened = 0;
      const run = await preparePacketFor(target, { reader: 'claude', onSpend, web: { ...webOf([own, prices]), open: async () => { opened++; return []; } } });
      assert.equal(run.state, 'failed', name); assert.match(run.text!, /cannot read now/, name); assert.match(run.text!, why, name);
      assert.equal(paidCalls().length, 0, `${name}: nothing sent`); assert.equal(opened, 0, `${name}: nothing read`); assert.equal(spent.length, 0);
    }
    setCloudPrefsIsolation(null);
  });

  /* ── a free run never spends ── */
  const chooseTiasCard = () => { setPaidBrainAllowed(true); const m = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: m.id, level: m.defaultLevel, maxOutput: 2048 }); assert.equal(paidReadiness().ready, true); };
  await provesAsync({ ...C, id: 'v68812.s3.reader.a_free_run_never_pays', sourceRef: 'analyst/live.preparePacketFor (local, and no reader named) → deepAsk' }, async () => {
    for (const reader of ['local', undefined] as const) {
      reset(); spent.length = 0; chooseTiasCard(); chooseFactReader('claude');   // even with a paid reader chosen on the page
      const rowsBefore = newRows().length;
      const run = await preparePacketFor(target, { ...(reader ? { reader } : {}), onSpend, web: { ...webOf([own, prices]), rank: async (_q, ps) => ps.map((p, i) => ({ label: `W${i + 1}`, text: p.text, page: p })) } });
      assert.equal(run.state, 'done', run.text);
      assert.ok(calls.some(c => c.url === '/launcher/tai/pcc/chat'), 'her free brain read');
      assert.equal(paidCalls().length, 0, `${reader}: no paid request`); assert.equal(spent.length, 0); assert.equal(newRows().length, rowsBefore); assert.equal(run.usd, undefined);
    }
  });

  await provesAsync({ ...C, id: 'v68812.s3.reader.a_run_tia_starts_never_pays', sourceRef: 'analyst/live.packetFromAsk → preparePacketFor' }, async () => {
    reset(); chooseTiasCard(); chooseFactReader('claude');
    resetDispatcherForTests();
    setDispatchInputsForTests(() => ({ asOf: Date.now(), native: { apps: {} }, consent: { capabilities: [{ id: 'browser-read', kind: 'standing', armed: true }] }, shortcuts: { version: 1, shortcuts: [], listedAt: null, folderMissing: null }, cloud: { appleCloud: false, autoEscalate: false, macgptShare: false }, reserved: {}, navigator: true }) as never);
    setNativeTransportForTests((async (url: string) => {
      const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
      if (url.endsWith('/tai/native/consent')) return ok({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
      if (url.endsWith('/tai/native/web/search')) return ok({ ok: true, engine: 'fixture', attempts: [], results: [{ title: own.title, url: own.url, snippet: '' }] });
      if (url.endsWith('/tai/native/web/fetch')) return ok({ docs: [{ docId: 'd1', url: own.url, title: own.title, origin: '', text: own.text, chars: own.text.length, fullChars: own.text.length, truncated: false, method: 'article', textSha256: 'x', fetchedAt: AT, loadMs: 1, fetchMs: 1 }], ms: 1 });
      return ({ ok: false, status: 404, json: async () => ({}) }) as Response;
    }) as typeof fetch);
    const rowsBefore = newRows().length;
    const started = await packetFromAsk(NAME);
    assert.equal(started.evidence.started, true, started.value);
    await until(() => packetRunFor(KEY)?.state !== 'running', 'the run ends');
    assert.equal(packetRunFor(KEY)!.state, 'done', packetRunFor(KEY)!.text);
    assert.ok(Object.keys(factsOf()).some(f => factsOf()[f as PacketField].by === 'tia'), 'the run read pages');
    assert.equal(paidCalls().length, 0); assert.equal(newRows().length, rowsBefore);
  });
} finally { setCloudPrefsIsolation(null); setAnalystBackingForTests(null); setActivityTransportForTests(null); setNativeTransportForTests(null); setDispatchInputsForTests(null as never); }
finishEvidenceSuite('v6.8.8.12 s3 — the reader of a new model\'s pages, and what it may spend');
