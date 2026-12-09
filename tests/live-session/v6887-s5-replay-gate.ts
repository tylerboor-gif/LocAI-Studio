// v6.8.8.7 session 5, Gate U3: one replay gate. The real telemetry/replayGate.ts, the real telemetry/replay.ts
// runConversationReplay (its own deps stood in, no model, no Mac), the real standing/live.ts speakUp, sayWhenQuiet and
// runStartBrief, and the real standing/timers.ts ring through the real standing service on a temp folder. Made-up labels and
// times; no network; nothing reads today's date (only offsets from the moment a test starts). $0.
// Proves: the gate is a flag and a wait (afterReplay resolves at once when none runs; replayEnded without a start is harmless;
// a second start does not make a second gate); while a replay runs, speakUp, sayWhenQuiet, runStartBrief and a timer's ring say
// nothing, and after it ends each speaks exactly once; a replay whose run throws still ends the gate (replay.ts finally) and
// one that finishes ends it too; a Stop pressed during the replay does not drop a line that waited (asked is taken after the
// wait) while a Stop after the wait still does; a timer leaves the list at once, only its chime and her line wait.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createStandingService } from '../../scripts/tai-standing/service.mjs';
import { TIMERS_SCHEMA } from '../../scripts/tai-standing/timers.mjs';
import { replayStarted, replayEnded, replayRunning, afterReplay } from '../../src/utils/tai/telemetry/replayGate';
import { runConversationReplay, type ReplayDeps } from '../../src/utils/tai/telemetry/replay';
import { speakUp, sayWhenQuiet, runStartBrief, resetStartBriefForTests, forgetStandingPrefs, type StandingHost } from '../../src/utils/tai/standing/live';
import { LAST_OPEN_KEY } from '../../src/utils/tai/standing/startBrief';
import { setTriggersTransportForTests } from '../../src/utils/tai/triggers/client';
import { startTimers, readTimers, setTimersTransportForTests, resetTimersForTests, timersNow, countdownsNow, type TaiTimer } from '../../src/utils/tai/standing/timers';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const ID = (s: string) => `v6887.s5.u3.${s}`;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
/** A promise that is still pending after a short settle. */
const pendingAfter = async (p: Promise<unknown>) => { let done = false; void p.then(() => { done = true; }, () => { done = true; }); await sleep(30); return !done; };
const clean = () => replayEnded();

/* ── a stand-in launcher: the real standing service and timer store in a temp folder ── */
function world() {
  resetTimersForTests(); forgetStandingPrefs();
  const dir = mkdtempSync(join(tmpdir(), 'replay-gate-'));
  const svc = createStandingService({ prefsDir: dir, health: { sample: async () => ({}) } as never, guardRequest: (req: { headers?: Record<string, string> }) => (req.headers?.['x-locai-client'] === 'locai-app' ? { ok: true } : { ok: false, code: 403, error: 'no' }), readBoundedJson: async (req: { body: unknown }) => ({ body: req.body }), platform: 'darwin' } as never);
  setTimersTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/standing/', ''), method = init?.method ?? 'GET', body = init?.body ? JSON.parse(String(init.body)) : undefined;
    let out: { code: number; body: unknown } | undefined;
    await svc.handle(new URL(`http://x/tai/standing/${path}`), { method, headers: { 'x-locai-client': 'locai-app' }, body } as never, (code: number, b: unknown) => { out = { code, body: b }; });
    return { ok: out!.code < 400, status: out!.code, json: async () => out!.body } as Response;
  }) as typeof fetch);
  setStandingTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/standing/', ''), ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important', quietHours: null });
    if (path === 'board') return ok({ id: 'n', at: 1, kind: 'notice', text: JSON.parse(String(init!.body)).text });
    if (path === 'idle') return ok({ ok: true, macIdleMs: 0, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
    return ok({});
  }) as typeof fetch);
  setNativeTransportForTests((async () => new Response(`${JSON.stringify({ t: 'result', result: {}, receipt: { callId: 'c' } })}\n`)) as typeof fetch);
  const stored = () => (JSON.parse(readFileSync(join(dir, 'timers.json'), 'utf8')) as { timers: TaiTimer[] }).timers;
  const plant = (label: string, endsInMs: number) => { const endsAt = Date.now() + endsInMs, t: TaiTimer = { id: `timer-${Math.random().toString(36).slice(2, 10)}`, label, setAt: endsAt - 60_000, endsAt }; writeFileSync(join(dir, 'timers.json'), JSON.stringify({ schema: TIMERS_SCHEMA, timers: [t] })); return t; };
  return { stored, plant };
}
const off = () => { setTimersTransportForTests(null); setStandingTransportForTests(null); setNativeTransportForTests(null); resetTimersForTests(); forgetStandingPrefs(); clean(); };
const host = (o: Partial<StandingHost> & { said?: string[] } = {}): StandingHost & { said: string[] } => {
  const said: string[] = o.said ?? [];
  return { said, say: async (t: string) => { said.push(t); return 'spoken' as const; }, sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined, ...o } as never;
};

