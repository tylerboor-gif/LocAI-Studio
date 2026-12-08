// v6.8.7.3 D4 — a "Say" automation: TAI speaks the owner's own words aloud at the set time, with or without a
// conversation open, as long as LocAI is running. Production code: the launcher's trigger store and scheduler
// (scripts/tai-store/triggers.mjs, its routes driven in-process through the browser client), the runner
// (triggers/runner.ts), sayAloud.ts against a LocAI Voice stand-in (the launcher's /tai/speech/* shape: launch, status,
// command, the one-listener event stream), the speech tap a conversation feeds, and the next-conversation notice
// (triggers/nextConversation.ts). A fake clock drives the schedule. Nothing here is evidence about sound on the Mac.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTriggers, validateTrigger } from '../../scripts/tai-store/triggers.mjs';
import { setTriggersTransportForTests, triggersView, saveTrigger, enableTrigger, nextTriggerRun as nextTriggerRunAPI, postTriggerOutcome, runTriggerNow, triggerNotices, type TaiTrigger } from '../../src/utils/tai/triggers/client';
import { executeTriggerRun } from '../../src/utils/tai/triggers/runner';
import { sayAloud, stopSaying, sayingNow, resetSayForTests } from '../../src/utils/tai/triggers/sayAloud';
import { tapSpeechEvent, releaseSpeechStreamHold } from '../../src/utils/tai/speechTap';
import { withTriggerNotices } from '../../src/utils/tai/triggers/nextConversation';
import type { SpeechBridge, HelperEvent } from '../../src/utils/tai/appleSpeechAdapter';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
const MON = new Date(2026, 10, 2, 14, 0).getTime();   // Monday, Nov 2 2026, 14:00 local
let clock = MON;
const dir = mkdtempSync(join(tmpdir(), 'locai-say-test-'));
const store = createTriggers({ dir, now: () => clock, autoTick: false });
setTriggersTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(String(input).replace('/launcher', 'http://launcher.invalid'));
  let code = 0, body: unknown = null;
  await store.handleLocal(u, { method: init?.method ?? 'GET' } as never, (c: number, b: unknown) => { code = c; body = b; }, async () => ({ body: init?.body ? JSON.parse(String(init.body)) : {} }));
  return new Response(JSON.stringify(body), { status: code || 404 });
}) as typeof fetch);
const RUNNER = 'say-runner';
function advanceClock(target: number, live = true) { if (live) store.runnerHeartbeat(RUNNER); while (clock < target) { clock = Math.min(target, clock + 30000); if (live) store.runnerHeartbeat(RUNNER); } }

/** LocAI Voice as the launcher serves it: one event stream, `subscribed` when a conversation holds it. */
function voice(o: { subscribed?: boolean; ends?: 'complete' | 'never' | 'held'; state?: string } = {}) {
  const commands: Array<Record<string, any>> = [];
  let listener: ((e: HelperEvent) => void) | null = null, eventsOpened = 0, streamSignal: AbortSignal | null = null;
  const emit = (e: HelperEvent) => { if (o.subscribed) tapSpeechEvent(e); else listener?.(e); };
  const bridge: SpeechBridge = {
    async get(path) { return { ok: true, status: 200, body: path === '/tai/speech/status' ? { state: o.state ?? 'running', subscribed: o.subscribed === true } : {} }; },
    async events(cb, signal) { eventsOpened++; streamSignal = signal; listener = e => { if (!signal.aborted) cb(e); }; },
    async post(path, body: any) {
      commands.push({ path, ...(body ?? {}) });
      if (body?.cmd === 'speak' || body?.cmd === 'speakGenerated') {
        emit({ type: 'ttsStarted', utteranceId: body.utteranceId, voiceId: body.voiceId ?? 'com.apple.voice' });
        if (o.ends === 'held') emit({ type: 'ttsEnded', utteranceId: body.utteranceId, completed: true, heardText: '', heardMs: 0, held: true });
        else if (o.ends !== 'never') emit({ type: 'ttsEnded', utteranceId: body.utteranceId, completed: true, heardText: body.text, heardMs: 900 });
      }
      if (body?.cmd === 'interrupt') { const speak = commands.find(c => c.cmd === 'speak' || c.cmd === 'speakGenerated'); if (speak) emit({ type: 'ttsEnded', utteranceId: speak.utteranceId, completed: false, heardText: speak.text.slice(0, 5), heardMs: 300 }); }
      return { ok: true, status: 202, body: { ok: true } };
    },
  };
  return { bridge, commands, opened: () => eventsOpened, streamSignal: () => streamSignal, spoken: () => commands.filter(c => c.cmd === 'speak' || c.cmd === 'speakGenerated').map(c => c.text as string) };
}
const say = (v: ReturnType<typeof voice>) => (text: string, o: { id: string; name: string }) => sayAloud(text, o, { bridge: v.bridge, voiceId: () => null, pollMs: 1, speakTimeoutMs: 2000 });
async function claimAndRun(deps: Parameters<typeof executeTriggerRun>[2]) {
  const { run, trigger } = await nextTriggerRunAPI(0, RUNNER);
  if (!run || !trigger) return null;
  const out = await executeTriggerRun(run, trigger, { now: () => clock, notify: () => 'requested', lastStopAt: () => 0, ...deps });
  await postTriggerOutcome(out);
  return out;
}
async function sayTrigger(name: string, extra: Partial<TaiTrigger> = {}) {
  const v = await saveTrigger({ name, kind: 'schedule', schedule: { time: '15:00', days: [0, 1, 2, 3, 4, 5, 6] }, action: { kind: 'say', text: 'Stand up and stretch.' }, delivery: { mac: false, remote: false, nextConversation: true }, ...extra } as never);
  const t = v.triggers.find(x => x.name === name)!; await enableTrigger(t.id, true); return t;
}
const runsOf = async (id: string) => (await triggersView()).runs.filter(r => r.triggerId === id);
const notices = async (id: string) => (await triggerNotices('next')).filter(n => n.triggerId === id);

