// v6.8.8.6 session 6C, item K5: a private-cloud call that did not answer carries its facts where they are read.
// Real modules: browser/queryWriter.ts (pccQueryAsk and writeQuery against a scripted /launcher/tai/pcc/chat), browser/webLookup.ts
// (noteQuery, through the real freshLookup and the route), qwenResponder.ts (the private-cloud transport's error event).
// Made-up data only; the launcher is a stand-in; no network; no test reads today's date.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { writeQuery, pccQueryAsk } from '../../src/utils/tai/browser/queryWriter';
import { withWebLookup, setWebEmbedderForTests, forgetWebDocsForTests } from '../../src/utils/tai/browser/webLookup';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const nd = (...lines: unknown[]) => lines.map(l => JSON.stringify(l)).join('\n') + '\n';
const CALL = { code: 'http-429', httpStatus: 429, finishReason: null, bytes: 31, ms: 412 };
const withFetch = async <T>(f: typeof fetch, run: () => Promise<T>): Promise<T> => { const real = globalThis.fetch; globalThis.fetch = f; try { return await run(); } finally { globalThis.fetch = real; } };
const errorStream = (call: unknown) => (async () => new Response(nd({ type: 'error', code: 'http-429', message: '', call }), { status: 200 })) as unknown as typeof fetch;

await provesAsync({ ...C, id: 'v6886.s6c.k5_writeQuery_failed_by_the_private_cloud_carries_its_call', sourceRef: 'browser/queryWriter.ts pccQueryAsk + writeQuery (QueryCallFailed)' }, async () => {
  let clock = 100; const now = () => (clock += 10);
  const r = await withFetch(errorStream(CALL), () => writeQuery('Sure.', {}, { ask: pccQueryAsk, now, writer: 'pcc' }));
  assert.equal(r.outcome, 'failed'); assert.equal(r.query, null); assert.equal(r.by, 'pcc');
  assert.deepEqual(r.call, CALL, 'the error event\'s call facts ride on the written query');
  // an error event with no call: failed, and no call field at all
  const bare = await withFetch((async () => new Response(nd({ type: 'error', code: 'aborted' }), { status: 200 })) as unknown as typeof fetch, () => writeQuery('Sure.', {}, { ask: pccQueryAsk, now, writer: 'pcc' }));
  assert.equal(bare.outcome, 'failed'); assert.ok(!('call' in bare), 'no call facts, no call field');
  // a launcher answer that is not ok: its status is the fact
  const http = await withFetch((async () => new Response('{}', { status: 503 })) as unknown as typeof fetch, () => writeQuery('Sure.', {}, { ask: pccQueryAsk, now, writer: 'pcc' }));
  assert.equal(http.outcome, 'failed'); assert.deepEqual(http.call, { code: 'http-503', httpStatus: 503, finishReason: null, bytes: 0, ms: null });
  // junk in the call is bounded by pccCallFactsOf on the way in
  const junk = await withFetch(errorStream({ code: 'c'.repeat(90), bytes: -3, prompt: 'never kept' }), () => writeQuery('Sure.', {}, { ask: pccQueryAsk, now, writer: 'pcc' }));
  assert.deepEqual(junk.call, { code: 'c'.repeat(40), httpStatus: null, finishReason: null, bytes: 0, ms: null });
  // a writer that threw a plain error carries nothing
  const plain = await writeQuery('x', {}, { ask: () => Promise.reject(new Error('refused')), now });
  assert.equal(plain.outcome, 'failed'); assert.ok(!('call' in plain));
});

