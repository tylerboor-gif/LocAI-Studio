// v6.8.8.2 Gate E1–E2 (and the page side of Gate D), mounted: the nodes (ideas, changes; v6.8.8.6 Gate V replaced Mini's pill) say what is open; the drawer lists
// the sleep pass's changes (Why, Undo, Keep) and the ideas (Why with evidence, Do it, Later, Dismiss) above this
// conversation's transcript; Later snoozes until the next conversation; a click away closes it; Health's Sleep line.
// Real components; the launcher is a stand-in transport, the findings store an in-memory backing. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { miniConversationOpen, setMiniConversationOpen, __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import { TaiDelivery, pillLabel, ribbonLines, changePitch, miniDrawer, miniNode, stageNode, stagePopover, actionLine, DRAWER_W, DRAWER_GAP, EDGE, NODE_AT, MINI_NODE_AT } from '../../src/components/TaiDelivery';
import { setAnalystBackingForTests, writeFinding, findingsNow, reopenSnoozed, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { openWaiting, __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import { setSleepTransportForTests, sleepLine, noteAfterSleep, type SleepChange, type SleepStatus } from '../../src/utils/tai/sleep/client';
import type { Finding } from '../../src/utils/tai/analyst/finding';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6882.gate_e' as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const at2am = new Date(2026, 10, 25, 2, 10).getTime();
const change = (o: Partial<SleepChange> = {}): SleepChange => ({ id: 'chg-1', at: at2am, passId: 'p', stepId: 's', step: 'merge-duplicate', kind: 'memory-retire', memoryId: 'm2', keptId: 'm1', reason: 'The same as another memory, which stays.', text: 'Ty prefers Logic to Ableton for mixing.', ...o });
const idea = (o: Partial<Finding> = {}): Finding => ({ id: 'f-1', subject: 'cleanup', kind: 'housekeeping', code: 'stale-branch', title: 'Three old branches can go.', summary: 'They were merged weeks ago.', evidence: [{ kind: 'commit', ref: 'abc' }, { kind: 'issue', ref: '12' }], createdAt: Date.now(), state: 'open', actions: ['dismiss', 'file-as-ticket'], ...o });
const box = (left: number, top: number, w = 60, h = 60) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h });
const session = (turns: Array<{ role: 'user' | 'assistant'; text: string }>): TaiSessionV1 => ({ sessionId: 'sess-1', state: 'listening', mode: 'qwen-apple', activeResponseId: null,
  turns: turns.map((t, i) => t.role === 'user' ? { id: `u${i}`, role: 'user', text: t.text, source: 'typed' } : { id: `a${i}`, role: 'assistant', responseId: `r${i}`, generatedText: t.text, heardText: t.text, delivery: 'completed' }) } as unknown as TaiSessionV1);

