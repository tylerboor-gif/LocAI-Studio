// v6.8.8.11 session 2, Gate A mounted: who marks her background work, what he can do about it, and the host's one effect. (A.6; the run is kept by insights/checkRunStore.ts since v6.8.8.11 s5) useCheckRun's run marks 'checkup-running'
// while a check-up or a conversation replay runs (words, how far across the brains, when it began, Stop) and ends it however the run ends, also when the launcher
// stops answering; (A.7) useBackgroundWork: each node's actions, the one look in order, the same object while nothing changed; (A.8) in the real TaiAppHost a
// conversation's start ends the Dreaming mark. Real: the two hooks, the job queue, TaiAppHost with TestLab. Stand-ins: the launcher's check-up and sleep routes, the
// replay runner, the seat, a counting WebGL renderer, fixture voice transports. No provider, no model, no microphone, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import { useCheckRun, CHECK_LOST_AFTER, CHECK_LOST_LINE, type CheckRun, type CheckRunDeps } from '../../src/components/insights/useCheckRun';
import { useBackgroundWork } from '../../src/components/useBackgroundWork';
import { markBackground, endBackground, backgroundMark, resetBackgroundForTests } from '../../src/utils/tai/jobs/background';
import { taiJobs } from '../../src/utils/tai/jobs/client';
import { setInsightsTransportForTests } from '../../src/utils/tai/insights/client';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { takePendingLabView } from '../../src/utils/tai/insights/labNav';
import { peekRequestedTestLabView, resolveTestLabView } from '../../src/utils/tai/hostBridge';
import { APPLE_ID, localBrainId, type BrainEntry } from '../../src/utils/tai/brains/brainList';
import TaiAppHost from '../../src/components/TaiAppHost';
import { TestLab } from '../../src/pages/TestLab';
import { idbPutStrict } from '../../src/utils/idb';
import { setFixtureTransports } from '../../src/utils/tai/voicePrefs';
import { __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
globalThis.fetch = (async (input: RequestInfo | URL) => { assert.ok(String(input).startsWith('/launcher/'), `no provider endpoint: ${String(input)}`); return Response.json({ ok: true }); }) as typeof fetch;
const settle = async (ms = 20) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
/** Waits for a condition, not for a length of time. */
const until = async (ok: () => boolean, what: string) => { for (let i = 0; i < 1000; i++) { if (ok()) return; await settle(2); } assert.fail(`never happened: ${what}`); };
const root = () => { const el = document.createElement('div'); document.body.append(el); const r = createRoot(el); return { r, drop: async () => { await act(async () => r.unmount()); el.remove(); } }; };
const mark = () => backgroundMark('checkup-running');

/* ── the launcher's check-up, as a stand-in ── */
type P = { runId: string; state: string; done: number; total: number; startedAt?: number };
const cancels: string[] = []; let runs: P[] = [], dead = false, reads = 0, firstStarted = 111;
const current = () => runs.at(-1)!;
setInsightsTransportForTests((async (url: string, init?: RequestInit) => {
  const u = new URL(String(url), 'http://x'), body = init?.body ? JSON.parse(String(init.body)) as { runId?: string } : {};
  if (u.pathname.endsWith('/evals/status')) return Response.json({ running: null, last: null, failed: null, firstRun: false });
  if (u.pathname.endsWith('/evals/list')) return Response.json({ skills: [{ id: 's1', subjects: ['apple'], samples: 2 }, { id: 's2', subjects: ['qwen'], samples: 2 }], localModels: [{ key: 'k' }] });
  if (u.pathname.endsWith('/evals/run')) { runs.push({ runId: `r${runs.length + 1}`, state: 'running', done: 0, total: 4, startedAt: firstStarted + runs.length * 1000 }); return Response.json(current()); }
  if (u.pathname.endsWith('/evals/progress')) { reads++; if (dead) return Response.json({ error: 'gone' }, { status: 503 }); return Response.json(runs.find(p => p.runId === u.searchParams.get('runId'))); }
  if (u.pathname.endsWith('/evals/cancel')) { cancels.push(body.runId!); const p = runs.find(x => x.runId === body.runId); if (p) p.state = 'cancelled'; return Response.json({ cancelled: true }); }
  return Response.json({}, { status: 404 });
}) as typeof fetch);
const BRAINS = [{ id: APPLE_ID, name: 'Apple', tint: 'apple', kind: 'apple', hasNumbers: false }, { id: localBrainId('k'), name: 'Local K', tint: 'qwen', kind: 'local', key: 'k', hasNumbers: false }] as unknown as BrainEntry[];

const checkPage = async (deps: CheckRunDeps = {}) => {
  resetBackgroundForTests(); runs = []; dead = false; reads = 0; cancels.length = 0;
  let api!: CheckRun;
  function Probe() { api = useCheckRun(true, BRAINS, undefined, { everyMs: 1, ...deps }); return null; }
  const m = root(); await act(async () => m.r.render(<Probe />)); await until(() => api.options.length === 2, 'the brains');
  return { api: () => api, drop: m.drop };
};
const start = async (pg: Awaited<ReturnType<typeof checkPage>>) => { await act(async () => { pg.api().start(); }); await until(() => !!mark() && runs.length > 0, 'the run is marked'); };
const move = async (done: number, state = 'running') => { current().done = done; current().state = state; };

await provesAsync({ ...C, id: 'v68811.s2.ga.a_check_up_over_two_brains_is_marked_with_its_words_its_level_and_its_start_and_ends_when_done', sourceRef: 'insights/checkRunStore.ts, the checkup-running mark' }, async () => {
  const pg = await checkPage({ now: () => 500 });
  try {
    assert.equal(mark(), null, 'nothing before Start');
    await start(pg);
    await move(2); await until(() => mark()?.level === 0.25, 'half of the first of two');
    assert.equal(mark()!.line, pg.api().progressLine); assert.match(mark()!.line, /\(1 of 2\): 2 of 4 questions/); assert.equal(mark()!.since, 500, 'when he pressed Start'); assert.equal(mark()!.sinceSeen, undefined); assert.equal(typeof mark()!.cancel, 'function');
    await move(4, 'done'); await until(() => runs.length === 2, 'the second brain');
    await move(2); await until(() => mark()?.level === 0.75, 'half of the second'); assert.match(mark()!.line, /\(2 of 2\)/); assert.equal(mark()!.since, 500, 'the run began once, at Start, not again with the second brain');
    await move(4, 'done'); await until(() => !pg.api().running, 'done'); assert.equal(mark(), null);
  } finally { await pg.drop(); }
});
await provesAsync({ ...C, id: 'v68811.s2.ga.the_check_up_mark_ends_on_stop_on_failure_on_a_silent_launcher_and_outlives_the_page', sourceRef: 'insights/checkRunStore.ts stop, progressReader' }, async () => {
  let pg = await checkPage();
  try {
    await start(pg); await act(async () => { mark()!.cancel!(); }); await until(() => !pg.api().running, 'stopped');
    assert.equal(mark(), null, 'Stop from her node ends the run and its mark'); assert.deepEqual(cancels, ['r1']); assert.equal(runs.length, 1, 'and starts no other');
    await act(async () => pg.api().setPicked(APPLE_ID));
    await start(pg); await move(1, 'failed'); await until(() => !pg.api().running, 'failed'); assert.equal(mark(), null, 'failed');
    await start(pg); reads = 0; dead = true; await until(() => !pg.api().running, 'the launcher gone'); assert.equal(mark(), null);
    assert.equal(reads, CHECK_LOST_AFTER, 'after that many misses'); assert.equal((pg.api().failed as { reason?: string }).reason, CHECK_LOST_LINE);
  } finally { await pg.drop(); }
  pg = await checkPage();
  // v6.8.8.11 s5 (Gate C4, rule 19): the run is LocAI's, not the page's: the page gone, it goes on with its mark and its Stop.
  await start(pg); await pg.drop();
  assert.ok(mark(), 'the page gone: still marked'); assert.equal(cancels.length, 0, 'and nothing was cancelled');
  await act(async () => { mark()!.cancel!(); }); await until(() => !mark(), 'its Stop ends it'); assert.equal(cancels.length, 1);
});
await provesAsync({ ...C, id: 'v68811.s2.ga.a_replay_is_marked_too_and_ends_with_it', sourceRef: 'insights/checkRunStore.ts, replay progress' }, async () => {
  let progress!: (p: unknown) => void, finish!: (state: string) => void, seated = 0;
  const pg = await checkPage({ now: () => 555, seat: () => { seated++; return () => { seated--; }; }, hold: async () => ({ held: true, release: async () => undefined }),
    runReplay: (async (o: { onProgress: (p: unknown) => void }) => { progress = o.onProgress; return new Promise(res => { finish = state => res({ progress: { state, done: 8, total: 8 } }); }); }) as never });
  try {
    await act(async () => { pg.api().setCheck('replay'); }); await act(async () => { pg.api().setPicked(localBrainId('k')); });
    await act(async () => { pg.api().start(); }); await until(() => !!progress && !!mark(), 'the replay');
    await act(async () => progress({ state: 'running', done: 2, total: 8 })); await settle();
    assert.equal(mark()!.level, 0.25); assert.equal(mark()!.line, 'Local K: sentence 3 of 8…'); assert.equal(mark()!.since, 555, 'a replay says no start: the page\'s own clock');
    await act(async () => finish('finished')); await until(() => !pg.api().running, 'finished'); assert.equal(mark(), null); assert.equal(seated, 0);
  } finally { await pg.drop(); }
});

/* ── what he can do about each ── */
await provesAsync({ ...C, id: 'v68811.s2.ga.each_work_node_has_its_actions_the_look_follows_one_order_and_nothing_changes_by_itself', sourceRef: 'useBackgroundWork.ts actionsFor, look' }, async () => {
  resetBackgroundForTests();
  const posts: Array<{ url: string; body: unknown }> = [];
  setSleepTransportForTests((async (url: string, init?: RequestInit) => { posts.push({ url: String(url), body: JSON.parse(String(init?.body ?? 'null')) }); return Response.json({ paused: true }); }) as typeof fetch);
  let got!: ReturnType<typeof useBackgroundWork>, renders = 0;
  function Probe({ tick }: { tick: number }) { got = useBackgroundWork(); renders++; return <i data-tick={tick} />; }
  const m = root(); await act(async () => m.r.render(<Probe tick={0} />));
  const node = (k: string) => got.nodes.find(n => n.kind === k)!, ids = (k: string) => node(k).actions.map(a => a.id);
  const act1 = async (k: string, id: string) => { let said: unknown; await act(async () => { said = await node(k).actions.find(a => a.id === id)!.run(); }); return said; };
  try {
    assert.equal(got.look, null); assert.deepEqual(got.nodes, []);
    let stopped = 0; let aborted = false;
    let job!: { job: { id: string }; done: Promise<unknown> };
    await act(async () => { job = taiJobs.submit({ kind: 'handover-note', title: 'Note', origin: 'tai', heavy: false } as never, ctl => new Promise((_res, rej) => ctl.signal.addEventListener('abort', () => { aborted = true; rej(new Error('cancelled')); }))) as never; job.done.catch(() => undefined); });
    await settle();
    assert.equal(got.look, 'handover-note'); assert.equal(node('handover-note').label, 'Handover note'); assert.deepEqual(ids('handover-note'), ['open-memory', 'cancel']);
    await act(async () => markBackground('checkup-running', { line: 'Apple: 1 of 4', cancel: () => { stopped++; }, level: 0.25 }));
    assert.equal(got.look, 'checkup-running', 'a check-up comes before the note'); assert.deepEqual(ids('checkup-running'), ['open-checkup', 'cancel']); assert.equal(node('checkup-running').actions[1]!.label, 'Stop');
    await act(async () => markBackground('dreaming', { line: 'Starting.' }));
    assert.equal(got.look, 'dreaming'); assert.deepEqual(got.nodes.map(n => n.kind), ['dreaming', 'checkup-running', 'handover-note']); assert.deepEqual(ids('dreaming'), ['open-checkup', 'pause-sleep']);
    const same = got, before = renders;
    await settle(60); assert.equal(renders, before, 'nothing renders by itself');
    await act(async () => m.r.render(<Probe tick={1} />)); assert.equal(got, same, 'a parent\'s render gets the same object');
    await act(async () => markBackground('dreaming', { line: 'Starting.' })); assert.equal(got, same, 'the same mark again changes nothing');

    takePendingLabView(); await act1('dreaming', 'open-checkup'); assert.deepEqual(takePendingLabView(), { lens: 'tai', tab: 'health' });
    await act1('checkup-running', 'open-checkup'); assert.deepEqual(takePendingLabView(), { lens: 'tai', tab: 'scoreboard' });
    assert.match(String(await act1('dreaming', 'pause-sleep')), /will not sleep again until you turn it back on/);
    assert.equal(posts.length, 1); assert.match(posts[0]!.url, /\/tai\/sleep\/pause$/); assert.deepEqual(posts[0]!.body, { paused: true });
    await act1('checkup-running', 'cancel'); assert.equal(stopped, 1);
    await act1('handover-note', 'open-memory'); assert.equal(peekRequestedTestLabView(), resolveTestLabView('tai-memory')); assert.ok(peekRequestedTestLabView());
    await act1('handover-note', 'cancel'); await settle(); assert.equal(aborted, true, 'Cancel cancels the job'); assert.ok(!got.nodes.some(n => n.kind === 'handover-note'));
    await act(async () => { endBackground('dreaming'); endBackground('checkup-running'); }); assert.equal(got.look, null); assert.deepEqual(got.nodes, []);
  } finally { await m.drop(); setSleepTransportForTests(null); resetBackgroundForTests(); }
});

/* ── the host ── */
const make = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer;
const createElement = document.createElement.bind(document);
document.createElement = ((tag: string, o?: ElementCreationOptions) => { const el = createElement(tag, o); if (tag === 'canvas') (el as HTMLCanvasElement).getContext = (() => null) as HTMLCanvasElement['getContext']; return el; }) as typeof document.createElement;
const g = globalThis as unknown as { getComputedStyle?: unknown; innerWidth: number; innerHeight: number };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1', getPropertyValue: () => '' });
g.innerWidth = 1440; g.innerHeight = 900;
const elementProto = Object.getPrototypeOf(createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 }, offsetHeight: { configurable: true, get: () => 120 }, offsetWidth: { configurable: true, get: () => 200 } });
elementProto.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400, toJSON() {} });

