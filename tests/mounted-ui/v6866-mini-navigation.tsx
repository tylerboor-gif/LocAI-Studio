// v6.8.6.6 Gate 5b — Mini-TAI's composer never gets stranded. With the Mini composer open, navigating between three
// workspaces keeps it beside the orb at each new page (re-placed after the page lays out), or, where the orb is not on
// screen, closes it cleanly with the draft kept. Production TaiAppHost + TaiCompanion; stub GL.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import TaiAppHost from '../../src/components/TaiAppHost';
import { idbPutStrict } from '../../src/utils/idb';
import { __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import { __resetHorizonForTests } from '../../src/components/tai/horizon/horizonBus';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async () => Response.json({ ok: true })) as typeof fetch;
const make = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} } as unknown as THREE.WebGLRenderer);
const createElement = document.createElement.bind(document);
document.createElement = ((tag: string, o?: ElementCreationOptions) => { const el = createElement(tag, o); if (tag === 'canvas') (el as HTMLCanvasElement).getContext = (() => null) as HTMLCanvasElement['getContext']; return el; }) as typeof document.createElement;
const g = globalThis as unknown as { getComputedStyle?: unknown; innerWidth: number; innerHeight: number; requestAnimationFrame?: unknown; cancelAnimationFrame?: unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1', getPropertyValue: () => '' });
g.innerWidth = 1440; g.innerHeight = 900;
if (typeof g.requestAnimationFrame !== 'function') { g.requestAnimationFrame = (f: (t: number) => void) => setTimeout(() => f(Date.now()), 16) as unknown as number; g.cancelAnimationFrame = (id: number) => clearTimeout(id); }
const elementProto = Object.getPrototypeOf(createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 }, offsetHeight: { configurable: true, get: () => 120 }, offsetWidth: { configurable: true, get: () => 200 } });
// The orb's place differs per page (each page reserves different space); "away" means the orb is not on screen there.
const DOCK: Record<string, { left: number; top: number; width: number; height: number } | null> = { hub: { left: 1300, top: 740, width: 132, height: 132 }, projects: { left: 1250, top: 600, width: 132, height: 132 }, gallery: { left: 1180, top: 420, width: 132, height: 132 }, away: null };
let page = 'hub';
elementProto.getBoundingClientRect = function (this: Element) {
  const d = this.classList?.contains('tai-dock') ? DOCK[page] === null ? { left: 0, top: 0, width: 0, height: 0 } : DOCK[page]! : { left: 0, top: 0, width: 640, height: 400 };
  return { ...d, x: d.left, y: d.top, right: d.left + d.width, bottom: d.top + d.height, toJSON() {} };
};
const settle = async (ms = 80) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e?: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];

function Shell() {
  const [p, setP] = useState('hub');
  (globalThis as { __go?: (x: string) => void }).__go = x => { page = x; setP(x); };
  return <><main className="main-content"><section data-route={p}>{p}</section></main>
    <TaiAppHost route={p} space={p} onNavigate={async () => {}} companion={{ webgl: true, createRenderer: make }} /></>;
}
const go = async (x: string) => { await act(async () => { (globalThis as unknown as { __go: (x: string) => void }).__go(x); }); await settle(); };
const whisper = () => document.querySelector<HTMLElement>('[data-tai-whisper]');
const placement = () => { const w = whisper(); return w ? { left: w.style.left, top: w.style.top } : null; };

await provesAsync({ claim: undefined as never, id: 'v6866.g5b.mini_composer_travels_with_mini_tai', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiAppHost routeKey → TaiCompanion whisper placement effect (re-place after a route change, or close with the draft kept)' }, async () => {
  __resetTaiSessionForTests(); __resetTaiDockForTests(); __resetHorizonForTests();
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const el = createElement('div'); document.body.append(el);
  const root = createRoot(el);
  try {
    await act(async () => root.render(<Shell />)); await settle(200);
    const summon = document.querySelector<HTMLButtonElement>('[data-tai-summon]');
    assert.ok(summon, 'TAI is docked as Mini on a workspace page');
    await act(async () => props(summon!).onClick!({ detail: 1 })); await settle();
    assert.ok(whisper(), 'the Mini composer is open');
    const draft = 'Remember the Chicago parking';
    const box = () => whisper()!.querySelector('textarea')!;
    await act(async () => props(box()).onChange!({ target: { value: draft } })); await settle();
    const seen = [placement()];
    for (const next of ['projects', 'gallery', 'hub']) {
      await go(next);
      assert.ok(whisper(), `the Mini composer is still open at ${next}`);
      const at = placement()!, d = DOCK[next]!;
      seen.push(at);
      // Beside the orb at the NEW page: its bottom edge lines up with the orb's and it sits to the orb's left.
      assert.ok(parseFloat(at.left) < d.left, `beside the orb at ${next} (left ${at.left} < orb ${d.left})`);
      assert.equal(parseFloat(at.top), d.top + d.height - 120, `aligned with the orb at ${next}`);
      assert.equal(box().value, draft, `the draft travels to ${next}`);
    }
    assert.equal(new Set(seen.map(s => `${s!.left},${s!.top}`)).size, 3, 'each page places it afresh (hub, projects, gallery)');
    // A page where the orb is not on screen: the composer closes cleanly; nothing is left floating.
    await go('away');
    assert.equal(whisper(), null, 'closed, not orphaned, where Mini-TAI is not on screen');
    await go('hub');
    const again = document.querySelector<HTMLButtonElement>('[data-tai-summon]')!;
    await act(async () => props(again).onClick!({ detail: 1 })); await settle();
    assert.equal(box().value, draft, 'the draft was kept');
  } finally { await act(async () => root.unmount()); el.remove(); }
});

finishEvidenceSuite();