await provesAsync({ ...C, id: 'v6873.d4.say_validated_through_the_same_store', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'triggers.mjs validateTrigger (say) → POST /tai/triggers/save; new automations start paused' }, async () => {
  // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
  assert.equal(validateTrigger({ name: 'x', kind: 'schedule', schedule: { time: '15:00', days: [1] }, action: { kind: 'say', text: '   ' } }).error, 'Write what TIA should say.');
  const ok = validateTrigger({ name: 'x', kind: 'schedule', schedule: { time: '15:00', days: [1] }, action: { kind: 'say', text: `Stand\u0007 up ${'a'.repeat(500)}` } }).trigger!;
  assert.equal(ok.action.kind, 'say'); assert.equal(ok.action.text.length, 400, 'at most 400 characters'); assert.doesNotMatch(ok.action.text, /\u0007/, 'control characters removed');
  await assert.rejects(saveTrigger({ name: 'Empty', kind: 'schedule', schedule: { time: '15:00', days: [1] }, action: { kind: 'say', text: '' } } as never), /Write what TIA should say/);
  const v = await saveTrigger({ name: 'Stand up', kind: 'schedule', schedule: { time: '15:00', days: [1] }, action: { kind: 'say', text: 'Stand up.' } } as never);
  const t = v.triggers.find(x => x.name === 'Stand up')!;
  assert.deepEqual(t.action, { kind: 'say', text: 'Stand up.' }); assert.equal(t.enabled, false, 'a new automation starts paused, like every other');
  assert.deepEqual(t.standing, [], 'a Say carries no standing approval');
});

await provesAsync({ ...C, id: 'v6873.d4.fires_with_no_session_open', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'triggers.mjs tick → GET /next → runner.executeTriggerRun (say) → sayAloud: /tai/speech/launch, status, own event stream, speak → ttsEnded → outcome' }, async () => {
  const t = await sayTrigger('Stretch', { action: { kind: 'say', text: 'Stand up and stretch, see example.com.' } } as never);
  advanceClock(new Date(2026, 10, 2, 15, 0, 20).getTime()); await triggersView();
  assert.deepEqual((await runsOf(t.id)).map(r => r.status), ['queued']);
  const v = voice();
  let sawSaying: string | null = null;
  const out = (await claimAndRun({ say: (text, o) => { const p = say(v)(text, o); sawSaying = sayingNow()?.text ?? null; return p; } }))!;
  assert.equal(out.status, 'done'); assert.match(out.summary, /^Said aloud: “Stand up and stretch, see example\.com\.”/);
  assert.equal(out.text, null, 'heard: nothing is repeated later');
  assert.ok(v.commands.some(c => c.path === '/tai/speech/launch'), 'LocAI Voice is started if needed (it never opens the microphone)');
  assert.equal(v.commands.some(c => c.cmd === 'start'), false, 'no capture started');
  assert.equal(v.opened(), 1, 'no conversation listening: the Say follows its sentence on its own short hold');
  assert.deepEqual(v.spoken(), ['Stand up and stretch.'], 'the owner’s words, never a web address');
  assert.equal(sawSaying, 'Stand up and stretch, see example.com.', 'the app shows what TAI is saying while he says it');
  assert.equal(sayingNow(), null, 'and nothing once he has finished');
  assert.ok(v.streamSignal()?.aborted, 'the borrowed stream is given back');
  const r = (await runsOf(t.id))[0];
  assert.equal(r.status, 'done'); assert.match(r.summary ?? '', /Said aloud/);
  assert.deepEqual(await notices(t.id), [], 'not repeated at the next conversation');
  await enableTrigger(t.id, false);
});

