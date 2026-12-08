// v6.8.7.4 Gate 6 (D6) — the standing layer: the heartbeat with a fake clock (start-up, the timer, a sleep, a restart),
// one beat's reads (Mail since the last beat, counts only; nothing woken), open loops, suggestions, and when TAI speaks up.
// Real modules with scripted reads. $0, no Mac, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHeartbeat, BEAT_EVERY_MS, TICK_MS, type HeartbeatClock, type HeartbeatState, type BeatReason } from '../../src/utils/tai/standing/heartbeat';
import { decideSpeakUp, notificationText, inQuiet, type SpeakUpFacts } from '../../src/utils/tai/standing/speakUp';
import { updateLoops, closeLoop, suggest, dismissSuggestion, sinceLastTime, MAX_SUGGESTIONS } from '../../src/utils/tai/standing/board';
import { runBeat, type BeatReads } from '../../src/utils/tai/standing/beat';
import { sayWhenQuiet } from '../../src/utils/tai/standing/live';
import type { Job } from '../../src/utils/tai/jobs/queue';
import type { MacReading, StandingState } from '../../src/utils/tai/standing/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
function fakeClock(start = 1_000_000_000_000) {
  let t = start, seq = 0; const timers = new Map<number, { at: number; fn: () => void }>();
  const clock: HeartbeatClock = { now: () => t, set: (fn, ms) => { const id = ++seq; timers.set(id, { at: t + ms, fn }); return id; }, clear: id => { timers.delete(id as number); } };
  const advance = async (ms: number) => { const end = t + ms; for (;;) { const next = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; t = Math.max(t, next[1].at); /* a late timer fires now, never in the past */ timers.delete(next[0]); next[1].fn(); await new Promise(r => setImmediate(r)); } t = end; };
  /** the Mac sleeps: no timer fires, the clock jumps */
  const sleep = (ms: number) => { t += ms; };
  return { clock, advance, sleep, now: () => t };
}

await provesAsync({ ...C, id: 'v6874.g6.heartbeat_start_timer_sleep_restart', sourceRef: 'standing/heartbeat.createHeartbeat (fake clock)' }, async () => {
  const f = fakeClock(); let saved: HeartbeatState | null = null; const beats: Array<{ reason: BeatReason; since: number | null; at: number }> = [];
  const make = () => createHeartbeat({ clock: f.clock, load: async () => saved, save: s => { saved = s; }, beat: (reason, since) => { beats.push({ reason, since, at: f.now() }); } });
  let hb = make();
  await hb.start();
  assert.deepEqual(beats.map(b => b.reason), ['start-up'], 'a beat at start-up'); assert.equal(beats[0]!.since, null, 'the very first beat has no previous one');
  await f.advance(BEAT_EVERY_MS - TICK_MS); assert.equal(beats.length, 1, 'not before 15 minutes');
  await f.advance(TICK_MS); assert.deepEqual(beats.map(b => b.reason), ['start-up', 'timer'], 'every 15 minutes');
  await f.advance(BEAT_EVERY_MS); assert.equal(beats.length, 3);
  // The Mac sleeps for an hour: the next tick comes an hour late and the beat catches up from the last one.
  const before = beats.at(-1)!.at;
  f.sleep(60 * 60_000); await f.advance(TICK_MS);
  assert.equal(beats.at(-1)!.reason, 'wake', 'waking is seen as a jump in the clock'); assert.equal(beats.at(-1)!.since, before, 'it catches up from the last beat');
  assert.equal(saved!.beats, 4); assert.equal(saved!.lastReason, 'wake');
  // LocAI quits and starts again later: the state was on disk, so the start-up beat catches up from the last one.
  hb.stop(); const last = saved!.lastBeatAt;
  f.sleep(3 * 60 * 60_000);
  hb = make(); await hb.start();
  assert.equal(beats.at(-1)!.reason, 'start-up'); assert.equal(beats.at(-1)!.since, last); assert.equal(saved!.beats, 5);
  hb.stop(); await f.advance(BEAT_EVERY_MS * 3); assert.equal(beats.length, 5, 'stopped: nothing runs while LocAI is closed');
});

