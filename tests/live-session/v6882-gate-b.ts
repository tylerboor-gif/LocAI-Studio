// v6.8.8.2 Gate B (B7): the private cloud in the hybrid's deep seat. Who answers and why (each fallback), nothing sent to
// the private cloud before the decision names it (B3), Qwen on demand (B4), the PCC transport carrying what Qwen gets
// (web passages, private-source turns, memory) to the launcher's fm serve route, and MacGPT still given no private source.
// Real modules; the launcher and both brains are stand-ins. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { chooseDeep, createDeepSeat, QUOTA_FALLBACK_LINE, type QuotaLevel } from '../../src/utils/tai/brains/deepSeat';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { SOURCE_CLOUD_PERMISSIONS } from '../../src/utils/tai/brains/cloudLane';
import { cloudSafeHistory } from '../../src/utils/tai/sourcePolicy';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6882.gate_b' as never, evidence: 'production-behavior' as const };
const base = { setting: 'pcc' as const, text: 'Why does my mix sound muddy in the low mids?', context: {}, preference: 'automatic' as const, quota: 'plenty' as QuotaLevel, pccReady: true };

proves({ ...C, id: 'v6882.b2.who_answers_and_why', sourceRef: 'brains/deepSeat.ts chooseDeep' }, () => {
  assert.deepEqual(chooseDeep(base), { brain: 'pcc', why: 'private-cloud' });
  assert.deepEqual(chooseDeep({ ...base, setting: 'qwen' }), { brain: 'qwen', why: 'setting' });
  assert.deepEqual(chooseDeep({ ...base, cloudAllowed: false }), { brain: 'qwen', why: 'cloud-off' }, 'Apple Cloud off or zero egress keeps it on the Mac');
  assert.deepEqual(chooseDeep({ ...base, context: { routeIntent: 'look' } }), { brain: 'qwen', why: 'image' }, 'raw pixels never leave the Mac');
  assert.deepEqual(chooseDeep({ ...base, image: true }), { brain: 'qwen', why: 'image' });
  assert.deepEqual(chooseDeep({ ...base, preference: 'qwen-first' }), { brain: 'qwen', why: 'qwen-first' });
  assert.deepEqual(chooseDeep({ ...base, text: 'Ask Qwen why my mix is muddy.' }), { brain: 'qwen', why: 'asked-qwen' });
  assert.deepEqual(chooseDeep({ ...base, quota: 'low' }), { brain: 'qwen', why: 'quota-approaching' });
  assert.deepEqual(chooseDeep({ ...base, quota: 'spent' }), { brain: 'qwen', why: 'quota-reached' });
  assert.deepEqual(chooseDeep({ ...base, pccReady: false }), { brain: 'qwen', why: 'serve-down' });
  assert.deepEqual(chooseDeep({ ...base, quota: 'unknown' }), { brain: 'pcc', why: 'private-cloud' }, 'an unread quota does not stop it');
});

function brains(o: { pccFails?: 'before' | 'after'; pccPrepareFails?: boolean } = {}) {
  const calls: string[] = [];
  const responder = (name: 'pcc' | 'qwen'): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name },
    async prepare() { calls.push(`${name}:prepare`); if (name === 'pcc' && o.pccPrepareFails) throw new Error('fm serve is failed.'); },
    async close() { calls.push(`${name}:close`); },
    async respond(text, c) {
      calls.push(`${name}:respond`);
      if (name === 'pcc' && o.pccFails === 'before') throw new Error("Apple's private cloud did not answer (http-500).");
      c.onText?.(`${name} says hi`);
      if (name === 'pcc' && o.pccFails === 'after') throw new Error('stream-ended-early');
      return `${name} says hi`;
    } });
  return { calls, pcc: responder('pcc'), qwen: responder('qwen') };
}
const ctx = (routes: Array<Record<string, unknown>>, said: string[], extra: Partial<TaiResponderContext> = {}): TaiResponderContext => ({ onRoute: r => routes.push(r as Record<string, unknown>), onText: t => said.push(t), ...extra } as TaiResponderContext);

