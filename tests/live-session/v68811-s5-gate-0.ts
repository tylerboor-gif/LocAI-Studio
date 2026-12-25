// v6.8.8.11 session 5, Gate 0 (Ty 12-22). (0.1) the pill of a marked neuron rests where the neuron rests, without her flicker or the camera's shake, and
// labels neither flip nor trail; (0.2) a read she answers with only another call is asked once more with no tools, and LocAI's own tab is said to be LocAI;
// (0.3) thanks for an event is no calendar question; (0.4) no "himself" in the insights; (0.5) a new contract is offered without touching PAID_LINEUP.
// Real: TaiScene, the delivery layer's helpers, runDeepTool, desktopDataText, calendarReadRequest, the records and paidModels. Stand-ins: a WebGL renderer
// that draws nothing, a fixed stage size, hand-driven frames, a seeded Math.random, a scripted seat and reads. Made-up sentences and models. No network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import type * as THREE from 'three';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { TaiScene } from '../../src/components/tai/taiScene';
import { setOpenNode, openNodeAt, __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import { spreadLabels, settleLabel, inFront, LABEL_FLIP_PX, type LabelBox, type LabelMove } from '../../src/components/TaiDelivery';
import { runDeepTool, DESKTOP_ANSWER_LINE, READ_AGAIN_LINE, DESKTOP_READ_SAID, DESKTOP_NOT_READ_SAID } from '../../src/utils/tai/turn/deepTools';
import { RECALL_FOUND_NOTE, RECALL_READ_SAID } from '../../src/utils/tai/memory/recallPast';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { desktopDataText, isLocAIPage } from '../../src/utils/tai/senses/desktopBridge';
import { calendarReadRequest } from '../../src/utils/tai/senses/calendarRange';
import { hostFirstCalendarTurn } from '../../src/utils/tai/senses/hostFirst';
import { MODEL_ROLES } from '../../src/utils/tai/insights/view';
import { ROUTE_FIELDS } from '../../src/utils/tai/insights/workbench';
import { paidModels, paidModelOf, paidToolOffers, setPaidChoice, paidChoice, resetPaidChoiceForTests, PAID_LINEUP } from '../../src/utils/tai/brains/paidChoice';
import { EXACT_MODEL_CONTRACTS, type ExactModelContract } from '../../src/data/exactModelContracts';
import { GEMINI_EXACT_CONTRACTS, GEMINI_HYDROGEN, type GeminiExactContract } from '../../src/data/geminiArgonContract';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
let network = 0;
globalThis.fetch = (async () => { network++; throw new Error('no network in this proof'); }) as typeof fetch;

/* ── 0.1 the pill ── */
const elementProto = Object.getPrototypeOf(document.createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 } });
elementProto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400 });
const win = window as unknown as { innerWidth?: number; innerHeight?: number };
if (!Number.isFinite(win.innerWidth)) win.innerWidth = 1280; if (!Number.isFinite(win.innerHeight)) win.innerHeight = 800;
const renderer = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer;
type Inner = { last: number; frame(t: number): void; kick(n: number): void; openIdx: Record<string, number>; g: { adj: number[][] }; fl: Float32Array; sx: Float32Array; sy: Float32Array };
type Point = { x: number; y: number };
/** How much the step from one frame to the next changes (px). */
const jerk = (p: readonly Point[], i: number) => Math.hypot(p[i]!.x - 2 * p[i - 1]!.x + p[i - 2]!.x, p[i]!.y - 2 * p[i - 1]!.y + p[i - 2]!.y);
const worst = (p: readonly Point[], at: readonly number[]) => Math.max(...at.map(i => jerk(p, i)));