proves({ ...C, id: 'v6882.e1.pill_words', sourceRef: 'components/TaiDelivery.tsx pillLabel' }, () => {
  assert.equal(pillLabel({ changes: 2, ideas: 0, jobs: 0, overnight: true }), '2 changes overnight');
  assert.equal(pillLabel({ changes: 1, ideas: 1, jobs: 0, overnight: false }), '1 change while you were away · 1 idea');
  assert.equal(pillLabel({ changes: 0, ideas: 0, jobs: 1, overnight: false }), '1 job finished');
  assert.equal(pillLabel({ changes: 0, ideas: 0, jobs: 0, overnight: true }), null, 'no label means nothing is open');
  // v6.8.8.6 V2: each node's own words (`only`); jobs ride on the changes node.
  const both = { changes: 2, ideas: 3, jobs: 1, overnight: false };
  assert.equal(pillLabel(both, 'ideas'), '3 ideas'); assert.equal(pillLabel(both, 'changes'), '2 changes while you were away · 1 job finished');
  assert.equal(pillLabel({ ...both, ideas: 0 }, 'ideas'), null, 'no ideas, no ideas node'); assert.equal(pillLabel({ ...both, changes: 0, jobs: 0 }, 'changes'), null);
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
  // v6.8.8.6 V2: no pill on Mini TIA's rim any more; two nodes (ideas, changes), each with its own words.
  assert.equal(document.querySelector('[data-tai-open-pill], .tai-open-pill'), null, 'no pill by the Mini orb');
  const ideasNode = document.querySelector<HTMLButtonElement>('[data-tai-open-node="ideas"]'), changesNode = document.querySelector<HTMLButtonElement>('[data-tai-open-node="changes"]');
  assert.ok(ideasNode && changesNode, 'both nodes when both lists have something');
  assert.equal(ideasNode!.textContent, '1 idea'); assert.equal(changesNode!.textContent, '1 change overnight');
  assert.equal(ideasNode!.dataset.anchor, 'mini'); assert.equal(changesNode!.dataset.anchor, 'mini');
  // v6.8.8.4 B5: no transcript preview is placed from the orb any more (it is the top of Mini TIA's composer stack, MiniPreview)
  assert.equal(document.querySelector('[data-tai-bubble], .tai-bubble, [data-tai-ribbon]'), null, 'no bubble beside the mini orb');
  // With no network drawing them (no WebGL here) each node sits where miniNode puts it on the orb: ideas at 2 o'clock, changes at 4.
  const orbBox = box(100, 100), wantIdeas = miniNode(orbBox, 'ideas'), wantChanges = miniNode(orbBox, 'changes');
  assert.equal(ideasNode!.style.left, `${wantIdeas.x}px`); assert.equal(ideasNode!.style.top, `${wantIdeas.y}px`);
  assert.equal(changesNode!.style.left, `${wantChanges.x}px`); assert.equal(changesNode!.style.top, `${wantChanges.y}px`);
  __resetDeliveryBusForTests(); setMiniConversationOpen(false);
  assert.equal(document.querySelector('[data-tai-drawer]'), null, 'closed until a node is pressed');
  // The changes node opens the drawer on the changes only; the ideas node switches it to the ideas; a second press closes it.
  await act(async () => changesNode!.click());
  let drawer = document.querySelector('[data-tai-drawer]')!;
  assert.ok(drawer); assert.equal((drawer as HTMLElement).dataset.taiDrawerList, 'changes'); assert.equal(changesNode!.getAttribute('aria-expanded'), 'true');
  assert.ok(drawer.querySelector('[data-tai-drawer-change="chg-1"]'), 'the change is listed'); assert.equal(drawer.querySelector('[data-tai-drawer-idea]'), null, 'not the ideas');
  await act(async () => ideasNode!.click());
  drawer = document.querySelector('[data-tai-drawer]')!; assert.equal((drawer as HTMLElement).dataset.taiDrawerList, 'ideas');
  assert.equal(drawer.querySelector('[data-tai-drawer-change]'), null, 'not the changes'); assert.ok(drawer.querySelector('[data-tai-drawer-idea]'));
  await act(async () => ideasNode!.click());
  assert.equal(document.querySelector('[data-tai-drawer]'), null, 'a second press on the same node closes it');
  // Ty asking what is waiting opens everything.
  await act(async () => { assert.equal(openWaiting(), true); });
  drawer = document.querySelector('[data-tai-drawer]')!; assert.equal((drawer as HTMLElement).dataset.taiDrawerList, 'all');
  assert.ok(drawer.querySelector('[data-tai-drawer-change]') && drawer.querySelector('[data-tai-drawer-idea]'), 'the waiting opener shows both lists');
  // the drawer is placed beside the Mini orb (miniDrawer), on the side with more room
  assert.equal((drawer as HTMLElement).dataset.anchor, 'mini'); assert.equal((drawer as HTMLElement).style.left, `${miniDrawer(orbBox, { vw: 1200 }).x}px`);
  await act(async () => changesNode!.click());
  assert.equal((document.querySelector('[data-tai-drawer]') as HTMLElement).dataset.taiDrawerList, 'changes', 'pressing a node while "all" is open shows that node\'s list');
  await act(async () => ideasNode!.click());
  drawer = document.querySelector('[data-tai-drawer]')!;
  assert.ok(drawer.querySelector('[data-tai-drawer-items]'), 'the popover holds the open items');
  assert.equal(drawer.querySelector('[data-tai-drawer-transcript]'), null, 'no transcript in the popover (it is in the composer)'); assert.equal(drawer.querySelector('[data-tai-drawer-live]'), null, 'no live view in the popover');
  assert.match(drawer.querySelector('[data-tai-drawer-idea]')!.textContent ?? '', /Why: They were merged weeks ago\. \(2 pieces of evidence\)/);
  // Later: gone from the open list until the next conversation.
  await act(async () => drawer.querySelector<HTMLButtonElement>('[data-drawer-later]')!.click()); await settle();
  assert.equal(findingsNow()[0].state, 'snoozed');
  assert.equal(await reopenSnoozed(Date.now() + 1), 1); assert.equal(findingsNow()[0].state, 'open', 'back at the next conversation');
  // Undo on the sleep change (its own node's list).
  await act(async () => changesNode!.click());
  await act(async () => document.querySelector<HTMLButtonElement>('[data-drawer-undo]')!.click()); await settle();
  assert.ok(calls.some(c => c.startsWith('POST') && c.endsWith('/undo')));
  assert.match(document.querySelector('[data-drawer-said]')?.textContent ?? '', /Undone/);
  // A click elsewhere closes it.
  await act(async () => { host.dispatchEvent(new (document.defaultView as unknown as { Event: typeof Event }).Event('pointerdown', { bubbles: true })); });
  assert.equal(document.querySelector('[data-tai-drawer]'), null);
  await act(async () => root.unmount()); host.remove(); dock.remove();
  for (const [k, d] of [['innerWidth', widthWas], ['innerHeight', heightWas]] as const) { if (d) Object.defineProperty(window, k, d); else delete (window as unknown as Record<string, unknown>)[k]; }
  setSleepTransportForTests(null); setAnalystBackingForTests(null); __resetWaitingForTests();
});