/* ── the gate itself ── */
await provesAsync({ ...C, id: ID('the_gate_is_a_flag_and_a_wait_that_resolves_at_once_when_no_replay_runs'), sourceRef: 'telemetry/replayGate.ts replayStarted, replayEnded, replayRunning, afterReplay' }, async () => {
  clean();
  assert.equal(replayRunning(), false); assert.equal(await pendingAfter(afterReplay()), false, 'no replay: it resolves at once');
  assert.doesNotThrow(() => replayEnded(), 'an end with no start is harmless'); assert.equal(replayRunning(), false);
  replayStarted(); assert.equal(replayRunning(), true);
  const a = afterReplay(); replayStarted(); const b = afterReplay();
  assert.equal(a, b, 'a second start does not make a second gate: one wait'); assert.equal(await pendingAfter(a), true, 'it waits while the replay runs');
  replayEnded(); assert.equal(replayRunning(), false); await a; assert.equal(await pendingAfter(afterReplay()), false, 'and is open again');
  replayEnded(); assert.equal(replayRunning(), false, 'ending twice is harmless');
});

/* ── replay.ts starts and ends it, however the run goes ── */
const FIN = { state: 'finished', done: 28, total: 28 };
const depsOf = (run: () => Promise<unknown>, seen: { during?: boolean } = {}): ReplayDeps => ({ run: (async () => { seen.during = replayRunning(); return run(); }) as never, turns: async () => ({ turns: [] }), flush: async () => undefined, putRow: async () => undefined, closeErrand: async () => undefined, memories: async () => [], removeMemory: async () => true, now: () => 1_000_000, ownerName: 'Madeup Person' });
await provesAsync({ ...C, id: ID('replay_ts_holds_the_gate_while_the_run_goes_and_ends_it_when_it_finishes_or_throws'), sourceRef: 'telemetry/replay.ts runConversationReplay (replayStarted before try, replayEnded in finally)' }, async () => {
  clean();
  const seen: { during?: boolean } = {};
  await runConversationReplay({ deps: depsOf(async () => FIN, seen) });
  assert.equal(seen.during, true, 'the gate was held while its run went'); assert.equal(replayRunning(), false, 'and ended with it');
  const seen2: { during?: boolean } = {};
  await assert.rejects(runConversationReplay({ deps: depsOf(async () => { throw new Error('the speed script broke'); }, seen2) }), /speed script broke/);
  assert.equal(seen2.during, true); assert.equal(replayRunning(), false, 'a run that throws still ends the gate');
  const ac = new AbortController(), seen3: { during?: boolean } = {};
  await runConversationReplay({ signal: ac.signal, deps: depsOf(async () => { ac.abort(); return { state: 'stopped', done: 3, total: 28 }; }, seen3) });
  assert.equal(seen3.during, true); assert.equal(replayRunning(), false, 'a stopped replay ends it too');
  // a speaking line that came due during the run is delivered the moment the run ends
  const h = host(); let p: Promise<unknown> | null = null;
  await runConversationReplay({ deps: depsOf(async () => { p = speakUp(h, 'A reminder that came due mid-replay.', 'set-by-ty', { key: 'rem:mid' }); await sleep(30); assert.deepEqual(h.said, [], 'nothing said while it runs'); return FIN; }) });
  await p; assert.deepEqual(h.said, ['A reminder that came due mid-replay.'], 'said after the replay ended, once');
  off();
});

/* ── speakUp, sayWhenQuiet, runStartBrief ── */
await provesAsync({ ...C, id: ID('speakUp_says_nothing_while_a_replay_runs_and_once_after_it_ends'), sourceRef: 'standing/live.ts speakUp (afterReplay first)' }, async () => {
  const w = world(); const h = host();
  try {
    replayStarted();
    const p = speakUp(h, 'Your tea is ready.', 'set-by-ty', { key: 'rem:a' });
    assert.equal(await pendingAfter(p), true, 'still waiting'); assert.deepEqual(h.said, [], 'nothing said into the replay');
    replayEnded(); assert.equal(await p, 'spoken'); assert.deepEqual(h.said, ['Your tea is ready.'], 'said once, after it');
    // no replay: it speaks straight away
    const h2 = host(); assert.equal(await speakUp(h2, 'Another line.', 'set-by-ty', { key: 'rem:b' }), 'spoken'); assert.deepEqual(h2.said, ['Another line.']);
  } finally { off(); }
});

