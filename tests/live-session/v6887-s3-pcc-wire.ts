// v6.8.8.7 session 3, Gate F4 and F5 (page side wire): the conversation's id goes with every private-cloud and Cloud Pro call
// (so the use view can count it per conversation) and the launcher's error code goes with a private-cloud error (so the deep
// seat can tell a closed Terminal window from a failed answer). Real qwenResponder (pcc transport), pccQueryAsk, cloudProAsk
// and cloudProGenerate against stand-in launchers and shortcut runs; made-up ids; no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { pccQueryAsk, QUERY_INSTRUCTIONS } from '../../src/utils/tai/browser/queryWriter';
import { cloudProAsk, cloudProGenerate, cloudProReadiness, resetCloudProForTests, CLOUD_PRO_SHORTCUT } from '../../src/utils/tai/brains/cloudPro';
import { ShortcutRunError, type ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const nd = (...lines: unknown[]) => lines.map(l => JSON.stringify(l)).join('\n') + '\n';

await provesAsync({ ...C, id: 'v6887.s3.f4.the_private_cloud_responder_sends_the_conversation_and_keeps_the_errors_code', sourceRef: "qwenResponder.ts transport 'pcc' (body.conversation; error event code)" }, async () => {
  const run = async (events: unknown[], context: Partial<TaiResponderContext>) => {
    const bodies: any[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
      const body = JSON.parse(String(init?.body)); bodies.push(body);
      return new Response(events.map(p => JSON.stringify({ requestId: body.requestId, ...(p as object) })).join('\n') + '\n', { status: 200 });
    }) as typeof fetch;
    const pcc = createQwenResponder({ fetchImpl, transport: 'pcc', pollMs: 1 });
    await pcc.prepare!(new AbortController().signal);
    let thrown: unknown, out: unknown;
    try { out = await pcc.respond('Why is my mix muddy?', context as TaiResponderContext); } catch (e) { thrown = e; }
    return { bodies, thrown: thrown as (Error & { code?: string }) | undefined, out };
  };
  const ok = await run([{ type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: 'Cut around 300 Hz.' }, { type: 'completed' }], { sessionId: 'sess-77' });
  assert.equal(ok.bodies[0].conversation, 'sess-77', 'the conversation goes with the call'); assert.equal(ok.thrown, undefined);
  const anon = await run([{ type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: 'Fine.' }, { type: 'completed' }], {});
  assert.equal('conversation' in anon.bodies[0], false, 'no conversation, none sent');
  const closed = await run([{ type: 'started', identity: PCC_IDENTITY }, { type: 'error', code: 'not-in-this-context', message: "Model 'pcc' is unavailable: Private Cloud Compute is not available in this context." }], { sessionId: 'sess-77' });
  assert.ok(closed.thrown instanceof Error); assert.equal(closed.thrown!.code, 'not-in-this-context', 'the launcher\'s code rides on the thrown error');
  const plain = await run([{ type: 'started', identity: PCC_IDENTITY }, { type: 'error', message: 'No code here.' }], {});
  assert.ok(plain.thrown instanceof Error); assert.equal('code' in plain.thrown!, false, 'an error with no code carries none');
});

await provesAsync({ ...C, id: 'v6887.s3.f4.the_query_writer_and_cloud_pro_send_the_conversation', sourceRef: 'queryWriter.ts pccQueryAsk, brains/cloudPro.ts cloudProAsk, cloudProGenerate' }, async () => {
  // the private cloud's writer
  const real = globalThis.fetch; const bodies: any[] = [];
  globalThis.fetch = (async (_u: string, init?: RequestInit) => { bodies.push(JSON.parse(String(init?.body))); return new Response(nd({ type: 'text', text: 'SEARCH: lumen bridge' }, { type: 'done' }), { status: 200 }); }) as unknown as typeof fetch;
  try {
    await pccQueryAsk('Ty\'s message now: Which flour?', new AbortController().signal, 'sess-9'); assert.equal(bodies[0].conversation, 'sess-9'); assert.ok(String(bodies[0].messages[0].content).startsWith(QUERY_INSTRUCTIONS));
    await pccQueryAsk('Ty\'s message now: Which flour?', new AbortController().signal); assert.equal('conversation' in bodies[1], false);
  } finally { globalThis.fetch = real; }
  // Cloud Pro: the shortcut run is a stand-in; the call's log hears the conversation
  const runResult = (o: Partial<ShortcutRunResult>): ShortcutRunResult => ({ name: CLOUD_PRO_SHORTCUT, outcome: 'ok', text: 'SEARCH: lumen bridge', exitCode: 0, ms: 5, outputBytes: 20, outputKind: 'text', stderr: '', heartbeats: 0, killed: false, receipt: null, ...o });
  const logs: Array<[boolean, boolean, string | null, string | undefined]> = []; const log = (ok: boolean, limit: boolean, code: string | null, conversation?: string) => { logs.push([ok, limit, code, conversation]); };
  const ran: unknown[] = [];
  setPccAccountTransportForTests((async () => new Response(JSON.stringify({ at: 1, windowMs: 1, routes: { pcc: { limited: null }, 'cloud-pro': { limited: null } }, checks: {} }), { status: 200 })) as unknown as typeof fetch);
  try {
    resetPccAccountForTests(); resetCloudProForTests();
    await cloudProReadiness({ fresh: true, list: async () => ({ names: [CLOUD_PRO_SHORTCUT], folderMissing: false, ms: 1 }) });
    const ask = await cloudProAsk('Which flour?', new AbortController().signal, 'sess-9', { log, limited: async () => false, run: (async (_n: string, text: unknown) => { ran.push(text); return runResult({}); }) as never });
    assert.equal(ask, 'SEARCH: lumen bridge'); assert.deepEqual(logs.at(-1), [true, false, null, 'sess-9'], 'the account hears the conversation');
    await assert.rejects(cloudProAsk('x', new AbortController().signal, 'sess-9', { log, limited: async () => true, run: (async () => { throw new Error('never run'); }) as never }), /at its limit/);
    await assert.rejects(cloudProAsk('x', new AbortController().signal, 'sess-9', { log, limited: async () => false, run: (async () => runResult({ text: '  ' })) as never }), /answered with nothing/);
    assert.deepEqual(logs.at(-1), [false, false, 'ok', 'sess-9'], 'an empty answer is a call that did not answer');
    await assert.rejects(cloudProAsk('x', new AbortController().signal, 'sess-9', { log, limited: async () => false, run: (async () => { throw new ShortcutRunError('nonzero-exit', 'failed', runResult({ outcome: 'nonzero-exit', text: null, exitCode: 1, stderr: 'Error: daily limit reached' })); }) as never }));
    assert.deepEqual(logs.at(-1), [false, true, 'quota', 'sess-9'], 'a quota error is logged as a limit, with the conversation');
    const gen = await cloudProGenerate({ requestId: 'r-1', messages: [{ role: 'system', content: 'S' }, { role: 'user', content: 'Q' }] as never, conversation: 'sess-9' }, undefined, { log, limited: async () => false, run: (async () => runResult({ text: 'An answer.' })) as never });
    assert.equal(gen.status, 200); assert.deepEqual(logs.at(-1), [true, false, null, 'sess-9']);
  } finally { setPccAccountTransportForTests(null); resetPccAccountForTests(); resetCloudProForTests(); }
});

finishEvidenceSuite('v6887-s3-pcc-wire');