proves({ ...C, id: 'v68811.s5.g0.the_marked_neurons_published_place_stays_smooth_while_pulses_land_and_the_camera_shakes', sourceRef: 'components/tai/taiScene.ts calm, calmAt, MARKED_SWAY' }, () => {
  const realRaf = globalThis.requestAnimationFrame, realCancel = globalThis.cancelAnimationFrame, realRandom = Math.random;
  let seed = 68811;
  Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  globalThis.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame;   // the frames below are the only ones
  globalThis.cancelAnimationFrame = () => {};
  const host = document.createElement('div'); document.body.append(host);
  __resetDeliveryBusForTests();
  const scene = new TaiScene(host, { quality: 'low', reducedMotion: false, volatility: 0.6, compact: false }, renderer);
  try {
    scene.setActive(true);
    const b = scene as unknown as Inner, k = b.openIdx['handover-note']!;
    assert.ok(k >= 0, 'her note has a neuron');
    const marked = new Set(Object.values(b.openIdx)), neighbours = b.g.adj[k]!.filter(n => !marked.has(n));
    assert.ok(neighbours.length > 0, 'an unmarked neighbour to compare with');
    setOpenNode('handover-note', 1, 'x');
    scene.setRuntime({ state: 'handover-note', micOn: false, speaking: false, fixture: false } as never);
    const step = () => b.frame(b.last + 16);
    for (let f = 0; f < 300; f++) step();   // past her easing in and the start of her own slow turn
    const pill: Point[] = [], drawn: Point[] = [], raw: Point[][] = neighbours.map(() => []), kicked: number[] = [];
    for (let f = 0; f < 200; f++) {
      if (f >= 2 && f % 12 === 0) { kicked.push(f); b.fl[k] = 1; for (const n of neighbours) b.fl[n] = 1; b.kick(0.3); }
      step();
      const at = openNodeAt('handover-note'); assert.ok(at, `frame ${f}: published`);
      pill.push({ x: at.x, y: at.y }); drawn.push({ x: b.sx[k]!, y: b.sy[k]! });
      neighbours.forEach((n, i) => raw[i]!.push({ x: b.sx[n]!, y: b.sy[n]! }));
    }
    const all = Array.from({ length: 198 }, (_, i) => i + 2);
    const calmest = worst(pill, all), jumpy = Math.max(...raw.map(p => worst(p, kicked))), apart = Math.max(...pill.map((p, i) => Math.hypot(p.x - drawn[i]!.x, p.y - drawn[i]!.y)));
    const travel = Math.hypot(pill.at(-1)!.x - pill[0]!.x, pill.at(-1)!.y - pill[0]!.y);
    console.log(`  pill: worst frame-to-frame change ${calmest.toFixed(3)} px (on kicks ${worst(pill, kicked).toFixed(3)}); unmarked neighbour on kicks ${jumpy.toFixed(2)} px; neuron to pill at most ${apart.toFixed(2)} px; it travelled ${travel.toFixed(1)} px`);
    assert.ok(travel > 1, 'the network did turn: the pill went with it');
    assert.ok(calmest < 0.35, `the published place shook: ${calmest.toFixed(3)} px`);
    assert.ok(jumpy > 1 && jumpy > calmest * 4, `the unmarked neighbour does jump (${jumpy.toFixed(2)} px), so this proof can fail`);
    assert.ok(apart < 8, `the neuron strayed ${apart.toFixed(2)} px from its pill`);
  } finally {
    scene.dispose(); host.remove(); __resetDeliveryBusForTests();
    globalThis.requestAnimationFrame = realRaf; globalThis.cancelAnimationFrame = realCancel; Math.random = realRandom;
  }
});