await provesAsync({ ...C, id: 'v6886.s6c.k5_the_route_query_field_records_the_failed_call', sourceRef: 'browser/webLookup.ts noteQuery (call on the route query)' }, async () => {
  setWebEmbedderForTests(null); forgetWebDocsForTests();
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/tai/native/consent')) return json({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
    if (path.endsWith('/web/search')) { const query = String(JSON.parse(String(init?.body)).query); return json({ ok: true, engine: 'fixture', query, results: [{ title: query, url: `https://example.org/${encodeURIComponent(query)}`, snippet: query }], attempts: [], ms: 1 }); }
    if (path.endsWith('/web/fetch')) return json({ docs: (JSON.parse(String(init?.body)).urls as string[]).map(url => ({ url, code: 'load-failed' })), ms: 1 });
    if (path.endsWith('/tai/pcc/chat')) return new Response(nd({ type: 'error', code: 'http-429', message: '', call: CALL }), { status: 200 });
    return json({}, 404);
  }) as typeof fetch;
  setNativeTransportForTests(fetcher);
  const realFetch = globalThis.fetch; globalThis.fetch = fetcher;
  try {
    const seen: TaiResponderContext[] = [];
    const brain = { source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); return 'model'; } } as unknown as TaiResponder;
    const routes: TaiTurnRoute[] = [];
    await withWebLookup(brain).respond('which flour should I buy', { turnIndex: 1, sessionId: 'k5-route', history: [], currentTurnId: 'cur', onText: () => {}, onRoute: (r: TaiTurnRoute) => routes.push(r) } as TaiResponderContext);
    await seen.at(-1)!.freshLookup!({ needsFreshInformation: true } as never, () => {});
    const q = Object.assign({}, ...routes.filter(r => (r as { query?: unknown }).query).map(r => (r as { query: object }).query)) as Record<string, unknown>;
    assert.equal(q.outcome, 'failed'); assert.equal(q.by, 'pcc');
    assert.deepEqual(q.call, CALL, 'the route\'s query record carries the failed call\'s facts');
  } finally { setNativeTransportForTests(null); globalThis.fetch = realFetch; }
});

await provesAsync({ ...C, id: 'v6886.s6c.k5_qwenResponder_pcc_error_with_call_sets_receipt_pccCall_before_the_throw', sourceRef: "qwenResponder.ts transport 'pcc' error event → receipt.pccCall, onReceipt" }, async () => {
  const run = async (errorEvent: Record<string, unknown>) => {
    const events: string[] = []; const receipts: Array<Record<string, unknown>> = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
      const id = (JSON.parse(String(init?.body)) as { requestId: string }).requestId;
      events.push('generate');
      return new Response([{ type: 'started', identity: PCC_IDENTITY }, { type: 'error', ...errorEvent }].map(p => JSON.stringify({ requestId: id, ...p })).join('\n') + '\n', { status: 200 });
    }) as typeof fetch;
    const pcc = createQwenResponder({ fetchImpl, transport: 'pcc', pollMs: 1 });
    await pcc.prepare!(new AbortController().signal);
    let thrown: unknown;
    try { await pcc.respond('Why is my mix muddy?', { onReceipt: (r: Record<string, unknown>) => { events.push('receipt'); receipts.push(r); } } as unknown as TaiResponderContext); events.push('returned'); }
    catch (e) { thrown = e; events.push('threw'); }
    return { events, receipts, thrown };
  };
  const bad = await run({ code: 'http-429', message: "Apple's private cloud did not answer (http-429, HTTP 429).", httpStatus: 429, call: CALL });
  assert.ok(bad.thrown instanceof Error, 'the turn still fails'); assert.match(String((bad.thrown as Error).message), /did not answer/);
  assert.ok(bad.events.indexOf('receipt') > bad.events.indexOf('generate') && bad.events.indexOf('receipt') < bad.events.indexOf('threw'), 'onReceipt is called before the throw');
  assert.deepEqual(bad.receipts.at(-1)?.pccCall, CALL, 'the receipt carries the call facts');
  const none = await run({ code: 'aborted-ish', message: 'No facts here.' });
  assert.ok(none.thrown instanceof Error); assert.ok(!none.receipts.some(r => 'pccCall' in r), 'an error with no call leaves no pccCall');
  const junk = await run({ code: 'x', message: 'Bad call.', call: 'http-429' });
  assert.ok(junk.thrown instanceof Error); assert.ok(!junk.receipts.some(r => 'pccCall' in r), 'a call that is not an object is dropped');
});

finishEvidenceSuite('v6886-s6c-k5-call-carried');
