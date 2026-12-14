// v6.8.8.8 session 10, Gate H mounted: the press card and the steps card (TaiRetrievalApprovals with a pending tai_hands_press and
// tai_hands_steps request), the "Pressing in your apps" pill (HandsAbilities PressingPill) and the stage's action look
// (TaiCompanion HandsActionOverlay). The real components, the real hands prefs and approvals broker. Made-up text. No launcher, no
// Mac, no network. $0.
// Proves: H4 a press card names the app, its window and exactly the control, says "It sends." (or "It deletes.") for those two
// and nothing of the kind for a plain press, and Decline / "Press it" settle the request with the same args; H5 the steps card
// shows every step in his order (each with its exact app, control or text, the text as text) with one Approve and a Decline, and
// Approve settles it approved with the same steps; H4 the pressing pill shows both choices, starts on "Ask first", and a click
// stores the choice; H7 the action look: a caret for typing, a closing ring with the control's name for pressing, and for "yours"
// the word Yours with no caret and no ring.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiRetrievalApprovals } from '../../src/components/TaiRetrievalApprovals';
import { PressingPill, pressingLine } from '../../src/components/HandsAbilities';
import { HandsActionOverlay } from '../../src/components/tai/TaiCompanion';
import { requestToolApproval, getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import { PRESS_REVIEW_TOOL, HANDS_STEPS_REVIEW_TOOL, PRESSING_PILL, pressingChoice, setPressingChoice, resetAppHandsForTests, handsSettingsSnapshot } from '../../src/utils/tai/hands/appHands';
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
const ask = async (name: string, args: Record<string, unknown>) => { let answer: unknown = null; await act(async () => { void requestToolApproval({ name, args, provider: 'tai-local', providerLabel: 'TIA · on this Mac' }).then(a => { answer = a; }); await settle(); }); return () => answer; };
const clearAll = async () => { await act(async () => { for (const r of getPendingApprovals()) settleApproval(r.id, { approved: false, args: r.args }); }); };

await provesAsync({ ...C, id: 'v6888.s10.h4.the_press_card_names_the_app_window_and_control_says_what_a_send_or_a_delete_does_and_its_buttons_settle_it', sourceRef: 'TaiRetrievalApprovals.tsx (data-tai-press-review, data-tai-press-control, data-tai-press-approve), appHands.ts pressKindWord' }, async () => {
  const m = await mount(<TaiRetrievalApprovals />);
  try {
    const send = { app: 'Mail', window: 'A made-up draft', control: 'Send', category: 'send' };
    let got = await ask(PRESS_REVIEW_TOOL, send);
    let card = document.querySelector('[data-tai-press-review]') as HTMLElement | null; assert.ok(card, 'the press card is up'); assert.equal(card!.getAttribute('data-tai-press-review'), 'send');
    assert.equal(card!.querySelector('strong')!.textContent, 'Press Send? It sends.'); assert.match(card!.textContent ?? '', /In this build a button that sends always asks you first\./);
    assert.deepEqual([...card!.querySelectorAll('dt')].map(x => x.textContent), ['App', 'Window', 'Control', 'It']); assert.deepEqual([...card!.querySelectorAll('dd')].map(x => x.textContent), ['Mail', 'A made-up draft', 'Send', 'sends']);
    assert.equal((card!.querySelector('[data-tai-press-control]') as HTMLElement).textContent, 'Send', 'exactly the control, as text');
    assert.equal((card!.querySelector('[data-tai-press-approve]') as HTMLElement).textContent, 'Press it'); assert.equal(card!.querySelector('input, textarea'), null, 'read-only');
    await click(card!.querySelectorAll('.toolcard-btn')[0]!);
    assert.deepEqual(got(), { approved: false, args: send }, 'Decline settles it not approved'); assert.equal(getPendingApprovals().length, 0);
    got = await ask(PRESS_REVIEW_TOOL, send); await click(document.querySelector('[data-tai-press-approve]'));
    assert.deepEqual(got(), { approved: true, args: send }, 'his yes carries the same app, control and category');
    // a delete says so; a plain press says nothing of the kind
    const del = { app: 'Finder', window: '', control: 'Move to Trash', category: 'delete' }; await ask(PRESS_REVIEW_TOOL, del);
    card = document.querySelector('[data-tai-press-review]') as HTMLElement; assert.equal(card.querySelector('strong')!.textContent, 'Press Move to Trash? It deletes.'); assert.deepEqual([...card.querySelectorAll('dt')].map(x => x.textContent), ['App', 'Control', 'It'], 'no window row when there is no window');
    await clearAll();
    const plain = { app: 'Notes', window: 'Groceries', control: 'File › New Note', category: '' }; got = await ask(PRESS_REVIEW_TOOL, plain);
    card = document.querySelector('[data-tai-press-review]') as HTMLElement; assert.equal(card.getAttribute('data-tai-press-review'), 'press'); assert.equal(card.querySelector('strong')!.textContent, 'Press File › New Note in Notes?');
    assert.doesNotMatch(card.textContent ?? '', /It sends|It deletes|always asks you first/); assert.deepEqual([...card.querySelectorAll('dt')].map(x => x.textContent), ['App', 'Window', 'Control']);
    await click(document.querySelector('[data-tai-press-approve]')); assert.deepEqual(got(), { approved: true, args: plain });
  } finally { await clearAll(); await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6888.s10.h5.the_steps_card_shows_every_step_in_order_with_its_exact_text_and_one_approve_settles_it_with_the_same_steps', sourceRef: 'TaiRetrievalApprovals.tsx (data-tai-steps-review, data-tai-step, data-tai-steps-approve); appHands.ts HANDS_STEPS_REVIEW_TOOL' }, async () => {
  const m = await mount(<TaiRetrievalApprovals />);
  try {
    const TEXT = 'A made-up line to type,\nwith an "odd" <b>mark</b>.';
    const args = { steps: [{ act: 'open', app: 'TextEdit' }, { act: 'press', app: 'TextEdit', control: 'File › New' }, { act: 'type', app: 'TextEdit', text: TEXT }] };
    const got = await ask(HANDS_STEPS_REVIEW_TOOL, args);
    const card = document.querySelector('[data-tai-steps-review]') as HTMLElement | null; assert.ok(card, 'the steps card is up'); assert.equal(card!.getAttribute('data-tai-steps-review'), '3');
    assert.equal(card!.querySelector('strong')!.textContent, 'Do these 3 steps?'); assert.match(card!.textContent ?? '', /A button that sends or deletes still asks you on its own\./);
    const steps = [...card!.querySelectorAll('[data-tai-step]')] as HTMLElement[]; assert.equal(steps.length, 3, 'three steps');
    assert.deepEqual(steps.map(s => s.getAttribute('data-tai-step')), ['open', 'press', 'type'], 'in his order');
    assert.deepEqual(steps.map(s => (s.firstChild as Text).textContent), ['Open TextEdit', 'Press File › New in TextEdit', 'Type in TextEdit']);
    assert.equal((steps[2]!.querySelector('[data-tai-typing-text]') as HTMLElement).textContent, TEXT, 'the exact text, as text'); assert.equal(card!.querySelector('b'), null, 'the odd mark is text, not an element');
    assert.equal(steps[0]!.querySelector('[data-tai-typing-text]'), null, 'only the typing step shows text');
    assert.equal(card!.querySelectorAll('[data-tai-steps-approve]').length, 1, 'one Approve'); assert.equal((card!.querySelector('[data-tai-steps-approve]') as HTMLElement).textContent, 'Approve'); assert.equal(card!.querySelector('input, textarea'), null);
    assert.equal(document.querySelectorAll('[data-tai-press-review], [data-tai-typing-review]').length, 0, 'no press card and no typing card beside it');
    await click(card!.querySelector('[data-tai-steps-approve]')); assert.deepEqual(got(), { approved: true, args }, 'Approve carries the same steps'); assert.equal(getPendingApprovals().length, 0);
    const no = await ask(HANDS_STEPS_REVIEW_TOOL, args); await click(document.querySelector('[data-tai-steps-review] .toolcard-btn'));
    assert.deepEqual(no(), { approved: false, args }, 'Decline settles it not approved');
    // a step that is neither hands nor an open says its own words; a press with no app is the one in front
    await ask(HANDS_STEPS_REVIEW_TOOL, { steps: [{ act: 'other', app: null, what: 'Pause in Music' }, { act: 'press', app: null, control: 'Next' }] });
    assert.deepEqual([...document.querySelectorAll('[data-tai-step]')].map(s => s.textContent), ['Pause in Music', 'Press Next in the app in front']);
  } finally { await clearAll(); await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6888.s10.h4.the_pressing_pill_shows_both_choices_starts_on_ask_first_and_a_click_stores_it', sourceRef: 'HandsAbilities.tsx PressingPill, pressingLine (Segmented); appHands.ts pressingChoice/setPressingChoice' }, async () => {
  resetAppHandsForTests();
  const m = await mount(<PressingPill />);
  try {
    const seg = (id: string) => m.host.querySelector(`[data-segment="${id}"]`) as HTMLElement;
    assert.equal(PRESSING_PILL, 'Pressing in your apps'); assert.ok(m.host.querySelector('[data-tai-pressing-pill]'), 'its own card'); assert.ok(m.host.textContent!.includes('Pressing in your apps'), 'titled');
    assert.equal(seg('ask').textContent, 'Ask first'); assert.equal(seg('free').textContent, 'On her own');
    assert.equal(seg('ask').getAttribute('aria-checked'), 'true', 'starts on Ask first'); assert.equal(seg('free').getAttribute('aria-checked'), 'false'); assert.equal(pressingChoice(), 'ask');
    assert.ok(m.host.textContent!.includes(pressingLine('ask'))); assert.match(m.host.textContent!, /a card shows the app and exactly the button or menu item/);
    assert.match(m.host.textContent!, /a button that sends or deletes always shows its own card first, and she does not press anything that pays or buys/);
    await click(seg('free')); assert.equal(pressingChoice(), 'free'); assert.equal(seg('free').getAttribute('aria-checked'), 'true'); assert.deepEqual(handsSettingsSnapshot().pressing, 'free', 'stored: the settings read it');
    assert.ok(m.host.textContent!.includes(pressingLine('free'))); assert.match(m.host.textContent!, /She presses the button or menu item you name, then says what is in front\./);
    await click(seg('ask')); assert.equal(pressingChoice(), 'ask'); assert.equal(handsSettingsSnapshot().typing, 'ask', 'the typing pill is its own');
  } finally { await m.unmount(); resetAppHandsForTests(); }
});

await provesAsync({ ...C, id: 'v6888.s10.h7.the_action_look_is_a_caret_for_typing_a_closing_ring_with_the_control_for_pressing_and_yours_with_neither', sourceRef: 'TaiCompanion.tsx HandsActionOverlay (data-tai-hands-act, tai-hands-caret, tai-hands-ring)' }, async () => {
  const look = async (l: Parameters<typeof HandsActionOverlay>[0]['look']) => { const m = await mount(<HandsActionOverlay look={l} />); const el = m.host.querySelector('[data-tai-hands-act]') as HTMLElement; return { m, el, label: m.host.querySelector('.tai-hands-act-label')!.textContent, caret: !!m.host.querySelector('.tai-hands-caret'), ring: !!m.host.querySelector('.tai-hands-ring'), point: !!m.host.querySelector('.tai-hands-ring-point') }; };
  let r = await look({ act: 'type', app: 'TextEdit', state: 'acting' });
  try { assert.equal(r.el.getAttribute('data-tai-hands-act'), 'type'); assert.equal(r.el.getAttribute('role'), 'status'); assert.deepEqual([r.label, r.caret, r.ring], ['Typing in TextEdit', true, false], 'a caret, no ring'); } finally { await r.m.unmount(); }
  r = await look({ act: 'press', app: 'TextEdit', state: 'acting', control: 'File › New' });
  try { assert.equal(r.el.getAttribute('data-tai-hands-act'), 'press'); assert.deepEqual([r.label, r.caret, r.ring, r.point], ['Pressing File › New in TextEdit', false, true, true], 'a ring closing on its point, the control named'); } finally { await r.m.unmount(); }
  r = await look({ act: 'press', app: 'Notes', state: 'acting' });
  try { assert.equal(r.label, 'Pressing in Notes', 'a press with no name known says just the app'); } finally { await r.m.unmount(); }
  for (const act of ['type', 'press'] as const) {
    r = await look({ act, app: 'TextEdit', state: 'yours', control: 'File › New' });
    try { assert.equal(r.el.getAttribute('data-tai-hands-act'), 'yours', `${act}: marked yours`); assert.deepEqual([r.label, r.caret, r.ring], ['Yours', false, false], `${act}: the word Yours, still: no caret, no ring`); } finally { await r.m.unmount(); }
  }
});

resetAppHandsForTests();
finishEvidenceSuite('v6.8.8.8 s10 Gate H: the press and steps cards, the pressing pill, the stage\'s action look');
