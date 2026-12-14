// v6.8.8.6 Gate V (V2, and TaiDoingLine of V1): "two neurons". The changes neuron is chosen by taiModel (never the ideas neuron,
// never within two hops of it, always with edges, in the same region across quality tiers); deliveryBus keeps a count, a pulse
// (rev) and a place per kind; TaiDelivery mounts one node button per kind (no pill by Mini's orb), each opening the drawer on its
// own list and closing on a second press; TaiJobs' doing line shows what she is working on when her job board has nothing open.
// Real components; the launcher is a stand-in transport, the findings store an in-memory backing. $0, no network.
// Not mounted here: the stage's ring anchor (the ring's geometry is only set by a drawn horizon frame): stageNode is pure and is in v6882-gate-e-delivery.tsx.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { buildTaiGraph, TAI_QUALITY, changesCandidates, pickChangesNode, hopDistances, CHANGES_MIN_HOPS, type TaiQuality } from '../../src/components/tai/taiModel';
import { setOpenNode, openNodeState, publishOpenNode, openNodeAt, clearOpenNode, OPEN_NODE_KINDS, __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import { TaiDelivery, miniNode } from '../../src/components/TaiDelivery';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import { TaiDoingLine } from '../../src/components/TaiJobs';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { beginWork, endWork, publishExecution, clearExecution, resetWorkForTests } from '../../src/utils/tai/hands/events';
import { setAnalystBackingForTests, writeFinding, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { setSleepTransportForTests, type SleepChange } from '../../src/utils/tai/sleep/client';
import { __resetWaitingForTests, openWaiting } from '../../src/utils/tai/delivery/waiting';
import type { Finding } from '../../src/utils/tai/analyst/finding';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6886.gate_v' as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const at2am = new Date(2026, 10, 25, 2, 10).getTime();
const change = (o: Partial<SleepChange> = {}): SleepChange => ({ id: 'chg-1', at: at2am, passId: 'p', stepId: 's', step: 'merge-duplicate', kind: 'memory-retire', memoryId: 'm2', keptId: 'm1', reason: 'The same as another memory, which stays.', text: 'Ty prefers Logic to Ableton for mixing.', ...o });
const idea = (o: Partial<Finding> = {}): Finding => ({ id: 'f-1', subject: 'cleanup', kind: 'housekeeping', code: 'stale-branch', title: 'Three old branches can go.', summary: 'They were merged weeks ago.', evidence: [{ kind: 'commit', ref: 'abc' }, { kind: 'issue', ref: '12' }], createdAt: Date.now(), state: 'open', actions: ['dismiss', 'file-as-ticket'], ...o });
const session = (): TaiSessionV1 => ({ sessionId: 'sess-1', state: 'listening', mode: 'qwen-apple', activeResponseId: null,
  turns: [{ id: 'u0', role: 'user', text: 'Morning.', source: 'typed' }, { id: 'a1', role: 'assistant', responseId: 'r1', generatedText: 'Morning, Ty.', heardText: 'Morning, Ty.', delivery: 'completed' }] } as unknown as TaiSessionV1);

/* ── taiModel: where the changes neuron may sit ── */
const TIERS: TaiQuality[] = ['high', 'balanced', 'low'];
const ideasOf = (g: ReturnType<typeof buildTaiGraph>) => { let best = -Infinity, idx = -1; for (let i = 0; i < g.n; i++) { const s = g.pos[i * 3]! + g.pos[i * 3 + 1]! + 0.5 * g.pos[i * 3 + 2]!; if (g.adj[i]!.length && s > best) { best = s; idx = i; } } return idx; };   // taiScene's choice of the ideas neuron
const unit = (g: ReturnType<typeof buildTaiGraph>, i: number) => { const v = [g.pos[i * 3]!, g.pos[i * 3 + 1]!, g.pos[i * 3 + 2]!], l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1; return v.map(x => x / l); };
proves({ ...C, id: 'v6886.v2.changes_candidates_have_edges_and_are_at_least_three_hops_from_the_ideas_neuron_at_every_tier', sourceRef: 'taiModel.ts changesCandidates, CHANGES_MIN_HOPS' }, () => {
  assert.equal(CHANGES_MIN_HOPS, 3);
  for (const q of TIERS) {
    const g = buildTaiGraph(TAI_QUALITY[q].nodes), idea = ideasOf(g), d = hopDistances(g, idea), c = changesCandidates(g, idea);
    assert.ok(idea >= 0 && g.adj[idea]!.length > 0, `${q}: an ideas neuron exists`); assert.ok(c.length > 20, `${q}: plenty to choose from (${c.length})`);
    assert.ok(!c.includes(idea), `${q}: never the ideas neuron`);
    for (const i of c) { assert.ok(g.adj[i]!.length > 0, `${q}: ${i} has edges`); assert.ok(d[i] === -1 || d[i]! >= 3, `${q}: ${i} is ${d[i]} hops away`); }
    for (let i = 0; i < g.n; i++) if (d[i]! >= 0 && d[i]! <= 2) assert.ok(!c.includes(i), `${q}: ${i} is within ${d[i]} hops, so excluded`);
    assert.deepEqual(changesCandidates(g, idea), c, 'pure: the same answer twice');
  }
  // No ideas neuron known (-1): every node with edges is a candidate. An unreachable node (no path) is allowed; a node with no edges never is.
  const g = buildTaiGraph(TAI_QUALITY.low.nodes);
  assert.equal(changesCandidates(g, -1).length, g.adj.filter(a => a.length > 0).length);
});
proves({ ...C, id: 'v6886.v2.pick_changes_node_takes_the_candidate_nearest_the_direction_and_keeps_its_region_across_tiers', sourceRef: 'taiModel.ts pickChangesNode' }, () => {
  // Measured on the seeded graphs (buildTaiGraph default seed): from directions away from the ideas neuron the three tiers' picks sit within
  // dot >= 0.97 of each other; the tiers differ in node count, so we assert 0.9, not equality of index.
  const away: Array<[number, number, number]> = [[-1, -0.4, 0.2], [0, -1, 0], [0, 0, 1], [0, 0, -1], [-1, 1, -1], [0.3, -0.7, 0.6]];
  for (const towards of away) {
    const picks = TIERS.map(q => { const g = buildTaiGraph(TAI_QUALITY[q].nodes), idea = ideasOf(g), p = pickChangesNode(g, idea, towards); return { q, g, idea, p }; });
    for (const { q, g, idea, p } of picks) {
      assert.ok(p >= 0, `${q}: a pick`); assert.notEqual(p, idea, `${q}: never the ideas neuron`); assert.ok(g.adj[p]!.length > 0, `${q}: it has edges`);
      assert.ok(changesCandidates(g, idea).includes(p), `${q}: it is a candidate (not within two hops)`);
      const best = changesCandidates(g, idea).reduce((m, i) => { const u = unit(g, i), l = Math.hypot(...towards); return Math.max(m, (u[0]! * towards[0] + u[1]! * towards[1] + u[2]! * towards[2]!) / l); }, -Infinity);
      const u = unit(g, p), got = (u[0]! * towards[0] + u[1]! * towards[1] + u[2]! * towards[2]!) / Math.hypot(...towards);
      assert.ok(Math.abs(got - best) < 1e-9, `${q}: nearest the direction among the candidates`);
    }
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
      const ua = unit(picks[a]!.g, picks[a]!.p), ub = unit(picks[b]!.g, picks[b]!.p);
      assert.ok(ua[0]! * ub[0]! + ua[1]! * ub[1]! + ua[2]! * ub[2]! > 0.9, `${JSON.stringify(towards)}: ${TIERS[a]} and ${TIERS[b]} picks are in the same region`);
    }
  }
  // Towards the ideas neuron itself: the near ones are excluded, so the pick is still three or more hops away.
  for (const q of TIERS) { const g = buildTaiGraph(TAI_QUALITY[q].nodes), idea = ideasOf(g), p = pickChangesNode(g, idea, unit(g, idea) as [number, number, number]); assert.ok(p >= 0 && p !== idea); const h = hopDistances(g, idea)[p]!; assert.ok(h === -1 || h >= 3, `${q}: ${h} hops`); }
  // Nothing to pick: -1.
  assert.equal(pickChangesNode({ n: 2, pos: new Float32Array(6), adj: [[], []] } as never, 0, [1, 0, 0]), -1);
});

/* ── deliveryBus: per-kind count, rev and place ── */
proves({ ...C, id: 'v6886.v2.the_bus_keeps_each_kind_apart_its_own_rev_and_its_own_stale_place', sourceRef: 'components/tai/deliveryBus.ts setOpenNode / openNodeState / publishOpenNode / openNodeAt / clearOpenNode' }, () => {
  __resetDeliveryBusForTests();
  assert.deepEqual([...OPEN_NODE_KINDS], ['ideas', 'changes']);
  assert.deepEqual(openNodeState('ideas'), { count: 0, rev: 0 }); assert.deepEqual(openNodeState('changes'), { count: 0, rev: 0 });
  setOpenNode('ideas', 2, 'f-1|f-2'); assert.equal(openNodeState('ideas').count, 2); assert.equal(openNodeState('ideas').rev, 1); assert.deepEqual(openNodeState('changes'), { count: 0, rev: 0 }, 'the other kind did not move');
  setOpenNode('changes', 1, 'c-1|jobs:0'); assert.equal(openNodeState('changes').rev, 1); assert.equal(openNodeState('ideas').rev, 1, 'and the ideas did not pulse');
  setOpenNode('changes', 1, 'c-1|jobs:0'); assert.equal(openNodeState('changes').rev, 1, 'same count and key: no pulse');
  setOpenNode('changes', 1, 'c-2|jobs:0'); assert.equal(openNodeState('changes').rev, 2, 'other item, same count: a pulse');
  setOpenNode('changes', 0, ''); assert.equal(openNodeState('changes').count, 0); assert.equal(openNodeState('changes').rev, 2, 'closing a node does not pulse it');
  const realNow = Date.now; let t = 2_000_000; Date.now = () => t;
  try {
    assert.equal(openNodeAt('ideas'), null); assert.equal(openNodeAt('changes'), null);
    publishOpenNode('changes', 10, 20, 0.2); assert.equal(openNodeAt('ideas'), null, 'a place for one kind is not the other\'s');
    assert.deepEqual(openNodeAt('changes'), { x: 10, y: 20, front: 0.2 });
    publishOpenNode('ideas', 30, 40, 0.9); t += 500; assert.ok(openNodeAt('ideas') && openNodeAt('changes'), 'fresh at 500 ms');
    t += 1; assert.equal(openNodeAt('ideas'), null); assert.equal(openNodeAt('changes'), null, 'both stale after 500 ms');
    assert.ok(openNodeAt('changes', 1000), 'unless the caller allows more');
    publishOpenNode('ideas', 1, 1, 1); clearOpenNode('ideas'); assert.equal(openNodeAt('ideas'), null); publishOpenNode('changes', 2, 2, 1); assert.ok(openNodeAt('changes'), 'clearing one kind leaves the other');
  } finally { Date.now = realNow; }
  __resetDeliveryBusForTests(); assert.deepEqual(openNodeState('ideas'), { count: 0, rev: 0 }); assert.equal(openNodeAt('changes'), null);
});

/* ── TaiDelivery mounted ── */
await provesAsync({ ...C, id: 'v6886.v2.mini_has_two_nodes_not_a_pill_each_with_its_own_words_list_and_second_press_closes', sourceRef: 'TaiDelivery.tsx node buttons, toggle, drawer data-tai-drawer-list, registerWaitingOpener' }, async () => {
  let saved: string | null = null;
  setAnalystBackingForTests({ load: async () => saved, save: async t => { saved = t; } });
  await loadAnalyst(); await writeFinding(idea());
  let changes = [change()];
  setSleepTransportForTests(async url => new Response(JSON.stringify(String(url).includes('/changes') ? { changes } : { ok: true })));
  const widthWas = Object.getOwnPropertyDescriptor(window, 'innerWidth'), heightWas = Object.getOwnPropertyDescriptor(window, 'innerHeight');
  Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true }); Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
  const dock = document.createElement('div'); dock.setAttribute('data-tai-dock', ''); const orb = document.createElement('div'); orb.className = 'tai-dock-orb';
  const rect = { left: 100, top: 100, width: 60, height: 60, right: 160, bottom: 160, x: 100, y: 100, toJSON: () => ({}) } as DOMRect;
  orb.getBoundingClientRect = () => rect; dock.append(orb); document.body.append(dock);
  __resetDeliveryBusForTests(); __resetWaitingForTests();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<TaiDelivery session={session()} firstReadMs={0} />)); await settle(80);
  const q = (k: string) => document.querySelector<HTMLButtonElement>(`[data-tai-open-node="${k}"]`);
  try {
    assert.equal(document.querySelectorAll('[data-tai-open-node]').length, 2, 'two nodes'); assert.equal(document.querySelector('[data-tai-open-pill], .tai-open-pill'), null, 'and no pill');
    assert.equal(q('ideas')!.textContent, '1 idea'); assert.equal(q('changes')!.textContent, '1 change overnight');
    assert.match(q('ideas')!.getAttribute('aria-label')!, /^1 idea\. Open her ideas$/); assert.match(q('changes')!.getAttribute('aria-label')!, /^1 change overnight\. Open what changed$/);
    assert.equal(q('ideas')!.dataset.anchor, 'mini'); assert.equal(q('changes')!.dataset.anchor, 'mini');
    assert.ok(q('ideas')!.querySelector('.tai-open-node-hit .tai-open-node-dot'), 'a hit area holding the dot'); assert.ok(q('ideas')!.querySelector('.tai-open-node-label'));
    // the bus follows what is open, per kind
    assert.equal(openNodeState('ideas').count, 1); assert.equal(openNodeState('changes').count, 1);
    // each sits where the network drew its neuron when it is fresh, else on the orb
    const place = miniNode(rect as never, 'changes'); await settle(30);
    assert.equal(q('changes')!.style.left, `${place.x}px`, 'no network drew it: miniNode puts it on the orb'); assert.equal(q('changes')!.dataset.front, 'true');
    publishOpenNode('changes', 555, 333, 0.2); await settle(60);
    assert.equal(q('changes')!.style.left, '555px'); assert.equal(q('changes')!.style.top, '333px'); assert.equal(q('changes')!.dataset.front, 'false', 'behind the orb: dimmed');
    assert.equal(q('ideas')!.style.left, `${miniNode(rect as never, 'ideas').x}px`, 'the other node is not moved by it');
    clearOpenNode('changes');
    // press a node: the drawer on its list; the other node: that list; the same node again: closed
    const list = () => document.querySelector<HTMLElement>('[data-tai-drawer]')?.dataset.taiDrawerList ?? null;
    assert.equal(list(), null);
    await act(async () => q('ideas')!.click()); assert.equal(list(), 'ideas'); assert.equal(q('ideas')!.getAttribute('aria-expanded'), 'true'); assert.equal(q('changes')!.getAttribute('aria-expanded'), 'false');
    assert.ok(document.querySelector('[data-tai-drawer-idea]') && !document.querySelector('[data-tai-drawer-change]'));
    assert.equal(document.querySelector('[data-tai-drawer]')!.getAttribute('aria-label'), 'Her ideas');
    await act(async () => q('changes')!.click()); assert.equal(list(), 'changes'); assert.equal(document.querySelector('[data-tai-drawer]')!.getAttribute('aria-label'), 'What changed');
    assert.ok(document.querySelector('[data-tai-drawer-change]') && !document.querySelector('[data-tai-drawer-idea]'));
    await act(async () => q('changes')!.click()); assert.equal(list(), null, 'second press closes'); assert.equal(q('changes')!.getAttribute('aria-expanded'), 'false');
    // a click elsewhere closes; a pointerdown on a node does not close it before its click switches it
    await act(async () => q('ideas')!.click()); assert.equal(list(), 'ideas');
    const PointerEvt = (document.defaultView as unknown as { Event: typeof Event }).Event;
    await act(async () => { q('changes')!.dispatchEvent(new PointerEvt('pointerdown', { bubbles: true })); }); assert.equal(list(), 'ideas', 'a press on the other node is the node\'s own');
    await act(async () => { host.dispatchEvent(new PointerEvt('pointerdown', { bubbles: true })); }); assert.equal(list(), null, 'a click elsewhere closes it');
    // Escape closes it and returns focus to the node that opened it
    await act(async () => q('changes')!.click()); assert.equal(list(), 'changes');
    let focused = ''; q('changes')!.focus = () => { focused = 'changes'; };
    await act(async () => { const e = new PointerEvt('keydown', { bubbles: true }); Object.assign(e, { key: 'Escape' }); document.dispatchEvent(e); }); assert.equal(list(), null, 'Escape closes'); assert.equal(focused, 'changes', 'focus goes back to the node that opened it');
    // Ty asks what is waiting: the drawer opens on everything
    await act(async () => { assert.equal(openWaiting(), true); }); assert.equal(list(), 'all');
    assert.ok(document.querySelector('[data-tai-drawer-change]') && document.querySelector('[data-tai-drawer-idea]'), 'both lists');
    assert.equal(document.querySelector('[data-tai-drawer]')!.getAttribute('aria-label'), 'What is waiting');
    await act(async () => q('ideas')!.click()); assert.equal(list(), 'ideas', 'from "all", a node switches to its own list');
    await act(async () => q('ideas')!.click()); assert.equal(list(), null);
    // A kind with nothing open has no node; the drawer of the other kind says nothing about it
    changes = [];   // the sleep changes are read once per mount: a fresh mount reads none
    await act(async () => root.unmount()); const host2 = document.createElement('div'); document.body.append(host2); const root2 = createRoot(host2);
    __resetDeliveryBusForTests();
    await act(async () => root2.render(<TaiDelivery session={session()} firstReadMs={0} />)); await settle(80);
    assert.ok(q('ideas'), 'ideas still open'); assert.equal(q('changes'), null, 'no changes, no changes node'); assert.equal(openNodeState('changes').count, 0, 'and the bus says none');
    await act(async () => q('ideas')!.click()); assert.equal(list(), 'ideas');
    await act(async () => root2.unmount()); host2.remove();
  } finally {
    await act(async () => { try { root.unmount(); } catch { /* already */ } }); host.remove(); dock.remove(); __resetDeliveryBusForTests(); __resetWaitingForTests();
    for (const [k, d] of [['innerWidth', widthWas], ['innerHeight', heightWas]] as const) { if (d) Object.defineProperty(window, k, d); else delete (window as unknown as Record<string, unknown>)[k]; }
    setSleepTransportForTests(null); setAnalystBackingForTests(null);
  }
});

