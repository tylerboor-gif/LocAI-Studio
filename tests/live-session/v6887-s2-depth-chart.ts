// v6.8.8.7 session 2, Gate D1-D4: the depth chart. Who answers a deep turn when Apple's private cloud cannot. Real chooseDeep and
// createDeepSeat with stand-in brains (private cloud, Cloud Pro, Qwen) and an injected offer; made-up questions; every time is
// passed in; nothing reads today's date or the network. $0.
// Proves: chooseDeep's table (the private cloud, Qwen, and `none` for cloud-off / limited / serve-down); a limited private cloud
// goes to Cloud Pro with its one switch line before its first words (and no second line next turn), route deepBrain cloud-pro
// deepWhy limited; an error before any word goes to Cloud Pro too; Cloud Pro failing makes her ask (offer retry true for an
// error, false for a limit); "Ask me" never asks Cloud Pro; "Cloud Pro, then Qwen" ends on Qwen with the line; back on the
// private cloud says so once; zero egress touches neither the private cloud nor Cloud Pro; his Qwen pick goes to Qwen; the
// private cloud's status is read each deep turn and a failed call makes the next turn read it again; Apple on device is never asked.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { chooseDeep, createDeepSeat, switchLine, askLine, QWEN_LOADING_LINE } from '../../src/utils/tai/brains/deepSeat';
import type { DeepFallback } from '../../src/utils/tai/brains/deepChoice';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const UNTIL = new Date(2026, 10, 28, 16, 30).getTime();   // a fixed made-up clock
const base = { setting: 'pcc' as const, text: 'Why does my mix sound muddy in the low mids?', context: {}, preference: 'automatic' as const, limited: false, pccReady: true, cloudAllowed: true };

proves({ ...C, id: 'v6887.s2.d2.choose_deep_table', sourceRef: 'brains/deepSeat.ts chooseDeep' }, () => {
  assert.deepEqual(chooseDeep(base), { brain: 'pcc', why: 'private-cloud' });
  assert.deepEqual(chooseDeep({ ...base, setting: 'qwen' }), { brain: 'qwen', why: 'setting' });
  assert.deepEqual(chooseDeep({ ...base, preference: 'qwen-first' }), { brain: 'qwen', why: 'qwen-first' });
  assert.deepEqual(chooseDeep({ ...base, context: { deepPick: 'qwen' } }), { brain: 'qwen', why: 'chosen-qwen' }, 'his pick');
  assert.deepEqual(chooseDeep({ ...base, text: 'Ask Qwen why my mix is muddy.' }), { brain: 'qwen', why: 'asked-qwen' });
  assert.deepEqual(chooseDeep({ ...base, context: { routeRequest: 'qwen' } }), { brain: 'qwen', why: 'asked-qwen' });
  assert.deepEqual(chooseDeep({ ...base, context: { routeIntent: 'look' } }), { brain: 'pcc', why: 'image' });
  assert.deepEqual(chooseDeep({ ...base, image: true, limited: true }), { brain: 'pcc', why: 'image' }, 'a picture goes to its own responder whatever the limit');
  assert.deepEqual(chooseDeep({ ...base, cloudAllowed: false }), { brain: 'none', why: 'cloud-off' }, 'zero egress: the chart decides, never Apple on device');
  assert.deepEqual(chooseDeep({ ...base, limited: true }), { brain: 'none', why: 'limited' });
  assert.deepEqual(chooseDeep({ ...base, pccReady: false }), { brain: 'none', why: 'serve-down' });
  assert.deepEqual(chooseDeep({ ...base, limited: true, cloudAllowed: false }), { brain: 'none', why: 'cloud-off' }, 'cloud off is said before the limit');
  assert.deepEqual(chooseDeep({ ...base, limited: true, setting: 'qwen' }), { brain: 'qwen', why: 'setting' }, 'Qwen in the seat is untouched by the private cloud\'s limit');
});

