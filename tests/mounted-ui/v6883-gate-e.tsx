// v6.8.8.3 Gate E4, mounted: Check-up › Health › Sleep shows the last 7 days of passes, grouped by day, newest first, each pass a
// compact row that opens in place (a closed row reads nothing), with how it was shown to be worth keeping, its watch progress,
// and an Undo that calls the launcher's undo for that change and reads the history again. Real component; the launcher is a
// stand-in transport. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SleepHistory, passLine, proofLine, durationWords } from '../../src/components/SleepHistory';
import { SleepHealth } from '../../src/components/SleepHealth';
import { setSleepTransportForTests, type SleepPass } from '../../src/utils/tai/sleep/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const DAY = 86_400_000;
const NOON = new Date(2026, 10, 27, 12).getTime();
const change = (o: Partial<SleepPass['changes'][number]> = {}): SleepPass['changes'][number] => ({ id: 'chg-lesson', at: NOON, kind: 'decision-lesson', step: 'learn-0', reason: 'drafted from a turn that went wrong (re-asked)', text: 'who won last night',
  brains: { proposed: 'pcc', judged: 'afm' }, intent: 'chat', pin: null, lesson: { id: 'l', text: 'who won last night', fields: { needs_fresh_information: true } }, habit: null,
  replay: { keep: true, guardrail: 'not-affected', sources: { n: 2, before: 0, after: 2 }, set: { n: 61, before: 50, after: 52, lost: [], gained: ['r1', 'r2'] } }, evidence: null, watch: { seen: 7, of: 25, verdict: 'watching' }, proven: false, undoneAt: null, undoneBy: null, undoneWhy: null, ...o });
const pass = (o: Partial<SleepPass> = {}): SleepPass => ({ passId: 'p1', startedAt: new Date(2026, 10, 27, 2, 10).getTime(), finishedAt: 0, durationMs: 45_000, finished: true, quiet: false, steps: 6, yields: 0, looked: { turns: 40, memories: 22 },
  found: { candidates: 3, drafts: 1, unjudgeable: 1, signals: {} }, privateCloud: { available: true, why: null, calls: 4 }, verdicts: [{ kind: 'learn', kept: true, why: null }, { kind: 'learn', kept: false, why: 'variations-not-fixed' }], changes: [change()], practice: [], ...o });

proves({ ...C, id: 'v6883.e4.passLine_and_proofLine_and_durations_in_words', sourceRef: 'SleepHistory.tsx passLine, proofLine, durationWords' }, () => {
  assert.equal(durationWords(null), 'not finished'); assert.equal(durationWords(300), 'under a second'); assert.equal(durationWords(45_000), '45 s'); assert.equal(durationWords(300_000), '5 min');
  const line = passLine(pass());
  // v6.8.8.9 s9 (0.6), rule 19: every row now says who started the pass; a pass from before it was recorded says so (the new rows' words are proved in v6889-s9-gate-0-sleep-ui.tsx).
  assert.match(line, /^2:10 AM · started before this was recorded · 45 s · 3 candidates · 1 change · 4 private-cloud calls$/);
  assert.match(passLine(pass({ quiet: true, changes: [], privateCloud: { available: true, why: null, calls: 0 } })), /quiet \(nothing new since the last pass\) · no change$/);
  assert.match(passLine(pass({ found: { candidates: 1, drafts: 0, unjudgeable: 0, signals: {} }, privateCloud: { available: true, why: null, calls: 1 }, changes: [change(), change({ id: 'c2', undoneAt: 5 })] })), /1 candidate · 1 change, 1 undone · 1 private-cloud call$/);
  assert.match(passLine(pass({ practice: [{ scenario: 'a', passed: true, steps: 5, retries: 0, why: null }, { scenario: 'b', passed: false, steps: 9, retries: 2, why: 'x' }] })), /practice 1 of 2$/, 'practice is empty until Gate F builds it, and says so when it is not');
  assert.equal(passLine(pass({ durationMs: null, finished: false })).includes('not finished'), true);
  assert.match(proofLine(change()), /^Replay on Apple: 2 of 2 source turns right \(was 0\); routing set 52 of 61, lost none\.$/);
  assert.match(proofLine(change({ replay: { keep: true, guardrail: 'x', sources: { n: 1, before: 0, after: 1 }, set: { n: 61, lost: ['r9'], gained: [] } } })), /1 source turn right.*routing set \? of 61, lost 1\./);
  assert.match(proofLine(change({ kind: 'working-habit', replay: null, evidence: { conversations: 2, pairs: 3, withWins: 3 } })), /Dream test: the answer with the habit won 3 of 3; seen in 2 conversations\./);
  assert.match(proofLine(change({ kind: 'routing-pin', replay: null, evidence: { turnIds: ['t1'], rates: { light: { turns: 6, rate: 0.33 }, deep: { turns: 4, rate: 0 }, windowDays: 7 } } })), /Evidence: trouble on 33% of 6 light turns, 0% of 4 deep turns, over 7 days\./);   // v6.8.8.6 2B: a pin's evidence is evidence.rates (sleep.mjs:296), not evidence.light
  assert.equal(proofLine(change({ replay: null, evidence: null })), 'drafted from a turn that went wrong (re-asked)', 'else the reason');
});