/* ── TaiDoingLine: what she is working on, when her job board has nothing open ── */
await provesAsync({ ...C, id: 'v6886.v1.the_doing_line_shows_the_working_caption_when_the_job_board_is_empty', sourceRef: 'TaiJobs.tsx TaiDoingLine ← hands/events.ts currentWork' }, async () => {
  resetWorkForTests();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    const q = createJobQueue();
    await act(async () => root.render(<TaiDoingLine queue={q} />));
    assert.equal(host.querySelector('[data-tai-doing]'), null, 'nothing marked, nothing shown');
    await act(async () => { beginWork('packet:gemini/x', 'Gathering the facts on Gemini 4 Neon'); });
    const el = host.querySelector<HTMLElement>('[data-tai-doing="work"]');
    assert.ok(el, 'working: the line appears'); assert.equal(el!.textContent, 'Gathering the facts on Gemini 4 Neon'); assert.equal(el!.dataset.taiDoingWork, 'packet:gemini/x'); assert.equal(el!.getAttribute('role'), 'status');
    await act(async () => { beginWork('minutes', 'Writing the minutes'); });
    assert.equal(host.querySelector('[data-tai-doing="work"]')!.textContent, 'Writing the minutes', 'the newest job');
    await act(async () => { publishExecution({ taskId: 'browse-9', state: 'working', caption: 'Reading the page' }); });
    assert.equal(host.querySelector('[data-tai-doing="work"]')!.textContent, 'Reading the page', 'the working browser view first');
    await act(async () => { clearExecution('browse-9'); endWork('minutes'); });
    assert.equal(host.querySelector('[data-tai-doing="work"]')!.textContent, 'Gathering the facts on Gemini 4 Neon');
    await act(async () => { endWork('packet:gemini/x'); });
    assert.equal(host.querySelector('[data-tai-doing]'), null, 'ended: the line is gone');
    // a job on her own board wins over the working caption
    await act(async () => { beginWork('minutes', 'Taking minutes'); });
    await act(async () => { q.mirror({ id: 'h1', kind: 'hub', title: 'Studio move', state: 'running', progress: 'The crew is working', createdAt: 1, hub: { jobId: 'j1' } } as never); });
    assert.equal(host.querySelector('[data-tai-doing="work"]'), null, 'a board job shows instead'); assert.ok(host.querySelector('[data-tai-doing="hub"]'));
  } finally { await act(async () => root.unmount()); host.remove(); resetWorkForTests(); }
});

