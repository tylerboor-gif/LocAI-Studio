// v6.8.8.6 session 2B, Gate A2 items 5 and 7 — Today. The real TaiToday on a fake launcher (the real merge of loops by id).
//  5  a loop closed as "not something to do" (it came from a fact) is not a row of Still open and not a Since-last-time line;
//     it is kept, inside the "All closed this week" pill only.
//  7  an old open loop asks "Done with it?" on its own row, no suggestion repeats it, and no doubled full stop shows anywhere.
// The page's clock is fixed (Date.now), so nothing here depends on today's date. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiToday } from '../../src/components/TaiToday';
import { setStandingTransportForTests, type MacReading, type OpenLoop, type StandingState } from '../../src/utils/tai/standing/client';
import { startStanding } from '../../src/utils/tai/standing/live';
import { mergeLoops } from '../../scripts/tai-standing/state.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const HOUR = 3_600_000, DAY = 24 * HOUR, GB = 1024 ** 3, NOW = Date.UTC(2026, 11, 5, 15, 0, 0);
Date.now = () => NOW;   // the page's clock, fixed

const FACT = 'Ty is in a long-term commitment.';
const mk = (o: Partial<OpenLoop> & { id: string; what: string }): OpenLoop => ({ owner: 'ty', due: null, from: 'noticed', ref: null, state: 'open', createdAt: NOW - HOUR, ...o });
const notOwed = mk({ id: 'noticed:fact', what: FACT, createdAt: NOW - 4 * DAY, state: 'closed', outcome: 'not-owed', closedAt: NOW - HOUR, closedBy: 'tia' });
const oldOpen = mk({ id: 'noticed:bank', what: 'Call the bank.', createdAt: NOW - 5 * DAY });
const fresh = mk({ id: 'noticed:fresh', what: 'Send the invoice', createdAt: NOW - HOUR });
let state: StandingState = { heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {}, board: [], loops: [notOwed, oldOpen, fresh] };
const mac = (): MacReading => ({ at: NOW, ms: 5, seeApps: true, memoryPressure: 'warning', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 32 * GB, availableMemBytes: 2 * GB, swapUsedBytes: 0, swapTotalBytes: 0, freeDiskBytes: 100 * GB,
  power: { source: 'ac', batteryPercent: null, charging: null }, appsCounted: 1, topByMemory: [{ name: 'Google Chrome', bytes: 6 * GB, processes: 9, ours: false, protected: true, host: true }], topByCpu: [] });
setStandingTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher/tai/standing/', '').split('?')[0];
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  if (path === 'state') {
    if (init?.method === 'POST') {
      const { loops: inc, dropLoops, ...rest } = JSON.parse(String(init.body));
      state = { ...state, ...rest, loops: inc || dropLoops ? mergeLoops(state.loops, inc ?? [], dropLoops) as OpenLoop[] : state.loops };
    }
    return ok(state);
  }
  if (path === 'mac') return ok(mac());
  if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important' });
  if (path === 'idle') return ok({ ok: false, macIdleMs: 0, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
  return ok({}, 404);
}) as typeof fetch);
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;

const mount = async (seenAt: number | null) => {
  state = { ...state, todaySeenAt: seenAt };
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<TaiToday />); await settle(80); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove()); } };
};
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const text = (el: Element | null) => el?.textContent ?? '';
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(60); }); };
const row = (h: Element, id: string) => qa(h, '[data-tai-loop]').find(r => r.getAttribute('data-tai-loop') === id) ?? null;

const stop = startStanding({ say: async () => 'unavailable', sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined }, { startDelayMs: 0 });
await settle(150);
try {
  await provesAsync({ ...C, id: 'v6886.s2b.a2.today_not_owed_loop_is_only_in_the_closed_pill_and_not_news', sourceRef: 'TaiToday Still open / Since last time / DetailPill data-tai-today-closed-all' }, async () => {
    const m = await mount(NOW - 10 * DAY);
    try {
      assert.equal(row(m.host, 'noticed:fact'), null, 'OLD: "Ty is in a long-term commitment." was a row of Still open as his to do; now it is not a row');
      assert.ok(row(m.host, 'noticed:bank') && row(m.host, 'noticed:fresh'), 'real open loops are still rows');
      assert.doesNotMatch(text(q(m.host, '[data-tai-today-open]')), /long-term commitment/, 'not in Still open at all');
      const lines = qa(m.host, '[data-tai-since-item]').map(text).join(' | ');
      assert.doesNotMatch(lines, /long-term commitment/, 'not a New: or Closed: line of Since last time');
      assert.match(lines, /Call the bank/, 'real loops still show in Since last time (the view is not empty)');
      const pill = q(m.host, '[data-tai-today-closed-all]')!;
      assert.ok(pill, 'the closed-this-week pill holds it'); assert.match(text(pill), /All closed this week \(1\)/);
      await click(q(pill, 'button.ui-detail-pill'));
      const pop = document.querySelector('.ui-detail-popover');
      assert.match(text(pop), /Ty is in a long-term commitment\./); assert.match(text(pop), /Not something to do/, 'worded as not something to do, never Failed or "outcome not recorded"');
      assert.equal(state.loops.find(l => l.id === 'noticed:fact')?.outcome, 'not-owed', 'and it is kept, not deleted');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s2b.a2.today_old_loop_asks_on_its_own_row_and_nothing_repeats_it', sourceRef: 'TaiToday LoopRow [data-tai-loop-ask] ← stillOnYourList; suggestions without loop-done' }, async () => {
    const m = await mount(NOW - DAY);
    try {
      const r = row(m.host, 'noticed:bank')!;
      const ask = q(r, '[data-tai-loop-ask]')!;
      assert.ok(ask, 'a loop three days old asks on its own row'); assert.match(text(ask), /Still on your list after three days\. Done with it\?/);
      assert.ok(q(r, '[data-tai-loop-done]'), 'beside its Done button');
      assert.equal(q(row(m.host, 'noticed:fresh')!, '[data-tai-loop-ask]'), null, 'a loop made an hour ago does not ask');
      const sug = qa(m.host, '[data-tai-suggestion]');
      assert.ok(!sug.some(s => /Call the bank|Still on your list|Done with it/.test(text(s))), 'OLD: the same loop showed again as a suggestion ("Still on your list: ... Done with it?")');
      assert.ok(sug.some(s => /Quit/.test(text(s))) === false, 'and no offer to quit Chrome, the page\'s own host (item 6, end to end through the real beat)');
      assert.equal(qa(m.host, '[data-tai-today-loops] [data-tai-loop]').filter(x => /Call the bank/.test(text(x))).length, 1, 'the item shows once');
      assert.equal((text(m.host).match(/Done with it\?/g) ?? []).length, 1, 'the question is asked once on the whole page');
      assert.doesNotMatch(text(m.host), /\.\./, 'OLD: "commitment.. Done with it?" doubled the full stop; no ".." anywhere on Today');
      await click(q(r, '[data-tai-loop-done]'));
      assert.deepEqual([state.loops.find(l => l.id === 'noticed:bank')!.state, state.loops.find(l => l.id === 'noticed:bank')!.closedBy], ['closed', 'ty'], 'Done on the row closes it');
      assert.equal(q(row(m.host, 'noticed:bank')!, '[data-tai-loop-ask]'), null, 'a closed loop no longer asks');
    } finally { await m.unmount(); }
  });
} finally { stop(); }

finishEvidenceSuite('v6.8.8.6 session 2B Gate A2 — Today: owed loops, the ask on the row');
