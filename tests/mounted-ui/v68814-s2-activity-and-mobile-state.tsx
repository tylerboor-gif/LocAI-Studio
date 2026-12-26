// v6.8.8.14 session 2, Gate 0 mounted. (a) A conversation's whole row opens it (beside the ledger on a wide page, in the sheet on a narrow one), by a press or by
// Enter or Space on the row; its buttons keep their own work. (b) Mini TIA counts the open conversation's head, its "Review only" line and its actions as hard.
// (c) "Answering iPhone": the four signal bars (mobileWork.ts), set by a phone's real turn through the remote runner, on TaiCompanion, in the previewer and on
// the scene. Real: TaiTranscriptHistory, useTaiDock's gather and plan, mobileWork, remoteRelay's runner, remotePresence, TaiCompanion, visualPreview, TaiScene.
// Stand-ins: element boxes, a counting WebGL renderer, made-up conversations, a fetch that answers the runner. No provider, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import { TaiTranscriptHistory } from '../../src/components/TaiTranscriptHistory';
import { gatherDockObstacles, taiDockReplace, TAI_RING_SCALE } from '../../src/components/tai/useTaiDock';
import { BAR_SHARE, BARS_HEIGHT, BARS_WIDTH, BEAM_CYCLE_S, BEAM_S, SIGNAL_BARS, STILL_BREATH_S, barLight, barPlaces, barWidth, nextFigure } from '../../src/components/tai/mobileWork';
import { TaiScene } from '../../src/components/tai/taiScene';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { VISUAL_PREVIEW_STATES, previewLook, playVisualPreview, visualPreviewPlaying, resetVisualPreviewForTests } from '../../src/components/tai/visualPreview';
import { createRemoteRunner } from '../../src/utils/tai/remote/remoteRelay';
import { remotePresence } from '../../src/utils/tai/remote/remotePresence';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { saveTaiTranscript, setTaiHistoryPreferences, taiHistoryIndex, deleteTaiTranscripts } from '../../src/utils/tai/transcriptStore';
import { setMemoryTransportForTests } from '../../src/utils/tai/memory/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const g = globalThis as unknown as Record<string, unknown>;

/* Element boxes: `data-rect="left,top,right,bottom"` where one is set; otherwise a 640 by 400 stage (or nothing at all while `bare`). */
let bare = false;
const elementProto = Object.getPrototypeOf(document.createElement('div'));
Object.defineProperties(elementProto, {
  clientWidth: { configurable: true, get(this: Element) { return Number(this.getAttribute?.('data-width') ?? 640); } },
  clientHeight: { configurable: true, get: () => 400 },
});
elementProto.getBoundingClientRect = function (this: Element) {
  const set = this.getAttribute?.('data-rect'), [left, top, right, bottom] = set ? set.split(',').map(Number) as [number, number, number, number] : bare ? [0, 0, 0, 0] : [0, 0, 640, 400];
  return { left, top, right, bottom, width: right - left, height: bottom - top, x: left, y: top };
};

let foreign = 0;
globalThis.fetch = (async () => { foreign++; throw new Error('no network in this proof'); }) as typeof fetch;
setMemoryTransportForTests((async () => new Response('{}', { status: 404 })) as typeof fetch);

const q = (s: string, within: ParentNode = document) => within.querySelector(s) as HTMLElement | null;
const qa = (s: string, within: ParentNode = document) => Array.from(within.querySelectorAll(s)) as HTMLElement[];
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
/** Waits for the thing itself, not for a time. */
const until = async (f: () => unknown, what: string) => { for (let i = 0; i < 300 && !f(); i++) await tick(); assert.ok(f(), what); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'something to click'); await act(async () => { (el as HTMLElement).click(); }); await tick(); };
const press = async (el: Element, key: string) => {
  const e = document.createEvent('Event') as Event & { key: string };
  e.initEvent('keydown', true, true); Object.defineProperty(e, 'key', { value: key });
  await act(async () => { el.dispatchEvent(e); }); await tick();
  return e;
};