await provesAsync({ ...C, id: 'v6883.e4.the_history_is_grouped_by_day_newest_first_each_pass_opens_in_place_and_undo_calls_the_launcher', sourceRef: 'SleepHistory → sleepHistory (GET history?days=7) · sleepUndo (POST undo)' }, async () => {
  const day2 = new Date(2026, 10, 26, 3, 0).getTime();
  let passes: SleepPass[] = [
    pass({ passId: 'p-new-quiet', startedAt: new Date(2026, 10, 27, 6, 30).getTime(), quiet: true, changes: [], privateCloud: { available: true, why: null, calls: 0 }, verdicts: [], found: { candidates: 0, drafts: 0, unjudgeable: 0, signals: {} } }),
    pass(),
    pass({ passId: 'p-older', startedAt: day2, privateCloud: { available: false, why: 'quota-approaching', calls: 0 }, changes: [change({ id: 'chg-habit', kind: 'working-habit', lesson: null, replay: null, intent: 'writing', habit: { id: 'h', category: 'verbosity', seat: 'apple', text: 'Keep answers to two sentences unless asked for more.' }, evidence: { conversations: 2, pairs: 3, withWins: 3 }, watch: { seen: 25, of: 25, verdict: 'proven' }, proven: true, brains: { proposed: 'afm', judged: 'afm' } })] }),
  ];
  const calls: string[] = [];
  setSleepTransportForTests(async (url, init) => {
    const u = String(url); calls.push(`${init?.method ?? 'GET'} ${u}${init?.body ? ` ${init.body}` : ''}`);
    if (u.includes('/history')) return new Response(JSON.stringify({ days: 7, watchTurns: 25, passes }));
    if (u.endsWith('/undo')) { const id = JSON.parse(String(init!.body)).changeId; passes = passes.map(p => ({ ...p, changes: p.changes.map(c => (c.id === id ? { ...c, undoneAt: NOON + 5, undoneBy: 'owner' } : c)) })); return new Response(JSON.stringify({ ok: true })); }
    return new Response(JSON.stringify({ ok: true }));
  });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    // s9 Gate C (C4, rule 19): the made-up Friday is today (its passes listed); Thursday is folded into one line that opens in place
    await act(async () => root.render(<SleepHistory now={() => NOON} />)); await settle(80);
    assert.deepEqual(calls, ['GET /launcher/tai/sleep/history?days=7'], 'one read, seven days');
    const days = [...host.querySelectorAll('[data-sleep-day]')];
    assert.equal(days.length, 2, 'grouped by day'); assert.match(days[0]!.getAttribute('data-sleep-day')!, /Friday, Nov 27/); assert.match(days[1]!.getAttribute('data-sleep-day')!, /Thursday, Nov 26/);
    assert.deepEqual([...days[0]!.querySelectorAll('[data-sleep-pass]')].map(n => n.getAttribute('data-sleep-pass')), ['p-new-quiet', 'p1'], 'newest first within the day');
    assert.equal(host.querySelector('[data-sleep-history]')!.getAttribute('data-sleep-history'), '3');
    const row = (id: string) => host.querySelector<HTMLElement>(`[data-sleep-pass="${id}"]`)!;
    assert.equal(row('p-new-quiet').hasAttribute('data-sleep-quiet'), true); assert.equal(row('p1').hasAttribute('data-sleep-quiet'), false);
    assert.equal(row('p1').querySelector('.ui-disclosure-title')!.textContent, passLine(pass()), 'the row\'s title is the pass line');
    // closed: nothing of it is read or shown
    assert.equal(row('p1').querySelector('[data-sleep-change]'), null, 'a closed pass has not mounted its changes'); assert.equal(row('p1').querySelector('.ui-disclosure-button')!.getAttribute('aria-expanded'), 'false');
    // open in place
    await act(async () => { row('p1').querySelector<HTMLButtonElement>('.ui-disclosure-button')!.click(); }); await settle();
    const body = row('p1').querySelector('.ui-disclosure-body')!;
    assert.equal(body.hasAttribute('hidden'), false); assert.match(body.textContent!, /Looked at40 turns, 22 memories/); assert.match(body.textContent!, /3 candidates, 1 to draft, 1 it could not judge/);
    assert.equal(body.querySelector('[data-sleep-missed]')!.getAttribute('data-sleep-missed'), 'variations-not-fixed', 'the bar a candidate missed'); assert.match(body.querySelector('[data-sleep-missed]')!.textContent!, /learn: not kept \(variations-not-fixed\)/);
    assert.match(body.textContent!, /Private cloud4 calls/);
    const c = body.querySelector('[data-sleep-change="chg-lesson"]')!;
    assert.equal(c.getAttribute('data-sleep-change-kind'), 'decision-lesson'); assert.match(c.textContent!, /Routing lesson · chat/); assert.match(c.textContent!, /who won last night/);
    assert.match(c.querySelector('[data-sleep-proof]')!.textContent!, /Replay on Apple: 2 of 2 source turns right \(was 0\)/); assert.match(c.textContent!, /Proposed by the private cloud, judged by Apple on device\./); assert.match(c.textContent!, /Watch: 7 of 25 turns seen\./);
    // a quiet pass changed nothing; an older pass shows the habit, proven, and a private cloud that was not used
    await act(async () => { row('p-new-quiet').querySelector<HTMLButtonElement>('.ui-disclosure-button')!.click(); await new Promise(r => setTimeout(r, 20)); });
    assert.match(row('p-new-quiet').textContent!, /Nothing new, so nothing was mined\./); assert.match(row('p-new-quiet').textContent!, /It changed nothing\./);
    assert.equal(row('p-older'), null, 'an earlier day is folded: its passes are not drawn until it is opened');
    assert.match(days[1]!.querySelector('[data-sleep-day-line]')!.textContent!, /^Thursday, Nov 26 · 1 pass · 1 change kept/, 'its one line');
    await act(async () => { days[1]!.querySelector<HTMLButtonElement>('[data-sleep-day-line] .ui-disclosure-button')!.click(); await new Promise(r => setTimeout(r, 20)); });
    await act(async () => { row('p-older').querySelector<HTMLButtonElement>('.ui-disclosure-button')!.click(); await new Promise(r => setTimeout(r, 20)); });
    const h = row('p-older').querySelector('[data-sleep-change="chg-habit"]')!;
    assert.match(h.textContent!, /Working habit · writing · proven/); assert.match(h.textContent!, /Keep answers to two sentences/); assert.match(h.textContent!, /Dream test: the answer with the habit won 3 of 3/); assert.match(h.textContent!, /Watch: 25 of 25 turns seen, proven\./);
    assert.match(row('p-older').textContent!, /not used \(quota-approaching\)/);
    // Undo calls the launcher for exactly that change, then the history is read again and the change shows as undone with no Undo
    assert.ok(c.querySelector('[data-sleep-undo="chg-lesson"]'));
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-sleep-undo="chg-lesson"]')!.click(); }); await settle(80);
    assert.deepEqual(calls.slice(1), ['POST /launcher/tai/sleep/undo {"changeId":"chg-lesson"}', 'GET /launcher/tai/sleep/history?days=7']);
    const after = row('p1').querySelector('[data-sleep-change="chg-lesson"]')!;
    assert.equal(after.getAttribute('data-undone'), 'true'); assert.match(after.textContent!, /undone/); assert.equal(after.querySelector('[data-sleep-undo]'), null);
    assert.ok(host.querySelector('[data-sleep-undo="chg-habit"]'), 'another pass\'s change keeps its Undo');
  } finally { await act(async () => root.unmount()); host.remove(); setSleepTransportForTests(null); }
});

