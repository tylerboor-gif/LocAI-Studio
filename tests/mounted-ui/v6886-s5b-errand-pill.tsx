// v6.8.8.6 session 5B, Gate R (R5) — the errand pill. The real TaiToday and the real ErrandPill on a stubbed standing transport.
// While no "act for me" arrangement is live (router/intents.ts LIVE_ACT_ARRANGEMENT is null) an errand starts from its pill:
//   · Today's "TIA is working on" header shows it (data-tai-errand-pill="today"), unpressed, in the header's action slot,
//   · the pill beside the composer (data-tai-errand-pill="composer", the same component) shares its state: pressing either sets
//     aria-pressed on both, the label says his next message is an errand, and pressing again takes it back,
//   · taking the mark (the hybrid brain reading it for his next message) puts both pills back without a press,
//   · it is a plain button and never presses for him: nothing is armed until he presses.
// Made-up state; the page's clock is fixed; nothing depends on today's date. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiToday } from '../../src/components/TaiToday';
import { ErrandPill } from '../../src/components/TaiErrandPill';
import { LIVE_ACT_ARRANGEMENT } from '../../src/utils/tai/router/intents';
import { armErrand, errandArmed, takeErrandArmed } from '../../src/utils/tai/errands/armed';
import { setStandingTransportForTests, type StandingState } from '../../src/utils/tai/standing/client';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const HOUR = 3_600_000, NOW = new Date(2026, 11, 6, 12).getTime();
Date.now = () => NOW;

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
  assert.equal(LIVE_ACT_ARRANGEMENT, null, 'the premise: no act arrangement is live, so the pill is shown (when one is, the pill goes and this test is rewritten)');
  const m = await mount();
  try {
    assert.equal(qa(m.host, '[data-tai-errand-pill="today"]').length, 1, 'one pill on Today'); assert.equal(qa(m.host, '[data-tai-errand-pill="composer"]').length, 1, 'one beside the composer');
    const t = pill(m.host, 'today')!;
    assert.equal(t.tagName, 'BUTTON'); assert.equal(t.getAttribute('type'), 'button'); assert.ok(t.closest('[data-tai-today-working]'), 'it is in the "TIA is working on" surface'); assert.ok(t.closest('.ui-surface-head .ui-surface-actions'), 'in the header\'s action slot');
    assert.match(text(q(m.host, '[data-tai-today-working] .ui-surface-title')), /TIA is working on/);
    assert.equal(t.getAttribute('aria-pressed'), 'false', 'not pressed until he presses it'); assert.equal(text(t), 'Start an errand'); assert.match(t.getAttribute('title') ?? '', /next message to TIA an errand/); assert.equal(errandArmed(), false, 'rendering it arms nothing');
    assert.match(text(q(m.host, '[data-tai-today-working]')), /Nothing right now\./, 'with nothing open the empty line stays');
    await click(t);
    assert.equal(errandArmed(), true, 'pressing it arms his next message'); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'true'); assert.equal(text(pill(m.host, 'today')), 'Errand · your next message'); assert.match(pill(m.host, 'today')!.getAttribute('title') ?? '', /Press again to take it back/);
    assert.equal(pill(m.host, 'composer')!.getAttribute('aria-pressed'), 'true', 'the pill beside the composer shows the same mark'); assert.equal(text(pill(m.host, 'composer')), 'Errand · your next message');
    await click(pill(m.host, 'today'));
    assert.equal(errandArmed(), false, 'pressing again takes it back'); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'false'); assert.equal(pill(m.host, 'composer')!.getAttribute('aria-pressed'), 'false'); assert.equal(text(pill(m.host, 'composer')), 'Start an errand');
  } finally { await act(async () => { armErrand(false); }); await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6886.s5b.r5_the_two_pills_share_one_mark_and_the_hybrid_taking_it_puts_both_back', sourceRef: 'TaiErrandPill.tsx (useSyncExternalStore over errands/armed.ts)' }, async () => {
  armErrand(false);
  const m = await mount();
  try {
    await click(pill(m.host, 'composer'));
    assert.equal(errandArmed(), true); assert.equal(pill(m.host, 'composer')!.getAttribute('aria-pressed'), 'true'); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'true', 'pressing the composer\'s pill sets Today\'s too');
    // his next message: the hybrid brain takes the mark once; both pills go back without a press
    await act(async () => { assert.equal(takeErrandArmed(), true); await settle(20); });
    assert.equal(pill(m.host, 'composer')!.getAttribute('aria-pressed'), 'false', 'the mark was taken: not pressed any more'); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'false'); assert.equal(text(pill(m.host, 'today')), 'Start an errand');
    await act(async () => { assert.equal(takeErrandArmed(), false, 'once'); await settle(10); });
    // pressed from outside (the revision, not a press, moves the view)
    await act(async () => { armErrand(true); await settle(20); }); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'true');
    await act(async () => { armErrand(false); await settle(20); }); assert.equal(pill(m.host, 'today')!.getAttribute('aria-pressed'), 'false');
  } finally { await act(async () => { armErrand(false); }); await m.unmount(); }
});

finishEvidenceSuite('v6.8.8.6 session 5B Gate R: the errand pill on Today and beside the composer, one shared mark');
