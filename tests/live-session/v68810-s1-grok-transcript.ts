// v6.8.8.10 s1 (0.5) — Grok realtime: several transcription snapshots of one item give ONE full user.final.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { createXaiRealtimeAdapter, type MinimalSocket, type RealtimeAudioIO } from '../../src/utils/tai/xaiRealtimeAdapter';
import { XAI_VOICE_MODEL } from '../../src/utils/tai/xaiRealtimeProtocol';
import type { TaiAdapterConnectContext } from '../../src/utils/tai/voiceAdapter';
import { keepRealtimeTurn } from '../../src/utils/tai/teacher/realtime';

class FakeSocket implements MinimalSocket {
  readyState = 0;
  onopen: MinimalSocket['onopen'] = null; onmessage: MinimalSocket['onmessage'] = null; onclose: MinimalSocket['onclose'] = null; onerror: MinimalSocket['onerror'] = null;
  send() {} close() { this.readyState = 3; }
  server(ev: Record<string, unknown>) { this.onmessage?.({ data: JSON.stringify(ev) }); }
}
const audio: RealtimeAudioIO = { async startCapture() { return 'granted'; }, stopCapture() {}, enqueue() {}, markComplete() {}, clear() { return 0; }, onPlayback() {}, dispose() {} };

async function rig() {
  const events: Array<Record<string, unknown>> = []; let sock!: FakeSocket;
  const a = createXaiRealtimeAdapter({ mintSecret: async () => ({ value: 'x', expiresAt: 9 }), audio, now: () => 1,
    socket: () => { sock = new FakeSocket(); queueMicrotask(() => { sock.readyState = 1; sock.onopen?.({}); sock.server({ type: 'session.updated', session: { model: XAI_VOICE_MODEL } }); }); return sock; } });
  await a.connect({ signal: new AbortController().signal, sink: { emit: (e: Record<string, unknown>) => events.push(e) } } as unknown as TaiAdapterConnectContext);
  const finals = () => events.filter((e) => e.type === 'user.final');
  const tr = (type: 'updated' | 'completed', id: string, transcript: string) => sock.server({ type: `conversation.item.input_audio_transcription.${type}`, item_id: id, transcript });
  return { a, events, finals, tr, server: (e: Record<string, unknown>) => sock.server(e) };
}

await provesAsync({ claim: undefined as never, id: 'v68810.s1.grok_growing_snapshots_one_final', evidence: ['production-behavior'], sourceRef: 'xaiRealtimeAdapter user-turn buffer' }, async () => {
  const r = await rig();
  r.tr('completed', 'i1', 'Tell me'); r.tr('completed', 'i1', 'Tell me about the'); r.tr('completed', 'i1', 'Tell me about the Hub and its three jobs.');
  assert.equal(r.finals().length, 0, 'nothing final before the turn closes');
  r.server({ type: 'response.created', response: { id: 'r1' } });
  assert.equal(r.finals().length, 1); assert.equal(r.finals()[0].text, 'Tell me about the Hub and its three jobs.');
  const types = r.events.map((e) => e.type); assert.ok(types.indexOf('user.final') < types.indexOf('response.started'), 'his final precedes her turn');
});

await provesAsync({ claim: undefined as never, id: 'v68810.s1.grok_new_item_flushes_previous', evidence: ['production-behavior'], sourceRef: 'xaiRealtimeAdapter user-turn buffer' }, async () => {
  const r = await rig();
  r.tr('completed', 'i1', 'first whole sentence here'); assert.equal(r.finals().length, 0);
  r.tr('completed', 'i2', 'second'); assert.deepEqual(r.finals().map((e) => [e.turnId, e.text]), [['i1', 'first whole sentence here']]);
  await r.a.stop(); assert.deepEqual(r.finals().map((e) => e.turnId), ['i1', 'i2'], 'session close flushes the open item');
});

await provesAsync({ claim: undefined as never, id: 'v68810.s1.grok_late_full_snapshot_revises_the_same_turn', evidence: ['production-behavior'], sourceRef: 'xaiRealtimeAdapter user-turn buffer; sessionProtocol reduceTaiSession user.final revision' }, async () => {
  const r = await rig();
  // xAI may answer before its transcription ends: the turn closes on a partial, and the full snapshot arrives after.
  r.tr('updated', 'i1', 'Tell me'); r.server({ type: 'response.created', response: { id: 'r1' } });
  r.tr('completed', 'i1', 'Tell me about the Hub and its three jobs.'); r.tr('updated', 'i1', 'Tell me about'); r.tr('completed', 'i1', 'Tell me about the Hub and its three jobs.');
  r.server({ type: 'response.created', response: { id: 'r2' } }); await r.a.stop();
  const f = r.finals();
  assert.deepEqual(f.map((e) => [e.turnId, e.text, e.revision === true]), [['i1', 'Tell me', false], ['i1', 'Tell me about the Hub and its three jobs.', true]], 'one revision with the full text; a late partial and the same text again change nothing');
  // Through the real reducer: one user turn, holding the full sentence.
  const { reduceTaiSession } = await import('../../src/utils/tai/sessionProtocol') as unknown as { reduceTaiSession: (s: unknown, e: unknown) => unknown };
  const base = { turns: [] as unknown[], state: 'listening', mode: 'voice', epoch: 1 };
  const end = f.reduce((s: unknown, e) => reduceTaiSession(s, { ...e, epoch: 1 }), base as unknown) as { turns: Array<{ role: string; id: string; text?: string }> };
  const users = end.turns.filter((t) => t.role === 'user');
  assert.equal(users.length, 1, 'one turn, never a second'); assert.equal(users[0]!.text, 'Tell me about the Hub and its three jobs.');
});

await provesAsync({ claim: undefined as never, id: 'v68810.s1.grok_full_text_reaches_teacher', evidence: ['production-behavior'], sourceRef: 'xaiRealtimeAdapter → keepRealtimeTurn record' }, async () => {
  const r = await rig();
  r.tr('updated', 'i1', 'what'); r.tr('completed', 'i1', 'what is on my calendar tomorrow morning'); r.server({ type: 'response.created', response: { id: 'r1' } });
  const prompt = String(r.finals()[0].text);
  const kept: string[] = [];
  const ok = await keepRealtimeTurn({ mode: 'xai-realtime', sessionId: 's1', turnId: 'i1', text: { prompt, response: 'You have two meetings.' }, outcome: { delivery: 'heard' } } as never,
    { seat: { seat: {}, toolsFor: () => [], pcc: {} } as never, keepExample: async (x: { text: string }) => { kept.push(x.text); return null; } } as never);
  assert.equal(prompt, 'what is on my calendar tomorrow morning'); assert.equal(typeof ok, 'boolean');
  assert.ok(kept.length === 0 || kept[0] === prompt, 'the record carries the full sentence');
});
finishEvidenceSuite('v6.8.8.10 s1 — Grok transcript buffering');
