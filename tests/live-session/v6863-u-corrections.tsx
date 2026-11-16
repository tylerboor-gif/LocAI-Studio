// v6.8.6.3 Stage 3 checkpoint U — voice binding and truthful voice receipts (U.1), Stop reply vs End session and the
// microphone label (U.3), the remote-origin presence that drives the ring glyph (U.4), transcript provenance and the
// TAI Activity record (U.5). Production code: the real speech adapter over a scripted LocAI Voice bridge, the session
// reducer and presentation, the remote relay over an in-process launcher stand-in, the governed dispatcher, the
// launcher's activity store. Nothing here is evidence about the owner's Mac audio, TAI1 or what was heard.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAppleSpeechAdapter, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { resetTtsPrefsForTests, saveTtsPrefs } from '../../src/utils/tai/ttsPrefs';
import { reduceTaiSession, newTaiSession, transcriptLines, type TaiSessionV1, type TaiSpeechPlayback } from '../../src/utils/tai/sessionProtocol';
import { taiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import { taiSessionPresentation, replyInProgress } from '../../src/components/tai/sessionPresentation';
import { spokenWords } from '../../src/components/TaiReliabilityCard';
import { startRemoteRelay } from '../../src/utils/tai/remote/remoteRelay';
import { remotePresence, subscribeRemotePresence, type RemotePhase } from '../../src/utils/tai/remote/remotePresence';
import { taiTranscriptMarkdown } from '../../src/utils/tai/transcriptExport';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { requestToolApproval } from '../../src/utils/toolApproval';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { loadCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { createActivityStore } from '../../scripts/tai-store/activity.mjs';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { readFileSync } from 'node:fs';

const C = { claim: 'v6863.u_corrections' } as const;
const until = async (f: () => boolean, what: string, ms = 5000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`timed out: ${what}`); await new Promise(r => setTimeout(r, 10)); } };

/** A scripted LocAI Voice: `voice(k)` says what reports each sentence's start. */
function voiceBridge(started: (id: string, k: number) => Record<string, unknown>) {
  let on: (e: HelperEvent) => void = () => {}, n = 0;
  const commands: Record<string, unknown>[] = [];
  const bridge = {
    async get() { return { ok: true, status: 200, body: { state: 'running', built: true, saved: [], presets: [] } }; },
    async post(_p: string, raw?: Record<string, unknown>) {
      const body = raw ?? {}; commands.push(body);
      if (body.cmd === 'hello') on({ type: 'ready', transcriberAvailable: true });
      if (body.cmd === 'speakGenerated' || body.cmd === 'speak') { const id = String(body.utteranceId), k = ++n;
        setTimeout(() => { on({ type: 'ttsStarted', utteranceId: id, ...started(id, k) }); setTimeout(() => on({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: String(body.text), heardMs: 10 }), 10); }, 5); }
      return { ok: true, status: 202, body: {} };
    },
    async events(cb: (e: HelperEvent) => void) { on = cb; await new Promise(() => {}); },
  } as unknown as SpeechBridge;
  return { bridge, commands };
}
async function oneReply(started: (id: string, k: number) => Record<string, unknown>) {
  const { bridge, commands } = voiceBridge(started), facts: Array<Record<string, unknown>> = [];
  const adapter = createAppleSpeechAdapter({ bridge, responder: { source: 'local-echo', label: 'test', streaming: false, async respond() { return 'First sentence here. Second one follows.'; } } as never });
  await adapter.connect({ sink: { emit: (e: Record<string, unknown>) => facts.push(e) }, signal: new AbortController().signal, voiceId: 'pocket:jean', sessionId: 's', behavior: { text: '' } } as never);
  await adapter.sendText('u1', 'tell me a robot story');
  await until(() => facts.some(f => f.type === 'response.speech-playback'), 'playback');
  return { playback: facts.find(f => f.type === 'response.speech-playback')!.playback as TaiSpeechPlayback, commands };
}