await provesAsync({ ...C, id: 'v6883.e4.empty_error_and_loading_say_so', sourceRef: 'SleepHistory states' }, async () => {
  const mount = async (fetchImpl: typeof fetch) => { setSleepTransportForTests(fetchImpl); const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); await act(async () => root.render(<SleepHistory />)); return { host, close: async () => { await act(async () => root.unmount()); host.remove(); } }; };
  let m = await mount((async () => new Response(JSON.stringify({ days: 7, watchTurns: 25, passes: [] }))) as typeof fetch); await settle(60);
  assert.equal(m.host.querySelector('[data-sleep-history]')!.getAttribute('data-sleep-history'), 'empty'); assert.match(m.host.textContent!, /No sleep pass in the last 7 days\./); await m.close();
  m = await mount((async () => new Response(JSON.stringify({ error: 'The sleep pass does not run in fixture mode.' }), { status: 503 })) as typeof fetch); await settle(60);
  assert.ok(m.host.querySelector('[data-sleep-history-error]'), 'an error is shown, not an empty list'); assert.match(m.host.textContent!, /does not run in fixture mode/); await m.close();
  m = await mount((() => new Promise(() => {})) as typeof fetch); await settle(20);
  assert.match(m.host.textContent!, /Reading the sleep history…/); await m.close();
  setSleepTransportForTests(null);
});

