// v6.8.8 Gate P1b (item 5) — TAI's working-mode control, mounted for real (TaiWorkingMode over the real workingMode store).
//   1. It is one radiogroup of seven choices (Auto and the six working states, in WORKING_MODES' order, with the saved
//      values unchanged): the shared Segmented in its fill form, four a row. No caret menu, no native select, no checkbox.
//      Each choice's spoken name is the state's full name, whatever short word it shows.
//   2. Choosing a state pins it (it reads back from loadWorkingMode and is the state the next reply runs in); Auto unpins.
//      The arrow keys still move and choose.
//   3. With Auto, the state the last reply ran in carries a mark that is not the selection, and the help line names it;
//      before any reply has run, nothing is marked and nothing is said about a last reply. A pinned state shows no mark.
//   4. On a session that is not local the choice is shown and cannot be changed, by click or by key.
// Real component and store. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiWorkingMode } from '../../src/components/TaiWorkingMode';
import { Segmented } from '../../src/components/ui';
import { WORKING_MODES, loadWorkingMode, saveWorkingMode, noteWorkingState, resetWorkingStateForTests, workingProfileFrom } from '../../src/utils/tai/workingMode';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v688.p1b.working_mode_control', evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const SOURCE = 'TaiWorkingMode → ui Segmented (fill, columns, mark, disabled) → workingMode.saveWorkingMode / loadWorkingMode / lastWorkingStateRan';
const VALUES = ['auto', 'conversation', 'research', 'planning', 'inspection', 'execution', 'verification'];
const FULL = ['Auto', 'Conversation', 'Review sources', 'Planning', 'Inspection', 'Execution', 'Verification'];

const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
async function mount(node: React.ReactNode) {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(60); });
  const q = (sel: string) => host.querySelector(sel) as HTMLElement | null, qa = (sel: string) => Array.from(host.querySelectorAll(sel)) as HTMLElement[];
  return { host, q, qa,
    wrap: () => q('[data-tai-working-mode]')!, group: () => q('[data-tai-working-mode] [role="radiogroup"]')!,
    seg: (id: string) => q(`[data-tai-working-mode] [data-segment="${id}"]`) as HTMLButtonElement,
    checked: () => qa('[data-tai-working-mode] [role="radio"][aria-checked="true"]').map(b => b.getAttribute('data-segment')),
    marked: () => qa('[data-tai-working-mode] [data-marked]').map(b => b.getAttribute('data-segment')),
    help: () => q('[data-tai-working-help]')?.textContent ?? '',
    unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
}
const click = async (el: Element | null | undefined) => { assert.ok(el, 'something to click'); await act(async () => { (el as HTMLElement).click(); await settle(); }); };
const key = async (el: Element | null, k: string) => { assert.ok(el, 'something to press a key on'); await act(async () => { const ev = new domWindow.Event('keydown', { bubbles: true }); Object.defineProperty(ev, 'key', { value: k }); el!.dispatchEvent(ev); await settle(); }); };
/** Every proof starts from Auto with no reply run yet, and leaves it so. */
const fresh = () => { saveWorkingMode('auto'); resetWorkingStateForTests(); };

