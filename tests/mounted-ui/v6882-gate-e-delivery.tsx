// v6.8.8.2 Gate E1–E2 (and the page side of Gate D), mounted: the pill at the orb's rim says what is open; the drawer lists
// the sleep pass's changes (Why, Undo, Keep) and the ideas (Why with evidence, Do it, Later, Dismiss) above this
// conversation's transcript; Later snoozes until the next conversation; a click away closes it; Health's Sleep line.
// Real components; the launcher is a stand-in transport, the findings store an in-memory backing. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { miniConversationOpen, setMiniConversationOpen, __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import { TaiDelivery, pillLabel, ribbonLines, changePitch, miniPlacement, stageNode, stagePopover, actionLine, PILL_GAP, BUBBLE_W, BUBBLE_GAP, EDGE, NODE_AT } from '../../src/components/TaiDelivery';
import { setAnalystBackingForTests, writeFinding, findingsNow, reopenSnoozed, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { setSleepTransportForTests, sleepLine, noteAfterSleep, type SleepChange, type SleepStatus } from '../../src/utils/tai/sleep/client';
import type { Finding } from '../../src/utils/tai/analyst/finding';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6882.gate_e' as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const at2am = new Date(2026, 10, 25, 2, 10).getTime();
const change = (o: Partial<SleepChange> = {}): SleepChange => ({ id: 'chg-1', at: at2am, passId: 'p', stepId: 's', step: 'merge-duplicate', kind: 'memory-retire', memoryId: 'm2', keptId: 'm1', reason: 'The same as another memory, which stays.', text: 'Ty prefers Logic to Ableton for mixing.', ...o });
const idea = (o: Partial<Finding> = {}): Finding => ({ id: 'f-1', subject: 'cleanup', kind: 'housekeeping', code: 'stale-branch', title: 'Three old branches can go.', summary: 'They were merged weeks ago.', evidence: [{ kind: 'commit', ref: 'abc' }, { kind: 'issue', ref: '12' }], createdAt: 1, state: 'open', actions: ['dismiss', 'file-as-ticket'], ...o });
const session = (turns: Array<{ role: 'user' | 'assistant'; text: string }>): TaiSessionV1 => ({ sessionId: 'sess-1', state: 'listening', mode: 'qwen-apple', activeResponseId: null,
  turns: turns.map((t, i) => t.role === 'user' ? { id: `u${i}`, role: 'user', text: t.text, source: 'typed' } : { id: `a${i}`, role: 'assistant', responseId: `r${i}`, generatedText: t.text, heardText: t.text, delivery: 'completed' }) } as unknown as TaiSessionV1);

proves({ ...C, id: 'v6882.e1.pill_words', sourceRef: 'components/TaiDelivery.tsx pillLabel' }, () => {
  assert.equal(pillLabel({ changes: 2, ideas: 0, jobs: 0, overnight: true }), '2 changes overnight');
  assert.equal(pillLabel({ changes: 1, ideas: 1, jobs: 0, overnight: false }), '1 change while you were away · 1 idea');
  assert.equal(pillLabel({ changes: 0, ideas: 0, jobs: 1, overnight: false }), '1 job finished');
  assert.equal(pillLabel({ changes: 0, ideas: 0, jobs: 0, overnight: true }), null, 'no pill means nothing is open');
  const s = session([{ role: 'user', text: 'What did you change?' }, { role: 'assistant', text: 'I tidied one memory.' }]);
  assert.deepEqual(ribbonLines(s), { you: 'What did you change?', tia: 'I tidied one memory.' });
  const p = changePitch(change());
  assert.match(p.pitch, /tidied away “Ty prefers Logic/); assert.match(p.why, /same as another memory.*1 piece of evidence/);
  assert.match(changePitch(change({ kind: 'memory-demote', keptId: null, evidence: { turnIds: ['t1', 't2'] } })).pitch, /fade unless it comes up again/);
});

await provesAsync({ ...C, id: 'v6882.e2.drawer_items_undo_later_dismiss_transcript', sourceRef: 'TaiDelivery.tsx; analyst/store.ts snoozeFinding/reopenSnoozed; sleep/client.ts' }, async () => {
  let saved: string | null = null;
  setAnalystBackingForTests({ load: async () => saved, save: async t => { saved = t; } });
  await loadAnalyst(); await writeFinding(idea());
  const calls: string[] = []; let changes = [change()];
  setSleepTransportForTests(async (url, init) => {
    const u = String(url); calls.push(`${init?.method ?? 'GET'} ${u}`);
    if (u.includes('/changes')) return new Response(JSON.stringify({ changes }));
    if (u.endsWith('/undo')) { changes = []; return new Response(JSON.stringify({ ok: true })); }
    return new Response(JSON.stringify({ ok: true }));
  });
  // The Mini orb's box (jsdom has no layout) and a wide window.
  const widthWas = Object.getOwnPropertyDescriptor(window, 'innerWidth'), heightWas = Object.getOwnPropertyDescriptor(window, 'innerHeight');
  Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true }); Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
  const dock = document.createElement('div'); dock.setAttribute('data-tai-dock', ''); const orb = document.createElement('div'); orb.className = 'tai-dock-orb';
  orb.getBoundingClientRect = () => ({ left: 100, top: 100, width: 60, height: 60, right: 160, bottom: 160, x: 100, y: 100, toJSON: () => ({}) }) as DOMRect;
  dock.append(orb); document.body.append(dock);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const s = session([{ role: 'user', text: 'Morning.' }, { role: 'assistant', text: 'Morning, Ty.' }]);
  await act(async () => root.render(<TaiDelivery session={s} firstReadMs={0} />));
  await settle(80);
  const pill = document.querySelector<HTMLButtonElement>('[data-tai-open-pill]');
  assert.ok(pill, 'a pill when something is open'); assert.equal(pill!.textContent, '1 change overnight · 1 idea'); assert.equal(pill!.dataset.anchor, 'mini');
  assert.ok(document.querySelector('[data-tai-ribbon]'), 'her bubble beside the mini orb');
  // v6.8.8.2 E1 (Ty, 11-25): the pill sits on the rim at 3 o'clock (the orb's right edge, its vertical middle), not under it.
  assert.equal(pill!.dataset.side, 'right'); assert.equal(pill!.style.left, `${160 + PILL_GAP}px`); assert.equal(pill!.style.top, '130px');
  const bubble = document.querySelector<HTMLElement>('[data-tai-bubble]')!;
  assert.equal(bubble.dataset.side, 'right'); assert.ok(parseFloat(bubble.style.left) >= 160 + BUBBLE_GAP, 'the bubble is beside the orb, not under it'); assert.ok(parseFloat(bubble.style.top) < 160, 'and level with it');
  /* v6.8.8.2 U4 (Ty, 11-25): the bubble opens Mini TIA's conversation (composer), not the drawer. */
  __resetDeliveryBusForTests();
  await act(async () => bubble.click());
  assert.equal(document.querySelector('[data-tai-drawer]'), null, 'the bubble does not open the drawer'); assert.equal(miniConversationOpen(), true);
  setMiniConversationOpen(false);
  await act(async () => pill!.click());
  const drawer = document.querySelector('[data-tai-drawer]');
  assert.ok(drawer);
  assert.ok(drawer!.querySelector('[data-tai-drawer-items]'), 'the popover holds the open items');
  assert.equal(drawer!.querySelector('[data-tai-drawer-transcript]'), null, 'no transcript in the popover (it is in the composer)'); assert.equal(drawer!.querySelector('[data-tai-drawer-live]'), null, 'no live view in the popover');
  assert.match(drawer!.querySelector('[data-tai-drawer-idea]')!.textContent ?? '', /Why: They were merged weeks ago\. \(2 pieces of evidence\)/);
  // Later: gone from the open list until the next conversation.
  await act(async () => drawer!.querySelector<HTMLButtonElement>('[data-drawer-later]')!.click()); await settle();
  assert.equal(findingsNow()[0].state, 'snoozed');
  assert.equal(await reopenSnoozed(Date.now() + 1), 1); assert.equal(findingsNow()[0].state, 'open', 'back at the next conversation');
  // Undo on the sleep change.
  await act(async () => document.querySelector<HTMLButtonElement>('[data-drawer-undo]')!.click()); await settle();
  assert.ok(calls.some(c => c.startsWith('POST') && c.endsWith('/undo')));
  assert.match(document.querySelector('[data-drawer-said]')?.textContent ?? '', /Undone/);
  // A click elsewhere closes it.
  await act(async () => { host.dispatchEvent(new (document.defaultView as unknown as { Event: typeof Event }).Event('pointerdown', { bubbles: true })); });
  assert.equal(document.querySelector('[data-tai-drawer]'), null);
  await act(async () => root.unmount()); host.remove(); dock.remove();
  for (const [k, d] of [['innerWidth', widthWas], ['innerHeight', heightWas]] as const) { if (d) Object.defineProperty(window, k, d); else delete (window as unknown as Record<string, unknown>)[k]; }
  setSleepTransportForTests(null); setAnalystBackingForTests(null);
});

