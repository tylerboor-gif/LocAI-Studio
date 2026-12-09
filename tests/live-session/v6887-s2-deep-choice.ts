// v6.8.8.7 session 2, Gate D2: the standing choice and the offer (brains/deepChoice.ts). Every time is passed in; the host is a
// stand-in; nothing reads today's date. $0.
// Proves: the default choice and save/load (an unknown value is refused, an unreadable one reads the default); an offer lasts ten
// minutes; "Try again" becomes real once a limited offer's wait has passed; pickDeep sends his question again through the registered
// host and takeDeepPick gives the pick once; pickDeep('retry') is refused when retry is not real; no host or no offer is refused.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { DEFAULT_DEEP_FALLBACK, DEEP_FALLBACK_KEY, DEEP_FALLBACK_OPTIONS, DEEP_OFFER_MS, clearDeepOffer, currentDeepOffer, deepChoiceRevision, loadDeepFallback, offerDeepChoice, pickDeep, registerDeepChoiceHost, resetDeepChoiceForTests, saveDeepFallback, subscribeDeepChoice, takeDeepPick } from '../../src/utils/tai/brains/deepChoice';
import { taiPrefSet } from '../../src/utils/tai/prefsStore';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = new Date(2026, 10, 28, 15, 0).getTime();   // a fixed made-up clock
const MIN = 60_000;
const flush = () => new Promise<void>(r => setTimeout(r, 5));

proves({ ...C, id: 'v6887.s2.d2.the_standing_choice_defaults_saves_and_refuses_what_it_does_not_know', sourceRef: 'brains/deepChoice.ts loadDeepFallback, saveDeepFallback' }, () => {
  resetDeepChoiceForTests();
  assert.equal(DEFAULT_DEEP_FALLBACK, 'cloud-pro-ask'); assert.deepEqual(DEEP_FALLBACK_OPTIONS.map(o => o.value), ['ask', 'cloud-pro-ask', 'cloud-pro-qwen']);
  try {
    taiPrefSet(DEEP_FALLBACK_KEY, ''); assert.equal(loadDeepFallback(), 'cloud-pro-ask', 'nothing saved: the default');
    let heard = 0; const off = subscribeDeepChoice(() => { heard++; }); const rev = deepChoiceRevision();
    saveDeepFallback('cloud-pro-qwen'); assert.equal(loadDeepFallback(), 'cloud-pro-qwen'); assert.ok(deepChoiceRevision() > rev && heard >= 1, 'a reader is told');
    saveDeepFallback('ask'); assert.equal(loadDeepFallback(), 'ask');
    saveDeepFallback('banana' as never); assert.equal(loadDeepFallback(), 'ask', 'an unknown value is refused, the earlier choice stands');
    taiPrefSet(DEEP_FALLBACK_KEY, 'banana'); assert.equal(loadDeepFallback(), 'cloud-pro-ask', 'a stored unknown value reads the default');
    off();
  } finally { taiPrefSet(DEEP_FALLBACK_KEY, ''); }
});

proves({ ...C, id: 'v6887.s2.d2.an_offer_lasts_ten_minutes_and_try_again_becomes_real_after_the_wait', sourceRef: 'brains/deepChoice.ts offerDeepChoice, currentDeepOffer' }, () => {
  resetDeepChoiceForTests();
  assert.equal(currentDeepOffer(T0), null, 'no offer to start with');
  offerDeepChoice({ text: 'Why is my mix muddy?', retry: true, until: null }, T0);
  assert.deepEqual(currentDeepOffer(T0 + MIN), { text: 'Why is my mix muddy?', retry: true, until: null, at: T0 });
  assert.ok(currentDeepOffer(T0 + 10 * MIN - 1), 'still there just inside ten minutes'); assert.equal(DEEP_OFFER_MS, 10 * MIN);
  assert.equal(currentDeepOffer(T0 + 10 * MIN), null, 'gone at ten minutes'); assert.equal(currentDeepOffer(T0), null, 'and gone stays gone');
  // a limited offer: no Try again until its wait has passed
  const until = T0 + 4 * MIN;
  offerDeepChoice({ text: 'Why?', retry: false, until }, T0);
  assert.equal(currentDeepOffer(until - 1)!.retry, false, 'before the wait passes');
  assert.equal(currentDeepOffer(until)!.retry, true, 'once its wait has passed, trying again is real'); assert.equal(currentDeepOffer(until)!.text, 'Why?');
  assert.equal(currentDeepOffer(T0 + 10 * MIN), null);
  // a limited offer with no known time stays without Try again
  offerDeepChoice({ text: 'Why?', retry: false }, T0); assert.equal(currentDeepOffer(T0 + 5 * MIN)!.retry, false);
  clearDeepOffer(); assert.equal(currentDeepOffer(T0), null);
});

