// v6.8.5.3 Gate D2 — the Hex Tunnel wired to real navigation through the persistent TAI host (TaiAppHost, as App mounts
// it). Proves: a committed route change (manual) opens the quick passage; a TAI-asked one (composer destination or a clear
// conversational request) opens the longer one and TAI says it opened the destination only AFTER the route committed; a
// navigation that never commits plays nothing and claims nothing; "already there" changes nothing; rapid navigation
// replaces the run (no stacking); the arrival reaction lands only at the end of a committed run; reduced motion and lost
// graphics give no tunnel (the shell crossfades); the shell's opaque veil is gone and the route commits immediately.
// Stub GL; the horizon's pixels are browser evidence (docs/build-contract/v6.8.5.3/gate-d2).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import TaiAppHost from '../../src/components/TaiAppHost';
import { idbPutStrict } from '../../src/utils/idb';
import { __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import { horizon, horizonFrame, __resetHorizonForTests, HORIZON_DEFAULTS } from '../../src/components/tai/horizon/horizonBus';
import { hostNavigate, navigationRequest, withNavigation } from '../../src/utils/tai/navIntent';
import { taiPassageAvailable } from '../../src/utils/tai/hostBridge';
import type { NavigationPlan } from '../../src/utils/testLab/commands';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async () => Response.json({ ok: true })) as typeof fetch;
const make = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} } as unknown as THREE.WebGLRenderer);
const createElement = document.createElement.bind(document);
document.createElement = ((tag: string, o?: ElementCreationOptions) => { const el = createElement(tag, o); if (tag === 'canvas') (el as HTMLCanvasElement).getContext = (() => null) as HTMLCanvasElement['getContext']; return el; }) as typeof document.createElement;
const g = globalThis as unknown as { getComputedStyle?: unknown; innerWidth: number; innerHeight: number };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1', getPropertyValue: () => '' });
g.innerWidth = 1440; g.innerHeight = 900;
const elementProto = Object.getPrototypeOf(createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 }, offsetHeight: { configurable: true, get: () => 120 }, offsetWidth: { configurable: true, get: () => 200 } });
elementProto.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400, toJSON() {} });
// A host navigation awaits the real commit (as in the browser), so it runs outside act(): React schedules the render itself.
const live = async <T,>(f: () => Promise<T>): Promise<T> => { const G = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }; G.IS_REACT_ACT_ENVIRONMENT = false; try { return await f(); } finally { G.IS_REACT_ACT_ENVIRONMENT = true; } };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };

// The App shell's contract, reduced: the route authority commits the destination page (or, for a refused plan, does not).
let refuse = false, navigations = 0;
function Shell() {
  const [page, setPage] = useState('hub');
  const onNavigate = async (plan: NavigationPlan) => { navigations++; if (!refuse) setPage(plan.destination); };
  (globalThis as { __go?: (p: string) => void }).__go = setPage;
  return <><main className="main-content"><section data-route={page}>{page}</section></main>
    <TaiAppHost route={page} space={page} onNavigate={onNavigate} companion={{ webgl: true, createRenderer: make }} /></>;
}
const go = async (p: string) => { await act(async () => { (globalThis as unknown as { __go: (p: string) => void }).__go(p); }); await settle(); };
// Drive the horizon's own clock to the end of the running tunnel; returns the ring strength before and after it ends.
const runOut = () => { let t = 1e6, before = 0, ringAtEnd = 0; for (let i = 0; i < 120 && horizon.tunnelActive; i++) { const f = horizonFrame(t += 16.7); if (horizon.tunnelActive) before = Math.max(before, f.u.ring); else ringAtEnd = f.u.ring; } return { before, ringAtEnd }; };

await provesAsync({ claim: undefined as never, id: 'v6853.d2.route_commit_opens_the_passage', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiAppHost route effect → horizon.tunnel/tunnelArrive; navigateAsked; setTaiNavigator; withNavigation' }, async () => {
  __resetTaiSessionForTests(); __resetTaiDockForTests(); __resetHorizonForTests();
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const el = createElement('div'); document.body.append(el);
  const root = createRoot(el);
  await act(async () => root.render(<Shell />)); await settle(200);
  // The horizon as the companion attaches it in a real browser (stub GL here cannot draw): Mini, open, drawable.
  const detach = horizon.attached ? () => {} : horizon.attach({ anchor: () => ({ x: 300, y: 700, radius: 69 }), stage: () => null });
  horizon.publish({ mode: 'minimized', reduced: false, settings: { ...HORIZON_DEFAULTS } }); horizon.setDrawable(true);
  try {
    assert.equal(taiPassageAvailable(), true, 'the shell learns from the host that a tunnel will carry the change');
    // Manual navigation (top nav / sidebar): the route commits first, then the quick passage opens for it.
    await go('projects');
    assert.equal(horizon.tunnelActive, true, 'a committed manual route change opens the passage'); assert.equal(horizon.tunnelKind, 'quick');
    const ring = runOut(); assert.ok(ring.ringAtEnd > ring.before - 1e-6 && ring.ringAtEnd > 0, 'one arrival reaction, as the destination emerges (end of the run)');
    // TAI asked (a clear conversational request): the longer passage, and the sentence only after the commit.
    const said = await live(async () => hostNavigate('TAI, take me to the gallery please'));
    assert.deepEqual(said, { text: "Here's Gallery.", reason: 'Host navigation to gallery committed; said after the route changed.' });
    assert.equal(document.querySelector('[data-route]')!.getAttribute('data-route'), 'gallery', 'the route really committed before TAI said so');
    assert.equal(horizon.tunnelKind, 'ask', 'TAI-requested navigation plays the "ask" passage');
    // Already there: nothing changes, nothing plays.
    horizon.tunnelCancel(); const n0 = navigations;
    assert.equal((await live(async () => hostNavigate('open the gallery')))!.text, "You're already in Gallery.");
    assert.equal(navigations, n0, 'no navigation for the current destination'); assert.equal(horizon.tunnelActive, false);
    // A navigation the route authority refuses: no tunnel, no arrival, and TAI says so (no claim of having opened it).
    refuse = true;
    const failed = await live(async () => hostNavigate('go to roundtable'));
    refuse = false;
    assert.equal(failed!.text, "I couldn't open Roundtable. You're still where you were.");
    assert.equal(horizon.tunnelActive, false, 'a navigation that never committed plays nothing');
    // Rapid navigation: each commit replaces the running passage (one run, never stacked); only the latest arrives.
    await go('hub'); await go('roundtable'); await go('projects');
    assert.equal(horizon.tunnelActive, true); const r2 = runOut(); assert.ok(r2.ringAtEnd > 0);
    // Reduced motion and lost graphics: no tunnel (the shell's ~120 ms crossfade stands in).
    horizon.publish({ reduced: true }); assert.equal(taiPassageAvailable(), false); await go('gallery'); assert.equal(horizon.tunnelActive, false, 'reduced motion: no tunnel');
    horizon.publish({ reduced: false }); await go('hub'); assert.equal(horizon.tunnelActive, true);
    horizon.setDrawable(false); assert.equal(horizon.tunnelActive, false, 'context loss ends a running passage at once'); assert.equal(taiPassageAvailable(), false);
    await go('projects'); assert.equal(horizon.tunnelActive, false, 'no drawable horizon: no tunnel');
  } finally { detach(); await act(async () => root.unmount()); el.remove(); }
});

