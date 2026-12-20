// v6.8.8.10 session 1, Gate B mounted: the "Pressing in your apps" card (HandsAbilities PressingPill) shows what the Activity Ledger
// says of her presses (data-tai-press-trust, data-earned) and a row each for sending and deleting (data-tai-relax). The real component,
// the real hands prefs; Activity is an in-memory stand-in with made-up entries and fixed timestamps. No launcher, no Mac. $0.
// Proves: B6 the trust line and the two rows show, both on Ask first; with no presses a switch to "On her own" is stored at once
// (relaxChoice 'free', the settings read it) and back; the rows are their own (sending does not move deleting, nor the pressing pill);
// B7 ten clean presses read as earned and nine do not, and an earned count changes no pill.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PressingPill, trustLine } from '../../src/components/HandsAbilities';
import { relaxChoice, pressingChoice, relaxedKinds, resetAppHandsForTests, pressTrust } from '../../src/utils/tai/hands/appHands';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(); }); };
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(60); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const ledger = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, capabilityId: 'hands.app.press', status: 'ran', createdAt: 1_000 + i, outcome: null, events: [], evidence: { outcome: 'done' } }));
const withLedger = (entries: unknown[]) => setActivityTransportForTests((async () => Response.json({ entries })) as typeof fetch);

await provesAsync({ ...C, id: 'v68810.s1.b6.the_pressing_card_shows_the_trust_line_and_a_row_each_for_sending_and_deleting_and_a_switch_is_stored_at_once', sourceRef: 'HandsAbilities.tsx PressingPill (data-tai-press-trust, data-tai-relax); appHands.ts relaxChoice/setRelaxChoice' }, async () => {
  resetAppHandsForTests(); withLedger([]);
  const m = await mount(<PressingPill />);
  try {
    const trust = m.host.querySelector('[data-tai-press-trust]') as HTMLElement | null; assert.ok(trust, 'the trust line is there');
    assert.equal(trust!.getAttribute('data-tai-press-trust'), '0/0/0'); assert.equal(trust!.getAttribute('data-earned'), 'no');
    assert.equal(trust!.textContent, trustLine(pressTrust([])), 'the line is the pure one'); assert.match(trust!.textContent!, /0 clean presses · 0 undone · 0 in a row/);
    const row = (k: string) => m.host.querySelector(`[data-tai-relax="${k}"]`) as HTMLElement;
    assert.ok(row('send') && row('delete'), 'a row each for sending and deleting'); assert.match(row('send').textContent!, /Sending/); assert.match(row('delete').textContent!, /Deleting/);
    const seg = (k: string, id: string) => row(k).querySelector(`[data-segment="${id}"]`) as HTMLElement;
    for (const k of ['send', 'delete']) { assert.equal(seg(k, 'ask').textContent, 'Ask first'); assert.equal(seg(k, 'free').textContent, 'On her own'); assert.equal(seg(k, 'ask').getAttribute('aria-checked'), 'true', `${k} starts on Ask first`); }
    assert.equal(relaxChoice('send'), 'ask'); assert.equal(relaxChoice('delete'), 'ask');
    // zero presses: still switchable at once
    await click(seg('delete', 'free'));
    assert.equal(relaxChoice('delete'), 'free', 'Deleting on her own is stored at once'); assert.equal(seg('delete', 'free').getAttribute('aria-checked'), 'true');
    assert.equal(relaxChoice('send'), 'ask', 'sending is its own row'); assert.equal(pressingChoice(), 'ask', 'the pressing pill is its own'); assert.deepEqual(relaxedKinds(), ['delete']);
    assert.match(row('delete').textContent!, /A button that deletes is pressed on her own\./); assert.match(row('send').textContent!, /A button that sends shows its own card first\./);
    await click(seg('send', 'free')); assert.deepEqual(relaxedKinds(), ['send', 'delete']);
    await click(seg('delete', 'ask')); await click(seg('send', 'ask')); assert.deepEqual(relaxedKinds(), []); assert.equal(seg('send', 'ask').getAttribute('aria-checked'), 'true');
  } finally { await m.unmount(); resetAppHandsForTests(); setActivityTransportForTests(null); }
});

await provesAsync({ ...C, id: 'v68810.s1.b7.ten_clean_presses_read_as_earned_nine_do_not_and_the_count_changes_no_pill', sourceRef: 'HandsAbilities.tsx PressingPill trustLine; appHands.ts pressTrust' }, async () => {
  for (const [n, earned] of [[10, 'yes'], [9, 'no']] as const) {
    resetAppHandsForTests(); withLedger(ledger(n));
    const m = await mount(<PressingPill />);
    try {
      const trust = m.host.querySelector('[data-tai-press-trust]') as HTMLElement;
      assert.equal(trust.getAttribute('data-earned'), earned, `${n} presses`); assert.equal(trust.getAttribute('data-tai-press-trust'), `${n}/0/${n}`);
      assert.match(trust.textContent!, new RegExp(`^${n} clean presses · 0 undone`)); assert.equal(/earned: 10 in a row/.test(trust.textContent!), earned === 'yes');
      assert.equal(relaxChoice('send'), 'ask', 'an earned count never changes a pill'); assert.equal(relaxChoice('delete'), 'ask');
    } finally { await m.unmount(); setActivityTransportForTests(null); }
  }
  resetAppHandsForTests();
});

finishEvidenceSuite('v6.8.8.10 s1 Gate B mounted: the pressing card\'s trust line and its sending and deleting rows');
