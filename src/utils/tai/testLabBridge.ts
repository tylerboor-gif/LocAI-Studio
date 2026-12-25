/**
 * v6.8.3 P0 — HOST BRIDGE: TAI Session Controller facts → Test Lab observation bus.
 *
 * The controller stays host-agnostic; Test Lab installs this observer. Only REAL accepted session
 * events become `voice.*` facts. Transcript text stays in memory (the bus is bounded and never
 * persisted). Spend facts are throttled to meaningful changes so they cannot flood the history.
 */
import { emitTestLabEvent, type TestLabEvent, type TaiVia } from '../testLab/events';
import type { TaiSessionEvent, TaiSessionV1 } from './sessionProtocol';

const clip = (t: string) => (t.length > 140 ? `${t.slice(0, 139)}…` : t);

export function testLabFactFor(e: TaiSessionEvent, s: TaiSessionV1, last: { state?: string; spendCents?: number }): TestLabEvent[] {
  const base = { sessionId: s.sessionId, via: s.mode as TaiVia, rehearsal: s.mode === 'fixture' };
  const out: TestLabEvent[] = [];
  switch (e.type) {
    case 'mic.started': out.push({ type: 'voice.mic-started', ...base }); break;
    case 'mic.stopped': out.push({ type: 'voice.mic-stopped', ...base, reason: e.reason }); break;
    case 'user.partial': out.push({ type: 'voice.partial', ...base, recognizedOn: (e.source === 'xai-transcribed' || e.source === 'gemini-transcribed' || e.source === 'openai-transcribed') ? 'remote-provider' : 'on-device', text: clip(e.text) }); break;
    case 'user.final': out.push({ type: 'voice.final', ...base, recognizedOn: (e.source === 'xai-transcribed' || e.source === 'gemini-transcribed' || e.source === 'openai-transcribed') ? 'remote-provider' : 'on-device', text: clip(e.text) }); break;
    case 'user.typed': out.push({ type: 'voice.final', ...base, recognizedOn: 'none', text: clip(e.text) }); break;
    case 'playback.started': out.push({ type: 'voice.playback-started', ...base, responseId: e.responseId }); break;
    case 'playback.ended': out.push({ type: 'voice.playback-stopped', ...base, responseId: e.responseId, completed: e.completed }); break;
    case 'interruption.detected': out.push({ type: 'voice.interruption-detected', ...base, cause: e.cause }); break;
    case 'response.cancelled': out.push({ type: 'voice.response-cancelled', ...base, responseId: e.responseId, remote: e.remote }); break;
    case 'error': out.push({ type: 'voice.session-error', ...base, reason: e.reason }); break;
    case 'spend.updated': {
      const cents = e.spend.estimateUsd == null ? -1 : Math.floor(e.spend.estimateUsd * 100);
      if (cents !== last.spendCents) { last.spendCents = cents; out.push({ type: 'voice.spend-updated', ...base, estimateUsd: e.spend.estimateUsd, confidence: e.spend.confidence, elapsedMs: e.spend.elapsedMs }); }
      break;
    }
    default: break;
  }
  if (s.state !== last.state && !['transcribing'].includes(s.state)) { last.state = s.state; out.push({ type: 'voice.session-state', ...base, state: s.state }); }
  return out;
}

/** Observer to pass as `TaiSessionControllerOptions.observe`. */
export function testLabObserver() {
  const last: { state?: string; spendCents?: number } = {};
  return (e: TaiSessionEvent, s: TaiSessionV1) => { for (const fact of testLabFactFor(e, s, last)) emitTestLabEvent(fact); };
}
