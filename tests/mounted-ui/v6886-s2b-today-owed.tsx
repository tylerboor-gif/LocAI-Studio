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
// v6.8.8.6 s3 Gate T: Ty's open loops are the Yours rows of Needs you.
const row = (h: Element, id: string) => qa(h, '[data-tai-need][data-tai-loop]').find(r => r.getAttribute('data-tai-loop') === id) ?? null;

const stop = startStanding({ say: async () => 'unavailable', sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined }, { startDelayMs: 0 });
await settle(150);
try {
  await provesAsync({ ...C, id: 'v6886.s2b.a2.today_not_owed_loop_is_only_in_the_closed_pill_and_not_news', sourceRef: 'TaiToday Needs you / Your day / Since readout / DetailPill data-tai-today-closed-all' }, async () => {
    const m = await mount(NOW - 10 * DAY);
    try {
      assert.equal(row(m.host, 'noticed:fact'), null, 'OLD: "Ty is in a long-term commitment." was a row of Still open as his to do; now it is not a row');
      assert.ok(row(m.host, 'noticed:bank') && row(m.host, 'noticed:fresh'), 'real open loops are still rows');
      assert.doesNotMatch(text(q(m.host, '[data-tai-today-needs-list]')), /long-term commitment/, 'not in Needs you at all');
      assert.doesNotMatch(text(q(m.host, '[data-tai-today-working]')), /long-term commitment/, 'nor in TIA is working on');
      assert.doesNotMatch(text(q(m.host, '[data-tai-today-day]')), /long-term commitment/, 'not a Closed: line of Your day');
      assert.match(text(q(m.host, '[data-tai-today-since]')), /1 change(?!s)/, 'Since counts the real loop made today and not the fact (the view is not empty); s9 Gate C (C4, rule 19): Today shows today, so the loop made five days ago is not news here: ' + text(q(m.host, '[data-tai-today-since]')));
      assert.equal(text(q(m.host, '[data-tai-closed-count="not-owed"]')), '1 not something to do');
      const pill = q(m.host, '[data-tai-today-closed-all]')!;
      assert.ok(pill, 'the closed-this-week pill holds it'); assert.match(text(pill), /Show all 1/);
      await click(q(pill, 'button.ui-detail-pill'));
      const pop = document.querySelector('.ui-detail-popover');
      assert.match(text(pop), /Ty is in a long-term commitment\./); assert.match(text(pop), /Not something to do/, 'worded as not something to do, never Failed or "outcome not recorded"');
      assert.equal(state.loops.find(l => l.id === 'noticed:fact')?.outcome, 'not-owed', 'and it is kept, not deleted');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s2b.a2.today_old_loop_asks_on_its_own_row_and_nothing_repeats_it', sourceRef: 'TaiToday NeedRow [data-tai-need-from] ← stillOnYourList; suggestions without loop-done' }, async () => {
    const m = await mount(NOW - DAY);
    try {
      const r = row(m.host, 'noticed:bank')!;
      assert.match(text(q(r, '[data-tai-need-from]')), /Still on your list after three days\. Done with it\?/, 'a loop three days old asks on its own row');
      assert.ok(q(r, '[data-tai-loop-done]'), 'beside its Done button');
      assert.doesNotMatch(text(q(row(m.host, 'noticed:fresh')!, '[data-tai-need-from]')), /Done with it\?/, 'a loop made an hour ago does not ask');
      const sug = qa(m.host, '[data-tai-suggestion]');
      assert.ok(!sug.some(s => /Call the bank|Still on your list|Done with it/.test(text(s))), 'OLD: the same loop showed again as a suggestion ("Still on your list: ... Done with it?")');
      assert.ok(sug.some(s => /Quit/.test(text(s))) === false, 'and no offer to quit Chrome, the page\'s own host (item 6, end to end through the real beat)');
      assert.equal(qa(m.host, '[data-tai-need]').filter(x => /Call the bank/.test(text(x))).length, 1, 'the item shows once');
      assert.equal(sug.length, 0, 'and nothing on the page is a suggestion row');
      assert.equal((text(m.host).match(/Done with it\?/g) ?? []).length, 1, 'the question is asked once on the whole page');
      assert.doesNotMatch(text(m.host), /\.\./, 'OLD: "commitment.. Done with it?" doubled the full stop; no ".." anywhere on Today');
      await click(q(r, '[data-tai-loop-done]'));
      assert.deepEqual([state.loops.find(l => l.id === 'noticed:bank')!.state, state.loops.find(l => l.id === 'noticed:bank')!.closedBy], ['closed', 'ty'], 'Done on the row closes it');
      assert.equal(row(m.host, 'noticed:bank'), null, 'a closed loop is no longer a row, so it no longer asks'); assert.doesNotMatch(text(m.host), /Done with it\?/);
    } finally { await m.unmount(); }
  });
} finally { stop(); }

finishEvidenceSuite('v6.8.8.6 session 2B Gate A2 — Today: owed loops, the ask on the row');
