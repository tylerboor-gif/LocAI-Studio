// v6.8.8.8 session 9, Gates H1 and H2 mounted: the typing card (TaiRetrievalApprovals with a pending tai_hands_type request) and the Abilities cards
// (HandsAbilities: "Typing in your apps" and "Apps she never touches"). The real components, the real hands prefs and approvals broker. Made-up text.
// No launcher, no Mac, no network. $0.
// Proves: H2.3 the typing card renders the exact app and the exact text, and Decline settles it not approved, "Type it" approved with the same args;
// H2.3 the pill starts on "Ask first" and a click moves it to "On her own" and back; H2.4 (s9A B7) the card shows the four seeds and his apps, each with Pause and Take off; the s9A tests prove Pause (hint Paused, carried as a paused
// seed), Hold again, Take off (it leaves; the restore button appears), Put back the four, his own app's Pause and Take off, and the typing line (B9).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiRetrievalApprovals } from '../../src/components/TaiRetrievalApprovals';
import { TypingPill, NeverTouchCard, typingLine } from '../../src/components/HandsAbilities';
import { requestToolApproval, getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import { TYPING_REVIEW_TOOL, typingChoice, resetAppHandsForTests, neverTouchBundles, neverTouchAdded, neverTouchSeeds, neverTouchSeedsOff, neverTouchArgs, handsSettingsSnapshot } from '../../src/utils/tai/hands/appHands';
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

const SEEDS = [['com.apple.Passwords', 'Passwords'], ['com.apple.keychainaccess', 'Keychain Access'], ['com.apple.systempreferences', 'System Settings'], ['com.apple.Terminal', 'Terminal']] as const;
const pillOf = (host: HTMLElement, id: string) => host.querySelector(`[data-pill="${id}"]`) as HTMLElement | null;
const regionText = (host: HTMLElement) => host.querySelector('[role="region"]')?.textContent ?? '';

await provesAsync({ ...C, id: 'v6888.s9.h2.4b.the_never_touch_card_shows_the_four_seeds_and_his_app_each_with_pause_and_take_off', sourceRef: 'HandsAbilities.tsx NeverTouchCard (PillGroup), appHands.ts neverTouchSeeds/removeNeverTouch (s9A B7)' }, async () => {
  resetAppHandsForTests(); taiPrefSet('locai:tai:hands-apps:v1', JSON.stringify({ version: 1, typing: 'ask', neverTouch: [{ bundleId: 'com.example.Diary', name: 'Diary' }] }));
  const m = await mount(<NeverTouchCard />);
  try {
    for (const [id, name] of SEEDS) {
      assert.ok(pillOf(m.host, id), `${name} is on the list`); assert.match(pillOf(m.host, id)!.textContent ?? '', new RegExp(`^${name}`));
      await click(pillOf(m.host, id)); assert.match(regionText(m.host), new RegExp(`She does not read or type in ${name}\\.`));
      assert.equal(m.host.querySelector(`[data-tai-never-touch-pause="${id}"]`)?.textContent, 'Pause', `${name} has a Pause button`);
      assert.equal(m.host.querySelector(`[data-tai-never-touch-remove="${id}"]`)?.textContent, `Take ${name} off the list`, `${name} has a Take off button (the list is his)`);
      await click(pillOf(m.host, id));
    }
    assert.equal(m.host.querySelector('[data-tai-never-touch-restore]'), null, 'nothing taken off: no restore button');
    assert.ok(pillOf(m.host, 'com.example.Diary'), 'his added app is a pill'); await click(pillOf(m.host, 'com.example.Diary'));
    assert.equal(neverTouchBundles().includes('com.example.Diary'), true);
    assert.equal(m.host.querySelector('[data-tai-never-touch-pause="com.example.Diary"]')?.textContent, 'Pause');
    await click(m.host.querySelector('[data-tai-never-touch-remove="com.example.Diary"]'));
    assert.deepEqual(neverTouchAdded(), [], 'removed'); assert.equal(pillOf(m.host, 'com.example.Diary'), null, 'its pill is gone');
    assert.equal(neverTouchBundles().length, 4, 'the four seeds stay'); assert.ok(m.host.querySelector('[data-tai-never-touch-add]'), 'and he can add another');
  } finally { await m.unmount(); resetAppHandsForTests(); }
});

await provesAsync({ ...C, id: 'v6888.s9a.b7.pausing_a_seed_says_paused_and_sends_it_in_paused_seeds_and_holding_it_again_puts_it_back', sourceRef: 'HandsAbilities.tsx NeverTouchCard Pause / Hold again; appHands.ts setNeverTouchPaused, neverTouchArgs' }, async () => {
  resetAppHandsForTests();
  const m = await mount(<NeverTouchCard />);
  try {
    const id = 'com.apple.Terminal';
    await click(pillOf(m.host, id)); await click(m.host.querySelector(`[data-tai-never-touch-pause="${id}"]`));
    assert.equal(pillOf(m.host, id)!.getAttribute('title'), 'Paused', 'the pill\'s hint says Paused');
    assert.deepEqual(neverTouchArgs(), { neverTouch: [], pausedSeeds: [id] }, 'the calls carry it as a paused seed'); assert.equal(neverTouchBundles().includes(id), false, 'no longer held');
    assert.match(regionText(m.host), /Paused: she may read and type in Terminal\. A password or other sensitive field stays off limits\./);
    const hold = m.host.querySelector(`[data-tai-never-touch-pause="${id}"]`); assert.equal(hold?.textContent, 'Hold Terminal again');
    await click(hold);
    assert.equal(pillOf(m.host, id)!.getAttribute('title'), null, 'the hint is gone'); assert.deepEqual(neverTouchArgs(), { neverTouch: [], pausedSeeds: [] }); assert.equal(neverTouchBundles().includes(id), true);
  } finally { await m.unmount(); resetAppHandsForTests(); }
});

await provesAsync({ ...C, id: 'v6888.s9a.b7.taking_a_seed_off_removes_it_and_shows_the_restore_button_and_put_back_the_four_puts_all_four_on', sourceRef: 'HandsAbilities.tsx Take off / Put back the four it started with; appHands.ts removeNeverTouch, restoreNeverTouchSeeds' }, async () => {
  resetAppHandsForTests();
  const m = await mount(<NeverTouchCard />);
  try {
    const id = 'com.apple.Passwords';
    await click(pillOf(m.host, id)); await click(m.host.querySelector(`[data-tai-never-touch-remove="${id}"]`));
    assert.equal(pillOf(m.host, id), null, 'it leaves the list'); assert.equal(neverTouchBundles().includes(id), false); assert.equal(neverTouchSeeds().length, 3); assert.equal(neverTouchSeedsOff(), 1);
    assert.deepEqual(neverTouchArgs().pausedSeeds, [id], 'Senses is told (a seed off is sent with the paused ones)');
    const restore = m.host.querySelector('[data-tai-never-touch-restore]'); assert.equal(restore?.textContent, 'Put back the four it started with');
    // a paused one too: putting the four back puts all four on, none paused
    await click(pillOf(m.host, 'com.apple.Terminal')); await click(m.host.querySelector('[data-tai-never-touch-pause="com.apple.Terminal"]'));
    await click(restore);
    assert.equal(m.host.querySelector('[data-tai-never-touch-restore]'), null, 'the button is gone'); for (const [sid] of SEEDS) assert.ok(pillOf(m.host, sid), sid);
    assert.deepEqual(neverTouchBundles().sort(), SEEDS.map(x => x[0]).sort(), 'all four are held'); assert.deepEqual(neverTouchArgs(), { neverTouch: [], pausedSeeds: [] });
    assert.equal(m.host.querySelector('[title="Paused"]'), null, 'no pill is paused');
    assert.deepEqual(handsSettingsSnapshot(), { typing: 'ask', pressing: 'ask', neverTouch: 4, pausedSeeds: 0 });
  } finally { await m.unmount(); resetAppHandsForTests(); }
});

await provesAsync({ ...C, id: 'v6888.s9a.b7.his_own_app_can_be_paused_and_held_again_and_a_paused_one_is_not_sent_as_never_touch', sourceRef: 'HandsAbilities.tsx NeverTouchCard; appHands.ts setNeverTouchPaused (his app), neverTouchArgs' }, async () => {
  resetAppHandsForTests(); taiPrefSet('locai:tai:hands-apps:v1', JSON.stringify({ version: 1, typing: 'ask', neverTouch: [{ bundleId: 'com.example.Diary', name: 'Diary' }] }));
  const m = await mount(<NeverTouchCard />);
  try {
    const id = 'com.example.Diary';
    assert.deepEqual(neverTouchArgs(), { neverTouch: [id], pausedSeeds: [] });
    await click(pillOf(m.host, id)); await click(m.host.querySelector(`[data-tai-never-touch-pause="${id}"]`));
    assert.equal(pillOf(m.host, id)!.getAttribute('title'), 'Paused', 'the pill\'s hint says Paused'); assert.deepEqual(neverTouchArgs(), { neverTouch: [], pausedSeeds: [] }, 'a paused app of his is not sent: it stays listed');
    assert.deepEqual(neverTouchAdded(), [{ bundleId: id, name: 'Diary', paused: true }], 'and it is still on his list');
    await click(m.host.querySelector(`[data-tai-never-touch-pause="${id}"]`));   // the pill stays open
    assert.deepEqual(neverTouchArgs(), { neverTouch: [id], pausedSeeds: [] }, 'held again');
    await click(m.host.querySelector(`[data-tai-never-touch-remove="${id}"]`));
    assert.deepEqual(neverTouchAdded(), []); assert.equal(m.host.querySelector('[data-tai-never-touch-restore]'), null, 'taking his own off does not offer the four back');
  } finally { await m.unmount(); resetAppHandsForTests(); }
});

await provesAsync({ ...C, id: 'v6888.s9a.b9.the_typing_card_says_she_stops_if_he_moves_the_mouse_or_types_before_she_starts_or_between_parts', sourceRef: 'HandsAbilities.tsx typingLine / TypingPill (both choices)' }, async () => {
  resetAppHandsForTests();
  const m = await mount(<TypingPill />);
  try {
    const stops = 'Move the mouse or type before she starts, or between parts of a long text, and she stops; each part goes in at once.';
    assert.ok(m.host.textContent!.includes(stops), 'on Ask first: the line says it'); assert.match(m.host.textContent!, /a card shows exactly the text and the app/);
    await click(m.host.querySelector('[data-segment="free"]')); assert.ok(m.host.textContent!.includes(stops), 'on On her own: the line says it too');
    assert.equal(typingLine('ask').includes(stops) && typingLine('free').includes(stops), true);
    assert.match(typingLine('free'), /never in an app she never touches/);
  } finally { await m.unmount(); resetAppHandsForTests(); }
});

finishEvidenceSuite('v6.8.8.8 s9 Gates H1 and H2 mounted: the typing card and the Abilities cards');
