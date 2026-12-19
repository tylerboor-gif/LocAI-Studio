// v6.8.8.6 session 5B, Gate R (R5) — the errand pill. The real TaiToday and the real ErrandPill on a stubbed standing transport.
// While no "act for me" arrangement is live (router/intents.ts LIVE_ACT_ARRANGEMENT is null) an errand starts from its pill:
//   · Today's "TIA is working on" header shows it (data-tai-errand-pill="today"), unpressed, in the header's action slot,
//   · the pill beside the composer (data-tai-errand-pill="composer", the same component) shares its state: pressing either sets
//     aria-pressed on both, the label says his next message is an errand, and pressing again takes it back,
//   · taking the mark (the hybrid brain reading it for his next message) puts both pills back without a press,
//   · it is a plain button and never presses for him: nothing is armed until he presses.
// v6.8.8.9 s9 Gate C (C1, rule 19) [Ty, 12-13, 12-18]: the composer's pill is gone (ErrandPill where="composer" renders nothing);
//   Today's pill is the one pill, and these proofs press it where they pressed the composer's.
// Made-up state; the page's clock is fixed; nothing depends on today's date. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiToday } from '../../src/components/TaiToday';
import { ErrandPill } from '../../src/components/TaiErrandPill';
import { LIVE_ACT_ARRANGEMENT } from '../../src/utils/tai/router/intents';
import { armErrand, errandArmed, takeErrandArmed } from '../../src/utils/tai/errands/armed';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { useState } from 'react';
import { setStandingTransportForTests, type StandingState } from '../../src/utils/tai/standing/client';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const HOUR = 3_600_000, NOW = new Date(2026, 11, 6, 12).getTime();
let clock = NOW; Date.now = () => clock;   // fixed; the session-6B proof steps it

const state: StandingState = { heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {}, board: [], loops: [], todaySeenAt: NOW - 2 * HOUR };
setStandingTransportForTests((async (url: string) => {
  const [path] = String(url).replace('/launcher/tai/standing/', '').split('?');
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  if (path === 'state') return ok(state);
  if (path === 'errands') return ok({ errands: [] });
  if (path === 'mac') return ok({ at: NOW, ms: 1, seeApps: true, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 1, availableMemBytes: 1, swapUsedBytes: 0, swapTotalBytes: 0, freeDiskBytes: 1, power: { source: 'ac', batteryPercent: null, charging: null }, appsCounted: 0, topByMemory: [], topByCpu: [] });
  if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important' });
  if (path === 'idle') return ok({ ok: false, macIdleMs: 0, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
  return ok({}, 404);
}) as typeof fetch);
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;
let mem: string | null = null; setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } });
await loadAnalyst();

/** Today with the composer's pill beside it (the host renders that one; here it is the same component on its own). */
const mount = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<><div data-composer-stand-in><ErrandPill where="composer" /></div><TaiToday queue={createJobQueue({ persist: () => undefined })} /></>); await settle(100); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove()); } };
};
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(40); }); };
const pill = (h: Element, where: 'today' | 'composer') => q(h, `[data-tai-errand-pill="${where}"]`);