/* ── (a) Conversations ──────────────────────────────────────────────────────────────────────────────────────────────── */
/* How often a row's own press was reached (it asks for the marked words first), and what is marked. */
let rowPresses = 0, marked = '';
g.getSelection = () => { rowPresses++; return { toString: () => marked }; };
const NOW = Date.now();
const kept = (id: string, text: string) => ({ ...newTaiSession({ sessionId: id, mode: 'qwen-apple', at: NOW }), turns: [
  { id: `${id}-u`, role: 'user', source: 'typed', text, status: 'final', startedAt: NOW, updatedAt: NOW, revisions: [] },
  { id: `${id}-a`, role: 'assistant', responseId: `${id}-r`, source: 'qwen-local', generatedText: 'Sure.', route: { answeredBy: 'apple' }, startedAt: NOW, updatedAt: NOW }] }) as never;
let seeds = 0, P = '';
/** Four kept conversations under fresh names: a deleted name does not come back. */
const seed = async () => {
  P = `s2-${++seeds}-`;
  const i = await taiHistoryIndex(); if (i.entries.length) await deleteTaiTranscripts(i.entries.map(e => e.id));
  await setTaiHistoryPreferences({ enabled: true, maxSessions: 50, maxAgeDays: 0 });
  for (let n = 0; n < 4; n++) await saveTaiTranscript(kept(`${P}${n}`, `made up topic ${n}`), NOW - n * 1000);
};
let at = document.createElement('div'), history = createRoot(at), mounts = 0;
/** A fresh mount of the page, `width` wide: at 1180 or more the conversation is read beside the list. */
const openPage = async (width: number) => {
  await act(async () => history.unmount()); at.remove();
  at = document.createElement('div'); at.className = 'tai-workspace'; at.setAttribute('data-width', String(width)); document.body.append(at); history = createRoot(at);
  await act(async () => history.render(<div className="tai-workspace-content" key={++mounts}><TaiTranscriptHistory session={newTaiSession({ sessionId: 's2-now', mode: 'text', at: NOW })} flush={async () => {}} /></div>));
  await until(() => qa('[data-tai-history-row]', at).length, 'the rows are there');
};
const row = (id: string) => q(`[data-tai-history-row="${id}"]`, at)!;
const reader = () => q('[data-tai-history-reader]', at)?.dataset.taiHistoryReader;
const sheet = () => q('.tai-transcript-sheet');
const current = () => qa('[data-tai-history-row][aria-current="true"]', at).map(r => r.dataset.taiHistoryRow);
const button = (id: string, name: string) => qa('.tai-history-actions button', row(id)).find(b => b.textContent === name)!;

await seed();

await provesAsync({ ...C, id: 'v68814.s2.g0.a_press_anywhere_on_a_row_opens_its_conversation_beside_the_ledger_and_aria_current_follows', sourceRef: 'TaiTranscriptHistory opens()' }, async () => {
  await openPage(1400);
  await until(() => reader() === `${P}0`, 'the newest stands there from the start'); assert.deepEqual(current(), [`${P}0`]);
  assert.equal(row(`${P}1`).getAttribute('tabindex'), '0', 'the row can be reached by the keyboard');
  for (const [id, part] of [[`${P}1`, '.tai-history-title'], [`${P}2`, '.tai-history-gist'], [`${P}3`, null]] as const) {
    await click(part ? q(part, row(id)) : row(id));
    await until(() => reader() === id, `${part ?? 'the blank of the row'} opens ${id}`); assert.deepEqual(current(), [id]); assert.equal(sheet(), null, 'beside the list, not in a sheet');
  }
  // Enter and Space on the row itself
  for (const [id, k] of [[`${P}1`, 'Enter'], [`${P}2`, ' ']] as const) { const e = await press(row(id), k); await until(() => reader() === id, `${JSON.stringify(k)} on the row opens ${id}`); assert.equal(e.defaultPrevented, true, 'the page does not scroll'); assert.deepEqual(current(), [id]); }
  await press(row(`${P}3`), 'a'); assert.equal(reader(), `${P}2`, 'another key does nothing');
  // words he is marking are left alone
  marked = 'made up'; try { await click(row(`${P}3`)); await tick(40); assert.equal(reader(), `${P}2`, 'a press while text is selected does nothing'); } finally { marked = ''; }
  // closed, a row opens it again
  await click(q('button[aria-label="Close the conversation"]', at)); assert.equal(reader(), undefined); assert.deepEqual(current(), []);
  await click(row(`${P}3`)); await until(() => reader() === `${P}3`, 'opens again'); assert.deepEqual(current(), [`${P}3`]);
});

