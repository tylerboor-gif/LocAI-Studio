// v6.8.8.6 session 4B (small item): Check-up › Health › Sleep has "Run the heavier step now" beside "Run sleep now". It posts
// run-now { heavy: true } and, when the pass ends, says what it did: the time, the private-cloud calls, the changes (the
// launcher answers with their ids; an older one with a count) and the heavier step's own words from that pass in the
// history. A refused run says why. Real SleepHealth; the launcher is a scripted stand-in transport. $0, made-up data.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SleepHealth } from '../../src/components/SleepHealth';
import { changesMade, setSleepTransportForTests, type SleepPass, type SleepStatus } from '../../src/utils/tai/sleep/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const status = (o: Partial<SleepStatus> = {}): SleepStatus => ({ state: 'idle', paused: false, idleWork: true, mayRunNow: true, why: 'asked', lastRunAt: null, lastFinishedAt: null, lastPass: null, open: null, lastYield: null, unseen: 0, noteDue: false, window: { startHour: 1, endHour: 6, quietMinutes: 30, everyHours: 4 }, ...o } as SleepStatus);
const heavyPass = (passId: string, heavy: NonNullable<SleepPass['heavy']>): SleepPass => ({ passId, startedAt: 1_000, finishedAt: 2_000, durationMs: 1_000, finished: true, quiet: false, steps: 3, yields: 0, looked: { turns: 4, memories: 2 }, found: { candidates: 1, drafts: 1, unjudgeable: 0, signals: {} }, privateCloud: { available: true, why: null, calls: 2 }, verdicts: [], changes: [], practice: [], heavy });

proves({ claim: undefined as never, id: 'v6886.s4b.heavy.changesMade_counts_an_id_array_or_a_count', evidence: 'production-behavior', sourceRef: 'sleep/client.ts changesMade' }, () => {
  assert.equal(changesMade(['c1', 'c2', 'c3']), 3); assert.equal(changesMade([]), 0); assert.equal(changesMade(2), 2); assert.equal(changesMade(undefined), 0);
});

type Posted = { path: string; body: unknown };
async function run(opts: { st?: Partial<SleepStatus>; runNow?: unknown; history?: SleepPass[]; act?: (host: HTMLElement, posted: Posted[], click: (el: Element) => Promise<void>) => Promise<void> }) {
  const posted: Posted[] = [], historyAsked: string[] = [];
  setSleepTransportForTests(async (url, init) => {
    const u = String(url), path = u.replace('/launcher/tai/sleep/', '');
    if (init?.method === 'POST') { posted.push({ path, body: JSON.parse(String(init.body)) }); return new Response(JSON.stringify(opts.runNow ?? { ran: false, why: 'conversation' })); }
    if (path.startsWith('status')) return new Response(JSON.stringify(status(opts.st)));
    if (path.startsWith('history')) { historyAsked.push(path); return new Response(JSON.stringify({ days: 1, watchTurns: 25, passes: opts.history ?? [] })); }
    if (path.startsWith('night')) return new Response(JSON.stringify({}), { status: 404 });
    return new Response(JSON.stringify({ changes: [] }));
  });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const click = async (el: Element) => { await act(async () => { const e = document.createEvent('Event'); e.initEvent('click', true, true); el.dispatchEvent(e); }); await settle(60); };
  try { await act(async () => root.render(<SleepHealth />)); await settle(80); await opts.act?.(host, posted, click); return { posted, historyAsked, host }; }
  finally { await act(async () => root.unmount()); host.remove(); setSleepTransportForTests(null); }
}

await provesAsync({ claim: undefined as never, id: 'v6886.s4b.heavy.the_button_sits_beside_run_sleep_now_and_is_disabled_like_it', evidence: 'production-mount', sourceRef: 'SleepHealth.tsx data-sleep-run-heavy' }, async () => {
  const state = async (st: Partial<SleepStatus>) => { let out = {} as { now: boolean; heavy: boolean; label: string; sibling: boolean }; await run({ st, act: async host => {
    const now = host.querySelector<HTMLButtonElement>('[data-sleep-run-now]')!, heavy = host.querySelector<HTMLButtonElement>('[data-sleep-run-heavy]')!;
    assert.ok(now && heavy, 'both buttons mount');
    out = { now: now.disabled, heavy: heavy.disabled, label: heavy.textContent!, sibling: now.parentElement === heavy.parentElement && now.nextElementSibling === heavy }; } }); return out; };
  const ready = await state({});
  assert.equal(ready.label, 'Run the heavier step now'); assert.equal(ready.sibling, true, 'right beside Run sleep now, in the same row'); assert.deepEqual([ready.now, ready.heavy], [false, false]);
  const paused = await state({ paused: true, state: 'paused' }); assert.deepEqual([paused.now, paused.heavy], [true, true], 'paused: both disabled');
  const off = await state({ idleWork: false }); assert.deepEqual([off.now, off.heavy], [true, true], 'idle work off: both disabled');
  const running = await state({ state: 'running' }); assert.deepEqual([running.now, running.heavy], [true, true], 'a pass running: both disabled');
});