const box = (y: number, x = 0): LabelBox => ({ x, y, w: 100, h: 20 });
const overlap = (a: LabelBox, b: LabelBox) => a.x < b.x + b.w - 1e-6 && a.x + a.w > b.x + 1e-6 && a.y < b.y + b.h - 1e-6 && a.y + a.h > b.y + 1e-6;
proves({ ...C, id: 'v68811.s5.g0.a_label_keeps_its_side_until_the_other_is_nearer_by_label_flip_px', sourceRef: 'TaiDelivery.tsx spreadLabels (was)' }, () => {
  const run = (keep: boolean) => { let was = [0, 0]; const signs: number[] = [];
    for (let f = 0; f < 40; f++) { const dy = spreadLabels([box(100), box(f % 2 ? 100.6 : 99.4)], keep ? { was } : {}); signs.push(Math.sign(dy[1]!)); was = dy; }
    return new Set(signs); };
  assert.equal(run(false).size, 2, 'with no memory a hair either way throws it up and down');
  assert.equal(run(true).size, 1, 'with it, one side');
  assert.equal(LABEL_FLIP_PX, 14);
  // below it is 24 - d, above it 24 + d, where d is how far under the first it sits
  const side = (d: number, was: number) => Math.sign(spreadLabels([box(100), box(100 + d)], { was: [0, was] })[1]!);
  assert.equal(side(-6, 24), 1, 'up is nearer by 12: it stays below'); assert.equal(side(-8, 24), -1, 'nearer by 16: it goes up');
  assert.equal(side(6, -24), -1, 'down is nearer by 12: it stays above'); assert.equal(side(8, -24), 1, 'nearer by 16: it goes down');
  const dy = spreadLabels([box(100.25), box(99.3)], { was: [0, 30] })[1]!;
  assert.ok(Math.abs(dy - (100.25 + 24 - 99.3)) < 1e-9 && !Number.isInteger(dy), `unrounded: ${dy}`);
  let seed = 5; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 600; n++) {
    const floor = 500, labels = Array.from({ length: 2 + Math.floor(rand() * 4) }, () => ({ x: 80 + rand() * 220, y: 40 + rand() * (floor - 70), w: 60 + rand() * 90, h: 18 + rand() * 12 }));
    const moved = spreadLabels(labels, { floor, was: labels.map(() => (rand() - 0.5) * 80) }), at = labels.map((l, i) => ({ ...l, y: l.y + moved[i]! }));
    at.forEach((l, i) => { assert.ok(l.y + l.h <= floor + 1e-6, `run ${n}`); for (let j = 0; j < i; j++) assert.ok(!overlap(l, at[j]!), `run ${n}: ${i} covers ${j}`); });
  }
});

proves({ ...C, id: 'v68811.s5.g0.a_label_follows_a_drifting_target_exactly_and_eases_only_a_jump', sourceRef: 'TaiDelivery.tsx settleLabel, inFront' }, () => {
  let m: LabelMove | undefined;
  for (let f = 0; f < 60; f++) { const to = 10 + f * 0.7; m = settleLabel(m, to, 16); assert.deepEqual(m, { target: to, rest: 0 }, 'a drift is followed exactly'); }
  m = settleLabel({ target: 10, rest: 0 }, 40, 16);
  assert.equal(m.target + m.rest, 10, 'on the jump it is still where it was shown');
  let ms = 0, shown = 10;
  while (m.rest !== 0 && ms < 1000) { m = settleLabel(m, 40, 16); ms += 16; assert.ok(m.target + m.rest >= shown, 'one way'); shown = m.target + m.rest; }
  assert.ok(ms >= 200 && ms <= 400, `gone after ${ms} ms`); assert.equal(shown, 40);
  assert.deepEqual(settleLabel({ target: 10, rest: -5 }, 40, 16, true), { target: 40, rest: 0 }, 'still: nothing eases');
  assert.equal(inFront(0.44, false), false); assert.equal(inFront(0.44, true), true, 'on her limb it stays as it was');
  assert.equal(inFront(0.47, false), true); assert.equal(inFront(0.405, true), false);
});