await provesAsync({ ...C, id: 'v68814.s2.g0.on_a_narrow_page_a_row_opens_the_sheet_and_its_buttons_never_open_the_row', sourceRef: 'TaiTranscriptHistory row actions (stopPropagation)' }, async () => {
  await seed(); await openPage(900);
  assert.equal(sheet(), null); assert.equal(reader(), undefined);
  await click(q('.tai-history-title', row(`${P}1`))); await until(sheet, 'a press on the title opens the sheet'); assert.equal(reader(), undefined);
  for (const k of ['Enter', ' ']) { await openPage(900); await press(row(`${P}2`), k); await until(sheet, `${JSON.stringify(k)} on the row opens the sheet`); }
  await openPage(900); marked = 'made up'; try { await click(row(`${P}1`)); await tick(40); assert.equal(sheet(), null); } finally { marked = ''; }

  // Enter on a button inside is the button's own: the row does not take the key and does not stop the browser from pressing it
  for (const name of ['Open', 'Export', 'Delete']) for (const k of ['Enter', ' ']) { const e = await press(button(`${P}1`, name), k); assert.equal(e.defaultPrevented, false, `${name}: ${JSON.stringify(k)} is left to the button`); }
  await tick(40); assert.equal(sheet(), null, 'no row opened by a key on a button');

  rowPresses = 0;
  const downloads = g.__v64downloads as string[], had = downloads.length;
  await click(button(`${P}1`, 'Export')); await until(() => downloads.length === had + 1, 'Export exports'); assert.equal(sheet(), null);
  await click(q('.tai-history-actions', row(`${P}1`))); assert.equal(sheet(), null, 'the group around the buttons does not open the row');
  await click(button(`${P}1`, 'Delete')); assert.ok(button(`${P}1`, 'Keep'), 'Delete asks first'); assert.equal(sheet(), null);
  await click(q('.tai-history-actions .tai-fine', row(`${P}1`))); assert.equal(sheet(), null, 'nor do the words of the question');
  await click(button(`${P}1`, 'Keep')); assert.ok(button(`${P}1`, 'Open'), 'kept'); assert.equal(sheet(), null);
  await click(button(`${P}1`, 'Delete')); await click(button(`${P}1`, 'Delete')); await until(() => !q('[data-tai-history-row="s2-1"]', at), 'the confirmation’s Delete deletes');
  await tick(40); assert.equal(sheet(), null); assert.equal(q('[role="alert"]', at), null, 'nothing tried to open what was deleted');
  assert.equal(rowPresses, 0, 'no press on a button or its group ever reached the row');
  await click(button(`${P}2`, 'Open')); await until(sheet, 'Open opens it'); assert.equal(rowPresses, 0, 'once: by the button alone, not by the row as well'); assert.equal(qa('.tai-transcript-sheet').length, 1);
});

