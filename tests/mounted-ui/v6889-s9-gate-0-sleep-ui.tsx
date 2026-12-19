// v6.8.8.9 session 9, Gate 0 (0.6) mounted: Check-up › Health › Sleep says who started each pass. The real SleepHistory and SleepHealth; the launcher's
// answers are a stand-in transport (made-up passes, fixed made-up times). $0, no network.
// Proves: every row names who started it (by you, on its own, heavier step, or "before this was recorded"); a pass he resumed is listed at the time he
// started it with where it began, and in that day's group; a pass is shown with each teacher asked; `refresh` re-reads the list at once; "Run sleep now" in
// SleepHealth makes the list re-read, so the pass he started is there without waiting for the interval.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SleepHistory, passLine } from '../../src/components/SleepHistory';
import { SleepHealth } from '../../src/components/SleepHealth';
import { setSleepTransportForTests, type SleepPass, type SleepStatus } from '../../src/utils/tai/sleep/client';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const at = (h: number, m = 0) => new Date(2026, 10, 27, h, m).getTime();
const pass = (o: Record<string, unknown> = {}): SleepPass => ({ passId: 'p1', startedAt: at(2, 10), lastAt: at(2, 10), by: 'schedule', resumed: [], teachers: [], finishedAt: at(2, 11), durationMs: 45_000, finished: true, quiet: false, steps: 6, yields: 0, looked: { turns: 40, memories: 22 },
  found: { candidates: 3, drafts: 1, unjudgeable: 0, signals: {} }, privateCloud: { available: true, why: null, calls: 4 }, verdicts: [], changes: [], practice: [], ...o } as unknown as SleepPass);
const status = (): SleepStatus => ({ state: 'idle', paused: false, idleWork: true, mayRunNow: true, why: 'asked', lastRunAt: null, lastFinishedAt: null, lastPass: null, open: null, lastYield: null, unseen: 0, noteDue: false, window: { startHour: 1, endHour: 6 } } as unknown as SleepStatus);

proves({ ...C, id: 'v6889.s9.0_6.passLine_names_who_started_it_and_a_resumed_pass_shows_the_time_he_started_it', sourceRef: 'SleepHistory.tsx passLine ← sleep/client.ts starterWords' }, () => {
  assert.match(passLine(pass({ by: 'you' })), /^2:10 AM · started by you · 45 s · /);
  assert.match(passLine(pass({ by: 'schedule' })), /^2:10 AM · started on its own · 45 s · /);
  assert.match(passLine(pass({ by: 'you-heavy' })), /^2:10 AM · started by you \(heavier step\) · /);
  assert.match(passLine(pass({ by: undefined })), /^2:10 AM · started before this was recorded · /);
  // opened at 9:02 on its own, resumed at 9:49 when he pressed Run sleep now: it reads at 9:49, by you, and says where it began
  const resumed = passLine(pass({ startedAt: at(9, 2), lastAt: at(9, 49), by: 'schedule', resumed: [{ at: at(9, 49), by: 'you' }] }));
  assert.match(resumed, /^9:49 AM \(resumed from 9:02 AM\) · started by you · /, resumed);
  assert.match(passLine(pass({ startedAt: at(9, 2), resumed: [{ at: at(9, 49), by: 'schedule' }], by: 'you' })), /^9:02 AM · started by you · /, 'a resume by the schedule leaves the line as it was');
  assert.match(passLine(pass({ startedAt: at(9, 2), by: 'schedule', resumed: [{ at: at(9, 30), by: 'you' }, { at: at(9, 49), by: 'you-heavy' }] })), /^9:49 AM \(resumed from 9:02 AM\) · started by you \(heavier step\) · /, 'the latest of his resumes');
});

