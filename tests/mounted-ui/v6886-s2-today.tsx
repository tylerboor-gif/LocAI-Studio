// v6.8.8.6 session 2 (Gate A8) — Today shows how a loop ended, why it is on the list, and what changed since Ty last opened it.
// The real TaiToday on a fake launcher (the real merge of loops by id; the time Ty last opened Today kept as `todaySeenAt`).
// Timestamps are relative to the clock the page reads, never to a calendar date. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiToday } from '../../src/components/TaiToday';
import { setStandingTransportForTests, type OpenLoop, type StandingState } from '../../src/utils/tai/standing/client';
import { loopWhy } from '../../src/utils/tai/standing/board';
import { mergeLoops } from '../../scripts/tai-standing/state.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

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
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const text = (el: Element | null) => el?.textContent ?? '';
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(60); }); };
const row = (h: Element, id: string) => qa(h, '[data-tai-loop]').find(r => r.getAttribute('data-tai-loop') === id) ?? null;

await provesAsync({ ...C, id: 'v6886.s2a.today_closed_failed_loop_shows_its_outcome_badge', sourceRef: 'TaiToday Still open (LoopRow, Badge data-tai-loop-outcome)' }, async () => {
  const m = await mount(now - DAY);
  try {
    const r = row(m.host, 'job:failed')!;
    assert.ok(r, 'old behaviour: only open loops were listed, so a failed job simply vanished');
    assert.equal(r.getAttribute('data-state'), 'closed');
    const badge = q(r, '[data-tai-loop-outcome]')!;
    assert.equal(badge.getAttribute('data-tai-loop-outcome'), 'failed'); assert.equal(text(badge), 'Failed');
    assert.equal(r.querySelector('[data-tai-loop-done]'), null, 'a closed loop has no Done button');
    assert.ok(row(m.host, 'job:open')!.querySelector('[data-tai-loop-done]'), 'an open one does');
    assert.equal(row(m.host, 'job:open')!.querySelector('[data-tai-loop-outcome]'), null);
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6886.s2a.today_why_pill_opens_with_the_loop_why_text', sourceRef: 'TaiToday LoopRow DetailPill data-tai-loop-why ← board.loopWhy' }, async () => {
  const m = await mount(now - DAY);
  try {
    const pill = q(row(m.host, 'job:failed')!, '[data-tai-loop-why]')!;
    assert.equal(document.querySelector('.ui-detail-popover'), null, 'nothing is mounted until asked');
    await click(pill.querySelector('button.ui-detail-pill'));
    const pop = document.querySelector('.ui-detail-popover');
    assert.equal(text(pop).includes(loopWhy(failed)), true, 'the popover carries loopWhy for this loop');
    assert.match(text(pop), /Closed .* by TIA: failed\./);
    assert.match(text(pop), /You asked TIA for this in a conversation on/);
  } finally { await m.unmount(); document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove()); }
});

await provesAsync({ ...C, id: 'v6886.s2a.today_since_last_time_closed_after_the_seen_time_only', sourceRef: 'TaiToday Since last time ← board.sinceLooked (data-tai-since-item, data-tai-since-outcome)' }, async () => {
  // Today was last opened 6 hours ago: "failed" closed 2 h ago is news, "early" closed 30 h ago is not.
  const m = await mount(now - 6 * HOUR);
  try {
    const items = qa(m.host, '[data-tai-since-item]');
    const closed = items.filter(i => i.getAttribute('data-tai-since-item') === 'closed');
    assert.deepEqual(closed.map(i => text(i.querySelector('.ui-list-title'))), ['Closed: Look up train times'], 'only the loop closed after todaySeenAt');
    assert.equal(text(q(closed[0]!, '[data-tai-since-outcome]')), 'Failed', 'with how it ended (old behaviour: no outcome, a failed job read as finished)');
    assert.ok(!items.some(i => /Find the tide table/.test(text(i))), 'one closed before it shows nothing');
    assert.ok(!items.some(i => /Draft the packing list/.test(text(i))), 'and nothing that was already open then');
  } finally { await m.unmount(); }
  const none = await mount(now - 10 * 60_000);
  try { assert.equal(qa(none.host, '[data-tai-since-item]').length, 0); assert.ok(q(none.host, '[data-tai-today-since-empty]'), 'Nothing new when nothing changed since'); } finally { await none.unmount(); }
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
    assert.equal(qa(m.host, '[data-tai-since-item="closed"]').length, 1, 'the read-once time still drives this view');
    assert.ok(!patches.some(x => Array.isArray(x.loops)), 'opening Today sends no loops');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6886.s2a.today_more_than_three_closed_open_in_a_pill_and_unknown_is_worded', sourceRef: 'TaiToday CLOSED_SHOWN, DetailPill data-tai-today-closed-all' }, async () => {
  const more = [1, 2, 3, 4].map(i => ({ ...base, id: `job:c${i}`, what: `Closed ${i}`, state: 'closed' as const, outcome: (i === 4 ? 'unknown' : 'done') as OpenLoop['outcome'], closedAt: now - i * HOUR, closedBy: 'tia' as const }));
  const keep = state.loops; state = { ...state, loops: [open, ...more] };
  const m = await mount(now - DAY);
  try {
    const shown = qa(m.host, '[data-tai-today-loops] > [data-tai-loop]').map(r => r.getAttribute('data-tai-loop'));
    assert.deepEqual(shown, ['job:open', 'job:c1', 'job:c2', 'job:c3'], 'the open ones and the three newest closed');
    assert.ok(q(m.host, '[data-tai-today-closed-all]'), 'the rest open in a pill');
    await click(q(m.host, '[data-tai-today-closed-all] button.ui-detail-pill'));
    const pop = document.querySelector('.ui-detail-popover');
    assert.match(text(pop), /Closed 4/); assert.match(text(pop), /Ended, outcome not recorded/);
  } finally { await m.unmount(); document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove()); state = { ...state, loops: keep }; }
});

finishEvidenceSuite('v6.8.8.6 session 2 Gate A8 — Today: outcomes, why, since last time');