await provesAsync({ claim: undefined as never, id: 'v6886.s4b.heavy.a_finished_run_says_time_calls_changes_and_the_heavier_steps_words', evidence: 'production-mount', sourceRef: 'SleepHealth.tsx runHeavy → sleepRunNow({heavy:true}) → sleepHistory(1) → heavyWords' }, async () => {
  const heavy = { asked: true, window: false, stop: 'kept', label: 'Fixture lessons', candidates: 3, cases: 12, decisions: 24, supported: 1 };
  const r = await run({ runNow: { ran: true, finished: true, passId: 'p-heavy', changes: ['chg-a', 'chg-b'], tookMs: 45_000, pccCalls: 4 }, history: [heavyPass('p-other', { asked: false, window: true, stop: 'cap' }), heavyPass('p-heavy', heavy)],
    act: async (host, posted, click) => {
      await click(host.querySelector('[data-sleep-run-heavy]')!);
      assert.deepEqual(posted, [{ path: 'run-now', body: { heavy: true } }], 'one POST to run-now with {heavy:true}');
      const text = host.textContent!;
      assert.match(text, /Done: 45 s, 4 private-cloud calls, 2 changes\./, 'the time, the calls, the changes (from an id array)');
      assert.match(text, /Heavier step \(asked for\) on Fixture lessons: kept a change; 3 candidates run on 12 cases \(24 decisions\), 1 supported edit\./, 'the pass found by passId, not its neighbour');
      assert.doesNotMatch(text, /the night’s drafts were used up/, 'the other pass\'s words are not used');
    } });
  assert.ok(r.historyAsked.length >= 1);
  // Run sleep now still posts an empty body (not heavy), and counts changes from an id array too
  await run({ runNow: { ran: true, finished: true, changes: ['c1'] }, act: async (host, posted, click) => {
    await click(host.querySelector('[data-sleep-run-now]')!); assert.deepEqual(posted, [{ path: 'run-now', body: {} }]); assert.match(host.textContent!, /Done: 1 change\./); } });
  // a pass the history does not have, a count (older launcher), stopped for a conversation, one call
  await run({ runNow: { ran: true, finished: false, yielded: 'conversation', passId: 'p-missing', changes: 0, tookMs: 300, pccCalls: 1 }, history: [heavyPass('p-x', { asked: true, window: false, stop: 'kept' })], act: async (host, _p, click) => {
    await click(host.querySelector('[data-sleep-run-heavy]')!);
    assert.match(host.textContent!, /Stopped \(conversation\); it carries on later: under a second, 1 private-cloud call, 0 changes\. The heavier step did not run\./); } });
  await run({ runNow: { ran: true, finished: true, changes: 3, tookMs: 120_000 }, act: async (host, _p, click) => {
    await click(host.querySelector('[data-sleep-run-heavy]')!);
    assert.match(host.textContent!, /Done: 2 min, 0 private-cloud calls, 3 changes\./, 'a count works; no pass id: no history read needed'); } });
});

await provesAsync({ claim: undefined as never, id: 'v6886.s4b.heavy.a_refused_run_says_not_run_and_why', evidence: 'production-mount', sourceRef: 'SleepHealth.tsx runHeavy' }, async () => {
  await run({ runNow: { ran: false, why: 'conversation' }, act: async (host, posted, click) => {
    await click(host.querySelector('[data-sleep-run-heavy]')!);
    assert.deepEqual(posted, [{ path: 'run-now', body: { heavy: true } }]); assert.match(host.textContent!, /Not run: conversation\./); assert.doesNotMatch(host.textContent!, /Done:|Heavier step \(/); } });
  await run({ runNow: { ran: false }, act: async (host, _p, click) => { await click(host.querySelector('[data-sleep-run-heavy]')!); assert.match(host.textContent!, /Not run: not allowed now\./); } });
});
finishEvidenceSuite('v6.8.8.6 s4B: the heavier step button');