await provesAsync({ ...C, id: 'v6883.e4.health_has_the_history', sourceRef: 'SleepHealth.tsx mounts SleepHistory' }, async () => {
  const urls: string[] = [];
  setSleepTransportForTests(async (url) => { const u = String(url); urls.push(u); if (u.includes('/history')) return new Response(JSON.stringify({ days: 7, watchTurns: 25, passes: [pass()] })); if (u.includes('/status')) return new Response(JSON.stringify({ state: 'idle', paused: false, idleWork: true, mayRunNow: false, why: 'not-yet', lastRunAt: null, lastFinishedAt: null, lastPass: null, open: null, lastYield: null, unseen: 0, noteDue: false, window: { startHour: 1, endHour: 6, quietMinutes: 30, everyHours: 4 } })); return new Response(JSON.stringify({ changes: [] })); });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try { await act(async () => root.render(<SleepHealth />)); await settle(100); assert.ok(urls.some(u => u.includes('/history?days=7')), 'Health › Sleep reads the history'); assert.ok(host.querySelector('[data-sleep-history]'), 'and shows it'); }
  finally { await act(async () => root.unmount()); host.remove(); setSleepTransportForTests(null); }
});

finishEvidenceSuite('v6.8.8.3 Gate E4 mounted: the sleep history');