proves({ ...C, id: 'v6887.s2.d2.her_lines_say_who_answers_and_what_he_may_do', sourceRef: 'brains/deepSeat.ts switchLine, askLine' }, () => {
  assert.match(switchLine('cloud-pro', 'limited', UNTIL), /private cloud is at its limit until about .*, so Cloud Pro is answering\.$/);
  assert.equal(switchLine('cloud-pro', 'pcc-error', null), "Apple's private cloud didn't answer that, so Cloud Pro is answering.");
  assert.equal(switchLine('qwen', 'serve-down', null), "Apple's private cloud isn't running right now, so Qwen is answering on this Mac.");
  assert.equal(switchLine('pcc', null, null), "Apple's private cloud is answering again.");
  assert.match(askLine('pcc-error', null, { cloudProTried: true, retry: true }), /Cloud Pro couldn't answer either.*try again, or have Qwen answer/);
  assert.doesNotMatch(askLine('limited', UNTIL, { cloudProTried: false, retry: false }), /try again|Cloud Pro/i, 'a limit offers no try-again and names no Cloud Pro that was not tried');
  assert.match(askLine('limited', UNTIL, { cloudProTried: false, retry: false }), /ask again after about /, 'it says when to ask again');
});

type Opt = { pccFails?: 'before' | 'after'; pccPrepareFailsOnce?: boolean; proFails?: boolean; proUnavailable?: boolean };
function brains(o: Opt = {}) {
  const calls: string[] = []; let prepareFailed = false;
  const responder = (name: 'pcc' | 'pro' | 'qwen' | 'apple'): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name },
    async availability() { calls.push(`${name}:availability`); return name === 'pro' && o.proUnavailable ? { available: false, reason: 'not set up' } : { available: true }; },
    async prepare() { calls.push(`${name}:prepare`); if (name === 'pcc' && o.pccPrepareFailsOnce && !prepareFailed) { prepareFailed = true; throw new Error('fm serve is failed.'); } },
    async close() { calls.push(`${name}:close`); },
    async respond(_t, c) {
      calls.push(`${name}:respond`);
      if (name === 'pcc' && o.pccFails === 'before') throw new Error("Apple's private cloud did not answer (http-500).");
      if (name === 'pro' && o.proFails) throw new Error('Cloud Pro did not answer (timed-out).');
      c.onText?.(`${name} says hi`);
      if (name === 'pcc' && o.pccFails === 'after') throw new Error('stream-ended-early');
      return `${name} says hi`;
    } });
  return { calls, pcc: responder('pcc'), pro: responder('pro'), qwen: responder('qwen'), apple: responder('apple') };
}
type Offer = { text: string; retry: boolean; until?: number | null };
const ctx = (routes: Array<Record<string, unknown>>, said: string[], extra: Partial<TaiResponderContext> = {}): TaiResponderContext => ({ onRoute: r => routes.push(r as Record<string, unknown>), onText: t => said.push(t), ...extra } as TaiResponderContext);
function seatOf(b: ReturnType<typeof brains>, f: { fallback?: DeepFallback; limit?: () => number | null; cloudAllowed?: () => boolean; noPro?: boolean } = {}) {
  const offers: Offer[] = [];
  // `apple` is not a dependency any more: it is passed anyway so a call to it would show.
  const seat = createDeepSeat({ pcc: b.pcc, qwen: b.qwen, ...(f.noPro ? {} : { cloudPro: b.pro }), apple: b.apple, setting: () => 'pcc', fallback: () => f.fallback ?? 'cloud-pro-ask',
    limit: async () => f.limit?.() ?? null, cloudAllowed: f.cloudAllowed ?? (() => true), offer: o => { offers.push(o); } } as never);
  return { seat, offers };
}
const noApple = (b: ReturnType<typeof brains>) => assert.ok(!b.calls.some(c => c.startsWith('apple:')), `Apple on device was never asked: ${b.calls.join(',')}`);
const said1 = async (seat: TaiResponder, text: string, extra: Partial<TaiResponderContext> = {}) => { const routes: Array<Record<string, unknown>> = [], said: string[] = []; const out = await seat.respond(text, ctx(routes, said, extra)); return { out, routes, said }; };