await provesAsync({ ...C, id: 'v6863.u.reply_ids_unique_per_session', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'appleSpeechAdapter speakReply reply id (sessionTag)' }, async () => {
  resetTtsPrefsForTests(); saveTtsPrefs({ warmWaitMs: 1000 });
  const a = await oneReply(() => ({ voiceId: 'qwen3-tts', generated: true })), b = await oneReply(() => ({ voiceId: 'qwen3-tts', generated: true }));
  const rid = (c: Record<string, unknown>[]) => String(c.find(x => x.cmd === 'speakGenerated')!.replyId);
  assert.match(rid(a.commands), /^apple-r1-[a-z0-9]{4,}$/); assert.match(rid(b.commands), /^apple-r1-[a-z0-9]{4,}$/);
  assert.notEqual(rid(a.commands), rid(b.commands), 'the first reply of two sessions never shares launcher reply state');
});

await provesAsync({ ...C, id: 'v6863.u.what_spoke_is_reported_never_none_when_heard', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'appleSpeechAdapter ttsStarted (generated / Apple voiceId) → spokenByOf → response.speech-playback; TaiReliabilityCard spokenWords' }, async () => {
  // v6.8.6.6 Gate 5d: TAI's generated voice is Kyutai Pocket TTS (Qwen3-TTS removed); the attribution rules are the same.
  const own = await oneReply(() => ({ voiceId: 'pocket-tts', generated: true }));   // the engine LocAI Voice reports
  assert.equal(own.playback.spokenBy, 'pocket'); assert.equal(own.playback.selectedEngine, 'pocket'); assert.match(spokenWords(own.playback), /^Heard: /);
  // The owner's robot-story case: a Qwen reply audibly in Daniel with no fallback event used to read "none · set: qwen".
  const daniel = await oneReply(() => ({ voiceId: 'com.apple.voice.enhanced.en-US.Daniel', voiceLabel: 'Daniel (Enhanced)' }));
  assert.equal(daniel.playback.spokenBy, 'apple-unannounced'); assert.equal(daniel.playback.spokenVoice, 'Daniel (Enhanced)');
  assert.match(spokenWords(daniel.playback), /Daniel \(Enhanced\) with no fallback reported/);
  const silent = await oneReply(() => ({}));
  assert.equal(silent.playback.spokenBy, 'unknown', 'audio played but its voice was not reported: Unknown, not none'); assert.match(spokenWords(silent.playback), /unknown voice/);
  assert.equal(spokenWords({ gapsMs: [], sentences: 0, spokenBy: 'none' }), 'Not heard');
});

await provesAsync({ ...C, id: 'v6863.u.waiting_not_listening_and_stop_reply_vs_end_session', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'sessionPresentation taiSessionPresentation / replyInProgress; dispatch cancellation of an open approval' }, async () => {
  let s: TaiSessionV1 = newTaiSession({ sessionId: 'tai-u-test-1', mode: 'qwen-apple', at: 0 });
  const ev = (e: Record<string, unknown>) => { s = reduceTaiSession(s, { epoch: s.epoch, at: 1, ...e } as never); };
  ev({ type: 'session.requested', mode: 'qwen-apple', egress: 'none' }); ev({ type: 'session.connected' });
  const p0 = taiSessionPresentation({ ...s, state: 'listening', captureActive: false });
  assert.equal(p0.micOn, false); assert.equal(p0.label, 'Waiting', 'mic off between turns: Waiting, never Listening');
  assert.equal(replyInProgress({ ...s, state: 'listening' }), false, 'between replies the control is End session');
  assert.equal(replyInProgress({ ...s, state: 'responding', activeResponseId: 'r1' }), true, 'while replying the control is Stop reply');
  // Stop reply cancels the reply's open approval: the action is cancelled, never completed or authorized.
  resetDispatcherForTests();
  setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [{ id: 'calendar', version: '1', operations: ['create'], readiness: 'ready', readinessReason: '', permission: { calendar: 'granted' } }] } } } as never, consent: { capabilities: [] as never[] }, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: {}, navigator: true }));
  const stop = new AbortController(); let ran = 0;
  const run = dispatchCapability({ id: 'sense.calendar.create', args: { title: 'X', start: '2026-12-01T10:00:00.000Z', end: '2026-12-01T10:30:00.000Z', notes: '' }, requestedBy: 'owner-intent', turnId: 'typed-1', signal: stop.signal,
    approve: async (_c, args) => { const a = await requestToolApproval({ name: 'tai_calendar_create', args, providerLabel: 'x', provider: 'tai-local', signal: stop.signal }); return { approved: a.approved }; }, exec: async () => { ran++; return { value: 1 }; } });
  await new Promise(r => setTimeout(r, 10)); stop.abort();
  const out = await run; assert.ok(out.status === 'cancelled' || out.status === 'declined'); assert.equal(ran, 0);
  setDispatchInputsForTests(null);
});

