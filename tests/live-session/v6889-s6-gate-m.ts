// v6.8.8.9 session 6, Gate M (page side): a play starts when Music is closed, and a play's entry never stays "checking".
// The real mac/commands.ts (a play's step record, closeUncertainPlay, the step's call to it) and scripts/tai-store/activity.mjs (the fold) over the
// stand-in Senses `media` twin (scripts/tai-native/fixture-senses.mjs, which reads media-limits.mjs and native-operations.mjs: house rule 22), driven
// through the dispatcher's seam (deps.dispatch). Made-up library, no clock read, no Mac, no network. $0.
// Proves:
//   M1  Music closed (behave music-starts-late: it begins 4 s after this play started it): the FIRST ask plays, with the longer wait; Music already
//       running waits the usual 3 s; the play's numbers (launchedMs, found, played, state, waitSeconds) are in route.macCommand.steps[].play; a play
//       that did not start is found and not played, with its numbers; a non-play step has no `play`.
//   M1b a play that ended "uncertain" is closed with the player's real state (media.state, read only): verified when it plays what was asked, failed
//       with the reason otherwise or when the read fails (no event then); the step starts it; nothing is started or pressed by the read.
//       The store's fold gives an uncertain entry with a verification event that outcome, and one with none stays without.
//   the list: media.state is in the one list LocAI holds and the stand-in obeys it.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runMacCommands, closeUncertainPlay, resetMacCommandsForTests } from '../../src/utils/tai/mac/commands';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { createActivityStore } from '../../scripts/tai-store/activity.mjs';
import { createSensesTwins, FIXTURE_LIBRARY } from '../../scripts/tai-native/fixture-senses.mjs';
import { MEDIA_PLAYING_WAIT } from '../../scripts/tai-native/media-limits.mjs';
import { NATIVE_OPERATIONS } from '../../scripts/tai-native/native-operations.mjs';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning (never today)
const HIT = FIXTURE_LIBRARY[0]!;
const PLAY: Extract<MacCommand, { kind: 'play' }> = { kind: 'play', app: 'music', what: HIT.title, whatIs: 'song' };

type Finish = { ok: true; value: Record<string, any> } | { ok: false; code: string; message: string };
const twinRun = (twin: { invoke: (c: unknown) => void }, op: string, args: Record<string, unknown>) => new Promise<Finish>(resolve => twin.invoke({ op, args, finish: (v: Record<string, any>) => resolve({ ok: true, value: v }), fail: (code: string, message: string) => resolve({ ok: false, code, message }) }));
const rig = (...behave: string[]) => {
  const twins = createSensesTwins({ behave: new Set(behave), now: () => T0 }), seen: Array<{ id: string; args: Record<string, any> }> = [];
  const dispatch = (async (req: { id: string; args: Record<string, any> }) => { seen.push({ id: req.id, args: req.args }); const r = await twinRun(twins.media, 'play', req.args); return r.ok ? { status: 'ran', result: { value: r.value } } : { status: 'failed', reason: r.message, error: new Error(r.message) }; }) as never;
  return { twins, seen, deps: { dispatch, snapshot: (async () => ({ entries: [] })) as never, now: () => T0 } };
};
const ctx = () => { const routes: Array<Record<string, any>> = [], said: string[] = []; return { routes, said, c: { turnIndex: 1, currentTurnId: 'm-1', sessionId: 's-m', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); } } as unknown as TaiResponderContext }; };
const playRecord = (routes: Array<Record<string, any>>) => (routes.at(-1)!.macCommand.steps as Array<{ play?: Record<string, unknown> }>)[0]!.play;