/* ── 0.2 the read she answered with another call ── */
type Body = Record<string, any>;
const TOOL = { id: 'c2', name: 'desktop_context', arguments: '{"kind":"browser_tab"}' };
const READ = 'Active browser tab (data, from his Mac): a made-up tide table.';
interface Turn { call?: string; say: string }
async function turn(turns: Turn[], o: { tool?: 'desktop_context' | 'recall_past'; keepTools?: boolean; ok?: boolean } = {}) {
  const tool = o.tool ?? 'desktop_context', asked: TaiResponderContext[] = [], routes: Body[] = [];
  let spoken = '';
  const seat = { respond: async (_t: string, c: TaiResponderContext) => { const t = turns[asked.length] ?? { say: '' }; asked.push(c); if (t.call) c.turnTools?.onCall({ ...TOOL, name: t.call }); return t.say; } } as unknown as TaiResponder;
  const out = await runDeepTool({ text: 'What am I looking at?', words: '', calls: [{ id: 'c1', name: tool, arguments: tool === 'recall_past' ? '{"query":"made-up"}' : TOOL.arguments }], seat, ...(o.keepTools === false ? {} : { keepTools: true }),
    context: { turnIndex: 1, origin: 'typed', currentTurnId: 't', sessionId: 's', history: [], signal: new AbortController().signal, onText: (x: string) => { spoken += x; }, onReceipt: () => {}, onRoute: (r: Body) => { routes.push(r); },
      turnTools: { tools: [], rule: 'rule', onCall: () => assert.fail('the turn\'s own recorder is not used after a call') } } as unknown as TaiResponderContext,
    deps: { replay: () => false, browsers: () => [], desktopOn: () => ['browser_tab'], readDesktop: (async () => o.ok === false ? { ok: false, status: 'refused', text: READ } : { ok: true, status: 'ran', text: READ }) as never,
      recallPast: (async () => ({ outcome: 'found', text: 'A made-up memory.', count: 1 })) as never } });
  return { out, asked, spoken, route: Object.assign({}, ...routes) as Body };
}

await provesAsync({ ...C, id: 'v68811.s5.g0.a_desktop_read_answered_with_only_another_call_is_asked_once_more_with_no_tools', sourceRef: 'turn/deepTools.ts runDeepTool reading, DESKTOP_ANSWER_LINE, READ_AGAIN_LINE; route.afterToolAgain' }, async () => {
  const t = await turn([{ call: 'desktop_context', say: '' }, { say: 'A tide table.' }, { say: 'never' }]);
  assert.equal(t.asked.length, 2); assert.ok(t.asked[0]!.turnTools, 'first with her tools'); assert.equal(t.asked[1]!.turnTools, undefined, 'then with none');
  assert.equal(t.asked[0]!.hostRead, `${READ}\n${DESKTOP_ANSWER_LINE}`); assert.equal(t.asked[1]!.hostRead, `${READ}\n${DESKTOP_ANSWER_LINE}\n${READ_AGAIN_LINE}`);
  assert.deepEqual(t.asked[1]!.readFrom, ['desktop'], 'the same marks');
  assert.equal(t.out, 'A tide table.'); assert.deepEqual(t.route.afterToolCalls, ['desktop_context']); assert.equal(t.route.afterToolAgain, true);
  assert.ok(!t.spoken.includes(DESKTOP_READ_SAID)); assert.notEqual(t.route.answeredBy, 'none');
});

await provesAsync({ ...C, id: 'v68811.s5.g0.it_is_asked_again_once_only_and_only_for_a_call_with_no_words', sourceRef: 'turn/deepTools.ts runDeepTool reading, orLine' }, async () => {
  const twice = await turn([{ call: 'desktop_context', say: '' }, { say: '' }, { say: 'never' }]);
  assert.equal(twice.asked.length, 2); assert.equal(twice.out, DESKTOP_READ_SAID); assert.ok(twice.spoken.includes(DESKTOP_READ_SAID));
  const words = await turn([{ call: 'desktop_context', say: 'A tide table.' }]);
  assert.equal(words.asked.length, 1); assert.equal(words.out, 'A tide table.'); assert.equal(words.route.afterToolAgain, undefined);
  const silent = await turn([{ say: '' }, { say: 'never' }]);
  assert.equal(silent.asked.length, 1, 'no call: nothing to recover'); assert.equal(silent.out, DESKTOP_READ_SAID); assert.equal(silent.route.afterToolAgain, undefined);
  const bare = await turn([{ call: 'desktop_context', say: '' }, { say: 'never' }], { keepTools: false });
  assert.equal(bare.asked.length, 1); assert.equal(bare.asked[0]!.turnTools, undefined); assert.equal(bare.out, DESKTOP_READ_SAID);
  const refused = await turn([{ say: '' }], { ok: false });
  assert.equal(refused.asked[0]!.hostRead, READ, 'a refused read is not to be answered from'); assert.equal(refused.out, DESKTOP_NOT_READ_SAID);
});

