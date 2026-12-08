// v6.8.8.6 session 2B, Gate B2b item 9 — where the review card appears. On the stage it sits under the composer; with TIA
// docked as Mini the stage is hidden, so a reminder or calendar card raised by a request in Mini waited for an answer Ty could
// not see. Now, while a 'tai-local' approval waits and TIA is minimized off the Companion page, Mini's stack opens and shows
// it ([data-tai-mini-approvals] inside [data-tai-whisper]). Production TaiAppHost + TaiCompanion + TaiRetrievalApprovals; stub GL.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import { requestToolApproval } from '../../src/utils/toolApproval';
import { REMINDER_REVIEW_TOOL } from '../../src/utils/tai/senses/reminderCreate';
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
const whisper = () => document.querySelector<HTMLElement>('[data-tai-whisper]');
const miniCards = () => whisper()?.querySelector('[data-tai-mini-approvals]') ?? null;
const ask = async (args: Record<string, unknown>, provider = 'tai-local', name = REMINDER_REVIEW_TOOL) => { let out: Awaited<ReturnType<typeof requestToolApproval>> | null = null; await act(async () => { void requestToolApproval({ name, args, provider, providerLabel: 'TIA · make one reminder on this Mac' }).then(o => { out = o; }); }); return () => out; };
const ARGS = { title: 'Stretch', listId: '', list: 'your default list', due: new Date(2026, 10, 4, 15, 42).toISOString(), allDay: false, workedOut: 'in 20 minutes, from 3:22 PM: 3:42 PM' };

await provesAsync({ claim: undefined as never, id: 'v6886.s2b.b2b.mini_shows_a_waiting_review_card_where_he_is_talking', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiCompanion approvalWaiting → [data-tai-mini-approvals] in [data-tai-whisper] (conversation.approvals = TaiRetrievalApprovals)' }, async () => {
  __resetTaiSessionForTests(); __resetTaiDockForTests(); __resetHorizonForTests();
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const el = createElement('div'); document.body.append(el);
  const root = createRoot(el);
  try {
    await act(async () => root.render(<Shell />)); await settle(200);
    assert.ok(document.querySelector('[data-tai-summon]'), 'TAI is docked as Mini on a workspace page (the stage is not selected)');
    assert.equal(whisper(), null, 'nothing is open, and no approval waits');
    assert.equal(miniCards(), null, 'no waiting approval: no approvals area (and Mini does not open by itself)');

    // A review card waits: Mini's stack opens by itself and shows it, with the exact fields, beside her.
    let answer = await ask(ARGS);
    await settle();
    assert.ok(whisper(), 'OLD: the card sat under the hidden stage composer and Mini stayed closed, so Ty could not see what he was asked; now Mini opens');
    const area = miniCards()!; assert.ok(area, 'the approvals area is inside Mini\'s stack');
    const card = area.querySelector('[data-tai-reminder-review]')!; assert.ok(card, 'the reminder review card is in it');
    assert.match(card.textContent!, /Make this reminder\?/); assert.match(card.textContent!, /Stretch/);
    assert.match(card.textContent!, /Worked out/, 'with what it worked out'); assert.match(card.textContent!, /in 20 minutes, from 3:22 PM: 3:42 PM/);
    const approve = card.querySelector<HTMLButtonElement>('[data-tai-reminder-approve]')!; assert.ok(approve, 'and its buttons: he answers without opening another page');
    await act(async () => { approve.click(); await new Promise(r => setTimeout(r, 0)); }); await settle();
    assert.deepEqual(answer(), { approved: true, args: ARGS }, 'Approve from Mini answers the same approval, with the exact args shown');
    assert.equal(miniCards(), null, 'answered: the approvals area is gone');

    // Declined from Mini works the same way.
    answer = await ask(ARGS); await settle();
    const decline = [...miniCards()!.querySelectorAll('button')].find(b => /Decline/.test(b.textContent!))!;
    await act(async () => { decline.click(); await new Promise(r => setTimeout(r, 0)); }); await settle();
    assert.equal(answer()?.approved, false); assert.equal(miniCards(), null);

    // An approval that is not TIA's own (another provider's tool card) does not open Mini.
    const other = await ask({ prompt: 'x' }, 'openai', 'generate_image'); await settle();
    assert.equal(miniCards(), null, 'only a tai-local approval is shown in Mini; another provider\'s card is not');
    const { cancelAllApprovals } = await import('../../src/utils/toolApproval'); await act(async () => cancelAllApprovals()); void other;
  } finally { const { cancelAllApprovals } = await import('../../src/utils/toolApproval'); await act(async () => cancelAllApprovals()); await act(async () => root.unmount()); el.remove(); }
});

finishEvidenceSuite('v6.8.8.6 session 2B Gate B2b — the review card appears in Mini');