/* ── M1 ── */
await provesAsync({ ...C, id: 'v6889.s6.m1.music_closed_and_slow_to_start_plays_on_the_first_ask_with_the_longer_wait_and_the_numbers_are_on_the_route', sourceRef: 'fixture-senses.mjs behave music-starts-late; mac/commands.ts step (play record), say (steps[].play)' }, async () => {
  resetMacCommandsForTests();
  const r = rig('music-starts-late'), m = ctx();
  const line = await runMacCommands([PLAY], m.c, 'conductor', r.deps);
  assert.equal(r.seen.length, 1, 'one ask'); assert.equal(r.twins.media.played.length, 1);
  assert.match(line, new RegExp(`Playing “${HIT.title}”`)); assert.equal(m.routes.at(-1)!.macCommand.outcome, 'done');
  assert.deepEqual(playRecord(m.routes), { launchedMs: 2400, found: true, played: true, state: 'playing', waitSeconds: MEDIA_PLAYING_WAIT.afterLaunchSeconds, sent: 1 });
  assert.ok(MEDIA_PLAYING_WAIT.afterLaunchSeconds >= 4 && MEDIA_PLAYING_WAIT.usualSeconds < 4, 'the late start is past the usual wait and inside the longer one');
});
await provesAsync({ ...C, id: 'v6889.s6.m1.music_already_running_waits_the_usual_time_and_its_record_says_it_started_nothing', sourceRef: 'mac/commands.ts step (play: launchedMs -1)' }, async () => {
  resetMacCommandsForTests();
  const r = rig(), m = ctx(); await runMacCommands([PLAY], m.c, 'conductor', r.deps);
  assert.deepEqual(playRecord(m.routes), { launchedMs: -1, found: true, played: true, state: 'playing', waitSeconds: MEDIA_PLAYING_WAIT.usualSeconds, sent: 1 });
});
await provesAsync({ ...C, id: 'v6889.s6.m1.a_play_that_did_not_start_is_found_and_not_played_and_says_so_with_its_numbers_and_a_non_play_has_no_play_record', sourceRef: 'mac/commands.ts step, notStarted; behave media-found-not-playing' }, async () => {
  resetMacCommandsForTests();
  const r = rig('media-found-not-playing'), m = ctx(), line = await runMacCommands([PLAY], m.c, 'conductor', r.deps);
  assert.doesNotMatch(line, /^Playing/); assert.equal(m.routes.at(-1)!.macCommand.outcome, 'not-done');
  assert.deepEqual(playRecord(m.routes), { launchedMs: -1, found: true, played: false, state: 'stopped', waitSeconds: MEDIA_PLAYING_WAIT.usualSeconds, sent: 1 });
  resetMacCommandsForTests(); const o = ctx(), open = rig();
  await runMacCommands([{ kind: 'open_app', name: 'Music' }], o.c, 'conductor', { ...open.deps, dispatch: (async () => ({ status: 'ran', result: { value: { opened: true, app: 'Music' } } })) as never });
  assert.equal('play' in (o.routes.at(-1)!.macCommand.steps[0] as object), false);
  assert.equal(o.routes.at(-1)!.macCommand.steps[0].openedApp, undefined, 'the opened app is the step\'s own business, not a record of the route');
});