await provesAsync({ ...C, id: 'v68811.s5.g0.a_recall_past_look_answered_with_only_another_call_is_asked_once_more_too', sourceRef: 'turn/deepTools.ts runDeepTool (recall_past through reading)' }, async () => {
  const t = await turn([{ call: 'recall_past', say: '' }, { say: 'You told me.' }], { tool: 'recall_past' });
  assert.equal(t.asked.length, 2); assert.equal(t.asked[1]!.turnTools, undefined); assert.equal(t.asked[1]!.hostRead, `${RECALL_FOUND_NOTE}\n${READ_AGAIN_LINE}`);
  assert.equal(t.asked[1]!.hostData?.text, 'A made-up memory.'); assert.equal(t.out, 'You told me.'); assert.equal(t.route.afterToolAgain, true); assert.ok(!t.spoken.includes(RECALL_READ_SAID));
});

/* ── 0.2 his own tab ── */
proves({ ...C, id: 'v68811.s5.g0.locais_own_tab_and_an_empty_tab_are_said_for_what_they_are', sourceRef: 'senses/desktopBridge.ts desktopDataText, isLocAIPage' }, () => {
  const here = 'http://localhost:5173';
  const tab = (url: string) => desktopDataText('browser_tab', { browser: 'Safari', url, title: 'A title' }, [], here);
  for (const host of ['localhost', '127.0.0.1', '[::1]']) {
    assert.equal(isLocAIPage(`http://${host}:5173/tai`, here), true, host);
    const said = tab(`http://${host}:5173/tai`); assert.ok(said.includes('tab is LocAI itself, the page he is talking to you in; only the window in front is read in Safari.'), said); assert.ok(!said.includes('Title:') && !said.includes(host), said);
  }
  for (const url of ['http://localhost:3000/', 'http://127.0.0.1:8080/x', 'https://example.com:5173/', 'not an address']) assert.equal(isLocAIPage(url, here), false, url);
  assert.ok(!tab('http://localhost:3000/').includes('LocAI itself'));
  for (const url of ['about:blank', 'chrome://newtab', 'chrome://newtab/']) assert.match(tab(url), /is an empty new tab, with no page in it\.$/, url);
  assert.equal(tab('https://example.com/tides'), 'Active browser tab (data, from his Mac; the address and title only, not the page): Safari\nTitle: A title\nAddress: https://example.com/tides\nTo say what the page says, open or look it up (look_up, or LocAI Browser) only if he asks.');
});

/* ── 0.3 thanks is no question ── */
const THANKED = "Well, realistically, that's going to be like a 7.5 hour drive, but thanks for putting it on the calendar.";
proves({ ...C, id: 'v68811.s5.g0.thanks_and_news_of_a_change_are_no_calendar_question', sourceRef: 'senses/calendarRange.ts calendarReadRequest; senses/hostFirst.ts hostFirstCalendarTurn' }, () => {
  for (const said of [THANKED, 'Thanks for putting it on the calendar.', 'You already added it to my calendar.', "It's on my calendar.", 'I scheduled it on my calendar']) assert.equal(calendarReadRequest(said), false, said);
  for (const said of ["what's on my calendar this week?", 'anything on my calendar tomorrow?', 'Is anything scheduled on my calendar tomorrow?', "so what's on my calendar this week", "Thanks! What's on my calendar tomorrow?", 'check my calendar for the 14th', 'Am I free on Friday?']) assert.equal(calendarReadRequest(said), true, said);
  assert.equal(hostFirstCalendarTurn(THANKED), false);
});

/* ── 0.4 ── */
proves({ ...C, id: 'v68811.s5.g0.the_insights_strings_call_no_model_himself_or_herself', sourceRef: 'insights/view.ts MODEL_ROLES; insights/workbench.ts ROUTE_FIELDS' }, () => {
  const said = [...Object.values(MODEL_ROLES), ...ROUTE_FIELDS.map(f => f.label)];
  assert.ok(said.length > 3); for (const s of said) assert.doesNotMatch(s, /\b(himself|herself)\b/i);
});