proves({ ...C, id: 'v6874.g6.speaking_up_important_only_chatty_off_quiet_minutes', sourceRef: 'standing/speakUp.decideSpeakUp / notificationText' }, () => {
  const at = new Date(2026, 10, 17, 15, 0);
  const f = (p: Partial<SpeakUpFacts>): SpeakUpFacts => ({ setting: 'important', kind: 'other', at, scribing: false, replyActive: false, ownerSpeaking: false, atMac: true, ...p });
  // Important is exactly three cases.
  assert.equal(decideSpeakUp(f({ kind: 'set-by-ty' })).act, 'speak');
  assert.equal(decideSpeakUp(f({ kind: 'job-finished', atMac: true })).act, 'speak');
  assert.equal(decideSpeakUp(f({ kind: 'job-finished', atMac: false })).act, 'board', 'not at the Mac: the board');
  const due = decideSpeakUp(f({ kind: 'due-soon', dueInMin: 8 })); assert.deepEqual(due, { act: 'speak', why: 'due in 8 minutes' }, 'the board notes why');
  assert.equal(decideSpeakUp(f({ kind: 'due-soon', dueInMin: 25 })).act, 'board');
  for (const kind of ['suggestion', 'since-last-time', 'mail', 'other'] as const) assert.equal(decideSpeakUp(f({ kind })).act, 'board', kind);
  // Chatty adds suggestions and "since last time"; Off speaks for nothing.
  assert.equal(decideSpeakUp(f({ setting: 'chatty', kind: 'suggestion' })).act, 'speak');
  assert.equal(decideSpeakUp(f({ setting: 'chatty', kind: 'since-last-time' })).act, 'speak');
  assert.equal(decideSpeakUp(f({ setting: 'off', kind: 'due-soon', dueInMin: 5 })).act, 'board');
  // Never while taking minutes, never in quiet hours, never over Ty or TAI's reply (it waits), never Mail.
  assert.equal(decideSpeakUp(f({ kind: 'due-soon', dueInMin: 5, scribing: true })).act, 'board');
  assert.equal(decideSpeakUp(f({ kind: 'due-soon', dueInMin: 5, quiet: { start: '14:00', end: '16:00' } })).act, 'board');
  assert.equal(decideSpeakUp(f({ kind: 'due-soon', dueInMin: 5, ownerSpeaking: true })).act, 'wait');
  assert.equal(decideSpeakUp(f({ kind: 'due-soon', dueInMin: 5, replyActive: true })).act, 'wait');
  assert.equal(decideSpeakUp(f({ setting: 'chatty', kind: 'since-last-time', fromMail: true })).act, 'board');
  assert.ok(inQuiet({ start: '22:00', end: '07:00' }, new Date(2026, 10, 17, 23, 30)), 'quiet hours may wrap past midnight');
  assert.ok(!inQuiet({ start: '22:00', end: '07:00' }, new Date(2026, 10, 17, 12, 0)));
  // A notification never carries Mail text.
  assert.equal(notificationText('Lunch with Sam moved to Friday', true, 2), '2 new emails. Open Today in LocAI to see more.');
  assert.equal(notificationText('Standup starts in 8 minutes.', false), 'Standup starts in 8 minutes.');
});

await provesAsync({ ...C, id: 'v6874.g6.a_say_waits_for_ty_and_tai_and_stop_drops_it', sourceRef: 'standing/live.sayWhenQuiet (the turn rules for a Say)' }, async () => {
  let busy = 3, stopAt: number | null = null, said = 0;
  const host = { conversation: () => ({ live: true, replyActive: busy > 0, ownerSpeaking: false }), lastStopAt: () => stopAt };
  const r = await sayWhenQuiet(host, async () => { said++; return 'spoken'; }, () => 'stopped', () => 'held', async () => { busy--; });
  assert.equal(r, 'spoken'); assert.equal(said, 1); assert.equal(busy, 0, 'it waited until TAI had finished');
  busy = 2;
  const s = await sayWhenQuiet(host, async () => { said++; return 'spoken'; }, () => 'stopped', () => 'held', async () => { busy--; stopAt = Date.now() + 1; });
  assert.equal(s, 'stopped', 'a Stop while it waited: never spoken'); assert.equal(said, 1);
});

const job = (p: Partial<Job>): Job => ({ id: 'j', kind: 'web-lookup', title: 'Look up train times', state: 'running', progress: '', result: null, origin: 'conversation', heavy: true, createdAt: 1000, startedAt: 1000, endedAt: null, sessionId: 's', turnId: 't', activityIds: [], ...p } as unknown as Job);