/* ── (b) Mini TIA keeps off the conversation's head ─────────────────────────────────────────────────────────────────── */
await provesAsync({ ...C, id: 'v68814.s2.g0.the_reader_head_review_line_and_actions_are_hard_and_walls_and_mini_tia_moves_off_them', sourceRef: 'useTaiDock TAI_HARD (READER_HEAD), gatherDockObstacles, taiDockReplace' }, async () => {
  await seed(); await openPage(1400); await until(() => q('.tai-review-actions', at), 'the open conversation has its actions');
  bare = true; const size = [g.innerWidth, g.innerHeight]; g.innerWidth = 1400; g.innerHeight = 900;
  const dock = document.createElement('div'); document.body.append(dock);
  const top = q('.topbar'); top?.setAttribute('data-rect', '0,0,0,0');
  try {
    const place = (sel: string, rect: [number, number, number, number]) => { const el = q(sel, at); assert.ok(el, sel); el.setAttribute('data-rect', rect.join(',')); return { left: rect[0], top: rect[1], right: rect[2], bottom: rect[3] }; };
    place('.tai-history-reader', [900, 80, 1390, 880]);
    const head = place('.tai-history-reader .ui-surface-head', [920, 90, 1370, 150]);
    const review = place('.tai-history-review > .tai-fine', [920, 160, 1370, 190]); assert.match(q('.tai-history-review > .tai-fine', at)!.textContent!, /Review only/);
    const actions = place('.tai-review-actions', [920, 196, 1370, 236]);
    const said = place('.tai-history-reader .tai-turn-bubble', [920, 460, 1370, 860]);
    const has = (list: Array<{ left: number; top: number; right: number; bottom: number }>, r: typeof head) => list.some(o => o.left === r.left && o.top === r.top && o.right === r.right && o.bottom === r.bottom);
    const o = gatherDockObstacles(document, dock);
    for (const [name, r] of [['head', head], ['Review only', review], ['actions', actions]] as const) { assert.ok(has(o.hard, r), `${name} is hard`); assert.ok(has(o.walls, r), `${name} is a wall`); assert.ok(!has(o.controls, r), `${name} is not one of the controls she may crowd`); assert.ok(!has(o.soft, r), `${name} is not counted as content`); }
    assert.ok(has(o.soft, said), 'the conversation under it stays content'); assert.ok(!has(o.hard, said), 'and is not hard');
    // She stands on the title. With the three counted as content (as before) the spot stands; with them hard she leaves it.
    const footprint = (size: number) => ({ width: size * TAI_RING_SCALE, height: size * TAI_RING_SCALE + 36 }), last = { left: 940, top: 90, size: 164 };
    const three = [head, review, actions], covers = (p: { left: number; top: number; size: number }) => { const f = footprint(p.size); return three.some(r => !(p.left + f.width <= r.left || p.left >= r.right || p.top + f.height <= r.top || p.top >= r.bottom)); };
    const plan = (hard: typeof o.hard, soft: typeof o.soft) => taiDockReplace({ width: window.innerWidth, height: window.innerHeight, hard, soft, panes: o.panes, footprint, last, redecide: false });
    const before = plan(o.hard.filter(r => !three.some(t => has([r], t))), [...o.soft, ...three]);
    assert.ok(before.kept && covers(before.plan!), 'before: she stayed on the title');
    const after = plan(o.hard, o.soft);
    assert.equal(after.kept, false); assert.ok(after.plan, 'she has somewhere to go'); assert.ok(!covers(after.plan!), `after: ${JSON.stringify(after.plan)} is clear of the head`);
  } finally { bare = false; [g.innerWidth, g.innerHeight] = size; top?.removeAttribute('data-rect'); dock.remove(); }
});
await act(async () => history.unmount()); at.remove(); delete g.getSelection;