// s9 Gate C (C4, rule 19): the list shows today's passes and folds each earlier day into one line, so "today" is given (a fixed made-up day).
const TODAY = () => new Date(2026, 10, 27, 12).getTime();
const mountHistory = async (passes: SleepPass[], refresh = 0) => {
  const asked: string[] = [];
  setSleepTransportForTests(async (url) => { asked.push(String(url)); return new Response(JSON.stringify({ days: 7, watchTurns: 25, passes })); });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<SleepHistory refresh={refresh} now={TODAY} />)); await settle(80);
  return { host, asked, again: async (n: number) => { await act(async () => root.render(<SleepHistory refresh={n} now={TODAY} />)); await settle(80); }, close: async () => { await act(async () => root.unmount()); host.remove(); setSleepTransportForTests(null); } };
};
await provesAsync({ ...C, id: 'v6889.s9.0_6.every_row_says_who_started_it_a_resumed_pass_is_in_the_group_of_the_day_he_started_it_and_each_teacher_is_shown', sourceRef: 'SleepHistory.tsx PassRow, history grouping by lastAt' }, async () => {
  const day = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime();
  const passes = [
    pass({ passId: 'p-hand', startedAt: day(26, 23, 30), lastAt: day(27, 9, 49), by: 'schedule', resumed: [{ at: day(27, 9, 49), by: 'you' }], teachers: [
      { student: 'pcc', qualified: 6, free: 6, diffs: { route: 2 }, candidates: 2, kept: 1, why: null }, { student: 'local', model: 'Gemma 4 E4B', qualified: 4, free: 3, diffs: {}, candidates: 0, kept: 0, why: 'no-candidate' }] }),
    pass({ passId: 'p-night', startedAt: day(27, 2, 10), lastAt: day(27, 2, 11), by: 'schedule' }),
    pass({ passId: 'p-old', startedAt: day(25, 3), lastAt: day(25, 3), by: undefined }),
  ];
  const m = await mountHistory(passes);
  try {
    const days = [...m.host.querySelectorAll('[data-sleep-day]')];
    assert.deepEqual(days.map(d => d.getAttribute('data-sleep-day')!.replace(/,.*/, '')), ['Friday', 'Wednesday'], 'the resumed pass is in Friday\'s group (the day he started it), not Thursday\'s where it was opened: ' + days.map(d => d.getAttribute('data-sleep-day')).join(' | '));
    assert.deepEqual([...days[0]!.querySelectorAll('[data-sleep-pass]')].map(n => n.getAttribute('data-sleep-pass')), ['p-hand', 'p-night']);
    // C4: Wednesday is an earlier day, folded into one line; it opens in place
    await act(async () => { m.host.querySelector<HTMLButtonElement>('[data-sleep-day-line] .ui-disclosure-button')!.click(); }); await settle();
    const title = (id: string) => m.host.querySelector(`[data-sleep-pass="${id}"] .ui-disclosure-title`)!.textContent!;
    assert.match(title('p-hand'), /^9:49 AM \(resumed from 11:30 PM\) · started by you · /, title('p-hand')); assert.match(title('p-night'), /^2:10 AM · started on its own · /); assert.match(title('p-old'), /^3:00 AM · started before this was recorded · /);
    await act(async () => { m.host.querySelector<HTMLButtonElement>('[data-sleep-pass="p-hand"] .ui-disclosure-button')!.click(); }); await settle();
    const lines = [...m.host.querySelectorAll('[data-sleep-pass="p-hand"] [data-sleep-teaching]')].map(n => [n.getAttribute('data-sleep-teaching'), n.textContent]);
    assert.deepEqual(lines, [['pcc', 'the private cloud asked 6 of 6 · differed: route 2 · 1 kept'], ['local', 'Gemma 4 E4B asked 3 of 4 · no difference · 0 kept (no-candidate)']], 'each student asked has its own line, the local model by name');
    // refresh re-reads at once
    const before = m.asked.length; await m.again(1); assert.equal(m.asked.length, before + 1, 'a new `refresh` reads the history again'); await m.again(1); assert.equal(m.asked.length, before + 1, 'the same one does not');
  } finally { await m.close(); }
});

await provesAsync({ ...C, id: 'v6889.s9.0_6.run_sleep_now_makes_the_list_read_again_and_the_pass_he_started_is_there', sourceRef: 'SleepHealth.tsx runNow (setRan) → SleepHistory refresh' }, async () => {
  let passes: SleepPass[] = [pass({ passId: 'p-night', by: 'schedule' })]; const urls: string[] = [];
  setSleepTransportForTests(async (url, init) => {
    const u = String(url); urls.push(`${init?.method ?? 'GET'} ${u.replace('/launcher/tai/sleep/', '')}`);
    if (init?.method === 'POST') { passes = [pass({ passId: 'p-now', startedAt: at(9, 2), lastAt: at(9, 49), by: 'schedule', resumed: [{ at: at(9, 49), by: 'you' }] }), ...passes]; return new Response(JSON.stringify({ ran: true, finished: true, changes: [] })); }
    if (u.includes('/status')) return new Response(JSON.stringify(status()));
    if (u.includes('/history')) return new Response(JSON.stringify({ days: 7, watchTurns: 25, passes }));
    return new Response(JSON.stringify({}), { status: 404 });
  });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<SleepHealth now={() => at(12)} />)); await settle(100);
    assert.deepEqual([...host.querySelectorAll('[data-sleep-pass]')].map(n => n.getAttribute('data-sleep-pass')), ['p-night'], 'before: the night\'s pass only');
    const before = urls.filter(u => u.includes('history')).length;
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-sleep-run-now]')!.click(); }); await settle(120);
    assert.ok(urls.some(u => u.startsWith('POST run-now')), 'it ran');
    assert.equal(urls.filter(u => u.includes('history')).length > before, true, 'the list was read again when the run ended: ' + urls.join(' | '));
    assert.deepEqual([...host.querySelectorAll('[data-sleep-pass]')].map(n => n.getAttribute('data-sleep-pass')), ['p-now', 'p-night'], 'the pass he started is listed, first');
    assert.match(host.querySelector('[data-sleep-pass="p-now"] .ui-disclosure-title')!.textContent!, /^9:49 AM \(resumed from 9:02 AM\) · started by you/);
  } finally { await act(async () => root.unmount()); host.remove(); setSleepTransportForTests(null); }
});

finishEvidenceSuite('v6889-s9-gate-0-sleep-ui');