/* ── v6.8.8.2 E1–E3 (Ty, 11-25): where things sit. Pure placement. ── */
const box = (left: number, top: number, w = 60, h = 60) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h });
proves({ ...C, id: 'v6882.e1.the_mini_pill_is_at_three_oclock_and_mirrors_when_the_right_has_no_room', sourceRef: 'components/TaiDelivery.tsx miniPlacement' }, () => {
  const orb = box(100, 100);
  const p = miniPlacement(orb, { pillW: 90, vw: 1000 });
  assert.deepEqual(p.pill, { x: orb.right + PILL_GAP, y: 130, side: 'right' }, 'on the right rim, level with the orb\'s middle (not below it)');
  // The right has no room: 9 o'clock, ending PILL_GAP before the orb's left edge.
  const right = box(900, 100), m = miniPlacement(right, { pillW: 90, vw: 1000 });
  assert.deepEqual(m.pill, { x: right.left - PILL_GAP - 90, y: 130, side: 'left' });
  // Exactly enough room still goes to the right; one pixel less mirrors.
  assert.equal(miniPlacement(box(100, 100), { pillW: 90, vw: 160 + PILL_GAP + 90 + EDGE }).pill.side, 'right');
  assert.equal(miniPlacement(box(100, 100), { pillW: 90, vw: 160 + PILL_GAP + 90 + EDGE - 1 }).pill.side, 'left');
});
proves({ ...C, id: 'v6882.e2.the_bubble_takes_the_side_with_more_room_and_clears_the_pill_on_a_shared_side', sourceRef: 'components/TaiDelivery.tsx miniPlacement' }, () => {
  // More room on the right: the bubble is on the right, beyond the pill that is also there.
  const orb = box(100, 100), b = miniPlacement(orb, { pillW: 90, vw: 1000 }).bubble;
  assert.equal(b.side, 'right'); assert.equal(b.x, orb.right + BUBBLE_GAP + 90 + PILL_GAP, 'beyond the pill, never over it');
  assert.ok(b.x >= orb.right + PILL_GAP + 90, 'it starts at or after the pill\'s right edge');
  assert.ok(b.y >= EDGE && b.y < orb.bottom, 'level with the orb, inside the screen');
  // No pill: the bubble sits right beside the orb.
  assert.equal(miniPlacement(orb, { pillW: 0, vw: 1000 }).bubble.x, orb.right + BUBBLE_GAP);
  // More room on the left: the bubble is on the left (and so is the pill, which mirrored), the bubble beyond the pill.
  const far = box(900, 100), l = miniPlacement(far, { pillW: 90, vw: 1000 });
  assert.equal(l.bubble.side, 'left'); assert.equal(l.pill.side, 'left');
  assert.equal(l.bubble.x + BUBBLE_W, far.left - BUBBLE_GAP - 90 - PILL_GAP, 'its right edge is left of the pill');
  assert.ok(l.bubble.x + BUBBLE_W <= l.pill.x, 'they never overlap');
  assert.equal(miniPlacement(far, { pillW: 0, vw: 1000 }).bubble.x + BUBBLE_W, far.left - BUBBLE_GAP);
  // It never leaves the screen.
  const tight = miniPlacement(box(100, 100), { pillW: 90, vw: 400 }).bubble;
  assert.ok(tight.x + BUBBLE_W <= 400 - EDGE && tight.x >= EDGE);
  assert.equal(miniPlacement(box(0, 0), { pillW: 0, vw: 1000 }).bubble.y, EDGE, 'a top-edge orb keeps the bubble on screen');
});
proves({ ...C, id: 'v6882.e3.the_stage_node_is_inside_the_ring_upper_right_and_the_popover_clears_the_ring_and_composer', sourceRef: 'components/TaiDelivery.tsx stageNode / stagePopover' }, () => {
  const ring = { cx: 500, cy: 400, rh: 200 };
  const n = stageNode(ring);
  assert.ok(n.x > ring.cx && n.y < ring.cy, 'upper right of the centre');
  assert.ok(Math.hypot(n.x - ring.cx, n.y - ring.cy) < ring.rh, 'inside the ring');
  assert.ok(Math.abs(Math.hypot(n.x - ring.cx, n.y - ring.cy) - ring.rh * NODE_AT.r) < 0.001);
  assert.ok(Math.abs(stageNode({ cx: 0, cy: 0, rh: 100 }).x - 100 * NODE_AT.r * Math.cos(38 * Math.PI / 180)) < 0.001);
  const pop = stagePopover(ring, { w: 340, vw: 1400, vh: 900, composerTop: 800 });
  assert.ok(pop.x >= ring.cx + ring.rh, 'right of the ring, never over her');
  assert.ok(pop.y + pop.maxH <= 800 - 12, 'above the composer');
  assert.ok(pop.x + 340 <= 1400, 'inside the screen');
  // A composer higher up shrinks it, never lets it cover the composer.
  const low = stagePopover(ring, { w: 340, vw: 1400, vh: 900, composerTop: 300 });
  assert.ok(low.y + low.maxH <= 300 - 12 + 0.5 || low.maxH === 160, 'above a composer that sits high');
  // No composer: the viewport's bottom is the floor. A narrow window keeps it on screen.
  const none = stagePopover(ring, { w: 340, vw: 1400, vh: 900 });
  assert.ok(none.y + none.maxH <= 900 - 12);
  assert.ok(stagePopover(ring, { w: 340, vw: 700, vh: 900, composerTop: 800 }).x + 340 <= 700, 'a narrow window still holds it');
});
proves({ ...C, id: 'v6882.e2.her_action_line_hands_then_doing_then_the_browser_task', sourceRef: 'components/TaiDelivery.tsx actionLine' }, () => {
  const exec = { state: 'done' as const, step: 3, environment: 'browser' };
  assert.equal(actionLine({ hands: 'Simulation · acting', doing: 'Checking the schedule', execution: exec }), 'Simulation · acting', 'hands first');
  assert.equal(actionLine({ hands: null, doing: 'Checking the schedule', execution: exec }), 'Checking the schedule', 'then what she is doing');
  assert.equal(actionLine({ doing: null, execution: exec }), 'Done · step 3', 'then the browser task\'s state and step');
  assert.equal(actionLine({ execution: { state: 'working', environment: 'browser' } }), 'Working', 'no step, no step words');
  assert.equal(actionLine({ execution: { state: 'done', step: 3, environment: 'terminal' } }), null, 'only the browser task');
  assert.equal(actionLine({}), null); assert.equal(actionLine({ hands: '', doing: '', execution: null }), null);
});