await provesAsync({ ...C, id: ID('sayWhenQuiet_waits_out_a_replay_and_a_stop_during_it_does_not_drop_the_say'), sourceRef: 'standing/live.ts sayWhenQuiet (afterReplay before asked is taken)' }, async () => {
  const w = world(); void w;
  try {
    let stopAt: number | null = null; const h = host({ lastStopAt: () => stopAt });
    let said = 0; const say = async () => { said++; return 'spoken'; };
    replayStarted();
    const p = sayWhenQuiet(h, say, () => 'stopped', () => 'held');
    assert.equal(await pendingAfter(p), true); assert.equal(said, 0, 'a Say does not speak into a replay');
    stopAt = Date.now();   // he pressed Stop during the replay
    await sleep(5);
    replayEnded();
    assert.equal(await p, 'spoken', 'a Stop during the replay does not drop a line that was waiting for it'); assert.equal(said, 1, 'said once');
    // a Stop after the wait (while it waits for her to finish) still drops it
    let busy = 1, stop2: number | null = null; const h2 = host({ conversation: () => ({ live: true, replyActive: busy > 0, ownerSpeaking: false }), lastStopAt: () => stop2 });
    let said2 = 0;
    const r = await sayWhenQuiet(h2, async () => { said2++; return 'spoken'; }, () => 'stopped', () => 'held', async () => { busy--; stop2 = Date.now() + 1; });
    assert.equal(r, 'stopped', 'a Stop after it was due still drops it'); assert.equal(said2, 0);
  } finally { off(); }
});

await provesAsync({ ...C, id: ID('the_start_brief_waits_out_a_replay_and_is_said_after_it'), sourceRef: 'standing/live.ts runStartBrief (afterReplay before the say)' }, async () => {
  resetStartBriefForTests(); forgetStandingPrefs();
  const OPENED = new Date(2031, 0, 6, 10).getTime();   // a made-up local morning
  localStorage.setItem(LAST_OPEN_KEY, String(OPENED - 6 * 3_600_000));
  setStandingTransportForTests((async (url: string) => { const path = String(url).replace('/launcher/tai/standing/', ''), ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important', quietHours: null }); return ok({}); }) as typeof fetch);
  setTriggersTransportForTests((async () => ({ ok: true, status: 200, json: async () => ({ triggers: [], pending: [], loadError: null, now: 0,
    runs: [{ id: 'r0', triggerId: 't1', name: 'Stretch', at: OPENED - 4 * 3_600_000, scheduledFor: OPENED - 4 * 3_600_000, status: 'missed', summary: null, actions: [], delivered: {} }] }) }) as Response) as typeof fetch);
  const h = host(); const none = { freshDiscoveries: () => [] } as never;
  try {
    replayStarted();
    const p = runStartBrief(h, none, OPENED);
    assert.equal(await pendingAfter(p), true, 'the brief does not run into the replay'); assert.deepEqual(h.said, []);
    replayEnded();
    assert.equal(await p, 'spoken', 'said after it ends'); assert.equal(h.said.length, 1, 'once'); assert.match(h.said[0]!, /Stretch/, 'with the fact it gathered');
  } finally { setTriggersTransportForTests(null); off(); resetStartBriefForTests(); }
});

/* ── a timer's ring ── */
await provesAsync({ ...C, id: ID('a_timers_ring_waits_for_the_replay_the_timer_leaves_the_list_at_once_and_it_rings_once_after'), sourceRef: 'standing/timers.ts ring (afterReplay before the chime and her line)' }, async () => {
  const w = world(); const chimes: number[] = [], spoken: Array<[string, string]> = [];
  const stop = startTimers({ chime: () => chimes.push(1), speak: async (text, key) => { spoken.push([text, key]); return 'spoken'; } });
  try {
    await sleep(15);
    replayStarted();
    const t = w.plant('tea', 100); await readTimers();
    await sleep(300);   // it ended during the replay
    assert.deepEqual(timersNow(), [], 'the timer left the list at its end'); assert.deepEqual(countdownsNow(), [], 'and is no countdown'); assert.deepEqual(w.stored(), [], 'marked rung');
    assert.equal(chimes.length, 0, 'no chime into the replay'); assert.deepEqual(spoken, [], 'and no line');
    replayEnded(); await sleep(30);
    assert.equal(chimes.length, 1, 'one chime after it'); assert.deepEqual(spoken, [['Your tea timer is done.', `timer:${t.id}`]], 'her line once, keyed to the timer');
    await sleep(100); assert.equal(chimes.length, 1); assert.equal(spoken.length, 1, 'never twice');
  } finally { stop(); off(); }
});

await provesAsync({ ...C, id: ID('with_no_replay_a_timer_rings_as_before'), sourceRef: 'standing/timers.ts ring (afterReplay resolves at once)' }, async () => {
  const w = world(); const chimes: number[] = [], spoken: string[] = [];
  const stop = startTimers({ chime: () => chimes.push(1), speak: async text => { spoken.push(text); return 'spoken'; } });
  try {
    await sleep(15); w.plant('toast', 100); await readTimers(); await sleep(300);
    assert.equal(chimes.length, 1); assert.deepEqual(spoken, ['Your toast timer is done.']);
  } finally { stop(); off(); }
});


finishEvidenceSuite('v6887-s5-replay-gate');