/* ── 1: one radiogroup of seven, the shared Segmented; no caret menu ── */
await provesAsync({ ...C, id: 'v688.p1b.working_mode_is_one_radiogroup_of_seven_not_a_caret_menu', sourceRef: SOURCE }, async () => {
  fresh();
  assert.deepEqual(WORKING_MODES.map(m => m.value), VALUES, 'the saved values and their order are unchanged');
  const m = await mount(<TaiWorkingMode local />);
  try {
    assert.equal(m.qa('[data-tai-working-mode]').length, 1, 'one working-mode control');
    assert.equal(m.qa('select, [aria-haspopup], [role="listbox"], [role="combobox"], details, summary, input').length, 0, 'no dropdown, no caret, no fold, no checkbox');
    assert.equal(m.qa('[role="radiogroup"]').length, 1, 'one radiogroup');
    const group = m.group(), radios = m.qa('[role="radio"]');
    assert.equal(group.getAttribute('aria-label'), 'Working mode');
    assert.ok(group.classList.contains('ui-segmented') && group.classList.contains('is-fill'), 'the shared Segmented in its fill form (no new control style)');
    assert.deepEqual(radios.map(b => b.getAttribute('data-segment')), VALUES, 'Auto and the six states, in WORKING_MODES’ order');
    assert.deepEqual(radios.map(b => b.getAttribute('aria-label') ?? b.textContent), FULL, 'each choice is named in full for a screen reader');
    assert.deepEqual(radios.map(b => b.getAttribute('title') ?? b.textContent), FULL, 'and on hover');
    for (const b of radios) assert.ok((b.textContent ?? '').trim().length > 0 && b.tagName === 'BUTTON', `${b.getAttribute('data-segment')} shows a word on a button`);
    assert.equal(new Set(radios.map(b => b.textContent)).size, 7, 'seven different visible labels');
    assert.deepEqual(m.checked(), ['auto'], 'Auto is the choice until a state is pinned');
    assert.deepEqual(radios.map(b => b.getAttribute('tabindex')), ['0', '-1', '-1', '-1', '-1', '-1', '-1'], 'one tab stop, on the selection');
    assert.equal(group.getAttribute('aria-disabled'), null); assert.equal(radios.some(b => (b as HTMLButtonElement).disabled), false, 'a local session can change it');
  } finally { await m.unmount(); fresh(); }
  // The shared control's other users are drawn as before: nothing new appears unless a caller asks for it.
  const plain = await mount(<Segmented fill label="Use Apple Cloud" tabs={[{ id: 'off', label: 'Off' }, { id: 'on', label: 'On' }]} value="off" onChange={() => undefined} />);
  try {
    const group = plain.q('[role="radiogroup"]')!;
    assert.equal(group.className, 'ui-segmented is-fill'); assert.deepEqual(Array.from(group.getAttributeNames()).sort(), ['aria-label', 'class', 'role']);
    for (const b of plain.qa('[role="radio"]')) assert.deepEqual(Array.from(b.getAttributeNames()).sort(), ['aria-checked', 'class', 'data-segment', 'role', 'tabindex', 'type'], 'no title, mark or disabled state on a plain choice');
  } finally { await plain.unmount(); }
});

/* ── 2: choosing a state pins it; Auto unpins; the arrow keys still work ── */
await provesAsync({ ...C, id: 'v688.p1b.choosing_a_state_pins_it_and_auto_unpins', sourceRef: SOURCE }, async () => {
  fresh();
  const m = await mount(<TaiWorkingMode local />);
  try {
    const lookTurn = { look: true };   // a turn Auto would run as inspection
    assert.equal(workingProfileFrom(lookTurn), 'inspection', 'Auto: the state comes from the turn');
    assert.doesNotMatch(m.help(), /Pinned/);
    await click(m.seg('planning'));
    assert.equal(loadWorkingMode(), 'planning', 'the pin is saved');
    assert.deepEqual(m.checked(), ['planning']); assert.equal(m.wrap().getAttribute('data-working-mode'), 'planning');
    assert.equal(workingProfileFrom(lookTurn), 'planning', 'a pinned state is the state the next reply runs in');
    assert.match(m.help(), /Pinned to Planning/); assert.match(m.help(), /Auto lets TIA pick/, 'the help line says it is pinned and how to unpin');
    for (const id of VALUES.slice(1)) { await click(m.seg(id)); assert.equal(loadWorkingMode(), id, `${id} pins`); assert.deepEqual(m.checked(), [id]); }
    await click(m.seg('auto'));
    assert.equal(loadWorkingMode(), 'auto', 'Auto unpins'); assert.deepEqual(m.checked(), ['auto']);
    assert.equal(workingProfileFrom(lookTurn), 'inspection', 'and the turn decides again');
    assert.doesNotMatch(m.help(), /Pinned/);
    // the shared roving keys: right and left move and choose, wrapping; Home and End jump
    await key(m.seg('auto'), 'ArrowRight'); assert.equal(loadWorkingMode(), 'conversation');
    await key(m.seg('conversation'), 'End'); assert.equal(loadWorkingMode(), 'verification');
    await key(m.seg('verification'), 'ArrowRight'); assert.equal(loadWorkingMode(), 'auto', 'wraps round to Auto');
    await key(m.seg('auto'), 'ArrowLeft'); assert.equal(loadWorkingMode(), 'verification');
    await key(m.seg('verification'), 'Home'); assert.equal(loadWorkingMode(), 'auto'); assert.deepEqual(m.checked(), ['auto']);
  } finally { await m.unmount(); fresh(); }
  // a pin made earlier is what the control shows when it opens
  saveWorkingMode('execution');
  const again = await mount(<TaiWorkingMode local />);
  try { assert.deepEqual(again.checked(), ['execution']); assert.match(again.help(), /Pinned to Execution/); }
  finally { await again.unmount(); fresh(); }
});