/* ── M1b: closeUncertainPlay ── */
const closing = (behave: string[], opts: { play?: boolean; throws?: boolean; app?: 'music' | 'spotify' } = {}) => {
  const twins = createSensesTwins({ behave: new Set(behave), now: () => T0 }), events: Array<{ id: string; kind: string; data: Record<string, any> }> = [], calls: Array<{ module: string; op: string; args: Record<string, any>; deadlineMs?: number }> = [], waits: number[] = [];
  const deps = {
    invoke: (async (_server: string, module: string, op: string, args: Record<string, any>, o?: { deadlineMs?: number }) => { calls.push({ module, op, args, deadlineMs: o?.deadlineMs }); if (opts.throws) throw new Error('Senses did not answer'); const r = await twinRun(twins.media, op, args); if (!r.ok) throw new Error(r.message); return { result: r.value }; }) as never,
    event: (async (id: string, kind: string, data: Record<string, any>) => { events.push({ id, kind, data }); return {} as never; }) as never,
    wait: async (ms: number) => { waits.push(ms); },
  };
  return { twins, events, calls, waits, deps, run: async () => { if (opts.play !== false) await twinRun(twins.media, 'play', { app: 'music', what: HIT.title, kind: 'song' }); return closeUncertainPlay(PLAY, 'act-m-1', deps); } };
};
await provesAsync({ ...C, id: 'v6889.s6.m1b.closeUncertainPlay_writes_verified_when_the_player_plays_what_was_asked_after_a_short_wait_and_starts_nothing', sourceRef: 'mac/commands.ts closeUncertainPlay; stand-in behave music-played-after-stop, media.state' }, async () => {
  const k = closing(['music-played-after-stop', 'media-found-not-playing']);   // the play reported "stopped", and Music did start afterwards
  assert.equal(await k.run(), 'verified');
  assert.deepEqual(k.waits, [3000], 'a moment after, once'); assert.equal(k.calls.length, 1); assert.deepEqual(k.calls[0]!.args, { app: 'music' }); assert.equal(k.calls[0]!.op, 'state'); assert.equal(k.calls[0]!.module, 'media'); assert.ok((k.calls[0]!.deadlineMs ?? 0) > 0, 'with a deadline');
  assert.equal(k.events.length, 1); assert.deepEqual([k.events[0]!.id, k.events[0]!.kind], ['act-m-1', 'verification']);
  assert.equal(k.events[0]!.data.outcome, 'verified'); assert.equal(k.events[0]!.data.basis, 'deterministic'); assert.match(k.events[0]!.data.reason, /Music was playing it when LocAI read the player afterwards\./);
  assert.equal(k.twins.media.played.length, 1, 'the read started and pressed nothing: still the one play');
});
await provesAsync({ ...C, id: 'v6889.s6.m1b.closeUncertainPlay_writes_failed_with_the_players_state_when_it_did_not_start_or_is_not_running', sourceRef: 'mac/commands.ts closeUncertainPlay' }, async () => {
  const stopped = closing(['media-found-not-playing']);
  assert.equal(await stopped.run(), 'failed'); assert.match(stopped.events[0]!.data.reason, /Music was stopped when LocAI read the player afterwards: it did not start\./); assert.equal(stopped.events[0]!.data.outcome, 'failed');
  const none = closing([], { play: false });
  assert.equal(await none.run(), 'failed'); assert.match(none.events[0]!.data.reason, /Music was not running when LocAI read the player afterwards: it did not start\./);
});
await provesAsync({ ...C, id: 'v6889.s6.m1b.closeUncertainPlay_writes_nothing_and_throws_nothing_when_the_read_fails', sourceRef: 'mac/commands.ts closeUncertainPlay (never throws)' }, async () => {
  const k = closing([], { throws: true });
  assert.equal(await k.run(), null); assert.deepEqual(k.events, [], 'no event: the entry is left as it was, not guessed');
});
await provesAsync({ ...C, id: 'v6889.s6.m1b.a_plays_uncertain_status_calls_closeUncertainPlay_through_the_page_and_the_store_gets_the_outcome', sourceRef: 'mac/commands.ts step (run.status uncertain → closeUncertainPlay); activityEvent' }, async () => {
  resetMacCommandsForTests();
  const events: Array<Record<string, any>> = [], invoked: string[] = [];
  setNativeTransportForTests((async (input: string, init?: RequestInit) => {
    const b = JSON.parse(String(init?.body ?? '{}')) as { module: string; op: string; args: Record<string, any> }; invoked.push(`${b.module}.${b.op}`);
    const twins = createSensesTwins({ behave: new Set(['music-played-after-stop', 'media-found-not-playing']), now: () => T0 });
    await twinRun(twins.media, 'play', { app: 'music', what: HIT.title, kind: 'song' });
    const r = await twinRun(twins.media, b.op, b.args);
    return new Response(JSON.stringify({ t: 'result', result: r.ok ? r.value : {} }) + '\n', { status: 200 });
  }) as typeof fetch);
  setActivityTransportForTests((async (_u: string, init?: RequestInit) => { const b = JSON.parse(String(init?.body ?? '{}')); events.push(b); return new Response(JSON.stringify({ entry: { id: b.entryId } }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }) as typeof fetch);
  try {
    const m = ctx();
    const deps = { dispatch: (async () => ({ status: 'uncertain', activityId: 'act-uncertain-1', reason: 'the play was interrupted' })) as never, snapshot: (async () => ({ entries: [] })) as never, now: () => T0 };
    await runMacCommands([PLAY], m.c, 'conductor', deps);
    for (let i = 0; i < 80 && !events.length; i++) await new Promise(r => setTimeout(r, 50));   // its 3 s moment, then the read and the write
    assert.deepEqual(invoked, ['media.state'], 'only the read-only state operation was invoked');
    assert.equal(events.length, 1, 'one verification event'); assert.equal(events[0]!.entryId, 'act-uncertain-1'); assert.equal(events[0]!.kind, 'verification'); assert.equal(events[0]!.data.outcome, 'verified');
  } finally { setNativeTransportForTests(null); setActivityTransportForTests(null); }
});

/* ── the store: an uncertain entry with a verification event has that outcome ── */
{
  const dir = mkdtempSync(join(tmpdir(), 'locai-activity-m-')), store = createActivityStore({ dir, now: () => T0 });
  const entry = (id: string, status: string) => ({ id, createdAt: T0, capabilityId: 'mac.media.play', title: 'Play in Music', method: 'app', effect: 'interact', status, reason: status === 'uncertain' ? 'The turn was stopped while it ran.' : null,
    why: { turnId: 't', sessionId: 's', paraphrase: 'Play it', requestedBy: 'conductor' }, where: { app: 'senses', module: 'media' }, approval: { policy: 'free', by: 'policy', at: T0, what: 'play' },
    inputs: 'a title', verification: { spec: null, channel: null }, duplicateKey: null, undo: null, evidence: null, money: null, globalLedgerRefs: [] } as never);
  proves({ ...C, id: 'v6889.s6.m1b.an_uncertain_entry_with_a_verification_event_has_that_outcome_and_one_with_none_has_none', sourceRef: 'scripts/tai-store/activity.mjs fold' }, () => {
    const a = store.append(entry('act-m-fold-1', 'uncertain'));
    assert.equal(a.outcome, null, 'uncertain with no outcome written: none'); assert.equal(a.outcomeReason, null);
    const v = store.event('act-m-fold-1', 'verification', { outcome: 'verified', reason: 'Music was playing it when LocAI read the player afterwards.', basis: 'deterministic' });
    assert.equal(v.status, 'uncertain', 'the entry itself is not edited'); assert.equal(v.outcome, 'verified'); assert.match(String(v.outcomeReason), /playing it/);
    const f = store.append(entry('act-m-fold-2', 'uncertain')); assert.equal(f.outcome, null);
    assert.equal(store.event('act-m-fold-2', 'verification', { outcome: 'failed', reason: 'Music was stopped when LocAI read the player afterwards: it did not start.' }).outcome, 'failed');
    const ran = store.append(entry('act-m-fold-3', 'ran')); assert.equal(ran.outcome, 'checking', 'a run still starts as checking');
    const failed = store.append(entry('act-m-fold-4', 'failed')); store.event('act-m-fold-4', 'note', {}); assert.equal(store.get('act-m-fold-4').outcome, null, 'only an uncertain entry takes a later outcome');
  });
}

/* ── the one list ── */
proves({ ...C, id: 'v6889.s6.m1b.media_state_is_in_the_one_list_and_the_stand_in_lists_and_obeys_it', sourceRef: 'native-operations.mjs NATIVE_OPERATIONS.media; fixture-senses.mjs media; MediaModule.swift' }, () => {
  assert.ok(NATIVE_OPERATIONS.media.includes('state'));
  const twins = createSensesTwins({ behave: new Set(), now: () => T0 });
  assert.deepEqual(twins.media.manifest().operations, [...NATIVE_OPERATIONS.media], 'the stand-in lists the list, not its own');
});
provesStatic({ ...C, id: 'v6889.s6.m1b.source.MediaModule_swift_holds_the_state_operation_read_only_and_the_play_waits_longer_after_its_own_launch', sourceRef: 'SOURCE ONLY, not a run: MediaModule.swift' }, () => {
  const src = readFileSync('scripts/tai-native/Senses/MediaModule.swift', 'utf8');
  assert.match(src, /"state"/, 'SOURCE ONLY: the manifest lists state'); assert.match(src, /call\.op == "state"/, 'SOURCE ONLY: the operation is handled');
  const state = src.slice(src.indexOf('private func state(_ call: BrokerCall)'), src.indexOf('private func library('));
  assert.ok(state.length > 200, 'SOURCE ONLY: the state function is found'); assert.match(state, /is running then/, 'SOURCE ONLY: an app not running answers running false and is never started');
  assert.doesNotMatch(state, /\blaunch\b|\bactivate\b|\bplay\b|\bpause\b|next track|previous track|set player|playpause/i, 'SOURCE ONLY: reading the player starts and presses nothing')
  assert.match(src, /launchedMs >= 0 \? MEDIA_PLAYING_WAIT_AFTER_LAUNCH_SECONDS : MEDIA_PLAYING_WAIT_USUAL_SECONDS/, 'SOURCE ONLY: the longer wait only when this play started the app');
});

finishEvidenceSuite('v6889-s6-gate-m');