await provesAsync({ ...C, id: 'v6873.d4.conversation_open_keeps_its_stream', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'sayAloud (status.subscribed) → speechTap.onSpeechEvent fed by appleSpeechAdapter.onHelper; releaseSpeechStreamHold for a starting conversation' }, async () => {
  const v = voice({ subscribed: true });
  const r = await say(v)('Time to stand up.', { id: 'run-open', name: 'Stretch' });
  assert.equal(r.outcome, 'spoken'); assert.equal(r.heard, 'Time to stand up.');
  assert.equal(v.opened(), 0, 'a conversation holds LocAI Voice’s stream: the Say never takes it');
  // no conversation, then one starts mid-sentence: the Say gives the stream up at once and still hears its end via the tap
  const w = voice({ ends: 'never' });
  const p = say(w)('Drink some water.', { id: 'run-handover', name: 'Water' });
  for (let i = 0; i < 50 && !w.spoken().length; i++) await new Promise(r => setTimeout(r, 1));
  assert.equal(releaseSpeechStreamHold(), true, 'a starting conversation releases the Say’s hold');
  assert.ok(w.streamSignal()?.aborted);
  const speak = w.commands.find(c => c.cmd === 'speak')!;
  tapSpeechEvent({ type: 'ttsEnded', utteranceId: speak.utteranceId, completed: true, heardText: speak.text, heardMs: 700 });
  assert.equal((await p).outcome, 'spoken');
  assert.equal(releaseSpeechStreamHold(), false, 'nothing left to release');
});

await provesAsync({ ...C, id: 'v6873.d4.quiet_hours_not_spoken_kept_for_next_conversation', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'triggers.mjs tick inQuietHours → held-quiet + keepSayForNext → GET /notices?channel=next → withTriggerNotices' }, async () => {
  const t = await sayTrigger('Quiet stretch', { schedule: { time: '23:00', days: [0, 1, 2, 3, 4, 5, 6] }, quietHours: { start: '22:00', end: '07:00' } } as never);
  advanceClock(new Date(2026, 10, 2, 23, 0, 30).getTime()); await triggersView();
  const r = (await runsOf(t.id))[0];
  assert.equal(r.status, 'held-quiet'); assert.match(r.summary ?? '', /next conversation/);
  assert.equal((await nextTriggerRunAPI(0, RUNNER)).run, null, 'held: nothing is handed to the window, so nothing is spoken');
  const n = await notices(t.id);
  assert.equal(n.length, 1); assert.equal(n[0].kind, 'reminder'); assert.match(n[0].text, /quiet time at 11:00\s?PM.*didn’t say this aloud.*“Stand up and stretch\.”/);
  const brain = { source: 'qwen-local', label: 'q', respond: async () => 'It is sunny.' } as unknown as TaiResponder;
  const shown: string[] = [];
  const consumed: string[] = [];
  const out = await withTriggerNotices(brain, { consume: async (id: string) => { consumed.push(id); }, now: () => clock }).respond('What is the weather?', { turnIndex: 1, onText: (x: string) => shown.push(x) } as TaiResponderContext);
  assert.match(out, /^Reminder: It was your quiet time .*“Stand up and stretch\.”\n\nIt is sunny\.$/, 'it leads the next conversation (v6.8.8.6 B5: as LocAI\'s exact "Reminder: …" block when her brain writes no bridge)');
  assert.deepEqual(consumed, [n[0].id]);
  await enableTrigger(t.id, false);
});

await provesAsync({ ...C, id: 'v6873.d4.missed_while_closed_told_next_conversation', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'triggers.mjs tick !runnerWasPresent → missed + keepSayForNext (Say and Remind me)' }, async () => {
  const t = await sayTrigger('Closed stretch', { schedule: { time: '09:00', days: [0, 1, 2, 3, 4, 5, 6] } } as never);
  const old = (await saveTrigger({ name: 'Closed reminder', kind: 'schedule', schedule: { time: '09:00', days: [0, 1, 2, 3, 4, 5, 6] }, action: { kind: 'instruction', text: 'Water the plants.' } } as never)).triggers.find(x => x.name === 'Closed reminder')!;
  await enableTrigger(old.id, true);
  clock = new Date(2026, 10, 3, 9, 30).getTime();   // Tuesday: LocAI (and its window) were closed at 09:00
  await triggersView();
  const r = (await runsOf(t.id))[0];
  assert.equal(r.status, 'missed'); assert.match(r.summary ?? '', /not run late.*next conversation/);
  assert.equal((await nextTriggerRunAPI(0, RUNNER)).run, null, 'never spoken late');
  const n = await notices(t.id);
  assert.equal(n.length, 1); assert.match(n[0].text, /At 9:00\s?AM I was due to say this aloud, but LocAI wasn’t running then\. You asked me to say: “Stand up and stretch\.”/);
  assert.equal((await runsOf(old.id))[0].status, 'missed'); const late = await notices(old.id);
  // Checkpoint A (owner, question 8): "Remind me" gets the same late delivery as Say, when next-conversation delivery is on.
  if (old.delivery?.nextConversation) { assert.equal(late.length, 1); assert.match(late[0].text, /At 9:00\s?AM I was due to remind you, but LocAI wasn’t running then: “Water the plants\.”/); }
  else assert.deepEqual(late, []);
  // with next-conversation delivery off, nothing is kept
  const quietOff = await sayTrigger('No next', { schedule: { time: '10:00', days: [0, 1, 2, 3, 4, 5, 6] }, delivery: { mac: false, remote: false, nextConversation: false } } as never);
  clock = new Date(2026, 10, 4, 10, 30).getTime(); await triggersView();
  assert.equal((await runsOf(quietOff.id))[0].status, 'missed'); assert.deepEqual(await notices(quietOff.id), []);
  for (const x of [t, old, quietOff]) await enableTrigger(x.id, false);
});