/* ── 0.5 a new contract ── */
proves({ ...C, id: 'v68811.s5.g0.a_new_contract_is_offered_first_in_its_group_without_touching_the_lineup', sourceRef: 'brains/paidChoice.ts paidModels, ordered, setPaidChoice' }, () => {
  /* v6.8.8.12 s1 (A4): a model the Hub wires in is listed by its record, before his line-up. */
  const added = paidModels().map(m => m.id).filter(id => !PAID_LINEUP.includes(id));
  assert.deepEqual(paidModels().map(m => m.id).filter(id => PAID_LINEUP.includes(id)), [...PAID_LINEUP], 'his line-up, in his order');
  const lineup = [...PAID_LINEUP];
  const claude = EXACT_MODEL_CONTRACTS as ExactModelContract[], gemini = GEMINI_EXACT_CONTRACTS as GeminiExactContract[], had = [claude.length, gemini.length] as const;
  const sonnet = claude.find(c => c.model === 'claude-sonnet-5-5')!;
  const made = (model: string, o: Partial<ExactModelContract> = {}): ExactModelContract => ({ ...sonnet, model, label: model, released: '2099-02-01', efforts: ['low', 'max'], defaultEffort: 'max', maxOutput: 4444, hostedTools: ['webSearch'], ...o });
  const madeG = (id: string, o: Partial<GeminiExactContract> = {}): GeminiExactContract => ({ ...GEMINI_HYDROGEN, id, label: id, verifiedOn: '2099-02-01', thinkingLevels: ['medium'], defaultThinking: 'medium', synchronousOutput: 5555, tools: ['googleSearch'], ...o });
  try {
    claude.push(made('claude-made-up-8', { released: '2099-01-01' }), made('claude-made-up-9'), made('claude-made-up-retired', { lifecycle: 'retired' }), made('claude-made-up-voice', { output: ['audio'] }));
    gemini.push(madeG('gemini-made-up-9'), madeG('gemini-made-up-voice', { supportedNeeds: ['audio-input'] }));
    const all = paidModels(), of = (p: string) => all.filter(m => m.provider === p).map(m => m.id);
    assert.deepEqual(of('anthropic'), ['claude-made-up-9', 'claude-made-up-8', ...added.filter(i => i.startsWith('claude-')), ...lineup.filter(i => i.startsWith('claude-'))], 'newest first, then the line-up');
    assert.deepEqual(of('gemini'), ['gemini-made-up-9', ...added.filter(i => i.startsWith('gemini-')), ...lineup.filter(i => i.startsWith('gemini-'))]);
    assert.ok(!all.some(m => /retired|voice/.test(m.id)), 'none retired, none that writes no text');
    const c = paidModelOf('claude-made-up-9')!, g = paidModelOf('gemini-made-up-9')!;
    assert.deepEqual([c.levels, c.defaultLevel, c.maxOutput, c.hostedTools, c.levelName], [['low', 'max'], 'max', 4444, ['webSearch'], 'Effort']);
    assert.deepEqual([g.levels, g.defaultLevel, g.maxOutput, g.hostedTools, g.levelName], [['medium'], 'medium', 5555, ['googleSearch'], 'Thinking']);
    assert.deepEqual(paidToolOffers(c).map(t => t.id), ['webSearch']); assert.deepEqual(paidToolOffers(g).map(t => t.id), ['googleSearch']);
    setPaidChoice({ model: c.id, level: 'max', maxOutput: 4444, tools: ['webSearch'] }); assert.equal(paidChoice()!.model, c.id);
    setPaidChoice({ model: g.id, level: 'medium', maxOutput: 5555 }); assert.equal(paidChoice()!.model, g.id);
    assert.deepEqual([...PAID_LINEUP], lineup);
  } finally { claude.length = had[0]; gemini.length = had[1]; resetPaidChoiceForTests(); }
  assert.deepEqual(paidModels().map(m => m.id).filter(id => PAID_LINEUP.includes(id)), [...PAID_LINEUP]);
  assert.equal(network, 0);
});

finishEvidenceSuite('v68811-s5-gate-0');