/* ── TaiCompanion: a job she is doing shows as her "doing" look while she is otherwise at rest ── */
await provesAsync({ ...C, id: 'v6886.v1.the_companion_shows_processing_for_work_only_when_otherwise_at_rest', sourceRef: 'TaiCompanion.tsx `working` prop → runtime state (data-tai-runtime)' }, async () => {
  __resetTaiSessionForTests(); __resetTaiDockForTests();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const show = async (props: Record<string, unknown>) => { await act(async () => { root.render(<TaiCompanion active selected={false} stageVisible={false} webgl={false} {...props} />); await new Promise(r => setTimeout(r, 60)); }); return document.querySelector<HTMLElement>('[data-tai-runtime]')?.dataset.taiRuntime; };
  try {
    assert.equal(await show({}), 'rest', 'no work: at rest');
    assert.equal(await show({ working: null }), 'rest', 'work null: at rest');
    assert.equal(await show({ working: { id: 'minutes', caption: 'Writing the minutes' } }), 'processing', 'at rest with work: the doing look');
    assert.equal(await show({ working: null }), 'rest', 'the work ends: back to rest');
    const withScribe = await show({ scribing: true, working: { id: 'minutes', caption: 'Taking minutes' } });
    assert.notEqual(withScribe, 'processing', `scribing keeps its own look (got ${withScribe})`);
    assert.equal(withScribe, await show({ scribing: true, working: null }), 'scribing looks the same with or without work');
    const live = await show({ hands: { id: 's1', state: 'acting', detail: '', onStop: () => undefined }, working: { id: 'x', caption: 'Reading Mail' } });
    assert.equal(live, 'processing', 'a live simulation already shows processing');
    const attention = await show({ hands: { id: 's1', state: 'awaiting owner approval', detail: '', onStop: () => undefined }, working: { id: 'x', caption: 'Reading Mail' } });
    assert.equal(attention, 'interrupted', 'a simulation waiting on Ty keeps its own look');
  } finally { await act(async () => root.unmount()); host.remove(); __resetTaiSessionForTests(); }
});

finishEvidenceSuite('v6.8.8.6 Gate V2: the changes neuron\'s place, the bus per kind, TaiDelivery\'s two nodes, TaiDoingLine\'s working caption');