/* ── (c) Answering iPhone ───────────────────────────────────────────────────────────────────────────────────────────── */
await provesAsync({ claim: undefined as never, id: 'v68814.s2.g0.four_ascending_bars_lit_left_to_right_one_figure_at_a_time', evidence: 'production-behavior', sourceRef: 'mobileWork.ts barPlaces, barLight, nextFigure' }, async () => {
  assert.equal(SIGNAL_BARS, 4); assert.ok(BAR_SHARE.every((s, i) => !i || s > BAR_SHARE[i - 1]!), 'ascending');
  for (const n of [130, 180, 240]) {
    const p = barPlaces(n); assert.equal(p.length, n, 'a place for every node'); assert.deepEqual(barPlaces(n), p, 'the same every time');
    assert.ok(p.every(b => Math.hypot(b.x, b.y) < 143), `${n}: inside the ring radius (most ${Math.max(...p.map(b => Math.hypot(b.x, b.y))).toFixed(1)})`);
    const bars = [0, 1, 2, 3].map(k => p.filter(b => b.bar === k));
    assert.ok(bars.every(b => b.length > 0), `${n}: no bar empty`);
    const box = bars.map(b => ({ left: Math.min(...b.map(x => x.x)), right: Math.max(...b.map(x => x.x)), low: Math.min(...b.map(x => x.y)), high: Math.max(...b.map(x => x.y)) }));
    for (let k = 1; k < 4; k++) { assert.ok(box[k]!.left > box[k - 1]!.right, `${n}: bar ${k} does not overlap the one before`); assert.ok(box[k]!.high > box[k - 1]!.high, `${n}: and stands taller`); assert.ok(Math.abs(box[k]!.low - box[0]!.low) < 1, 'on one foot'); }
    assert.ok(box[3]!.right - box[0]!.left <= BARS_WIDTH + 1e-6 && box[3]!.high - box[0]!.low <= BARS_HEIGHT + 1e-6 && box.every(b => b.right - b.left <= barWidth() + 1e-6));
    assert.ok(p.every(b => b.up >= 0 && b.up <= 1));
  }
  assert.deepEqual(barPlaces(0), []);
  // the beam: each bar's crest comes after the one to its left, and nothing goes dark
  const peak = [0, 1, 2, 3].map(bar => { let best = 0, when = 0; for (let t = 0; t < BEAM_CYCLE_S; t += 0.005) { const l = barLight(t, bar, 0); assert.ok(l >= 0.42 - 1e-9 && l <= 1 + 1e-9, `lit ${l}`); if (l > best) { best = l; when = t; } } assert.ok(best > 0.98, `bar ${bar} is reached (${best})`); return when; });
  assert.ok(peak.every((t, i) => !i || t > peak[i - 1]!), `left to right: ${peak}`); assert.ok(peak[3]! <= BEAM_S + 0.01);
  for (let t = 0; t < STILL_BREATH_S; t += 0.3) { const all = [0, 1, 2, 3].flatMap(bar => [0, 0.5, 1].map(up => barLight(t, bar, up, true))); assert.equal(new Set(all).size, 1, 'still: every bar the same'); assert.ok(all[0]! > 0.4 && all[0]! <= 1); }
  assert.notEqual(barLight(STILL_BREATH_S / 4, 0, 0, true), barLight(3 * STILL_BREATH_S / 4, 0, 0, true), 'still: it breathes');
  assert.deepEqual(nextFigure(null, 'bars', 0), { figure: 'bars', target: 1 });
  assert.deepEqual(nextFigure('word', 'bars', 0.8), { figure: 'word', target: 0 }, 'the word is left for the sphere first');
  assert.deepEqual(nextFigure('word', 'bars', 0.01), { figure: 'bars', target: 1 });
  assert.deepEqual(nextFigure('bars', null, 0.8), { figure: 'bars', target: 0 });
  assert.deepEqual(nextFigure('bars', 'bars', 0.4), { figure: 'bars', target: 1 });
  assert.deepEqual(nextFigure('bars', null, 0), { figure: null, target: 0 });
});

