// v6.8.5.1 #65 — each retained TAI conversation carries its evidence inside the EXISTING transcript record and both
// exports: its own lifecycle and turns (OBSERVED), references to its turn telemetry, and launcher-wide LocAI Voice
// counters and consent rows only as window-scoped diagnostics marked ATTRIBUTION UNKNOWN — never as this session's own
// history. Missing, unsupported and unreadable facts say so; nothing missing becomes a zero. Records retained before
// v6.8.5.1 still load and export. Launcher reads are injected fakes (no network); the store is the real IndexedDB path.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { newTaiSession, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { saveTaiTranscript, loadTaiTranscript, createTaiTranscriptRecorder } from '../../src/utils/tai/transcriptStore';
import { taiTranscriptJson, taiTranscriptMarkdown } from '../../src/utils/tai/transcriptExport';
import { createSessionEvidence, evidenceMarkdown, projectEvidence, type SessionEvidenceDeps } from '../../src/utils/tai/sessionEvidence';
import type { TaiTurnRecord } from '../../src/utils/tai/telemetry/types';
import type { RetainedVoiceStats } from '../../src/utils/tai/nativeClient';

let network = 0; globalThis.fetch = (async (url?: unknown) => { if (!String(url).startsWith('/launcher/tai/use/')) network++; throw Error('No network'); }) as typeof fetch; // v6.8.8.9 s2 (rule 19, F1): saving a conversation reads its paid spend, which reads the launcher's own rows once (/launcher/tai/use/paid/rows, loopback, numbers): that is not a network call
const at = Date.parse('2026-10-19T09:00:00Z');
function run(sessionId: string, mode: TaiSessionV1['mode'], observe: (e: TaiSessionEvent, s: TaiSessionV1) => void) {
  let s = newTaiSession({ sessionId, mode, at, epoch: 1 }); let t = at;
  const emit = (e: Record<string, unknown>) => { t += 100; const ev = { ...e, epoch: 1, at: t } as TaiSessionEvent; s = reduceTaiSession(s, ev); observe(ev, s); };
  emit({ type: 'session.requested', mode, egress: 'local-only' });
  emit({ type: 'permission.result', microphone: 'granted' });
  emit({ type: 'session.connected', inputFormat: { channels: 1, sampleRateHz: 16000, encoding: 'pcm16' } });
  emit({ type: 'mic.started' });
  emit({ type: 'user.final', turnId: 'u1', text: 'Hey TAI, what is on my desk?', source: 'apple-native' });
  emit({ type: 'response.started', responseId: 'r1', source: 'qwen-local', speechSource: 'apple-native' });
  emit({ type: 'response.local-receipt', responseId: 'r1', receipt: { model: 'qwen', image: { source: 'camera', consent: 'camera-look', outcome: 'answered', discarded: true, width: 640, height: 480 } } });
  emit({ type: 'response.generated', responseId: 'r1', text: 'A mug and a notebook.', cumulative: true });
  emit({ type: 'playback.started', responseId: 'r1' });
  emit({ type: 'interruption.detected', cause: 'user-speech' });
  emit({ type: 'response.cancelled', responseId: 'r1', remote: false });
  emit({ type: 'error', reason: 'LocAI Voice restarted', retryable: true });
  emit({ type: 'session.stopped', reason: 'owner pressed Stop' });
  return { session: s, end: t };
}
const stats = (since: number, wakes: number, rejects: number, bargeIn: number): RetainedVoiceStats => ({ since, voiceRunning: true, basis: 'launcher-wide since start', bargeIn: { bargeIn, episodes: 7, finals: 3 }, ambient: { wakes, 'reject.no-wake-word': rejects, musicGated: 2 } });
const telemetryRecord = (sessionId: string, turnId: string): TaiTurnRecord => ({ schema: 'locai-tai-turn/1', turnId, sessionId, mode: 'qwen-apple', at: at + 500, fingerprintId: null, stages: {}, route: null, answeredBy: 'qwen', assists: [], apple: null, qwen: null, outcome: { reaskedWithin30s: false, ownerCorrection: false, ownerRating: null, cancelledByBargeIn: true, delivery: 'interrupted', endedBy: 'barge-in' }, resources: null, text: { prompt: 'PRIVATE PROMPT TEXT', response: 'PRIVATE RESPONSE TEXT' } } as TaiTurnRecord);
function deps(over: Partial<SessionEvidenceDeps> = {}): SessionEvidenceDeps {
  const readings = [stats(at - 60_000, 10, 4, 2), stats(at - 60_000, 12, 9, 3)];
  return {
    readVoiceStats: async () => readings.shift() ?? stats(at - 60_000, 12, 9, 3),
    readCalibration: async () => ({ path: 'broker', voiceRunning: true, parameters: [], defaults: {}, activeHash: '1a2b3c4d', source: 'saved', changedAt: at - 3_600_000, saved: { source: 'saved', savedAt: at - 3_600_000, hash: '1a2b3c4d', values: {}, note: null }, native: { effective: {}, revision: 4, appliedRevision: 4 } }),
    readConsent: async () => ({ capabilities: [], log: [{ at: at - 10_000, action: 'grant', capability: 'screen-look' }, { at: at + 650, action: 'grant', capability: 'camera-look', purpose: 'owner-look', consentRef: 'cr-1', token: 'SECRET-HANDLE' }, { at: at + 700, action: 'use', capability: 'camera-look', consentRef: 'cr-1' }] }),
    readEnvironment: async () => ({ locaiCommit: 'abc1234' }),
    readVoiceLog: async () => ({ voiceRunning: true, events: [], basis: 'launcher-wide' }),
    telemetryRecords: () => [telemetryRecord('voice-1', 'r1'), telemetryRecord('voice-saved', 'r1'), telemetryRecord('someone-else', 'r9')],
    now: () => at + 2000,
    // v6.8.7.3 Checkpoint A: why a reply was spoken in the voice it was. An event from before the window, a replayed one and a readiness poll are left out.
    readVoiceDiagnostics: () => [{ at: at - 5000, kind: 'fallback', voiceId: 'pocket:jean', reason: 'earlier' }, { at: at + 900, kind: 'fallback', voiceId: 'pocket:jean', responseId: 'r1', reason: 'slow-first-audio', ms: 1500, detail: 'no audio within 1500 ms (waiting-for-worker)' },
      { at: at + 950, kind: 'fallback', voiceId: 'pocket:jean', reason: 'replayed', historical: true }, { at: at + 960, kind: 'readiness', voiceId: 'pocket:jean' }].filter(d => d.at >= at - 1000) as never,
    ...over,
  };
}