proves({ claim: undefined as never, id: 'v6853.d2.conversational_navigation_is_host_routed', evidence: 'production-behavior', sourceRef: 'navIntent.navigationRequest / withNavigation' }, () => {
  for (const [text, dest] of [['take me to Projects', 'projects'], ['Hey TAI, open the gallery.', 'gallery'], ['go to roundtable please', 'roundtable'], ['can you take me to the hub?', 'hub'], ['switch to compare', 'roundtable'], ['show me my projects', 'projects']] as const)
    assert.deepEqual(navigationRequest(text), { kind: 'go', destination: dest, label: dest === 'hub' ? 'Hub' : dest[0].toUpperCase() + dest.slice(1) }, text);
  for (const text of ['how do I open projects?', 'I said "take me to projects" yesterday', 'open my camera', 'look at my screen', 'tell me about the gallery', 'take me to the moon and back again tonight'])
    assert.equal(navigationRequest(text), null, `not a navigation request: ${text}`);
  assert.deepEqual(navigationRequest('take me to the settings page'), { kind: 'go', destination: 'accounts', label: 'Accounts' });
  assert.deepEqual(navigationRequest('go to that other page'), { kind: 'ask' }, 'a place word with no known destination asks which');
});

await provesAsync({ claim: undefined as never, id: 'v6853.d2.model_never_answers_a_navigation_turn', evidence: 'production-behavior', sourceRef: 'navIntent.withNavigation (wraps every local responder in host.ts)' }, async () => {
  let modelCalls = 0;
  const model: TaiResponder = { source: 'fixture', label: 'model', async respond() { modelCalls++; return 'model text'; } };
  const r = withNavigation(model), texts: string[] = [];
  const out = await r.respond('take me to Projects', { turnIndex: 1, onText: t => texts.push(t) } as never);
  assert.equal(modelCalls, 0, 'navigation is answered by the host, never the model');
  assert.match(out, /^I can't open Projects from here right now|^Here's Projects\.|^You're already in Projects\./);
  assert.equal(await r.respond('what is a roundtable?', { turnIndex: 2 } as never), 'model text'); assert.equal(modelCalls, 1, 'everything else reaches the model');
});

provesStatic({ claim: undefined as never, id: 'v6853.d2.veil_retired_route_commits_at_once', sourceRef: 'App.tsx runSpaceTransition / spaceCrossfade; host.ts withNavigation; voidGlsl voidSample2' }, () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.doesNotMatch(app, /space-veil|setSpaceTransitioning/, 'the opaque full-app veil is gone');
  const fn = app.slice(app.indexOf('function runSpaceTransition'), app.indexOf('function runSpaceTransition') + 4000);
  assert.doesNotMatch(fn.slice(0, fn.indexOf('\n  }\n')), /setTimeout\(/, 'the route commits immediately (no 170 ms wait)');
  assert.match(app, /main\.animate\(\[\{ opacity: 0\.55 \}, \{ opacity: 1 \}\], \{ duration: 120/, 'without a tunnel: a ~120 ms crossfade, never blank');
  const host = readFileSync('src/utils/tai/host.ts', 'utf8');
  for (const m of ['qwen-text', 'qwen-local', 'apple-intelligence', 'qwen-apple']) {
    const at = host.indexOf(`'${m}':`, host.indexOf('const factories')), next = host.indexOf("\n    '", at + 4);
    assert.ok(at > 0, m); assert.match(host.slice(at, next), /withNavigation\(/, `${m} routes navigation through the host`);
  }
  for (const f of ['src/surface/field.glsl.ts', 'src/components/tai/horizon/horizonShader.ts']) assert.match(readFileSync(f, 'utf8'), /voidSample2\(p, u_void, u_voidShape, u_void2, u_voidShape2/, `${f}: the Mini orb opening is drawn by the same shared void code`);
});

finishEvidenceSuite('v6.8.5.3 Gate D2 — Hex Tunnel navigation through the persistent host (stub GL; pixels are browser evidence)');