/* ── 3: with Auto, the state the last reply ran in is marked and named ── */
await provesAsync({ ...C, id: 'v688.p1b.auto_marks_and_names_the_state_the_last_reply_ran_in', sourceRef: SOURCE }, async () => {
  fresh();
  const m = await mount(<TaiWorkingMode local />);
  try {
    assert.deepEqual(m.marked(), [], 'no reply has run: no state is marked');
    assert.equal(m.wrap().hasAttribute('data-working-ran'), false);
    assert.match(m.help(), /^Auto follows what TIA is doing\.$/); assert.doesNotMatch(m.help(), /last reply|ran/i, 'and nothing is claimed about a last reply');
    await act(async () => { noteWorkingState('planning'); await settle(); });   // a responder asked its model in the planning state
    assert.deepEqual(m.marked(), ['planning'], 'the planning choice carries the mark');
    assert.equal(m.wrap().getAttribute('data-working-ran'), 'planning');
    assert.ok(m.seg('planning').classList.contains('is-marked') && !m.seg('planning').classList.contains('is-selected'), 'a mark of its own, not the selected look');
    assert.equal(m.seg('planning').getAttribute('aria-checked'), 'false'); assert.deepEqual(m.checked(), ['auto'], 'Auto stays the choice');
    assert.match(m.seg('planning').getAttribute('aria-label') ?? '', /^Planning · .*last reply/, 'the mark is spoken, not only drawn');
    assert.match(m.help(), /Auto/); assert.match(m.help(), /last reply ran as Planning/, 'the help line names the state');
    assert.equal(loadWorkingMode(), 'auto', 'showing it pins nothing');
    await act(async () => { noteWorkingState('research'); await settle(); });   // the next reply ran on supplied sources
    assert.deepEqual(m.marked(), ['research'], 'the mark follows the latest reply'); assert.equal(m.wrap().getAttribute('data-working-ran'), 'research');
    assert.match(m.help(), /last reply ran as Review sources/);
    await click(m.seg('verification'));   // pinned: the selection says which state runs; no second mark
    assert.deepEqual(m.marked(), []); assert.equal(m.wrap().hasAttribute('data-working-ran'), false); assert.match(m.help(), /Pinned to Verification/);
    await click(m.seg('auto'));
    assert.deepEqual(m.marked(), ['research'], 'back on Auto, the last reply’s state is shown again');
  } finally { await m.unmount(); fresh(); }
});

/* ── 4: not a local session: shown, and cannot be changed ── */
await provesAsync({ ...C, id: 'v688.p1b.not_local_shows_the_choice_and_cannot_change_it', sourceRef: SOURCE }, async () => {
  fresh(); saveWorkingMode('research');
  const m = await mount(<TaiWorkingMode local={false} />);
  try {
    assert.equal(m.qa('[role="radio"]').length, 7, 'the choices are still shown'); assert.deepEqual(m.checked(), ['research'], 'with the saved one selected');
    assert.equal(m.group().getAttribute('aria-disabled'), 'true'); assert.ok(m.group().classList.contains('is-disabled'));
    assert.ok(m.qa('[role="radio"]').every(b => (b as HTMLButtonElement).disabled), 'every choice is disabled');
    // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
    assert.match(m.help(), /Saved for local TIA/);
    for (const id of ['auto', 'planning', 'execution']) { await click(m.seg(id)); assert.equal(loadWorkingMode(), 'research', `clicking ${id} changes nothing`); }
    for (const k of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) { await key(m.seg('research'), k); assert.equal(loadWorkingMode(), 'research', `${k} changes nothing`); }
    assert.deepEqual(m.checked(), ['research']);
  } finally { await m.unmount(); fresh(); }
  // Auto on such a session: no claim about a last reply (this session takes no working state)
  noteWorkingState('planning');
  const auto = await mount(<TaiWorkingMode local={false} />);
  try { assert.deepEqual(auto.checked(), ['auto']); assert.deepEqual(auto.marked(), []); assert.doesNotMatch(auto.help(), /last reply/); await click(auto.seg('planning')); assert.equal(loadWorkingMode(), 'auto'); }
  finally { await auto.unmount(); fresh(); }
});

finishEvidenceSuite('v6.8.8 Gate P1b — the working-mode control: one segmented choice, pins and unpins, shows what the last reply ran in');
