// v6.8.5.3 Gate A — the app-wide persistent TAI. The real TaiAppHost (as App.tsx mounts it, outside every page) with the
// real TestLab page presenting it (hostedTai), driven through six very different routes. Proves: one TaiScene, one
// horizon-canvas mount and no accumulating subscriptions across route changes; Mini everywhere but Test Lab; the full
// stage inside Test Lab; one session and one composer draft surviving navigation with visible live state and Stop; the
// Whisper Dock summon/Escape with focus return; nothing started by Mini appearing; ambient listening still disarms when
// Test Lab is left even though the host persists. Stub GL (jsdom has no WebGL); no provider, microphone or pixels claimed.
import '../support/setup';
import { setFixtureTransports, saveTaiTransportPreference, loadTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import TaiAppHost from '../../src/components/TaiAppHost';
import { TestLab } from '../../src/pages/TestLab';
import { idbPutStrict } from '../../src/utils/idb';
import { armAmbient, getAmbient, resetAmbientForTests } from '../../src/utils/tai/ambient/ambient';
import { resetHeyTiaForTests, heyTiaOn, HEY_TIA_MINUTES } from '../../src/utils/tai/ambient/heyTia';
import { __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { TAI_ROUTE_EVENT, __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const calls: string[] = [];
let heyTiaYes = false;
// v6.8.6.4: the host's own loopback polls (Remote TAI relay, triggers) run by design since v6.8.6.3; they are not session or provider calls.
// v6.8.6.5 Checkpoint B: the host also reads Pocket's own voice roster at startup (a loopback read; nothing is sent anywhere).
/* v6.8.8.7 s4: + his timers (C1, read at start) and the consent ledger read for his Hey TIA yes (D3): loopback reads, nothing sent. */
const HOST_POLLS = /^(GET \/launcher\/tai\/(remote\/(inbox|stop)|triggers|standing\/notify\/clicks|standing\/timers|native\/consent|native\/status|standing\/bookings|pocket\/voices|use\/paid\/rows)(\?|$)|POST \/launcher\/tai\/(pocket\/trace|link\/ticket)$)/;   // + keep-ready's loopback trace (ids and state words, to the launcher only); v6.8.8.6 session 3 Gate N: the page's notification-click poll (loopback, ids only) is not a send; /* v6.8.8.6 session 5B: the host's loopback reads at mount (R8 build status, G2 bookings), not sends */ v6.8.8.9 s2 (rule 19, F1): the paid spend reads the launcher's rows once the page asks for them (loopback, numbers only)
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input); calls.push(`${init?.method ?? 'GET'} ${url}`);
  assert.ok(url.startsWith('/launcher/'), `no provider endpoint: ${url}`);
  if (url.endsWith('/tai/native/consent/arm')) return Response.json({ ok: true, expiresAt: Date.now() + 600_000 });
  if (url.endsWith('/tai/native/consent') && !init?.method) return Response.json(heyTiaYes ? { capabilities: [{ id: 'hey-tia', kind: 'standing', armed: true, standing: true }], log: [] } : { ok: true });   // v6.8.8.7 s4 (D3): his standing yes to "Hey TIA", when a test says he gave it
  return Response.json({ ok: true });
}) as typeof fetch;

// Counters: TaiScene renderers (one per scene) and horizon canvases (one WebGL2 request per mount).
let scenes = 0, horizonMounts = 0;
const make = (canvas: HTMLCanvasElement) => { scenes++; return { domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} } as unknown as THREE.WebGLRenderer; };
const createElement = document.createElement.bind(document);
document.createElement = ((tag: string, o?: ElementCreationOptions) => {
  const el = createElement(tag, o);
  if (tag === 'canvas') (el as HTMLCanvasElement).getContext = ((type: string) => { if (type === 'webgl2') horizonMounts++; return null; }) as HTMLCanvasElement['getContext'];
  return el;
}) as typeof document.createElement;
// Net window listeners per type: a route change may not leave subscriptions behind.
const net = new Map<string, number>();
const g = globalThis as unknown as { addEventListener: typeof addEventListener; removeEventListener: typeof removeEventListener; getComputedStyle?: unknown };
const add = g.addEventListener, remove = g.removeEventListener;
g.addEventListener = ((t: string, f: EventListenerOrEventListenerObject, o?: unknown) => { net.set(t, (net.get(t) ?? 0) + 1); return add(t, f, o as AddEventListenerOptions); }) as typeof addEventListener;
g.removeEventListener = ((t: string, f: EventListenerOrEventListenerObject, o?: unknown) => { net.set(t, (net.get(t) ?? 0) - 1); return remove(t, f, o as EventListenerOptions); }) as typeof removeEventListener;
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', opacity: '1', getPropertyValue: () => '' });

