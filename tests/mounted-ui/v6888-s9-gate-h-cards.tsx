// v6.8.8.8 session 9, Gates H1 and H2 mounted: the typing card (TaiRetrievalApprovals with a pending tai_hands_type request) and the Abilities cards
// (HandsAbilities: "Typing in your apps" and "Apps she never touches"). The real components, the real hands prefs and approvals broker. Made-up text.
// No launcher, no Mac, no network. $0.
// Proves: H2.3 the typing card renders the exact app and the exact text, and Decline settles it not approved, "Type it" approved with the same args;
// H2.3 the pill starts on "Ask first" and a click moves it to "On her own" and back; H2.4 the card shows the four seeds as always on, an added app
// shows with a remove button, and removing it takes it off the list while the seeds stay.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiRetrievalApprovals } from '../../src/components/TaiRetrievalApprovals';
import { TypingPill, NeverTouchCard } from '../../src/components/HandsAbilities';
import { requestToolApproval, getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import { TYPING_REVIEW_TOOL, typingChoice, resetAppHandsForTests, neverTouchBundles, neverTouchAdded } from '../../src/utils/tai/hands/appHands';
import { taiPrefSet } from '../../src/utils/tai/prefsStore';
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
const TEXT = 'A made-up line to type,\nwith a second line and an "odd" <b>mark</b>.';

await provesAsync({ ...C, id: 'v6888.s9.h2.3a.the_typing_card_renders_the_exact_app_and_text_and_its_buttons_settle_the_request', sourceRef: 'TaiRetrievalApprovals.tsx (data-tai-typing-review, data-tai-typing-text, data-tai-typing-approve)' }, async () => {
  const m = await mount(<TaiRetrievalApprovals />);
  try {
    let answer: unknown = null;
    await act(async () => { void requestToolApproval({ name: TYPING_REVIEW_TOOL, args: { app: 'TextEdit', text: TEXT }, provider: 'tai-local', providerLabel: 'TIA · type in TextEdit on this Mac' }).then(a => { answer = a; }); await settle(); });
    const card = document.querySelector(`[data-tai-typing-review]`) as HTMLElement | null; assert.ok(card, 'the typing card is up');
    assert.match(card!.querySelector('strong')!.textContent ?? '', /^Type this in TextEdit\?$/, 'it names the app');
    assert.equal((card!.querySelector('[data-tai-typing-text]') as HTMLElement).textContent, TEXT, 'the text is shown exactly, as text (no markup made of it)');
    assert.equal(card!.querySelector('b'), null, 'the odd mark is text, not an element');
    assert.equal(card!.querySelector('input, textarea'), null, 'read-only: nothing on the card edits the text');
    await click(card!.querySelectorAll('.toolcard-btn')[0]!);   // Decline
    assert.deepEqual(answer, { approved: false, args: { app: 'TextEdit', text: TEXT } }); assert.equal(getPendingApprovals().length, 0);
    answer = null;
    await act(async () => { void requestToolApproval({ name: TYPING_REVIEW_TOOL, args: { app: 'TextEdit', text: TEXT }, provider: 'tai-local', providerLabel: 'x' }).then(a => { answer = a; }); await settle(); });
    await click(document.querySelector('[data-tai-typing-approve]'));
    assert.deepEqual(answer, { approved: true, args: { app: 'TextEdit', text: TEXT } }, 'his yes carries the same app and text');
  } finally { await act(async () => { for (const r of getPendingApprovals()) settleApproval(r.id, { approved: false, args: r.args }); }); await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6888.s9.h2.3b.the_typing_pill_starts_on_ask_first_and_moves_to_on_her_own_and_back', sourceRef: 'HandsAbilities.tsx TypingPill (Segmented), appHands.ts typingChoice/setTypingChoice' }, async () => {
  resetAppHandsForTests();
  const m = await mount(<TypingPill />);
  try {
    const seg = (id: string) => m.host.querySelector(`[data-segment="${id}"]`) as HTMLElement;
    assert.equal(m.host.querySelector('[data-tai-typing-pill]')?.querySelector('.ui-card-title, h3, strong')?.textContent?.includes('Typing in your apps') ?? m.host.textContent!.includes('Typing in your apps'), true, 'titled "Typing in your apps"');
    assert.equal(seg('ask').getAttribute('aria-checked'), 'true', 'starts on Ask first'); assert.equal(seg('ask').textContent, 'Ask first'); assert.equal(typingChoice(), 'ask');
    assert.match(m.host.textContent!, /a card shows exactly the text and the app/);
    await click(seg('free')); assert.equal(typingChoice(), 'free'); assert.equal(seg('free').getAttribute('aria-checked'), 'true'); assert.equal(seg('free').textContent, 'On her own');
    assert.match(m.host.textContent!, /She types what you ask/);
    await click(seg('ask')); assert.equal(typingChoice(), 'ask');
  } finally { await m.unmount(); resetAppHandsForTests(); }
});

await provesAsync({ ...C, id: 'v6888.s9.h2.4b.the_never_touch_card_shows_the_four_seeds_as_always_on_and_an_added_app_can_be_removed', sourceRef: 'HandsAbilities.tsx NeverTouchCard (PillGroup), appHands.ts neverTouchSeeds/removeNeverTouch' }, async () => {
  resetAppHandsForTests(); taiPrefSet('locai:tai:hands-apps:v1', JSON.stringify({ version: 1, typing: 'ask', neverTouch: [{ bundleId: 'com.example.Diary', name: 'Diary' }] }));
  const m = await mount(<NeverTouchCard />);
  try {
    const pill = (id: string) => m.host.querySelector(`[data-pill="${id}"]`) as HTMLElement | null;
    for (const [id, name] of [['com.apple.Passwords', 'Passwords'], ['com.apple.keychainaccess', 'Keychain Access'], ['com.apple.systempreferences', 'System Settings'], ['com.apple.Terminal', 'Terminal']] as const) {
      assert.ok(pill(id), `${name} is on the list`); assert.equal(pill(id)!.textContent, name);
      await click(pill(id)); assert.match(m.host.querySelector('[role="region"]')!.textContent ?? '', new RegExp(`She never reads or touches ${name}, whatever this list says`));
      assert.equal(m.host.querySelector('[data-tai-never-touch-remove]'), null, `${name} has no remove button: always on`); await click(pill(id));
    }
    assert.ok(pill('com.example.Diary'), 'his added app is a pill'); await click(pill('com.example.Diary'));
    assert.equal(neverTouchBundles().includes('com.example.Diary'), true);
    await click(m.host.querySelector('[data-tai-never-touch-remove="com.example.Diary"]'));
    assert.deepEqual(neverTouchAdded(), [], 'removed'); assert.equal(pill('com.example.Diary'), null, 'its pill is gone');
    assert.equal(neverTouchBundles().length, 4, 'the four seeds stay'); for (const id of ['com.apple.Passwords', 'com.apple.Terminal']) assert.ok(pill(id));
    assert.ok(m.host.querySelector('[data-tai-never-touch-add]'), 'and he can add another');
  } finally { await m.unmount(); resetAppHandsForTests(); }
});

finishEvidenceSuite('v6.8.8.8 s9 Gates H1 and H2 mounted: the typing card and the Abilities cards');