await provesAsync({ ...C, id: 'v6873.d4.stop_silences_and_nothing_queued_resumes', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'sayAloud stopSaying → /tai/speech/command interrupt (stop-control) → outcome stopped; runner skips a Say queued before Stop' }, async () => {
  resetSayForTests();
  const t = await sayTrigger('Stoppable', { schedule: { time: '15:00', days: [0, 1, 2, 3, 4, 5, 6] } } as never);
  advanceClock(new Date(2026, 10, 4, 15, 0, 20).getTime()); await triggersView();
  const v = voice({ ends: 'never' });
  const running = claimAndRun({ say: say(v) });
  for (let i = 0; i < 100 && !v.spoken().length; i++) await new Promise(r => setTimeout(r, 1));
  assert.equal(sayingNow()?.name, 'Stoppable');
  assert.equal(stopSaying(), true, 'Stop cut a Say being spoken');
  const out = (await running)!;
  assert.ok(v.commands.some(c => c.cmd === 'interrupt' && c.cause === 'stop-control'), 'LocAI Voice was interrupted: the launcher remembers the sentence as stopped');
  assert.equal(out.status, 'stopped'); assert.match(out.summary, /Stopped by you after “Stand”/); assert.equal(out.text, null);
  assert.equal(sayingNow(), null);
  const r = (await runsOf(t.id))[0]; assert.equal(r.status, 'stopped');
  assert.deepEqual(await notices(t.id), [], 'a stopped Say is never delivered later');
  // a Say already queued when Stop was pressed never starts afterwards
  await runTriggerNow(t.id);
  const { run, trigger } = await nextTriggerRunAPI(0, RUNNER);
  const w = voice();
  const skipped = await executeTriggerRun(run!, trigger!, { say: say(w), lastStopAt: () => run!.at + 1 });
  await postTriggerOutcome(skipped);
  assert.equal(skipped.status, 'stopped'); assert.match(skipped.summary, /pressed Stop before it started/);
  assert.deepEqual(w.commands, [], 'nothing was sent to LocAI Voice');
  await enableTrigger(t.id, false); resetSayForTests();
});

await provesAsync({ ...C, id: 'v6873.d4.not_said_is_kept_for_next_conversation', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'sayAloud held / unavailable → runner failed + text → triggers.mjs outcome → next notice (kind reminder)' }, async () => {
  const t = await sayTrigger('Voice not ready', { schedule: { time: '16:00', days: [0, 1, 2, 3, 4, 5, 6] } } as never);
  advanceClock(new Date(2026, 10, 5, 16, 0, 20).getTime()); await triggersView();
  const out = (await claimAndRun({ say: say(voice({ ends: 'held' })) }))!;
  assert.equal(out.status, 'failed'); assert.match(out.summary, /Not said aloud: TIA’s voice wasn’t ready in time\. You’ll hear it at the start of your next conversation\./);
  const n = await notices(t.id); assert.equal(n.length, 1); assert.equal(n[0].kind, 'reminder'); assert.match(n[0].text, /You asked me to say: “Stand up and stretch\.”/);
  // LocAI Voice could not start: not said, and the reason is kept (never a claim that it was said)
  const down = await sayAloud('Hello', { id: 'y', name: 'y' }, { bridge: voice({ state: 'failed' }).bridge, pollMs: 1, readyTimeoutMs: 5 });
  assert.equal(down.outcome, 'unavailable'); assert.match(down.detail ?? '', /did not start/);
  await enableTrigger(t.id, false);
});

setTriggersTransportForTests(null);
finishEvidenceSuite('v6.8.7.3 D4 — Say automations (launcher store + runner + LocAI Voice stand-in on Linux, fake clock; sound on the Mac not claimed)');
