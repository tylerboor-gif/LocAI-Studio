// v6.8.8.6 session 2 (Gate A8) — Today shows how a loop ended, why it is on the list, and what changed since Ty last opened it.
// The real TaiToday on a fake launcher (the real merge of loops by id; the time Ty last opened Today kept as `todaySeenAt`).
// The page reads the test's own clock, a fixed local afternoon that moves forward, so "today" and the hours before it are
// the same at any time of day this runs. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import type { OpenLoop, StandingState } from '../../src/utils/tai/standing/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

// The test's clock, set before any app module is loaded (hence the imports below): 15:00 local on one constant day.
const RealDate = Date, startedAt = performance.now();
const START = new RealDate(2026, 5, 17, 15, 0, 0, 0).getTime();
const testNow = () => START + Math.floor(performance.now() - startedAt);
globalThis.Date = class extends RealDate {
  constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(testNow()); }
  static now() { return testNow(); }
} as DateConstructor;
const { TaiToday } = await import('../../src/components/TaiToday');
const { setStandingTransportForTests } = await import('../../src/utils/tai/standing/client');
const { loopWhy } = await import('../../src/utils/tai/standing/board');
const { mergeLoops } = await import('../../scripts/tai-standing/state.mjs');

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const HOUR = 3_600_000, DAY = 24 * HOUR, now = Date.now();

const base = { owner: 'tai' as const, due: null, from: 'job' as const, ref: null, createdAt: now - 3 * DAY };
const failed: OpenLoop = { ...base, id: 'job:failed', what: 'Look up train times', state: 'closed', outcome: 'failed', closedAt: now - 2 * HOUR, closedBy: 'tia' };
const early: OpenLoop = { ...base, id: 'job:early', what: 'Find the tide table', state: 'closed', outcome: 'done', closedAt: now - 30 * HOUR, closedBy: 'tia' };
const open: OpenLoop = { ...base, id: 'job:open', what: 'Draft the packing list', state: 'open', createdAt: now - 3 * DAY };
let state: StandingState = { heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {}, board: [], loops: [open, failed, early] };
const patches: Array<Record<string, unknown>> = [];
setStandingTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher/tai/standing/', '');
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  if (path === 'state') {
    if (init?.method === 'POST') {
      const { loops: inc, dropLoops, ...rest } = JSON.parse(String(init.body)); patches.push({ ...rest, ...(inc ? { loops: inc } : {}) });
      state = { ...state, ...rest, loops: inc || dropLoops ? mergeLoops(state.loops, inc ?? [], dropLoops) as OpenLoop[] : state.loops };
    }
    return ok(state);
  }
  if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important' });
  return ok({}, 404);
}) as typeof fetch);
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;

const mount = async (seenAt: number | null) => {
  state = { ...state, todaySeenAt: seenAt }; patches.length = 0;
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<TaiToday />); await settle(80); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove()); } };
};
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const text = (el: Element | null) => el?.textContent ?? '';
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(60); }); };
const row = (h: Element, id: string) => qa(h, '[data-tai-loop]').find(r => r.getAttribute('data-tai-loop') === id) ?? null;

const closedRow = (h: Element, id: string) => qa(document, `.ui-detail-popover [data-tai-closed-loop="${id}"]`).concat(qa(h, `[data-tai-closed-loop="${id}"]`))[0] ?? null;
const openClosedList = async (h: Element) => click(q(h, '[data-tai-today-closed-all] button.ui-detail-pill'));
const closePop = async () => { for (const b of qa(document, '.ui-popover-backdrop')) await click(b); };