const renderer = () => { const calls = { render: 0 }; return { calls, make: (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() { calls.render++; }, dispose() {}, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer }; };
let clock = 2;
const step = (s: TaiSessionV1, e: Record<string, unknown>) => reduceTaiSession(s, { epoch: s.epoch, at: clock++, ...e } as TaiSessionEvent);
const idle = () => newTaiSession({ sessionId: 's2-idle', mode: 'text', at: 1 });
const connected = (id: string) => step(newTaiSession({ sessionId: id, mode: 'qwen-local', at: 1 }), { type: 'session.connected' });
const speaking = () => { let s = step(connected('s2-speak'), { type: 'response.started', responseId: 'r1', source: 'qwen-local' }); s = step(s, { type: 'response.generated', responseId: 'r1', text: 'one two three', cumulative: true }); return step(s, { type: 'playback.started', responseId: 'r1' }); };
const hearing = () => step(connected('s2-hear'), { type: 'mic.started' });
const convo = (session: TaiSessionV1) => ({ session, transports: [], voices: {}, voiceIds: {}, onVoice() {}, onLoadVoices() {}, onStart() {}, onStop() {}, onInterrupt() {}, composer: <div>composer</div> });
/** A phone's message, run by the real runner as the long poll hands it over; `answer` lets her reply finish. */
const phoneTurn = () => {
  let turns: unknown[] = [], take!: () => void;
  const taken = new Promise<void>(r => { take = r; }), posted: Array<{ path: string; body: { status?: string } }> = [];
  const runner = createRemoteRunner({ session: () => ({ sessionId: 's2-phone', mode: 'text', activeResponseId: null, turns }) as unknown as TaiSessionV1,
    fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => { posted.push({ path: String(input), body: JSON.parse(String(init?.body ?? '{}')) }); return new Response('{}'); }) as typeof fetch,
    submit: async () => { await taken; turns = [{ id: 'u', role: 'user', text: 'x' }, { id: 'a', role: 'assistant', responseId: 'r', generatedText: 'A made-up reply.', heardText: '', delivery: 'text-only', textCompletedAt: 1 }]; return { accepted: true as const, turnId: 'u', done: Promise.resolve() }; } });
  let done!: Promise<void>;
  return { begin: () => act(async () => { done = runner.handle({ kind: 'turn', id: 'rt-s2', text: 'x', deviceId: 'd-made-up', deviceName: 'Made-up phone', lookSenses: false, via: 'link' }); await new Promise(r => setTimeout(r, 5)); }),
    answer: async () => { await act(async () => { take(); await done; }); assert.equal(posted.at(-1)!.body.status, 'answered', JSON.stringify(posted.at(-1))); runner.stop(); },
    stop: async () => { take(); await done?.catch(() => undefined); runner.stop(); } };
};

await provesAsync({ ...C, id: 'v68814.s2.g0.a_phones_real_turn_draws_answering_iphone_until_it_ends_and_gives_way_to_what_is_for_him_at_the_mac', sourceRef: 'remoteRelay handle → remotePresence → TaiCompanion runtimeHere; visualPreview remote-mobile' }, async () => {
  __resetTaiSessionForTests(); resetVisualPreviewForTests();
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el), gl = renderer();
  const render = async (s: TaiSessionV1) => { await act(async () => root.render(<TaiCompanion active selected={false} stageVisible={false} webgl createRenderer={gl.make} conversation={convo(s)} />)); await tick(20); };
  const runtime = () => q('.tai-host')?.dataset.taiRuntime, says = () => q('.tai-dock')?.textContent ?? '';
  let turn = phoneTurn();
  try {
    await render(idle()); assert.equal(runtime(), 'rest'); assert.doesNotMatch(says(), /Answering iPhone/);
    await turn.begin(); assert.equal(remotePresence().phase, 'responding');
    await until(() => runtime() === 'remote-mobile', 'the phone’s turn is with her'); assert.match(says(), /Answering iPhone/);
    await render(speaking()); assert.equal(runtime(), 'speaking', 'her voice here comes first'); assert.doesNotMatch(says(), /Answering iPhone/);
    await render(hearing()); assert.equal(runtime(), 'listening', 'his microphone here hearing him comes first'); assert.doesNotMatch(says(), /Answering iPhone/);
    await render(idle()); assert.equal(runtime(), 'remote-mobile');
    await turn.answer(); await until(() => runtime() === 'rest', 'the turn ended: back to rest'); assert.equal(remotePresence().phase, 'idle'); assert.doesNotMatch(says(), /Answering iPhone/);

    assert.deepEqual(VISUAL_PREVIEW_STATES.filter(s => s.id === 'remote-mobile').map(s => s.label), ['Answering iPhone']);
    assert.equal(previewLook('remote-mobile').runtime.state, 'remote-mobile');
    await act(async () => { playVisualPreview('remote-mobile'); }); await until(() => runtime() === 'remote-mobile', 'the previewer plays it'); assert.equal(remotePresence().phase, 'idle');
    await act(async () => { playVisualPreview('speaking'); }); await until(() => runtime() === 'speaking', 'another preview');
    turn = phoneTurn(); await turn.begin();
    await until(() => visualPreviewPlaying() === null, 'a real phone turn ends a preview'); await until(() => runtime() === 'remote-mobile', 'and is drawn itself');
    await turn.answer(); await until(() => runtime() === 'rest', 'rest again');
  } finally { await turn.stop(); await act(async () => root.unmount()); el.remove(); resetVisualPreviewForTests(); }
});