provesStatic({ ...C, id: 'v6863.u.one_adaptive_control_in_the_composer', sourceRef: 'src/components/LabComposer.tsx · TaiAppHost.tsx' }, () => {
  const c = readFileSync('src/components/LabComposer.tsx', 'utf8'), h = readFileSync('src/components/TaiAppHost.tsx', 'utf8');
  assert.match(c, /sessionAction\.live && \(replyActive && onStopReply\s*\?[\s\S]{0,200}data-composer-session="stop-reply"[\s\S]{0,400}:\s*<button[^>]*data-composer-session="stop"[\s\S]{0,300}End session/, 'one control: Stop reply while replying, End session otherwise');
  assert.match(h, /replyActive=\{replyInProgress\(session\)\} onStopReply=\{stopReply\}/);
  assert.match(h, /const stopReply = useCallback\(\(\) => \{ (?:taiJobs\.stopAll\('owner-stop'\); )?void controller\.interrupt\('stop-control'\); \}/, 'Stop reply interrupts the reply (v6.8.7.4 D4: and TAI\'s jobs, house rule 3); the session stays');
});

await provesAsync({ ...C, id: 'v6863.u.remote_presence_from_real_remote_events', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'remoteRelay handle / approverFor → remotePresence (drives TaiRemoteGlyph)' }, async () => {
  const phases: RemotePhase[] = []; const off = subscribeRemotePresence(() => { const p = remotePresence().phase; if (phases.at(-1) !== p) phases.push(p); });
  let given = false, decision: string | null = null; const out: Record<string, unknown>[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = String(input); const J = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    if (u.includes('/inbox')) { if (!given) { given = true; return J({ enabled: true, item: { kind: 'turn', id: 'rt-aaaaaaaaaaaa', text: 'add it', deviceId: 'dev-1', deviceName: 'Ty iPhone', lookSenses: false } }); } await new Promise(r => setTimeout(r, 50)); return J({ enabled: true, item: null }); }
    if (u.includes('/stop')) { await new Promise(r => setTimeout(r, 50)); return J({ seq: 0, enabled: true }); }
    if (u.includes('/approval?')) { await new Promise(r => setTimeout(r, 20)); return J({ decision, by: decision ? 'owner on Ty iPhone' : null }); }
    if (u.endsWith('/approval')) return J({ id: 'ra-1' });
    if (u.endsWith('/outbox')) { out.push(JSON.parse(String(init?.body))); return J({ ok: true }); }
    return J({});
  }) as typeof fetch;
  let release!: () => void;
  const stopRelay = startRemoteRelay({ fetchImpl, idleRetryMs: 50, session: () => ({ turns: [{ id: 't1', role: 'user' }, { id: 'a1', role: 'assistant', generatedText: 'ok' }], activeResponseId: null }) as never, stop: () => {},
    submit: async (_text, origin) => { const done = (async () => { await origin.approve!({ id: 'sense.calendar.create', title: 'Add a calendar event', effect: 'create' } as never, { title: 'X' }); await new Promise<void>(r => { release = r; }); })(); return { accepted: true, turnId: 't1', done }; } });
  await until(() => remotePresence().phase === 'waiting', 'waiting while the phone decides');
  assert.equal(remotePresence().device, 'Ty iPhone');
  decision = 'approved'; await until(() => remotePresence().phase === 'responding', 'responding after the answer');
  release(); await until(() => out.length === 1 && remotePresence().phase === 'idle', 'idle when the remote turn ends');
  stopRelay(); off();
  assert.deepEqual(phases, ['responding', 'waiting', 'responding', 'idle']);
});

await provesAsync({ ...C, id: 'v6863.u.transcript_origin_without_device_ids', evidence: ['production-behavior'], sourceRef: 'sessionProtocol user.typed from + transcriptLines label; transcriptExport markdown' }, async () => {
  let s: TaiSessionV1 = newTaiSession({ sessionId: 'tai-u-test-1', mode: 'qwen-apple', at: 0 });
  s = reduceTaiSession(s, { type: 'session.requested', epoch: s.epoch, at: 1, mode: 'qwen-apple', egress: 'none' } as never);
  s = reduceTaiSession(s, { type: 'session.connected', epoch: s.epoch, at: 2 } as never);
  s = reduceTaiSession(s, { type: 'user.typed', epoch: s.epoch, at: 3, turnId: 'typed-r', text: 'hello from the train', from: 'from Ty iPhone' } as never);
  s = reduceTaiSession(s, { type: 'user.typed', epoch: s.epoch, at: 4, turnId: 'typed-m', text: 'and from the Mac' } as never);
  const lines = transcriptLines(s);
  assert.deepEqual(lines.map(l => l.label), ['You · from Ty iPhone', 'You']); assert.deepEqual(lines.map(l => l.who), ['You', 'You']);
  const md = taiTranscriptMarkdown(taiTranscriptRecord(s)); assert.match(md, /## You \(from Ty iPhone\)/); assert.doesNotMatch(md, /dev-[a-f0-9]/);
});

await provesAsync({ ...C, id: 'v6863.u.activity_appends_and_lists_beyond_25', evidence: ['production-behavior'], sourceRef: 'scripts/tai-store/activity.mjs append / list (default 200; the ledger asks 500)' }, async () => {
  // Owner saw exactly 25 entries, none newer than Nov 2. Controlled evidence: 40 appends over 4 days all come back, newest
  // first. (Ordinary chat is not an Activity action; only create/send/delete actions and their refusals are recorded.)
  let clock = new Date(2026, 10, 1, 9).getTime();
  const store = createActivityStore({ dir: mkdtempSync(join(tmpdir(), 'locai-u-act-')), now: () => clock });
  for (let i = 0; i < 40; i++) { clock += 2 * 3600_000; store.append({ id: `act-u-${String(i).padStart(4, '0')}`, createdAt: clock, capabilityId: 'sense.calendar.create', title: `Event ${i}`, method: 'native-sense', effect: 'create', status: 'ran', reason: 'ran', why: { turnId: null, sessionId: null, paraphrase: '', requestedBy: 'owner-intent' }, where: { app: null, shortcut: null, module: null }, approval: null, inputs: '', verification: null, duplicateKey: null, undo: null, evidence: null, money: null, globalLedgerRefs: [] }); }
  const all = store.list({ limit: 500 }); assert.equal(all.length, 40, 'no 25-entry cap');
  assert.equal(all[0].title, 'Event 39', 'newest first'); assert.ok(all[0].createdAt > new Date(2026, 10, 4).getTime(), 'entries after Nov 2 are returned');
  assert.equal(store.list().length, 40, 'default list (200) too');
});

finishEvidenceSuite('v6.8.6.3 Stage 3 checkpoint U — voice binding and truthful receipts, adaptive Stop reply / End session, Waiting label, remote presence, transcript origin and Activity retrieval (Linux, scripted LocAI Voice; the owner\'s audio, TAI1 and the ring\'s pixels not claimed): all production assertions passed. $0 — no provider, no network.');