proves({ ...C, id: 'v6874.g6.open_loops_and_suggestions', sourceRef: 'standing/board.updateLoops / closeLoop / suggest / dismissSuggestion / sinceLastTime' }, () => {
  const now = 10 * 86_400_000;
  let loops = updateLoops([], now, { jobs: [job({ id: 'j1' })], noticed: [{ id: 'm1', text: 'Send Sam the invoice', createdAt: now - 4 * 86_400_000, owed: true }] });   // v6.8.8.6 2B (A2 item 5): was no `owed`; only an owed commitment is a loop now
  assert.deepEqual(loops.map(l => [l.id, l.owner, l.from, l.state]), [['job:j1', 'tai', 'job', 'open'], ['noticed:m1', 'ty', 'noticed', 'open']], 'TAI\'s promise (a job) and a commitment noticed in Ty\'s words');
  loops = updateLoops(loops, now + 1, { jobs: [job({ id: 'j1', state: 'done' })], noticed: [] });
  assert.deepEqual([loops.find(l => l.id === 'job:j1')!.state, loops.find(l => l.id === 'job:j1')!.outcome], ['closed', 'done'], 'it closes (outcome done) when the job finishes');   // v6.8.8.6 s2 A1: closed + outcome, was state "done"
  loops = closeLoop(loops, 'noticed:m1', now + 2); assert.deepEqual([loops.find(l => l.id === 'noticed:m1')!.state, loops.find(l => l.id === 'noticed:m1')!.closedBy], ['closed', 'ty'], 'or when Ty says so');
  // Suggestions: at most three, only existing capabilities, a kind dismissed twice is not offered for a week.
  const mac = { seeApps: true, memoryPressure: 'warning', topByMemory: [{ name: 'LocAI', bytes: 4e9, ours: true, protected: true, processes: 2 }, { name: 'Google Chrome', bytes: 3e9, ours: false, protected: false, processes: 9 }] } as unknown as MacReading;
  const openOld = updateLoops([], now, { jobs: [], noticed: [{ id: 'm2', text: 'Call the bank', createdAt: now - 5 * 86_400_000, owed: true }] });
  let s = suggest({ now, mac, jobs: [job({ id: 'j2', state: 'waiting-on-you' })], loops: openOld, dismissals: {} });
  assert.deepEqual(s.map(x => x.kind), ['quit-app', 'rerun-job']);   // v6.8.8.6 2B (A2 item 7): was [..., 'loop-done']; the old-loop offer rides on the loop's own row now assert.ok(s.length <= MAX_SUGGESTIONS);
  assert.deepEqual(s[0]!.action, { kind: 'quit-app', app: 'Google Chrome' }, 'never LocAI\'s own parts');
  let d = dismissSuggestion({}, 'quit-app', now); s = suggest({ now, mac, jobs: [], loops: [], dismissals: d }); assert.equal(s[0]?.kind, 'quit-app', 'dismissed once: still offered');
  d = dismissSuggestion(d, 'quit-app', now + 1); assert.equal(suggest({ now: now + 2, mac, jobs: [], loops: [], dismissals: d }).length, 0, 'twice: not for a week');
  assert.equal(suggest({ now: now + 8 * 86_400_000, mac, jobs: [], loops: [], dismissals: d }).length, 1, 'a week later: offered again');
  assert.equal(suggest({ now, mac: { ...mac, seeApps: false } as MacReading, jobs: [], loops: [], dismissals: {} }).length, 0, 'apps hidden: no app suggestion');
  assert.deepEqual(sinceLastTime({ since: null, mailCount: 3, jobsFinished: 1, nextEvent: null, remindersDue: 2 }).slice(0, 3), ['3 new emails since this morning.', '1 job finished.', '2 reminders due today.']);
});

await provesAsync({ ...C, id: 'v6874.g6.one_beat_mail_counts_only_since_the_marker_and_no_model', sourceRef: 'standing/beat.runBeat' }, async () => {
  const now = new Date(2026, 10, 17, 14, 52).getTime();
  const state: StandingState = { heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, loops: [], dismissals: {}, board: [] };
  const asked: string[] = [], patches: unknown[] = [], notes: Array<{ kind: string; text: string }> = [], spoken: Array<{ text: string; kind: string }> = [];
  const reads = (mail: { count: number; newest: string | null } | null): BeatReads => ({
    state: async () => state, mac: async () => null, noticed: async () => [], jobs: () => [],
    calendar: async () => [{ title: 'Standup', start: new Date(now + 8 * 60_000).toISOString(), end: new Date(now + 23 * 60_000).toISOString(), allDay: false, calendar: 'Work', location: '' }],
    remindersDueToday: async () => 1,
    mailSince: async (since) => { asked.push(since); return mail; },
  });
  const acts = { patch: async (p: unknown) => { patches.push(p); const q = p as Partial<StandingState>; if (q.mailMarker) state.mailMarker = q.mailMarker; }, note: async (n: { kind: string; text: string }) => { notes.push(n); }, speakUp: async (text: string, kind: string) => { spoken.push({ text, kind }); } };
  const announced = new Set<string>();
  const s1 = await runBeat('start-up', null, now, reads({ count: 2, newest: new Date(now - 60_000).toISOString() }), acts, { announced });
  assert.equal(new Date(asked[0]!).getHours(), 0, 'the first read ever counts only today\'s mail');
  assert.equal(state.mailMarker, new Date(now - 60_000).toISOString(), 'the marker is a date, never content');
  assert.deepEqual(notes.filter(n => n.kind === 'mail').map(n => n.text), ['2 new emails since 12:00 AM.'].map(t => t.replace('12:00 AM', new Date(new Date(now).setHours(0, 0, 0, 0)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))));
  assert.deepEqual(spoken, [{ text: 'Standup starts in 8 minutes.', kind: 'due-soon' }], 'something due within ten minutes is offered to speak up');
  assert.equal(s1.modelWoken, false, 'no model is woken');
  await runBeat('timer', now, now + 60_000, reads({ count: 0, newest: null }), acts, { announced });
  assert.equal(asked[1], state.mailMarker, 'the next beat reads only since the marker');
  assert.equal(spoken.length, 1, 'the same event is offered once');
  // Mail reading off: skipped, and the marker is left as it was.
  const before = state.mailMarker;
  const s3 = await runBeat('timer', now, now + 120_000, reads(null), acts, { announced });
  assert.equal(s3.mailCount, null); assert.equal(state.mailMarker, before);
});

finishEvidenceSuite('v6.8.7.4 Gate 6 — the standing layer: heartbeat, beat, open loops, suggestions, speaking up');
