// v6.8.8.7 session 2, Gate D1: Cloud Pro as a deep answerer (brains/cloudPro.ts), and the private-cloud responder's `cloud-pro`
// transport. Real modules; the shortcut run, the call's log and the account are stand-ins; made-up questions; no clock but the
// ones passed in; no network. $0.
// Proves: cloudProText fits one text inside the bound (instructions, "Earlier in this conversation:", his turn; the oldest earlier
// turn dropped first and an answer never left without the turn it answered; null when over even alone); cloudProReadiness (listed
// → ready, not listed → not set up with the recipe, limited in the account → not ready); cloudProGenerate's stream parses in order
// with the request's id, a limited route sends nothing (503), a long request is refused (413), an empty answer is a 502, a quota
// error in the shortcut's stderr logs a limit; the responder answers with the shortcut's text and its prepare says why it cannot.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { cloudProText, cloudProGenerate, cloudProReadiness, resetCloudProForTests, CLOUD_PRO_IDENTITY, CLOUD_PRO_RECIPE, CLOUD_PRO_SHORTCUT } from '../../src/utils/tai/brains/cloudPro';
import { ShortcutRunError, SHORTCUT_LIMITS, type ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { setPccAccountTransportForTests, resetPccAccountForTests, type PccAccount } from '../../src/utils/tai/brains/pccAccount';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NOW = new Date(2026, 10, 28, 15, 0).getTime();   // a fixed made-up clock
const msg = (role: string, content: string) => ({ role, content });

proves({ ...C, id: 'v6887.s2.d1.cloud_pro_text_is_one_text_inside_the_bound_oldest_first_and_never_an_answer_alone', sourceRef: 'brains/cloudPro.ts cloudProText' }, () => {
  const all = [msg('system', 'You are TIA.'), msg('user', 'First question'), msg('assistant', 'First answer'), msg('user', 'Second question'), msg('assistant', 'Second answer'), msg('user', 'Now this')];
  const full = cloudProText(all)!;
  assert.equal(full.dropped, 0);
  assert.equal(full.text, 'You are TIA.\n\nEarlier in this conversation:\nTy: First question\nTIA: First answer\nTy: Second question\nTIA: Second answer\n\nNow this', 'instructions, the earlier turns as Ty:/TIA: lines in order, then his turn');
  const noHistory = cloudProText([msg('system', 'S'), msg('user', 'Q')])!;
  assert.equal(noHistory.text, 'S\n\nQ', 'no earlier turns: no heading');
  // Room for the instructions, the heading and one turn pair only: the oldest pair goes, in whole.
  const bound = [...cloudProText([all[0]!, all[3]!, all[4]!, all[5]!])!.text].length;
  const tight = cloudProText(all, bound)!;
  assert.equal(tight.dropped, 2); assert.ok(!tight.text.includes('First'), 'the oldest turns went first'); assert.ok(tight.text.includes('Ty: Second question') && tight.text.endsWith('Now this'));
  // A bound that fits the last pair's answer but not its question would leave an answer without its turn: both go.
  const noPair = cloudProText(all, bound - 3)!;
  assert.ok(!noPair.text.includes('TIA: Second answer') || noPair.text.includes('Ty: Second question'), 'an answer is never left without its turn');
  assert.ok([...noPair.text].length <= bound - 3);
  assert.equal(cloudProText(all, 'You are TIA.\n\nNow this'.length)!.text, 'You are TIA.\n\nNow this', 'down to the instructions and his turn alone');
  assert.equal(cloudProText(all, 'You are TIA.\n\nNow this'.length - 1), null, 'null when over even alone');
  assert.equal(cloudProText([]), null);
  assert.equal(SHORTCUT_LIMITS.maxInputChars, 24_000, 'the shortcut\'s bound');
  assert.ok([...cloudProText([msg('system', 'S'), ...Array.from({ length: 400 }, (_, i) => msg(i % 2 ? 'assistant' : 'user', `turn ${i} ${'x'.repeat(100)}`)), msg('user', 'last')])!.text].length <= 24_000, 'the default bound is the shortcut\'s');
});

const route = (r: string, o: Record<string, unknown>) => ({ route: r, used: 0, answered: 0, byKind: { conversation: 0, sleep: 0, checks: 0 }, refusals: [], limit: { value: 50, basis: 'outside-estimate', at: null, from: 0 }, left: 0, limited: null, turnFirst: false, reserve: 20, ...o });
const acct = (pro: Record<string, unknown> = {}): PccAccount => ({ at: NOW, windowMs: 86_400_000, routes: { pcc: route('pcc', {}), 'cloud-pro': route('cloud-pro', pro) }, checks: { used: 0, budget: 40, left: 40, sleepUsed: 0, sleepCap: 15, sleepLeft: 15 } }) as unknown as PccAccount;
const serve = (a: PccAccount | null): typeof fetch => (async () => a ? new Response(JSON.stringify(a), { status: 200 }) : new Response('{}', { status: 503 })) as unknown as typeof fetch;

await provesAsync({ ...C, id: 'v6887.s2.d1.readiness_listed_not_set_up_limited', sourceRef: 'brains/cloudPro.ts cloudProReadiness' }, async () => {
  try {
    resetPccAccountForTests(); resetCloudProForTests(); setPccAccountTransportForTests(serve(acct()));
    assert.deepEqual(await cloudProReadiness({ fresh: true, now: () => NOW, list: async () => ({ names: ['TAI Cloud', CLOUD_PRO_SHORTCUT], folderMissing: false, ms: 1 }) }), { ready: true });
    const missing = await cloudProReadiness({ fresh: true, now: () => NOW, list: async () => ({ names: ['TAI Cloud'], folderMissing: false, ms: 1 }) });
    assert.ok(!missing.ready && missing.why === 'not-set-up' && missing.reason.includes(CLOUD_PRO_RECIPE) && missing.reason.includes(CLOUD_PRO_SHORTCUT), 'not set up: the recipe is in the reason');
    // Read at most every 30 s: a cached answer is kept inside the window (the list is not asked again), and refreshed after it.
    let asked = 0; const list = async () => { asked++; return { names: [CLOUD_PRO_SHORTCUT], folderMissing: false, ms: 1 }; };
    await cloudProReadiness({ fresh: true, now: () => NOW, list }); await cloudProReadiness({ now: () => NOW + 29_000, list }); assert.equal(asked, 1);
    await cloudProReadiness({ now: () => NOW + 31_000, list }); assert.equal(asked, 2);
    const down = await cloudProReadiness({ fresh: true, now: () => NOW, list: async () => { throw new Error('Senses is not running'); } });
    assert.ok(!down.ready && down.why === 'unavailable' && /Senses is not running/.test(down.reason));
    // limited in LocAI's own account: not ready, with when, and the shortcut list is not even read
    const until = NOW + 1_200_000; setPccAccountTransportForTests(serve(acct({ limited: { since: NOW - 60_000, lastAt: NOW - 60_000, until, refusals: 1 } }))); resetPccAccountForTests();
    let listed = 0; const limited = await cloudProReadiness({ fresh: true, now: () => NOW, list: async () => { listed++; return { names: [CLOUD_PRO_SHORTCUT], folderMissing: false, ms: 1 }; } });
    assert.ok(!limited.ready && limited.why === 'limited' && limited.until === until); assert.equal(listed, 0);
  } finally { setPccAccountTransportForTests(null); resetPccAccountForTests(); resetCloudProForTests(); }
});

const runResult = (o: Partial<ShortcutRunResult>): ShortcutRunResult => ({ name: CLOUD_PRO_SHORTCUT, outcome: 'ok', text: 'Cut around 300 Hz.', exitCode: 0, ms: 5, outputBytes: 18, outputKind: 'text', stderr: '', heartbeats: 0, killed: false, receipt: null, ...o });
type Log = { ok: boolean; limit: boolean; code: string | null };
const BODY = { requestId: 'r-1', messages: [msg('system', 'You are TIA.'), msg('user', 'Why is my mix muddy?')] };
const read = async (r: Response) => (await r.text()).trim().split('\n').filter(Boolean).map(l => JSON.parse(l) as Record<string, any>);

await provesAsync({ ...C, id: 'v6887.s2.d1.generate_streams_in_order_refuses_when_limited_and_logs_a_quota_error', sourceRef: 'brains/cloudPro.ts cloudProGenerate' }, async () => {
  const logs: Log[] = []; const log = (ok: boolean, limit: boolean, code: string | null) => { logs.push({ ok, limit, code }); };
  let ran: Array<{ name: string; text: unknown; auth: unknown }> = [];
  const run = (async (name: string, text: unknown, o: { auth?: unknown }) => { ran.push({ name, text, auth: o.auth }); return runResult({}); }) as never;
  // an answer: started, text, metrics, completed, each with the request's id
  const ok = await cloudProGenerate(BODY, undefined, { run, log, limited: async () => false });
  assert.equal(ok.status, 200);
  const lines = await read(ok);
  assert.deepEqual(lines.map(l => l.type), ['started', 'text', 'metrics', 'completed']); assert.ok(lines.every(l => l.requestId === 'r-1'), 'every line carries the request id');
  assert.equal(lines[0]!.identity.id, CLOUD_PRO_IDENTITY.id); assert.equal(lines[0]!.identity.fixture, false); assert.equal(lines[1]!.text, 'Cut around 300 Hz.');
  assert.equal(ran.length, 1); assert.equal(ran[0]!.name, 'TAI Cloud Pro'); assert.deepEqual(ran[0]!.auth, { kind: 'lane', lane: 'cloud-pro' }); assert.equal(ran[0]!.text, 'You are TIA.\n\nWhy is my mix muddy?');
  assert.deepEqual(logs, [{ ok: true, limit: false, code: null }], 'the call is logged as Cloud Pro\'s own');
  // limited: 503, and the shortcut is never run
  ran = []; logs.length = 0;
  const lim = await cloudProGenerate(BODY, undefined, { run, log, limited: async () => true });
  assert.equal(lim.status, 503); assert.equal((await lim.json()).code, 'limited'); assert.equal(ran.length, 0, 'nothing is sent to a limited route'); assert.equal(logs.length, 0);
  // too long even alone: 413, not run
  const big = await cloudProGenerate({ requestId: 'r-2', messages: [msg('system', 'S'), msg('user', 'x'.repeat(SHORTCUT_LIMITS.maxInputChars))] }, undefined, { run, log, limited: async () => false });
  assert.equal(big.status, 413); assert.equal((await big.json()).code, 'too-long'); assert.equal(ran.length, 0);
  // an empty answer: 502 and logged as not answered
  const empty = await cloudProGenerate(BODY, undefined, { run: (async () => runResult({ text: '   ' })) as never, log, limited: async () => false });
  assert.equal(empty.status, 502); assert.deepEqual(logs.at(-1), { ok: false, limit: false, code: 'ok' });
  // a quota error in the shortcut's stderr: 502 with code limited, logged with limit true
  logs.length = 0;
  const quota = await cloudProGenerate(BODY, undefined, { run: (async () => { throw new ShortcutRunError('nonzero-exit', 'The shortcut failed', runResult({ outcome: 'nonzero-exit', text: null, exitCode: 1, stderr: 'Error: daily limit reached' })); }) as never, log, limited: async () => false });
  assert.equal(quota.status, 502); assert.equal((await quota.json()).code, 'limited'); assert.deepEqual(logs, [{ ok: false, limit: true, code: 'quota' }]);
  // an ordinary failure that never reached the cloud logs nothing; one that may have (timed out) logs without a limit
  logs.length = 0;
  const nonzero = await cloudProGenerate(BODY, undefined, { run: (async () => { throw new ShortcutRunError('nonzero-exit', 'The shortcut failed', runResult({ outcome: 'nonzero-exit', text: null, exitCode: 1, stderr: 'no such shortcut' })); }) as never, log, limited: async () => false });
  assert.equal(nonzero.status, 502); assert.ok(logs.every(l => !l.limit));
  logs.length = 0;
  const slow = await cloudProGenerate(BODY, undefined, { run: (async () => { throw new ShortcutRunError('timed-out', 'It took too long', runResult({ outcome: 'timed-out', text: null, stderr: '' })); }) as never, log, limited: async () => false });
  assert.equal(slow.status, 502); assert.deepEqual(logs, [{ ok: false, limit: false, code: 'timed-out' }], 'it may have reached Apple: logged, not as a limit');
  // Stop: an aborted run is an AbortError, not a refusal
  const ac = new AbortController(); ac.abort();
  await assert.rejects(() => cloudProGenerate(BODY, ac.signal, { run: (async () => { throw new ShortcutRunError('cancelled', 'Cancelled', runResult({ outcome: 'cancelled', text: null })); }) as never, log, limited: async () => false }), (e: Error) => e.name === 'AbortError');
});

await provesAsync({ ...C, id: 'v6887.s2.d1.the_private_cloud_responder_answers_through_cloud_pro_with_the_same_prompt', sourceRef: "qwenResponder.ts transport 'cloud-pro' → cloudPro.generate / readiness" }, async () => {
  const urls: string[] = []; let sent: { requestId: string; messages: Array<{ role: string; content: string }> } | null = null;
  const fetchImpl = (async (url: string) => { urls.push(String(url)); return new Response('{}', { status: 404 }); }) as typeof fetch;
  const generate = async (body: typeof BODY) => { sent = body; return new Response([{ type: 'started', identity: CLOUD_PRO_IDENTITY }, { type: 'text', text: 'Try a cut around 300 Hz.' }, { type: 'metrics' }, { type: 'completed' }].map(p => JSON.stringify({ requestId: body.requestId, ...p })).join('\n') + '\n', { status: 200 }); };
  const pro = createQwenResponder({ fetchImpl, transport: 'cloud-pro', pollMs: 1, cloudPro: { generate, readiness: async () => ({ ready: true }) } });
  await pro.prepare!(new AbortController().signal);
  const said: string[] = [];
  const out = await pro.respond('Why is my mix muddy, and is it raining in Lisbon?', { hostRead: 'Answer from the web passages.', hostData: { text: '[W1] Lisbon: light rain today.', items: [] }, memory: { full: { text: 'Ty mixes in Logic.', ids: ['m1'] }, compact: { text: '', ids: [] } }, onText: (t: string) => said.push(t) } as unknown as TaiResponderContext);
  assert.equal(out, 'Try a cut around 300 Hz.'); assert.equal(said.join(''), 'Try a cut around 300 Hz.', 'the whole reply arrives as the stream\'s text');
  const all = sent!.messages.map(m => m.content).join('\n');
  assert.match(all, /\[W1\] Lisbon: light rain today\./, 'what LocAI read goes in, as the private cloud gets it'); assert.match(all, /Ty mixes in Logic\./, 'memory goes in');
  assert.ok(!urls.some(u => u.includes('/launcher/tai/')), 'no launcher route is asked: a shortcut has no worker');
  // not ready: prepare says why (the deep seat reads it as "Cloud Pro cannot")
  const off = createQwenResponder({ fetchImpl, transport: 'cloud-pro', pollMs: 1, cloudPro: { generate, readiness: async () => ({ ready: false as const, why: 'not-set-up' as const, reason: 'Cloud Pro is not on this Mac.' }) } });
  await assert.rejects(() => off.prepare!(new AbortController().signal), /Cloud Pro is not on this Mac\./);
  // a refusal (limited) is a failed request the responder throws, so the chart goes on
  const refused = createQwenResponder({ fetchImpl, transport: 'cloud-pro', pollMs: 1, cloudPro: { generate: async () => new Response(JSON.stringify({ code: 'limited' }), { status: 503 }), readiness: async () => ({ ready: true }) } });
  await refused.prepare!(new AbortController().signal);
  await assert.rejects(() => refused.respond('Why?', { onText: () => {} } as unknown as TaiResponderContext));
});

finishEvidenceSuite('v6.8.8.7 s2 Gate D1: Cloud Pro as a deep answerer (text bound, readiness, the stream, limits, the responder transport)');
