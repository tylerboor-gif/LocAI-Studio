/**
 * v6.8.3 P0 — DETERMINISTIC FIXTURE ADAPTER.
 *
 * A disclosed rehearsal transport: no microphone, no speaker, no model, no network. It exists so
 * the whole session machine (partials, turn-taking, playback progress, barge-in, cancellation,
 * switching) can be exercised by tests and by the owner without hardware or spend. Every reply
 * says plainly that it is fixture dialogue; it is never presented as intelligence.
 */
import type { TaiAdapterConnectContext, TaiVoiceAdapter, TaiVoice } from './voiceAdapter';

export interface FixtureTimers { setTimeout: (fn: () => void, ms: number) => unknown; clearTimeout: (id: unknown) => void }
const realTimers: FixtureTimers = { setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms), clearTimeout: id => globalThis.clearTimeout(id as ReturnType<typeof setTimeout>) };

export const FIXTURE_DISCLOSURE = 'Fixture dialogue — no conversation model is connected; this reply is deterministic test text.';

export function createFixtureAdapter(opts: { wordMs?: number; timers?: FixtureTimers; now?: () => number } = {}): TaiVoiceAdapter & {
  /** Simulate the owner speaking (cumulative partials, then a final). */
  simulateUtterance(text: string): void;
  readonly connected: boolean;
} {
  const timers = opts.timers ?? realTimers, now = opts.now ?? (() => Date.now()), wordMs = opts.wordMs ?? 220;
  let ctx: TaiAdapterConnectContext | null = null, capturing = false, replyCount = 0, utterances = 0;
  let playing: { responseId: string; words: string[]; index: number; timer: unknown; startedAt: number } | null = null;
  const emit: TaiAdapterConnectContext['sink']['emit'] = e => { if (ctx && !ctx.signal.aborted) ctx.sink.emit(e); };

  const finishPlayback = (completed: boolean) => {
    if (!playing) return;
    const p = playing; playing = null;
    if (p.timer != null) timers.clearTimeout(p.timer);
    emit({ type: 'playback.ended', at: now(), responseId: p.responseId, heardText: p.words.slice(0, p.index).join(' '), heardMs: now() - p.startedAt, completed });
  };
  const step = () => {
    if (!playing) return;
    playing.index++;
    emit({ type: 'playback.progress', at: now(), responseId: playing.responseId, heardText: playing.words.slice(0, playing.index).join(' '), heardMs: now() - playing.startedAt });
    if (playing.index >= playing.words.length) finishPlayback(true);
    else playing.timer = timers.setTimeout(step, wordMs);
  };
  const respond = (heard: string) => {
    finishPlayback(false);
    const responseId = `fixture-r${++replyCount}`;
    const text = `Fixture reply ${replyCount}: I heard “${heard}”. No conversation model is connected, so this is deterministic test dialogue.`;
    emit({ type: 'response.started', at: now(), responseId, source: 'fixture' });
    emit({ type: 'response.generated', at: now(), responseId, text, cumulative: true });
    emit({ type: 'response.completed', at: now(), responseId, audible: true });
    playing = { responseId, words: text.split(/\s+/), index: 0, timer: null, startedAt: now() };
    emit({ type: 'playback.started', at: now(), responseId });
    playing.timer = timers.setTimeout(step, wordMs);
  };

  return {
    mode: 'fixture',
    label: 'Fixture (rehearsal · no audio · no model)',
    capabilities: { capture: true, playback: true, responder: 'fixture', remoteCancel: false, serverTruncate: 'unsupported', voiceSelection: false, onDevice: true, bargeIn: 'natural' },
    disclosure: { egress: 'none', billing: 'No provider request. $0.', privacy: 'Nothing is captured or played; text is simulated in memory.', ratePerMinuteUsd: null, rateSource: null, rateAsOf: null },
    get connected() { return !!ctx && !ctx.signal.aborted; },
    async availability() { return { available: true }; },
    async voices(): Promise<TaiVoice[]> { return []; },
    async connect(c) {
      ctx = c;
      emit({ type: 'permission.result', at: now(), microphone: 'granted' });
      emit({ type: 'session.connected', at: now(), inputFormat: { channels: 1, sampleRateHz: 16000, encoding: 'pcm16' }, outputFormat: { channels: 1, sampleRateHz: 24000, encoding: 'pcm16' } });
    },
    async startCapture() { capturing = true; emit({ type: 'mic.started', at: now() }); },
    async stopCapture() { if (!capturing) return; capturing = false; emit({ type: 'mic.stopped', at: now(), reason: 'stop' }); },
    simulateUtterance(text: string) {
      if (!capturing) throw new Error('Fixture microphone is not capturing');
      const turnId = `fixture-u${++utterances}`, words = text.split(/\s+/).filter(Boolean);
      emit({ type: 'user.speech-started', at: now() });
      for (let i = 1; i <= words.length; i++) emit({ type: 'user.partial', at: now(), turnId, text: words.slice(0, i).join(' '), source: 'fixture-transcribed', cumulative: true });
      emit({ type: 'user.final', at: now(), turnId, text: words.join(' '), source: 'fixture-transcribed' });
      respond(words.join(' '));
    },
    async sendText(_turnId, text) { respond(text); },
    async interrupt(responseId) {
      if (!playing || (responseId && playing.responseId !== responseId)) return;
      const id = playing.responseId;
      finishPlayback(false);
      emit({ type: 'response.cancelled', at: now(), responseId: id, remote: false });
    },
    async stop() { finishPlayback(false); if (capturing) { capturing = false; emit({ type: 'mic.stopped', at: now(), reason: 'stop' }); } },
    dispose() { finishPlayback(false); ctx = null; capturing = false; },
  };
}