// v6.8.8.6 s3 Gate T: Still open is "TIA is working on" (her own loops) and Needs you (Ty's); every closed loop is counted and listed, with its outcome, in Closed this week.
await provesAsync({ ...C, id: 'v6886.s2a.today_closed_failed_loop_shows_its_outcome_badge', sourceRef: 'TaiToday Closed this week (Badge data-tai-loop-outcome); TIA is working on loop row' }, async () => {
  const m = await mount(now - DAY);
  try {
    assert.equal(row(m.host, 'job:failed'), null, 'a closed loop is not a row of the open lists');
    await openClosedList(m.host);
    const r = closedRow(m.host, 'job:failed')!;
    assert.ok(r, 'old behaviour: only open loops were listed, so a failed job simply vanished; it is in Closed this week');
    const badge = q(r, '[data-tai-loop-outcome]')!;
    assert.equal(badge.getAttribute('data-tai-loop-outcome'), 'failed'); assert.equal(text(badge), 'Failed');
    assert.equal(r.querySelector('[data-tai-loop-done]'), null, 'a closed loop has no Done button');
    assert.equal(text(q(m.host, '[data-tai-closed-count="failed"]')), '1 failed');
    await closePop();
    assert.ok(row(m.host, 'job:open')!.querySelector('[data-tai-loop-done]'), 'an open one does');
    assert.equal(row(m.host, 'job:open')!.querySelector('[data-tai-loop-outcome]'), null);
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6886.s2a.today_why_pill_opens_with_the_loop_why_text', sourceRef: 'TaiToday DetailPill data-tai-loop-why / data-tai-need-why, Closed list ← board.loopWhy' }, async () => {
  const m = await mount(now - DAY);
  try {
    const pill = q(row(m.host, 'job:open')!, '[data-tai-loop-why]')!;
    assert.equal(document.querySelector('.ui-detail-popover'), null, 'nothing is mounted until asked');
    await click(pill.querySelector('button.ui-detail-pill'));
    assert.equal(text(document.querySelector('.ui-detail-popover')).includes(loopWhy(open)), true, 'the popover carries loopWhy for this loop');
    await closePop();
    // A loop that closed: its why (how it ended) is in the closed list.
    await openClosedList(m.host);
    const pop = document.querySelector('.ui-detail-popover');
    assert.equal(text(pop).includes(loopWhy(failed)), true, 'the closed list carries loopWhy for this loop');
    assert.match(text(pop), /Closed .* by TIA: failed\./);
    assert.match(text(pop), /You asked TIA for this in a conversation on/);
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6886.s2a.today_since_last_time_closed_after_the_seen_time_only', sourceRef: 'TaiToday Your day closed rows + Since readout ← today.dayLine, sinceSummary' }, async () => {
  // Today was last opened 6 hours ago: "failed" closed 2 h ago is news, "early" closed 30 h ago is not.
  const m = await mount(now - 6 * HOUR);
  try {
    const closed = qa(m.host, '[data-tai-today-day] [data-day-kind="closed"]');
    assert.equal(closed.length, 1, 'only the loop closed after todaySeenAt');
    assert.match(text(closed[0]!), /Closed: Look up train times/);
    assert.equal(text(q(closed[0]!, '[data-tai-day-badge]')), 'Failed', 'with how it ended (old behaviour: no outcome, a failed job read as finished)');
    const day = text(q(m.host, '[data-tai-today-day]'));
    assert.ok(!/Find the tide table/.test(day), 'one closed before it shows nothing');
    assert.ok(!/Draft the packing list/.test(day), 'and nothing that was already open then');
    assert.match(text(q(m.host, '[data-tai-today-since]')), /1 change.*1 failed/, 'the Since readout counts it and names the failure');
  } finally { await m.unmount(); }
  const none = await mount(now - 10 * 60_000);
  try {
    assert.equal(qa(none.host, '[data-tai-today-day] [data-day-kind="closed"]').length, 0);
    assert.match(text(q(none.host, '[data-tai-today-since]')), /0 changes.*Nothing new/, 'Nothing new when nothing changed since');
  } finally { await none.unmount(); }
});

await provesAsync({ ...C, id: 'v6886.s2a.today_opening_patches_todayseenat_and_the_first_read_is_kept', sourceRef: 'TaiToday → standingStatePatch({ todaySeenAt })' }, async () => {
  const seen = now - 6 * HOUR;
  const m = await mount(seen);
  try {
    const p = patches.find(x => 'todaySeenAt' in x);
    assert.ok(p, 'opening Today patches todaySeenAt');
    assert.ok(typeof p!.todaySeenAt === 'number' && (p!.todaySeenAt as number) >= now, 'to now');
    assert.equal(state.todaySeenAt, p!.todaySeenAt, 'the launcher keeps it');
    // The list shown is still measured from the time read when the page opened, not from the new one.
    assert.equal(qa(m.host, '[data-tai-today-day] [data-day-kind="closed"]').length, 1, 'the read-once time still drives this view');
    assert.ok(!patches.some(x => Array.isArray(x.loops)), 'opening Today sends no loops');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6886.s2a.today_more_than_three_closed_open_in_a_pill_and_unknown_is_worded', sourceRef: 'TaiToday Closed this week counts + DetailPill data-tai-today-closed-all' }, async () => {
  const more = [1, 2, 3, 4].map(i => ({ ...base, id: `job:c${i}`, what: `Closed ${i}`, state: 'closed' as const, outcome: (i === 4 ? 'unknown' : 'done') as OpenLoop['outcome'], closedAt: now - i * HOUR, closedBy: 'tia' as const }));
  const keep = state.loops; state = { ...state, loops: [open, ...more] };
  const m = await mount(now - DAY);
  try {
    assert.deepEqual(qa(m.host, '[data-tai-today-working] [data-tai-loop]').map(r => r.getAttribute('data-tai-loop')), ['job:open'], 'only the open one is a row; closed ones are counted, not listed, on the page');
    assert.deepEqual(qa(m.host, '[data-tai-closed-count]').map(text), ['3 done', '1 ended, outcome not recorded'], 'the counts by outcome, "unknown" in words');
    assert.ok(q(m.host, '[data-tai-today-closed-all]'), 'the list opens in a pill');
    await openClosedList(m.host);
    const pop = document.querySelector('.ui-detail-popover');
    assert.deepEqual(qa(document, '.ui-detail-popover [data-tai-closed-loop]').map(r => r.getAttribute('data-tai-closed-loop')), ['job:c1', 'job:c2', 'job:c3', 'job:c4'], 'newest first');
    assert.match(text(pop), /Closed 4/); assert.match(text(pop), /Ended, outcome not recorded/);
  } finally { await m.unmount(); state = { ...state, loops: keep }; }
});

finishEvidenceSuite('v6.8.8.6 session 2 Gate A8 — Today: outcomes, why, since last time');