await provesAsync({ ...C, id: 'v6887.s2.d2.a_pick_sends_his_question_again_through_the_host_and_is_taken_once', sourceRef: 'brains/deepChoice.ts pickDeep, takeDeepPick, registerDeepChoiceHost' }, async () => {
  resetDeepChoiceForTests();
  const sent: string[] = [];
  assert.equal(pickDeep('qwen', T0), false, 'no offer, no host: nothing to send');
  offerDeepChoice({ text: 'Why is my mix muddy?', retry: true, until: null }, T0);
  assert.equal(pickDeep('qwen', T0 + MIN), false, 'an offer but no host: refused'); assert.ok(currentDeepOffer(T0 + MIN), 'and the offer stays');
  registerDeepChoiceHost({ resend: t => { sent.push(t); } });
  assert.equal(pickDeep('qwen', T0 + MIN), true); await flush();
  assert.deepEqual(sent, ['Why is my mix muddy?'], 'his question went again through the host');
  assert.equal(currentDeepOffer(T0 + MIN), null, 'the offer is spent');
  assert.equal(takeDeepPick(T0 + MIN), 'qwen'); assert.equal(takeDeepPick(T0 + MIN), null, 'taken once');
  assert.equal(pickDeep('qwen', T0 + MIN), false, 'and with no offer left, nothing more is sent'); await flush(); assert.equal(sent.length, 1);
  // retry: real offers allow it; the pick is 'retry'
  offerDeepChoice({ text: 'And the lows?', retry: true }, T0);
  assert.equal(pickDeep('retry', T0), true); await flush(); assert.equal(sent.at(-1), 'And the lows?'); assert.equal(takeDeepPick(T0), 'retry');
  // retry refused when it is not real; the offer stays for Ask Qwen
  offerDeepChoice({ text: 'And the highs?', retry: false, until: T0 + 4 * MIN }, T0);
  assert.equal(pickDeep('retry', T0 + MIN), false, 'Try again is refused while the private cloud is limited'); await flush(); assert.equal(sent.length, 2); assert.equal(takeDeepPick(T0 + MIN), null);
  assert.ok(currentDeepOffer(T0 + MIN), 'the offer stays');
  assert.equal(pickDeep('retry', T0 + 4 * MIN), true, 'after the wait it is allowed'); await flush(); assert.equal(sent.at(-1), 'And the highs?');
  // a pick is forgotten after ten minutes unread
  takeDeepPick(T0 + 4 * MIN);
  offerDeepChoice({ text: 'Q', retry: true }, T0); pickDeep('qwen', T0); assert.equal(takeDeepPick(T0 + DEEP_OFFER_MS), null, 'a pick nobody read in ten minutes is gone');
  // a host that throws or rejects never breaks the pill
  registerDeepChoiceHost({ resend: () => { throw new Error('composer closed'); } }); offerDeepChoice({ text: 'Q2', retry: true }, T0);
  assert.equal(pickDeep('qwen', T0), true); await flush();
  registerDeepChoiceHost(null); resetDeepChoiceForTests();
});

finishEvidenceSuite('v6.8.8.7 s2 Gate D2: the standing choice, the offer and his pick');