await provesAsync({ ...C, id: 'v6882.b1_b2_b4.deep_seat_answers_and_falls_back', sourceRef: 'brains/deepSeat.ts createDeepSeat' }, async () => {
  // The private cloud answers; only it was made ready (B4: Qwen on demand).
  let b = brains(); let seat = createDeepSeat({ pcc: b.pcc, qwen: b.qwen, setting: () => 'pcc', quota: async () => 'plenty' });
  await seat.prepare!(new AbortController().signal);
  assert.deepEqual(b.calls, ['pcc:prepare'], 'Qwen is not loaded at session start');
  let routes: Array<Record<string, unknown>> = [], said: string[] = [];
  assert.equal(await seat.respond('Why is my mix muddy?', ctx(routes, said)), 'pcc says hi');
  assert.ok(routes.some(r => r.deepBrain === 'pcc' && r.deepWhy === 'private-cloud' && r.answeredBy === 'qwen'), 'the route says the private cloud sat in the deep seat');
  // A PCC error before any text: Qwen answers, said on the route.
  b = brains({ pccFails: 'before' }); seat = createDeepSeat({ pcc: b.pcc, qwen: b.qwen, setting: () => 'pcc', quota: async () => 'plenty' });
  routes = []; said = [];
  assert.equal(await seat.respond('Why is my mix muddy?', ctx(routes, said)), 'qwen says hi');
  assert.ok(routes.some(r => r.deepBrain === 'qwen' && r.deepWhy === 'pcc-error' && /http-500/.test(String(r.deepError))));
  assert.deepEqual(b.calls.filter(c => c.startsWith('qwen')), ['qwen:prepare', 'qwen:respond'], 'Qwen loaded on demand for the fallback');
  // After words were out, nothing is answered twice.
  b = brains({ pccFails: 'after' }); seat = createDeepSeat({ pcc: b.pcc, qwen: b.qwen, setting: () => 'pcc', quota: async () => 'plenty' });
  await assert.rejects(() => seat.respond('Why?', ctx([], [])), /stream-ended-early/);
  assert.ok(!b.calls.includes('qwen:respond'));
  // fm serve down at session start: Qwen is prepared so the session still answers; the turn says why.
  b = brains({ pccPrepareFails: true }); seat = createDeepSeat({ pcc: b.pcc, qwen: b.qwen, setting: () => 'pcc', quota: async () => 'plenty' });
  await seat.prepare!(new AbortController().signal);
  assert.ok(b.calls.includes('qwen:prepare'));
  routes = [];
  await seat.respond('Why?', ctx(routes, []));
  assert.ok(routes.some(r => r.deepWhy === 'serve-down'));
});

await provesAsync({ ...C, id: 'v6882.b2.quota_line_once_a_day_never_silent', sourceRef: 'brains/deepSeat.ts QUOTA_FALLBACK_LINE' }, async () => {
  globalThis.localStorage?.removeItem('locai:tai:deep-quota-line:v1');
  const b = brains(); const seat = createDeepSeat({ pcc: b.pcc, qwen: b.qwen, setting: () => 'pcc', quota: async () => 'low' });
  const routes: Array<Record<string, unknown>> = [], said: string[] = [];
  const first = await seat.respond('Why?', ctx(routes, said));
  assert.ok(first.startsWith(QUOTA_FALLBACK_LINE)); assert.equal(said[0], `${QUOTA_FALLBACK_LINE} `);
  assert.ok(routes.some(r => (r.host as { kind?: string } | undefined)?.kind === 'status'), "the line is LocAI's own words (host-marked)");
  assert.ok(routes.some(r => r.deepWhy === 'quota-approaching'));
  const said2: string[] = [];
  assert.equal(await seat.respond('And another?', ctx([], said2)), 'qwen says hi', 'once a day');
  assert.ok(!b.calls.includes('pcc:respond'), 'no private-cloud call while the quota is low');
});

await provesAsync({ ...C, id: 'v6882.b3.no_pcc_before_the_decision', sourceRef: 'brains/deepSeat.ts respond (context.hold)' }, async () => {
  let release!: () => void;
  const hold = new Promise<void>(r => { release = r; });
  const b = brains(); const seat = createDeepSeat({ pcc: b.pcc, qwen: b.qwen, setting: () => 'pcc', quota: async () => 'plenty' });
  const running = seat.respond('Why?', ctx([], [], { hold }));
  await new Promise(r => setTimeout(r, 20));
  assert.ok(!b.calls.includes('pcc:respond'), 'nothing is sent while the head start is held');
  release(); await running;
  assert.ok(b.calls.includes('pcc:respond'));
  // A dropped head start never reaches the private cloud.
  const b2 = brains(); const seat2 = createDeepSeat({ pcc: b2.pcc, qwen: b2.qwen, setting: () => 'pcc', quota: async () => 'plenty' });
  const ac = new AbortController();
  const dropped = seat2.respond('Why?', ctx([], [], { hold: new Promise<void>(() => {}), signal: ac.signal }));
  ac.abort();
  await assert.rejects(dropped);
  assert.ok(!b2.calls.includes('pcc:respond'));
});