await provesAsync({ claim: ['v6851.session_evidence'], id: 'v6851.e.voice_session_evidence_is_labelled_by_how_it_is_known', evidence: ['production-behavior'], sourceRef: 'createSessionEvidence.observe (session events) → collect (launcher readings, injected) → statuses' }, async () => {
  const ev = createSessionEvidence(deps());
  const { session } = run('voice-1', 'qwen-apple', ev.observe);
  const e = await ev.collect(session);
  assert.equal(e.complete, true); assert.equal(e.build.locaiCommit, 'abc1234');
  assert.equal(e.timeline.status, 'OBSERVED'); assert.equal(e.timeline.scope, 'session');
  assert.deepEqual(e.timeline.events.map(x => x.type), ['session.requested', 'permission.result', 'session.connected', 'mic.started', 'interruption.detected', 'response.cancelled', 'error', 'session.stopped']);
  assert.equal(e.timeline.events.at(-1)!.detail, 'owner pressed Stop', 'the stop reason the reducer drops is kept');
  assert.equal(e.turns.status, 'OBSERVED'); assert.equal(e.turns.replies, 1);
  assert.deepEqual(e.speech!.events, [{ at: at + 900, kind: 'fallback', responseId: 'r1', reason: 'slow-first-audio', detail: 'no audio within 1500 ms (waiting-for-worker)', ms: 1500 }], 'the reply\'s voice: the fallback, its reason and how long it waited');
  assert.match(evidenceMarkdown(projectEvidence(e)).join('\n'), /Reply voice.*\n- .* · fallback · slow-first-audio · 1500 ms/);
  // Launcher-wide counters: differenced over the window, and never presented as this session's own history.
  assert.equal(e.voice.status, 'ATTRIBUTION UNKNOWN'); assert.equal(e.voice.scope, 'window');
  assert.deepEqual(e.voice.ambient, { wakes: 2, 'reject.no-wake-word': 5 }); assert.deepEqual(e.voice.bargeIn, { bargeIn: 1 }, 'unchanged counters are left out, not reported as zero');
  assert.match(e.voice.note, /Window-scoped diagnostics/); assert.match(e.voice.note, /do not show that an event belonged to this session/); assert.match(e.voice.note, /Exact per-session wake, rejection and interruption histories are not recorded/);
  assert.equal(e.consent.status, 'ATTRIBUTION UNKNOWN'); assert.deepEqual(e.consent.actions.map(a => a.capability), ['camera-look', 'camera-look'], 'only rows inside the window');
  assert.ok(!JSON.stringify(e.consent).includes('SECRET-HANDLE'), 'only named ledger fields are copied');
  assert.equal(e.calibration.status, 'OBSERVED'); assert.equal(e.calibration.activeHash, '1a2b3c4d'); assert.doesNotMatch(e.calibration.note, /changed during/);
  assert.equal(e.looks.status, 'OBSERVED'); assert.equal(e.looks.count, 1); assert.deepEqual(e.looks.outcomes, { answered: 1 });
  assert.equal(e.telemetry.status, 'OBSERVED'); assert.deepEqual(e.telemetry.turnRefs.map(r => r.turnId), ['r1'], "another session's telemetry is not joined");
  assert.ok(!JSON.stringify(e).includes('PRIVATE'), 'telemetry text is referenced, not duplicated');
  assert.ok(e.withheld.some(w => /Raw microphone audio/.test(w)) && e.withheld.some(w => /pixels/.test(w)));
});