await provesAsync({ ...C, id: 'v6886.s5b.r5_today_shows_the_errand_pill_in_its_working_header_and_pressing_it_arms_the_next_message', sourceRef: 'TaiToday.tsx SurfaceHead actions → TaiErrandPill.tsx ErrandPill; errands/armed.ts' }, async () => {
  armErrand(false);
  assert.equal(LIVE_ACT_ARRANGEMENT, null, '6C K1: none is live; an errand starts from the pill, and the pill stays');
  const m = await mount();
  try {
    assert.equal(qa(m.host, '[data-tai-errand-pill="today"]').length, 1, 'one pill on Today'); assert.equal(qa(m.host, '[data-tai-errand-pill="composer"]').length, 0, 's9 Gate C (C1): "Start an errand" has left the composer (its placement renders nothing)');
    const t = pill(m.host, 'today')!;
    assert.equal(t.tagName, 'BUTTON'); assert.equal(t.getAttribute('type'), 'button'); assert.ok(t.closest('[data-tai-today-working]'), 'it is in the "TIA is working on" surface'); assert.ok(t.closest('.ui-surface-head .ui-surface-actions'), 'in the header\'s action slot');
    assert.match(text(q(m.host, '[data-tai-today-working] .ui-surface-title')), /TIA is working on/);
    assert.equal(t.getAttribute('aria-pressed'), 'false', 'not pressed until he presses it'); assert.equal(text(t), 'Start an errand'); assert.match(t.getAttribute('title') ?? '', /next message to TIA an errand/); assert.equal(errandArmed(), false, 'rendering it arms nothing');
    assert.match(text(q(m.host, '[data-tai-today-working]')), /Nothing right now\./, 'with nothing open the empty line stays');
    await click(t);
    assert.equal(errandArmed(), true, 'pressing it arms his next message'); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'true'); assert.equal(text(pill(m.host, 'today')), 'Errand · your next message'); assert.match(pill(m.host, 'today')!.getAttribute('title') ?? '', /Press again to take it back/);
    await click(pill(m.host, 'today'));
    assert.equal(errandArmed(), false, 'pressing again takes it back'); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'false'); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'false'); assert.equal(text(pill(m.host, 'today')), 'Start an errand');
  } finally { await act(async () => { armErrand(false); }); await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6886.s5b.r5_the_two_pills_share_one_mark_and_the_hybrid_taking_it_puts_both_back', sourceRef: 'TaiErrandPill.tsx (useSyncExternalStore over errands/armed.ts)' }, async () => {
  armErrand(false);
  const m = await mount();
  try {
    await click(pill(m.host, 'today'));
    assert.equal(errandArmed(), true); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'true'); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'true', 'pressing the composer\'s pill sets Today\'s too');
    // his next message: the hybrid brain takes the mark once; both pills go back without a press
    await act(async () => { assert.equal(takeErrandArmed(), true); await settle(20); });
    assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'false', 'the mark was taken: not pressed any more'); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'false'); assert.equal(text(pill(m.host, 'today')), 'Start an errand');
    await act(async () => { assert.equal(takeErrandArmed(), false, 'once'); await settle(10); });
    // pressed from outside (the revision, not a press, moves the view)
    await act(async () => { armErrand(true); await settle(20); }); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'true');
    await act(async () => { armErrand(false); await settle(20); }); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'false');
  } finally { await act(async () => { armErrand(false); }); await m.unmount(); }
});