await provesAsync({ ...C, id: 'v6882.b4.qwen_stopped_after_idle', sourceRef: 'brains/deepSeat.ts QWEN_IDLE_STOP_MS' }, async () => {
  const b = brains(); const seat = createDeepSeat({ pcc: b.pcc, qwen: b.qwen, setting: () => 'pcc', quota: async () => 'plenty', idleStopMs: 30 });
  await seat.respond('Ask Qwen about it.', ctx([], []));
  assert.equal(seat.qwenPrepared, true);
  await new Promise(r => setTimeout(r, 60));
  assert.equal(seat.qwenPrepared, false); assert.ok(b.calls.includes('qwen:close'), 'stopped after the idle time');
});

await provesAsync({ ...C, id: 'v6882.b1.pcc_transport_carries_what_qwen_gets', sourceRef: "qwenResponder.ts transport 'pcc' → /launcher/tai/pcc/{status,generate}" }, async () => {
  const urls: string[] = []; let sent: { messages: Array<{ role: string; content: string }> } | null = null;
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    urls.push(String(url));
    if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
    sent = JSON.parse(String(init?.body));
    const id = (sent as unknown as { requestId: string }).requestId;
    const lines = [{ type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: 'Cut around 300 Hz.' }, { type: 'metrics' }, { type: 'completed' }].map(p => JSON.stringify({ requestId: id, ...p })).join('\n') + '\n';
    return new Response(lines, { status: 200 });
  }) as typeof fetch;
  const pcc = createQwenResponder({ fetchImpl, transport: 'pcc', pollMs: 1 });
  await pcc.prepare!(new AbortController().signal);
  const history = [
    { id: 'u1', role: 'user', text: 'Read me the mail from Sam.', source: 'typed', restrictedSources: ['mail'] },
    { id: 'a1', role: 'assistant', responseId: 'r1', generatedText: 'Sam says the mix is due Friday.', heardText: 'Sam says the mix is due Friday.', delivery: 'completed', restrictedSources: ['mail'] },
  ] as unknown as TaiTurnV1[];
  const said = await pcc.respond('When is the mix due, and is it raining in Lisbon?', { history, hostRead: 'Answer from the web passages.', hostData: { text: '[W1] Lisbon: light rain today.', items: [] }, memory: { full: { text: 'Ty mixes in Logic.', ids: ['m1'] }, compact: { text: '', ids: [] } } } as unknown as TaiResponderContext);
  assert.equal(said, 'Cut around 300 Hz.');
  assert.ok(urls.some(u => u === '/launcher/tai/pcc/status') && urls.some(u => u === '/launcher/tai/pcc/generate'), 'the launcher\'s private-cloud routes, never the Qwen worker');
  assert.ok(!urls.some(u => u.includes('/tai/local/')), 'Qwen is not launched for a private-cloud answer');
  const all = sent!.messages.map(m => m.content).join('\n');
  assert.match(all, /\[W1\] Lisbon: light rain today\./, 'web passages go in');
  assert.match(all, /due Friday/, 'a private-source turn goes in (Ty, 11-24: PCC may read every private source)');
  assert.match(all, /Ty mixes in Logic\./, 'recalled memory goes in');
});

proves({ ...C, id: 'v6882.b1.macgpt_still_gets_no_private_source', sourceRef: 'brains/cloudLane.ts SOURCE_CLOUD_PERMISSIONS' }, () => {
  const history = [
    { id: 'u1', role: 'user', text: 'Read me the mail from Sam.', source: 'typed', restrictedSources: ['mail'] },
    { id: 'a1', role: 'assistant', responseId: 'r1', generatedText: 'Sam says the mix is due Friday.', heardText: 'x', delivery: 'completed', restrictedSources: ['mail'] },
  ] as unknown as TaiTurnV1[];
  assert.deepEqual(SOURCE_CLOUD_PERMISSIONS.macgpt, {});
  for (const s of ['mail', 'reminders', 'contacts', 'shelf', 'hands'] as const) assert.equal(SOURCE_CLOUD_PERMISSIONS['apple-cloud'][s], true);
  assert.equal(cloudSafeHistory(history, SOURCE_CLOUD_PERMISSIONS.macgpt).history.length, 0, 'MacGPT is given none of it');
  assert.equal(cloudSafeHistory(history, SOURCE_CLOUD_PERMISSIONS['apple-cloud']).history.length, 2, "Apple's private cloud may read it");
});

finishEvidenceSuite('v6.8.8.2 Gate B: the private cloud in the deep seat, its fallbacks, no speculative call, Qwen on demand, MacGPT kept out');