await provesAsync({ ...C, id: 'v6887.s2.d2.limited_goes_to_cloud_pro_with_one_line_and_no_second', sourceRef: 'brains/deepSeat.ts whenPccCannot' }, async () => {
  const b = brains(); const { seat } = seatOf(b, { limit: () => UNTIL });
  const t1 = await said1(seat, 'Why is my mix muddy?');
  assert.match(t1.said[0]!, /^Apple's private cloud is at its limit until about .*, so Cloud Pro is answering\. $/, 'the switch line comes first');
  assert.equal(t1.said[1], 'pro says hi', 'then Cloud Pro\'s words');
  assert.equal(t1.out, `${t1.said[0]}pro says hi`);
  assert.ok(t1.routes.some(r => r.deepBrain === 'cloud-pro' && r.deepWhy === 'limited'), 'the route says Cloud Pro answered, and why');
  assert.ok(t1.routes.some(r => (r.host as { kind?: string } | undefined)?.kind === 'status'), 'the line is LocAI\'s own words (host-marked)');
  assert.ok(!b.calls.includes('pcc:respond') && !b.calls.includes('qwen:respond'), 'nothing was sent to the limited private cloud, and Qwen was not loaded');
  const t2 = await said1(seat, 'And the high end?');
  assert.deepEqual(t2.said, ['pro says hi'], 'a second limited turn says no line');
  assert.equal(t2.out, 'pro says hi');
  assert.equal(seat.lastBrain, 'cloud-pro'); noApple(b);
});

await provesAsync({ ...C, id: 'v6887.s2.d2.an_error_before_any_word_goes_to_cloud_pro_and_after_words_nothing_twice', sourceRef: 'brains/deepSeat.ts respond catch' }, async () => {
  let b = brains({ pccFails: 'before' }); const { seat } = seatOf(b);
  const t = await said1(seat, 'Why is my mix muddy?');
  assert.match(t.out, /^Apple's private cloud didn't answer that, so Cloud Pro is answering\. pro says hi$/);
  assert.ok(t.routes.some(r => r.deepBrain === 'cloud-pro' && r.deepWhy === 'pcc-error' && /http-500/.test(String(r.deepError))));
  noApple(b);
  b = brains({ pccFails: 'after' }); const s2 = seatOf(b).seat;
  await assert.rejects(() => s2.respond('Why?', ctx([], [])), /stream-ended-early/);
  assert.ok(!b.calls.includes('pro:respond') && !b.calls.includes('qwen:respond'), 'words were out: nothing answers again');
});

await provesAsync({ ...C, id: 'v6887.s2.d2.cloud_pro_failing_makes_her_ask_and_the_offer_says_whether_retry_is_real', sourceRef: 'brains/deepSeat.ts whenPccCannot (offer)' }, async () => {
  // an error: trying again is real
  let b = brains({ pccFails: 'before', proFails: true }); let { seat, offers } = seatOf(b);
  let t = await said1(seat, 'Why is my mix muddy?');
  assert.ok(t.routes.some(r => r.answeredBy === 'none' && r.deepAsked === true && (r.host as { whole?: boolean } | undefined)?.whole === true && typeof r.cloudProError === 'string'), 'the route says she asked, whole line host-marked, with Cloud Pro\'s error');
  assert.equal(t.out, t.said[0]); assert.match(t.out, /Cloud Pro couldn't answer either/);
  assert.deepEqual(offers, [{ text: 'Why is my mix muddy?', retry: true, until: null, paid: null }], 'the offer holds his question, retry real');
  assert.equal(seat.lastBrain, null);
  // a limit: nothing is sent until its wait has passed, so retry is not offered
  b = brains({ proFails: true }); ({ seat, offers } = seatOf(b, { limit: () => UNTIL }));
  t = await said1(seat, 'Why is my mix muddy?');
  assert.deepEqual(offers, [{ text: 'Why is my mix muddy?', retry: false, until: UNTIL, paid: null }]);
  assert.ok(!b.calls.includes('pcc:respond'));
  // no Cloud Pro at all (not wired): the same ask, without naming it
  b = brains(); ({ seat, offers } = seatOf(b, { limit: () => UNTIL, noPro: true }));
  t = await said1(seat, 'Why is my mix muddy?');
  assert.doesNotMatch(t.out, /Cloud Pro/); assert.equal(offers.length, 1);
  // Cloud Pro not set up is skipped without being run
  b = brains({ pccFails: 'before', proUnavailable: true }); ({ seat, offers } = seatOf(b));
  await said1(seat, 'Why is my mix muddy?');
  assert.ok(!b.calls.includes('pro:respond'), 'an unavailable Cloud Pro is not run'); assert.equal(offers[0]?.retry, true);
  noApple(b);
});

await provesAsync({ ...C, id: 'v6887.s2.d2.ask_me_never_calls_cloud_pro_and_cloud_pro_then_qwen_ends_on_qwen', sourceRef: 'brains/deepSeat.ts whenPccCannot (fallback)' }, async () => {
  let b = brains(); let { seat, offers } = seatOf(b, { fallback: 'ask', limit: () => UNTIL });
  let t = await said1(seat, 'Why is my mix muddy?');
  assert.ok(!b.calls.some(c => c.startsWith('pro:')), '"Ask me": Cloud Pro is not even checked'); assert.ok(t.routes.some(r => r.deepAsked === true)); assert.equal(offers.length, 1);
  assert.ok(!b.calls.includes('qwen:respond'));
  b = brains({ proFails: true }); ({ seat, offers } = seatOf(b, { fallback: 'cloud-pro-qwen', limit: () => UNTIL }));
  t = await said1(seat, 'Why is my mix muddy?');
  assert.match(t.out, /^Apple's private cloud is at its limit until about .*, so Qwen is answering on this Mac\. /, 'the line is said once before Qwen');
  assert.ok(t.out.includes(QWEN_LOADING_LINE) && t.out.endsWith('qwen says hi'));
  assert.ok(t.routes.some(r => r.deepBrain === 'qwen' && r.deepWhy === 'limited')); assert.equal(offers.length, 0, 'no question to him: Qwen answered');
  const t2 = await said1(seat, 'And the lows?');
  assert.equal(t2.out, 'qwen says hi', 'a second turn says no line'); noApple(b);
});

await provesAsync({ ...C, id: 'v6887.s2.d2.back_on_the_private_cloud_says_so_once', sourceRef: 'brains/deepSeat.ts respond (switchLine pcc)' }, async () => {
  const b = brains(); let limited: number | null = UNTIL; const { seat } = seatOf(b, { limit: () => limited });
  await said1(seat, 'Why is my mix muddy?');
  limited = null;
  const back = await said1(seat, 'And the lows?');
  assert.equal(back.said[0], "Apple's private cloud is answering again. ", 'one line, with its first words'); assert.equal(back.said[1], 'pcc says hi');
  assert.ok(back.routes.some(r => r.deepBrain === 'pcc' && r.deepWhy === 'private-cloud'));
  const again = await said1(seat, 'And the highs?');
  assert.deepEqual(again.said, ['pcc says hi'], 'not said again'); noApple(b);
});

await provesAsync({ ...C, id: 'v6887.s2.d2.zero_egress_never_touches_the_private_cloud_or_cloud_pro', sourceRef: 'brains/deepSeat.ts (cloudAllowed)' }, async () => {
  let b = brains(); let { seat, offers } = seatOf(b, { cloudAllowed: () => false });
  await seat.prepare!(new AbortController().signal);
  const t = await said1(seat, 'Why is my mix muddy?');
  assert.ok(!b.calls.some(c => c.startsWith('pcc:') || c.startsWith('pro:')), `neither the private cloud nor Cloud Pro was touched: ${b.calls.join(',')}`);
  assert.match(t.out, /^Nothing may leave this Mac right now/); assert.deepEqual(offers.map(o => o.retry), [false], 'trying the cloud again is not offered');
  b = brains(); ({ seat } = seatOf(b, { cloudAllowed: () => false, fallback: 'cloud-pro-qwen' }));
  const q = await said1(seat, 'Why is my mix muddy?');
  assert.ok(q.out.endsWith('qwen says hi')); assert.ok(!b.calls.some(c => c.startsWith('pcc:') || c.startsWith('pro:')));
  const av = await seat.availability!(); assert.equal(av.available, true);
  noApple(b);
});

await provesAsync({ ...C, id: 'v6887.s2.d2.his_pick_of_qwen_goes_to_qwen', sourceRef: 'brains/deepSeat.ts chooseDeep (deepPick)' }, async () => {
  const b = brains(); const { seat, offers } = seatOf(b);
  const t = await said1(seat, 'Why is my mix muddy?', { deepPick: 'qwen' } as Partial<TaiResponderContext>);
  assert.ok(t.out.endsWith('qwen says hi')); assert.ok(t.routes.some(r => r.deepBrain === 'qwen' && r.deepWhy === 'chosen-qwen'));
  assert.ok(!b.calls.some(c => c.startsWith('pcc:respond') || c.startsWith('pro:')), 'neither the private cloud nor Cloud Pro was asked'); assert.equal(offers.length, 0);
  const t2 = await said1(seat, 'And again?');
  assert.ok(t2.out.endsWith('qwen says hi') === false, 'the pick was for one message: the next turn is the private cloud\'s again');
  noApple(b);
});

await provesAsync({ ...C, id: 'v6887.s2.d4.the_private_clouds_status_is_read_each_turn_and_a_failed_call_makes_the_next_read_it_again', sourceRef: 'brains/deepSeat.ts ensurePcc' }, async () => {
  let b = brains(); let { seat } = seatOf(b);
  await said1(seat, 'One?'); await said1(seat, 'Two?');
  assert.equal(b.calls.filter(c => c === 'pcc:prepare').length, 2, 'prepare ran at the start of each deep turn');
  // a failed status read: this turn goes to Cloud Pro, the next reads again and finds it
  b = brains({ pccPrepareFailsOnce: true }); ({ seat } = seatOf(b));
  const first = await said1(seat, 'One?');
  assert.ok(first.routes.some(r => r.deepWhy === 'serve-down' && r.deepBrain === 'cloud-pro'), 'fm serve down: Cloud Pro answers'); assert.ok(!b.calls.includes('pcc:respond'));
  const second = await said1(seat, 'Two?');
  assert.equal(b.calls.filter(c => c === 'pcc:prepare').length, 2, 'the next turn read the status again');
  assert.ok(second.routes.some(r => r.deepBrain === 'pcc' && r.deepWhy === 'private-cloud'), 'and the private cloud answers again');
  // a failed call forgets "ready": the next turn prepares again before sending
  b = brains({ pccFails: 'before' }); ({ seat } = seatOf(b));
  await said1(seat, 'One?'); const before = b.calls.filter(c => c === 'pcc:prepare').length; await said1(seat, 'Two?');
  assert.equal(b.calls.filter(c => c === 'pcc:prepare').length, before + 1);
  noApple(b);
});

finishEvidenceSuite('v6.8.8.7 s2 Gate D: the depth chart (private cloud, Cloud Pro, Qwen, ask), who is limited, no Apple on device');