/* ── v6.8.8.2 E1–E3 (Ty, 11-25): where things sit. Pure placement. ── */
// Retired (rule 19, v6.8.8.6 Gate V: Mini TIA's 3 o'clock pill and miniPlacement's pill are removed):
//   v6882.e1.the_mini_pill_is_at_three_oclock_and_mirrors_when_the_right_has_no_room  -> v6886.v2.mini_nodes_sit_on_the_orb_at_two_and_four_oclock
//   v6884.b5.the_drawer_takes_the_side_with_more_room_and_clears_the_pill_on_a_shared_side -> v6886.v2.the_mini_drawer_takes_the_side_with_more_room (the pill-clearance halves are retired: there is no pill to clear)
proves({ ...C, id: 'v6886.v2.mini_nodes_sit_on_the_orb_at_two_and_four_oclock', sourceRef: 'components/TaiDelivery.tsx miniNode / MINI_NODE_AT' }, () => {
  const orb = box(100, 100), cx = 130, cy = 130, rh = 60;
  const i = miniNode(orb, 'ideas'), c = miniNode(orb, 'changes');
  assert.ok(i.x > cx && i.y < cy, 'ideas: upper right of the orb\'s centre (2 o\'clock)'); assert.ok(c.x > cx && c.y > cy, 'changes: lower right (4 o\'clock)');
  assert.ok(Math.abs(Math.hypot(i.x - cx, i.y - cy) - rh * MINI_NODE_AT.ideas.r) < 0.001); assert.ok(Math.abs(Math.hypot(c.x - cx, c.y - cy) - rh * MINI_NODE_AT.changes.r) < 0.001);
  assert.ok(Math.abs((i.y - cy) + (c.y - cy)) < 0.001, 'mirror images about the orb\'s middle'); assert.equal(i.x, c.x);
  assert.notDeepEqual(i, c, 'two places');
});
proves({ ...C, id: 'v6886.v2.the_mini_drawer_takes_the_side_with_more_room', sourceRef: 'components/TaiDelivery.tsx miniDrawer (replaces miniPlacement\'s drawer half; v6.8.8.4 B5 kept it)' }, () => {
  const orb = box(100, 100), d = miniDrawer(orb, { vw: 1000 });
  assert.equal(d.side, 'right'); assert.equal(d.x, orb.right + DRAWER_GAP, 'right beside the orb (no pill to clear)');
  assert.ok(d.y >= EDGE && d.y < orb.bottom, 'level with the orb, inside the screen');
  const far = box(900, 100), l = miniDrawer(far, { vw: 1000 });
  assert.equal(l.side, 'left'); assert.equal(l.x + DRAWER_W, far.left - DRAWER_GAP);
  const tight = miniDrawer(box(100, 100), { vw: 400 });
  assert.ok(tight.x + DRAWER_W <= 400 - EDGE && tight.x >= EDGE, 'never leaves the screen');
  assert.equal(miniDrawer(box(100, 100), { drawerW: 200, vw: 1000 }).x, 170, 'a narrower drawer width is honoured');
  assert.equal(miniDrawer(box(0, 0), { vw: 1000 }).y, EDGE, 'a top-edge orb keeps the drawer on screen');
});
proves({ ...C, id: 'v6882.e3.the_stage_node_is_inside_the_ring_upper_right_and_the_popover_clears_the_ring_and_composer', sourceRef: 'components/TaiDelivery.tsx stageNode / stagePopover' }, () => {
  const ring = { cx: 500, cy: 400, rh: 200 };
  const n = stageNode(ring);
  assert.ok(n.x > ring.cx && n.y < ring.cy, 'upper right of the centre');
  assert.ok(Math.hypot(n.x - ring.cx, n.y - ring.cy) < ring.rh, 'inside the ring');
  assert.ok(Math.abs(Math.hypot(n.x - ring.cx, n.y - ring.cy) - ring.rh * NODE_AT.ideas.r) < 0.001);
  assert.ok(Math.abs(stageNode({ cx: 0, cy: 0, rh: 100 }).x - 100 * NODE_AT.ideas.r * Math.cos(38 * Math.PI / 180)) < 0.001);
  // v6.8.8.6 V2: the changes node's fallback place is the opposite side (lower left), also inside the ring.
  const ch = stageNode(ring, 'changes');
  assert.ok(ch.x < ring.cx && ch.y > ring.cy, 'lower left of the centre'); assert.ok(Math.hypot(ch.x - ring.cx, ch.y - ring.cy) < ring.rh);
  assert.deepEqual(stageNode(ring, 'ideas'), n, 'ideas is the default');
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

finishEvidenceSuite('v6.8.8.2 Gates D and E (page): the open-items nodes, the Mini TIA drawer and ribbon, Later, the sleep pass\'s Undo, Health\'s Sleep line');