await provesAsync({ ...C, id: 'v68811.s2.ga.a_conversation_starting_in_the_host_ends_the_dreaming_mark', sourceRef: 'TaiAppHost.tsx conversing effect → endBackground(dreaming)' }, async () => {
  __resetTaiSessionForTests(); __resetTaiDockForTests(); resetBackgroundForTests();
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const m = root();
  const q = (s: string) => document.querySelector(s) as HTMLElement | null;
  const click = async (s: string) => { await until(() => !!q(s), s); await act(async () => q(s)!.click()); await settle(40); };
  try {
    await act(async () => m.r.render(<><TestLab active hostedTai onNavigate={async () => {}} /><TaiAppHost route="hub-test-lab" onNavigate={async () => {}} companion={{ webgl: true, createRenderer: make }} /></>)); await settle(120);
    await act(async () => setFixtureTransports(true)); await settle();
    await act(async () => markBackground('dreaming', { line: 'Step 1 of 9' })); await settle();
    assert.ok(backgroundMark('dreaming'), 'no conversation: it stays'); assert.equal(q('.tai-host')!.dataset.taiRuntime, 'dreaming', 'and the host hands the look to her');
    await click('[data-tai-mode-option="fixture"]'); await click('[data-tai-session="start"]');
    await until(() => !backgroundMark('dreaming'), 'the conversation ends it');
    assert.ok(q('[data-tai-session="stop"]'), 'a session is on'); assert.notEqual(q('.tai-host')!.dataset.taiRuntime, 'dreaming');
    await act(async () => markBackground('dreaming', { line: 'Step 2 of 9' })); await settle(40);
    assert.ok(backgroundMark('dreaming'), 'a pass that does go on is marked again by its next read and is left alone');
    await click('[data-tai-session="stop"]');
  } finally { await m.drop(); resetBackgroundForTests(); }
});

setInsightsTransportForTests(null);
finishEvidenceSuite('v68811-s2-gate-a-host-ui');