// Deterministic layout box (linkedom has no layout): a 1440×900 viewport, every element 640×400 at the origin.
const elementProto = Object.getPrototypeOf(createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 }, offsetHeight: { configurable: true, get: () => 120 }, offsetWidth: { configurable: true, get: () => 200 } });
elementProto.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400, toJSON() {} });
// The test DOM has no focus model: record focus() calls (as tai-void-composer does).
let focusedNode: Element | null = null;
Object.defineProperty(elementProto, 'focus', { configurable: true, value: function (this: Element) { focusedNode = this; } });
Object.defineProperty(document, 'activeElement', { configurable: true, get: () => focusedNode });
(globalThis as unknown as { innerWidth: number; innerHeight: number }).innerWidth = 1440; (globalThis as unknown as { innerHeight: number }).innerHeight = 900;
const settle = async (ms = 80) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const q = (s: string) => document.querySelector(s) as HTMLElement | null;
const props = (el: Element) => (el as unknown as Record<string, { onChange?: (e: unknown) => void }>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const click = async (el: Element | null) => { assert.ok(el, 'element to click'); await act(async () => { (el as HTMLElement).click(); }); await settle(40); };
const hosts = () => document.querySelectorAll('.tai-host').length;

const ROUTES = ['projects', 'hub', 'generate', 'gallery', 'roundtable'] as const;
function Shell({ page, visited }: { page: string; visited: boolean }) {
  return <>
    {/* Test Lab is keep-alive in App: mounted on first visit, then hidden (never unmounted). */}
    {visited && <div style={{ display: page === 'hub-test-lab' ? undefined : 'none' }}><TestLab active={page === 'hub-test-lab'} hostedTai onNavigate={async () => {}} /></div>}
    <section className="hub-stage" data-route={page}><button type="button">{page} control</button></section>
    <TaiAppHost route={page} onNavigate={async () => {}} companion={{ webgl: true, createRenderer: make }} />
  </>;
}

await provesAsync({ claim: undefined as never, id: 'v6853.a.persistent_host_across_routes', evidence: ['production-mount', 'production-behavior'], sourceRef: 'App shell → TaiAppHost (controller, composer, one TaiCompanion) ⇄ TestLab hostedTai via hostBridge' }, async () => {
  __resetTaiSessionForTests(); resetAmbientForTests(); __resetTaiDockForTests();
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const el = createElement('div'); document.body.append(el);
  const root = createRoot(el);
  let visited = false;
  const go = async (page: string) => { if (page === 'hub-test-lab') visited = true; await act(async () => root.render(<Shell page={page} visited={visited} />)); await settle(120); };
  let routed = 0; const onRouted = () => { routed++; }; add(TAI_ROUTE_EVENT, onRouted);
  try {
    // Cold start on Hub: TAI is present as the Mini, nothing started.
    await go('hub');
    assert.equal(hosts(), 1); assert.ok(q('[data-tai-dock]'), 'Mini TAI outside Test Lab'); assert.equal(scenes, 1);
    assert.equal(q('.tai-panel'), null, 'no full stage outside Test Lab'); assert.equal(q('[data-tai-dock-live]'), null, 'Mini appearing starts nothing');
    // v6.8.6.4 rewrite: since v6.8.6.3 the host's own loopback polls (Remote TAI relay, triggers) start with the host by
    // design. Mini appearing still starts no session and makes no other launcher call, and never a provider call.
    assert.deepEqual(calls.filter(c => !HOST_POLLS.test(c)), [], 'no other launcher call and no provider call from Mini appearing');

    // Test Lab: the full stage renders into Test Lab's slot; the Mini returns to full size.
    await go('hub-test-lab');
    assert.ok(q('[data-tai-stage-slot] .tai-panel[data-taui]'), 'full stage inside Test Lab'); assert.equal(q('[data-tai-dock]'), null);
    await act(async () => setFixtureTransports(true)); await settle();   // Gate E: fixture sessions are a diagnostics switch
    // v6.8.5.3 Gate E reissue (C): Start is the empty composer's microphone; the unsent draft is typed after it.
    await click(q('[data-tai-mode-option="fixture"]')); await click(q('[data-tai-session="start"]'));
    assert.ok(q('[data-tai-session="stop"]'), 'owner-started session');
    await act(async () => props(q('#tl-command')!).onChange!({ target: { value: 'UNSENT-DRAFT-7' } })); await settle(20);
    const listenersAfterLab = new Map(net);

    // Five very different routes: one TAI, live state and Stop visible, no re-initialization.
    for (const page of ROUTES) {
      await go(page);
      assert.equal(hosts(), 1, `${page}: one TAI host element`); assert.equal(scenes, 1, `${page}: one TaiScene`);
      assert.equal(horizonMounts, 1, `${page}: one horizon canvas mount for TAI's lifetime`);
      assert.ok(q('[data-tai-dock]'), `${page}: Mini present`);
      // v6.8.6.4 rewrite: since v6.8.6.3 U.3 the Mini's one stop control (End session, or Stop reply while TAI answers) sits in its controls group.
      assert.ok(q('[data-tai-dock-live]') && q('[data-tai-action="end-session"], [data-tai-action="stop-reply"]'), `${page}: live state + Stop stay visible`);
      assert.equal(q('.tai-panel'), null, `${page}: the stage is Test Lab's only`);
    }
    assert.equal(routed, ROUTES.length + 1, 'each committed route asked the dock to re-measure once');

    // Whisper Dock: summon shows the same draft; Escape closes only it and returns focus to the orb.
    await go('gallery');
    const summon = q('[data-tai-summon]')!; await click(summon);
    assert.equal((q('[data-tai-whisper] #tl-command') as HTMLTextAreaElement).value, 'UNSENT-DRAFT-7', 'the draft survives navigation');
    const whisper = q('[data-tai-whisper]')!;
    const escape = (whisper as unknown as Record<string, { onKeyDownCapture?: (e: unknown) => void }>)[Object.keys(whisper).find(k => k.startsWith('__reactProps'))!].onKeyDownCapture!;
    await act(async () => { escape({ key: 'Escape', target: whisper, currentTarget: whisper, preventDefault() {}, stopPropagation() {} }); }); await settle(40);
    // v6.8.8.4 Gate B (5): once the composer closes, the recent transcript's preview may stand in the same stack (`.is-preview`); only the composer dialog must be gone.
    assert.ok(!q('[data-tai-whisper]:not(.is-preview)'), 'Escape dismissed the Whisper Dock'); assert.ok(q('[data-tai-dock-live]'), 'dismissing never stops the session');
    assert.ok(document.activeElement === q('[data-tai-summon]'), 'focus returned to the orb');

    // Gate P sign-off — Move: Restore · Move · Close; the preview sphere refuses hard obstacles, Esc cancels, a valid
    // click warps the Mini there and the owner's spot is kept.
    const actions = [...document.querySelectorAll('.tai-dock-actions [data-tai-action]')].map(b => b.getAttribute('data-tai-action'));
    // v6.8.6.4 rewrite: a live session adds its one stop control first (v6.8.6.3 U.3); the window actions are unchanged.
    assert.deepEqual(actions.filter(a => a !== 'end-session' && a !== 'stop-reply'), ['restore', 'move', 'close']);
    assert.ok(actions.filter(a => a === 'end-session' || a === 'stop-reply').length === 1, 'exactly one stop control while the session is live');
    await click(q('[data-tai-action="move"]')); assert.ok(q('[data-tai-move]'), 'Move opens the preview sphere; TAI has not moved');
    const layer = q('[data-tai-move]')!, layerProps = () => (layer as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(layer).find(k => k.startsWith('__reactProps'))!];
    const before = (q('.tai-dock') as HTMLElement).style.left;
    await act(async () => layerProps().onClick({ clientX: 300, clientY: 200 })); await settle(20);
    assert.ok(q('[data-tai-move]') && q('.tai-move-ghost')!.getAttribute('data-valid') === 'false', 'cannot rest over a hard obstacle (the Hub stage)');
    assert.equal((q('.tai-dock') as HTMLElement).style.left, before);
    await act(async () => layerProps().onKeyDown({ key: 'Escape', shiftKey: false, preventDefault() {}, stopPropagation() {} })); await settle(20);
    assert.equal(q('[data-tai-move]'), null, 'Escape cancels without moving'); assert.equal((q('.tai-dock') as HTMLElement).style.left, before);
    await click(q('[data-tai-action="move"]'));
    await act(async () => (q('[data-tai-move]') as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(q('[data-tai-move]')!).find(k => k.startsWith('__reactProps'))!].onClick({ clientX: 1000, clientY: 600 })); await settle(40);
    assert.equal(q('[data-tai-move]'), null); assert.equal((q('.tai-dock') as HTMLElement).dataset.taiDockPlacement, 'owner', 'the owner-chosen spot');
    assert.notEqual((q('.tai-dock') as HTMLElement).style.left, before, 'TAI moved to the chosen spot');
    assert.ok(q('[data-tai-dock-live]'), 'moving never touches the session');

    // Back to Test Lab: same session, same draft, same companion. Listener tallies equal the first visit's.
    await go('hub-test-lab');
    assert.ok(q('[data-tai-session="stop"]'), 'the same session continued'); assert.equal((q('#tl-command') as HTMLTextAreaElement).value, 'UNSENT-DRAFT-7');
    assert.equal(hosts(), 1); assert.equal(scenes, 1); assert.equal(horizonMounts, 1);
    for (const [type, n] of listenersAfterLab) assert.equal(net.get(type), n, `no accumulated "${type}" listeners after ${ROUTES.length + 2} route changes`);

    // Ambient is still Test Lab-only: leaving disarms it although the host persists.
    await click(q('[data-tai-session="stop"]'));
    await act(async () => { await armAmbient({ minutes: 5 }); }); assert.equal(getAmbient().armed, true);
    await go('projects');
    assert.equal(getAmbient().armed, false, 'leaving Test Lab disarmed ambient listening'); assert.equal(getAmbient().endedBy, 'test-lab-hidden');
    assert.equal(hosts(), 1, 'TAI itself persists');
    assert.ok(calls.filter(c => !HOST_POLLS.test(c)).every(c => c.includes('/launcher/tai/native/consent/')), `only the ambient consent was asked for: ${calls.join(', ')}`);
  } finally {
    remove(TAI_ROUTE_EVENT, onRouted);
    await act(async () => root.unmount()); el.remove();
  }
});

/* v6.8.8.7 s4 (D3): "Hey TIA" while LocAI is open. The host reads his standing yes at start and, with it, arms ambient listening
   itself (one try a minute at most); without it, the host arms nothing. The arming is the same call his own Arm makes (the
   ambient consent), asked for HEY_TIA_MINUTES. */
await provesAsync({ claim: undefined as never, id: 'v6887.s4.d3.the_host_arms_ambient_listening_at_start_only_with_his_standing_yes_and_only_once', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiAppHost.tsx (readHeyTia, heyTiaWantsListening, armAmbientListening minutes HEY_TIA_MINUTES)' }, async () => {
  const armsOf = () => calls.filter(c => c.startsWith('POST ') && c.endsWith('/tai/native/consent/arm'));
  const bodies: Array<Record<string, unknown>> = [];
  const wrapped = globalThis.fetch; globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).endsWith('/tai/native/consent/arm') && init?.body) bodies.push(JSON.parse(String(init.body))); return wrapped(input, init); }) as typeof fetch;
  const mountHost = async () => { const el = createElement('div'); document.body.append(el); const root = createRoot(el); await act(async () => root.render(<TaiAppHost route="hub" onNavigate={async () => {}} companion={{ webgl: true, createRenderer: make }} />)); await settle(300); return { unmount: async () => { await act(async () => root.unmount()); el.remove(); } }; };
  const modeWas = loadTaiTransportPreference(); saveTaiTransportPreference('qwen-apple');   // a local voice option: the ones ambient listening works with
  try {
    // no yes: nothing is armed behind his back
    heyTiaYes = false; resetHeyTiaForTests(); resetAmbientForTests(); calls.length = 0; bodies.length = 0;
    let h = await mountHost(); assert.equal(heyTiaOn(), false); assert.equal(armsOf().length, 0, 'without his yes the host arms nothing'); assert.equal(getAmbient().armed, false); await h.unmount();
    // his yes: armed at start, for the long time, once
    heyTiaYes = true; resetHeyTiaForTests(); resetAmbientForTests(); calls.length = 0; bodies.length = 0;
    h = await mountHost(); assert.equal(heyTiaOn(), true, 'the host read his standing yes from the ledger');
    assert.equal(armsOf().length, 1, `armed once: ${calls.join(', ')}`); assert.equal(bodies[0]!.capability, 'ambient-listening'); assert.equal(bodies[0]!.minutes, HEY_TIA_MINUTES, 'for the long time, not 30 minutes');
    assert.equal(getAmbient().armed, true, 'the microphone state on screen is true: ambient says it is armed');
    await settle(400); assert.equal(armsOf().length, 1, 'and it does not loop');
    await h.unmount();
  } finally { saveTaiTransportPreference(modeWas); globalThis.fetch = wrapped; heyTiaYes = false; resetHeyTiaForTests(); resetAmbientForTests(); }
});

finishEvidenceSuite('v6.8.5.3 Gate A — persistent TAI host across routes (stub GL; no provider, microphone, GPU or Mac layout claimed)');