await provesAsync({ claim: ['v6851.session_evidence'], id: 'v6851.e.unknowns_say_so_and_never_become_zero', evidence: ['production-behavior'], sourceRef: 'createSessionEvidence.collect: unreadable launcher, legacy speech, launcher restart, no start reading, text mode' }, async () => {
  const down = createSessionEvidence(deps({ readVoiceStats: async () => { throw new Error('launcher down'); }, readCalibration: async () => { throw new Error('down'); }, readConsent: async () => { throw new Error('down'); }, readEnvironment: async () => { throw new Error('down'); } }));
  const a = await down.collect(run('down-1', 'qwen-apple', down.observe).session);
  assert.deepEqual([a.voice.status, a.calibration.status, a.consent.status, a.build.status], ['UNAVAILABLE', 'UNAVAILABLE', 'UNAVAILABLE', 'UNAVAILABLE']);
  assert.equal(a.voice.bargeIn, undefined);
  const restarted = createSessionEvidence(deps({ readVoiceStats: (() => { const r = [stats(1, 1, 1, 1), stats(2, 0, 0, 0)]; return async () => r.shift()!; })() }));
  const b = await restarted.collect(run('restart-1', 'qwen-apple', restarted.observe).session);
  assert.equal(b.voice.status, 'ATTRIBUTION UNKNOWN'); assert.equal(b.voice.bargeIn, undefined); assert.match(b.voice.note, /launcher restarted/);
  const late = createSessionEvidence(deps());   // never saw session.requested: no start reading
  const c = await late.collect(run('late-1', 'qwen-apple', () => {}).session);
  assert.equal(c.voice.status, 'NOT RUN'); assert.equal(c.timeline.status, 'NOT RUN');
  const legacy = createSessionEvidence(deps({ readVoiceStats: async () => ({ since: null, voiceRunning: false, bargeIn: {}, ambient: {}, path: 'legacy', basis: '' }) }));
  assert.equal((await legacy.collect(run('legacy-1', 'qwen-apple', legacy.observe).session)).voice.status, 'UNSUPPORTED');
  const typed = createSessionEvidence(deps());
  const d = await typed.collect(run('text-1', 'text', typed.observe).session);
  assert.deepEqual([d.voice.status, d.calibration.status, d.telemetry.status, d.looks.status, d.consent.status], ['UNSUPPORTED', 'UNSUPPORTED', 'UNSUPPORTED', 'UNSUPPORTED', 'UNSUPPORTED']);
  assert.equal(d.build.status, 'NOT RUN', 'a typing-only session asks the launcher nothing, not even its commit');
  const md = taiTranscriptMarkdown({ version: 1, retainedAt: at, rawAudioPersisted: false, session: run('text-2', 'text', () => {}).session, evidence: d });
  assert.match(md, /LocAI Voice counters\*\* — UNSUPPORTED/); assert.doesNotMatch(md, /Barge-in: /, 'no counter line where there are no counters');
});