/* ── session 6B (E4): a TYPED message after the pill goes the way a spoken one does ── */
const TURN1 = 'my Chicago trip on the practice site, central lot.', TURN2 = 'Book parking for my Chicago trip on the practice site central lot';
await provesAsync({ ...C, id: 'v6886.s6b.e4_a_typed_message_after_the_pill_reaches_the_errand_start_asks_when_none_is_read_and_the_next_one_is_read_as_the_errand', sourceRef: 'TaiErrandPill.tsx, errands/armed.ts errandMissed, brains/hybridBrain.ts (typed turn → errand start; session 6B E4)' }, async () => {
  armErrand(false); clock = NOW;
  const seen = { apple: 0, qwen: 0, decide: 0, lookups: 0 }, starts: string[] = [], answers: Array<string | null> = [null, 'Started the Chicago errand.'];
  const decide: Decide = (async () => { seen.decide++; return { values: {}, ms: 1 }; }) as unknown as Decide, facts: Facts = (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {}, respond: async () => { seen.apple++; return 'Apple answers.'; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => { seen.qwen++; return 'Qwen answers.'; } };
  const hybrid = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    errand: { follows: () => false, revise: async () => null, start: async (t: string) => { starts.push(t); return answers.shift() ?? null; } } });
  await hybrid.prepare!(new AbortController().signal);
  const lines: string[] = [], routes: Array<Record<string, unknown>> = []; let turns = 0;
  /** The composer's own submit (typed), standing in for the app's composer: one typed turn through the real hybrid brain. */
  const sendTyped = async (text: string) => { turns++; await (hybrid as unknown as TaiResponder).respond(text, { turnIndex: turns, history: [], currentTurnId: `typed-${turns}`, sessionId: 'pill-6b', origin: 'typed',
    onRoute: (r: Record<string, unknown>) => { routes.push(r); }, onText: (t: string) => { lines.push(t); }, freshLookup: async () => { seen.lookups++; return null; } } as unknown as TaiResponderContext); };
  const Composer = () => { const [box, setBox] = useState<HTMLInputElement | null>(null); return <div data-composer-typed><input data-composer-input ref={setBox} defaultValue="" /><button type="button" data-composer-send onClick={() => { if (box) { const t = box.value; box.value = ''; void sendTyped(t); } }}>Send</button></div>; };
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<><div data-composer-stand-in><ErrandPill where="composer" /><Composer /></div><TaiToday queue={createJobQueue({ persist: () => undefined })} /></>); await settle(100); });
  const type = async (t: string) => {
    (q(host, '[data-composer-input]') as HTMLInputElement).value = t;
    await act(async () => { (q(host, '[data-composer-send]') as HTMLElement).click(); await settle(60); });
  };
  try {
    // pill pressed, then TYPED text: it reaches the errand start; the errand read finds none
    await click(pill(host, 'today')); assert.equal(errandArmed(), true); assert.equal(pill(host, 'today')!.getAttribute('aria-pressed'), 'true');
    clock += 1_000; await type(TURN1);
    assert.deepEqual(starts, [TURN1], 'the typed text reached the errand start, as a spoken one would');
    assert.deepEqual(lines, ["I couldn't tell what errand you want from that. What would you like me to do?"], 'her asking line shows');
    assert.ok(routes.every(r => r.answeredBy === 'none'), `answered by none: ${JSON.stringify(routes)}`); assert.deepEqual([seen.lookups, seen.decide, seen.apple, seen.qwen], [0, 0, 0, 0], 'no search runs, no decision, no model reply');
    assert.equal(errandArmed(), true, 'the mark is back'); assert.equal(pill(host, 'today')!.getAttribute('aria-pressed'), 'true', 'and both pills show it again'); assert.equal(pill(host, 'today')!.getAttribute('aria-pressed'), 'true');
    // the next typed message is read as the errand
    clock += 30_000; await type(TURN2);
    assert.deepEqual(starts, [TURN1, TURN2], 'the next typed message is passed to the errand start'); assert.equal(lines[1], 'Started the Chicago errand.'); assert.equal(seen.decide, 0); assert.equal(errandArmed(), false, 'the errand started: the mark is gone');
    assert.equal(pill(host, 'today')!.getAttribute('aria-pressed'), 'false', 'both pills are back to unpressed'); assert.equal(pill(host, 'today')!.getAttribute('aria-pressed'), 'false');
    // a second miss ends it, and the typed message after that is an ordinary turn
    answers.push(null, null); await click(pill(host, 'today')); clock += 1_000; await type(TURN1); await type(TURN1);
    assert.equal(lines[3], "I still couldn't tell what errand you want, so I've left it. Press Start an errand when you want me to take one on.");
    assert.equal(errandArmed(), false); assert.equal(pill(host, 'today')!.getAttribute('aria-pressed'), 'false', 'a second miss ends the mark in the pills too');
    assert.equal(seen.lookups, 0, 'no search ran at any point');
  } finally { await act(async () => { armErrand(false); root.unmount(); }); host.remove(); document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove()); }
});

finishEvidenceSuite('v6.8.8.6 session 5B Gate R: the errand pill on Today and beside the composer, one shared mark');