await provesAsync({ ...C, id: 'v6882.d.health_line_and_note_after_sleep', sourceRef: 'sleep/client.ts sleepLine, noteAfterSleep' }, async () => {
  const base: SleepStatus = { state: 'idle', paused: false, idleWork: true, mayRunNow: false, why: 'not-yet', lastRunAt: 0, lastFinishedAt: Date.now() - 3 * 3_600_000,
    lastPass: { passId: 'p', steps: 7, changes: 3, undone: 1 }, open: null, lastYield: null, unseen: 2, noteDue: true, window: { startHour: 1, endHour: 6, quietMinutes: 30, everyHours: 4 } };
  assert.equal(sleepLine(base), 'Sleep: last ran 3 h ago, 7 steps, 3 changes (1 undone) · next after 30 quiet minutes or overnight.');
  assert.match(sleepLine({ ...base, paused: true }), /paused by you/);
  assert.match(sleepLine({ ...base, idleWork: false }), /“Idle work” is off/);
  assert.match(sleepLine({ ...base, open: { passId: 'p', steps: 9, done: 4 } }), /4 of 9 steps done; it carries on later/);
  const posted: string[] = [];
  setSleepTransportForTests(async (url, init) => { posted.push(`${init?.method ?? 'GET'} ${url}`); return new Response(JSON.stringify(String(url).endsWith('/status') ? base : { ok: true })); });
  assert.equal(await noteAfterSleep(async () => ({ by: 'apple-model' })), 'written');
  assert.ok(posted.some(p => p === 'POST /launcher/tai/sleep/note-done'), 'marked done only once the note is written');
  posted.length = 0;
  assert.equal(await noteAfterSleep(async () => null), 'not-written'); assert.ok(!posted.some(p => p.includes('note-done')));
  setSleepTransportForTests(null);
});

finishEvidenceSuite('v6.8.8.2 Gates D and E (page): the open-items pill, the Mini TIA drawer and ribbon, Later, the sleep pass\'s Undo, Health\'s Sleep line');