await provesAsync({ claim: ['v6851.session_evidence'], id: 'v6851.e.evidence_survives_save_restart_and_both_exports', evidence: ['production-behavior'], sourceRef: 'createTaiTranscriptRecorder({evidence}) → terminal flush → saveTaiTranscript (existing IndexedDB record) → loadTaiTranscript → taiTranscriptJson / taiTranscriptMarkdown' }, async () => {
  const ev = createSessionEvidence(deps());
  const statuses: string[] = [];
  const recorder = createTaiTranscriptRecorder(m => statuses.push(m), { evidence: ev });
  run('voice-saved', 'qwen-apple', recorder.observe);
  await recorder.flush();
  assert.match(statuses.at(-1) ?? '', /saved locally/);
  const saved = (await loadTaiTranscript('voice-saved'))!;   // a later load is what a restart reads
  assert.equal(saved.evidence?.schema, 'locai-tai-session-evidence/1'); assert.equal(saved.evidence?.complete, true, 'the stop flush took the launcher readings');
  assert.equal(saved.evidence?.voice.status, 'ATTRIBUTION UNKNOWN'); assert.equal(saved.rawAudioPersisted, false);
  const json = JSON.parse(taiTranscriptJson(saved)); assert.equal(json.record.evidence.consent.actions.length, 2); assert.match(json.evidence, /ATTRIBUTION UNKNOWN/);
  const md = taiTranscriptMarkdown(saved);
  for (const want of [/## What happened \/ Diagnostics/, /session\.stopped · owner pressed Stop/, /interruption\.detected · user-speech/, /LocAI Voice counters\*\* — ATTRIBUTION UNKNOWN · window-scoped/, /Wake: wakes 2 · reject\.no-wake-word 5/, /Active 1a2b3c4d \(saved\)/, /1 look\(s\): answered 1/, /r1 · cut off by barge-in/, /\*\*Withheld\*\*/]) assert.match(md, want);
  assert.doesNotMatch(md + JSON.stringify(json), /data:image|PRIVATE|SECRET-HANDLE/, 'no pixels, telemetry text or handles');
  const current = await recorder.current(saved.session);
  assert.equal(current.evidence?.complete, true, 'exporting the current conversation collects evidence too');
  assert.equal(network, 0, 'all launcher reads were the injected fakes');
});

await provesAsync({ claim: ['v6851.session_evidence'], id: 'v6851.e.records_retained_before_evidence_still_load_and_export', evidence: ['production-behavior'], sourceRef: 'loadTaiTranscript (version 1, no evidence) → exports say "Not recorded"; streaming checkpoints stay local and bounded' }, async () => {
  const { session } = run('old-1', 'qwen-apple', () => {});
  assert.equal(await saveTaiTranscript(session, at), true, 'saved the v6.8.5 way: no evidence');
  const old = (await loadTaiTranscript('old-1'))!;
  assert.equal(old.evidence, undefined);
  assert.match(taiTranscriptMarkdown(old), /Not recorded: this conversation was retained before session evidence existed \(v6\.8\.5\.1\)\. Nothing here means zero\./);
  assert.match(JSON.parse(taiTranscriptJson(old)).evidence, /Not recorded/);
  // A checkpoint mid-session carries local facts only and says the launcher readings are pending; the timeline is bounded.
  const ev = createSessionEvidence(deps());
  let s = newTaiSession({ sessionId: 'long-1', mode: 'qwen-apple', at, epoch: 1 });
  for (let i = 0; i < 260; i++) { const e = { type: i ? 'mic.started' : 'session.requested', mode: 'qwen-apple', egress: 'local-only', epoch: 1, at: at + i } as TaiSessionEvent; s = reduceTaiSession(s, e); ev.observe(e, s); }
  const snap = ev.snapshot(s);
  assert.equal(snap.complete, false); assert.equal(snap.voice.status, 'NOT RUN'); assert.match(snap.voice.note, /read when the session stops or is exported/);
  assert.equal(snap.timeline.events.length, 200); assert.equal(snap.timeline.dropped, 60);
  assert.match(taiTranscriptMarkdown({ version: 1, retainedAt: at, rawAudioPersisted: false, session: s, evidence: snap }), /in-progress checkpoint; launcher readings pending/);
});

await provesAsync({ claim: ['v6851.session_evidence'], id: 'v6851.e.voice_log_section_is_labelled_scoped_and_codes_only', evidence: ['production-behavior'], sourceRef: 'createSessionEvidence.collect (readVoiceLog injected) → voiceLog; projectEvidence; evidenceMarkdown' }, async () => {
  const events = [
    { seq: 1, at: at + 300, kind: 'result' }, { seq: 2, at: at + 400, kind: 'close', voiced: true, fallback: 'quiet-input' },
    { seq: 3, at: at + 500, kind: 'late', outcome: 'reopened' }, { seq: 4, at: at + 600, kind: 'close', voiced: false },
    { seq: 5, at: at + 700, kind: 'result', word: 'PRIVATE-WORD' },
  ];
  const seen: number[][] = [];
  const ev = createSessionEvidence(deps({ readVoiceLog: async (from, to) => { seen.push([from, to]); return { voiceRunning: true, events, basis: 'launcher-wide' }; } }));
  const { session } = run('voice-1', 'qwen-apple', ev.observe);
  const e = await ev.collect(session);
  assert.equal(e.voiceLog!.status, 'ATTRIBUTION UNKNOWN'); assert.equal(e.voiceLog!.scope, 'window');
  assert.deepEqual(e.voiceLog!.events.map(x => x.seq), [1, 2, 3, 4, 5]); assert.equal(e.voiceLog!.dropped, 0);
  assert.deepEqual(seen, [[e.window.from, e.window.to]], 'read for exactly the session window');
  const kept = projectEvidence(e);
  assert.deepEqual(kept.voiceLog, e.voiceLog, 'the projection keeps the section');
  const md = evidenceMarkdown(kept).join('\n');
  assert.match(md, /close 2/); assert.match(md, /result 2/); assert.match(md, /late 1/);
  assert.ok(!md.includes('PRIVATE-WORD'), 'the markdown holds counts and codes, not event fields');
  // Unreadable, and the legacy helper.
  const down = createSessionEvidence(deps({ readVoiceLog: async () => { throw new Error('down'); } }));
  const d = await down.collect(run('voice-1', 'qwen-apple', down.observe).session);
  assert.equal(d.voiceLog!.status, 'UNAVAILABLE'); assert.deepEqual(d.voiceLog!.events, []);
  const old = createSessionEvidence(deps({ readVoiceLog: async () => ({ voiceRunning: false, events: [], path: 'legacy', basis: '' }) }));
  const l = await old.collect(run('voice-1', 'qwen-apple', old.observe).session);
  assert.equal(l.voiceLog!.status, 'UNSUPPORTED'); assert.deepEqual(l.voiceLog!.events, []);
  // A record kept before this build has no section and still projects and renders.
  const { voiceLog: _omit, ...without } = e;
  const bare = projectEvidence(without as typeof e);
  assert.equal('voiceLog' in bare, false);
  assert.ok(evidenceMarkdown(bare).length > 0);
});

finishEvidenceSuite('v6.8.5.1 #65 — TAI session evidence in the retained record and exports (launcher reads injected; real IndexedDB path)');