type Buf = { g: { n: number; pos: Float32Array }; dpos: Float32Array; net: THREE.Group; last: number; frame: (t: number) => void };
await provesAsync({ ...C, id: 'v68814.s2.g0.the_scene_moves_her_nodes_into_the_bars_and_back_and_places_them_at_once_under_reduced_motion', sourceRef: 'taiScene.ts setBars, nextFigure, docSpring, barsBreathe' }, async () => {
  const host = document.createElement('div'); document.body.append(host); const gl = renderer();
  const raf = g.requestAnimationFrame; g.requestAnimationFrame = () => 0;   // only the frames drawn here
  const scene = new TaiScene(host, { quality: 'low', reducedMotion: false, volatility: 0, compact: false }, gl.make);
  const b = scene as unknown as Buf;
  const frames = (seconds: number) => { for (let i = 0; i < Math.round(seconds / 0.04); i++) b.frame(b.last + 40); };
  /** How far her nodes stand, as seen, from their places in the bars. */
  const fromBars = () => { const at = barPlaces(b.g.n), v = b.net.position.clone(); let s = 0; for (let i = 0; i < b.g.n; i++) { v.set(b.dpos[i * 3]!, b.dpos[i * 3 + 1]!, b.dpos[i * 3 + 2]!).applyQuaternion(b.net.quaternion); s += Math.hypot(v.x - at[i]!.x, v.y - at[i]!.y); } return s / b.g.n; };
  const fromSphere = () => { let s = 0; for (let i = 0; i < b.g.n; i++) s += Math.hypot(b.dpos[i * 3]! - b.g.pos[i * 3]!, b.dpos[i * 3 + 1]! - b.g.pos[i * 3 + 1]!, b.dpos[i * 3 + 2]! - b.g.pos[i * 3 + 2]!); return s / b.g.n; };
  const set = (state: string) => scene.setRuntime({ state, micOn: false, speaking: false, fixture: false } as never);
  try {
    scene.setActive(true); frames(1);
    const sphere = fromSphere(), apart = fromBars(); assert.ok(apart > 25, `at rest she is not the bars (${apart.toFixed(1)})`);
    set('remote-mobile'); frames(0.04); assert.ok(fromBars() > apart / 2, 'she flies there; she does not jump');
    frames(4); assert.ok(fromBars() < 3, `her nodes are in the bars (${fromBars().toFixed(2)})`);
    set('rest'); frames(6); assert.ok(fromSphere() < sphere + 3, `and back on her sphere (${fromSphere().toFixed(2)} vs ${sphere.toFixed(2)})`);
    scene.setReducedMotion(true); frames(1);
    let had = scene.stats().frames; frames(2); assert.ok(scene.stats().frames - had <= 1, 'reduced motion at rest draws only on change');
    set('remote-mobile'); frames(0.04); assert.ok(fromBars() < 3, `reduced motion: there at once (${fromBars().toFixed(2)})`);
    had = scene.stats().frames; frames(2); const drew = scene.stats().frames - had;
    assert.ok(drew >= 8 && drew <= 20, `a few frames a second while the still bars breathe (${drew} in 2 s)`);
    set('rest'); frames(0.04); assert.ok(fromSphere() < sphere + 3, 'and home at once');
  } finally { scene.dispose(); host.remove(); g.requestAnimationFrame = raf; }
  assert.equal(foreign, 0, 'nothing reached the network');
});

setMemoryTransportForTests(null);
finishEvidenceSuite('v68814-s2-activity-and-mobile-state');
