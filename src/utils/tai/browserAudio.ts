/**
 * v6.8.3 Gate B — browser audio for the Grok voice adapter (owner-live only; not exercised by $0 tests).
 *
 * Capture: getUserMedia with the browser's echo cancellation / noise suppression ON (it is what makes talking
 * over TAI viable without headphones), an AudioWorklet converting to PCM16 at 24 kHz, ~100 ms chunks.
 * Playback: a scheduler that queues PCM16 per response and reports what was ACTUALLY played (AudioContext
 * time), so heard ≠ received. clear() stops sources immediately and returns the played milliseconds.
 */
import type { RealtimeAudioIO } from './xaiRealtimeAdapter';
import { XAI_SAMPLE_RATE } from './xaiRealtimeProtocol';

const WORKLET = `class LocaiPcm16 extends AudioWorkletProcessor {
  process(inputs) { const ch = inputs[0] && inputs[0][0]; if (ch) { const out = new Int16Array(ch.length);
    for (let i = 0; i < ch.length; i++) { const s = Math.max(-1, Math.min(1, ch[i])); out[i] = s < 0 ? s * 0x8000 : s * 0x7fff; }
    this.port.postMessage(out.buffer, [out.buffer]); } return true; } }
registerProcessor('locai-pcm16', LocaiPcm16);`;

export function createBrowserAudio(): RealtimeAudioIO {
  let micStream: MediaStream | null = null, captureCtx: AudioContext | null = null, node: AudioWorkletNode | null = null;
  let playCtx: AudioContext | null = null;
  const tracks = new Map<string, { sources: AudioBufferSourceNode[]; firstStart: number | null; endAt: number; complete: boolean; startedReported: boolean }>();
  let listener: Parameters<RealtimeAudioIO['onPlayback']>[0] = () => {};
  let ticker: number | null = null;

  const playedMs = (id: string) => {
    const t = tracks.get(id);
    if (!t || t.firstStart == null || !playCtx) return 0;
    return Math.max(0, Math.min(playCtx.currentTime, t.endAt) - t.firstStart) * 1000;
  };
  const tick = () => {
    if (!playCtx) return;
    for (const [id, t] of tracks) {
      if (t.firstStart == null) continue;
      if (!t.startedReported && playCtx.currentTime >= t.firstStart) { t.startedReported = true; listener({ type: 'started', responseId: id, playedMs: 0 }); }
      if (t.startedReported) listener({ type: 'progress', responseId: id, playedMs: playedMs(id) });
      if (t.complete && playCtx.currentTime >= t.endAt) { listener({ type: 'ended', responseId: id, playedMs: playedMs(id), completed: true }); tracks.delete(id); }
    }
    if (!tracks.size && ticker != null) { window.clearInterval(ticker); ticker = null; }
  };

  return {
    async startCapture(onChunk) {
      if (!navigator.mediaDevices?.getUserMedia) return 'unavailable';
      try { micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); }
      catch (e) { return (e as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'unavailable'; }
      captureCtx = new AudioContext({ sampleRate: XAI_SAMPLE_RATE });
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      await captureCtx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      node = new AudioWorkletNode(captureCtx, 'locai-pcm16');
      let pending: Int16Array[] = [], count = 0;
      node.port.onmessage = (m) => {
        const chunk = new Int16Array(m.data as ArrayBuffer);
        pending.push(chunk); count += chunk.length;
        if (count >= XAI_SAMPLE_RATE / 10) { const out = new Int16Array(count); let o = 0; for (const p of pending) { out.set(p, o); o += p.length; } pending = []; count = 0; onChunk(out); }
      };
      const silent = captureCtx.createGain(); silent.gain.value = 0;   // keeps the graph pulling without echoing the mic
      captureCtx.createMediaStreamSource(micStream).connect(node).connect(silent).connect(captureCtx.destination);
      return 'granted';
    },
    stopCapture() {
      micStream?.getTracks().forEach((t) => t.stop()); micStream = null;
      node?.disconnect(); node = null;
      void captureCtx?.close(); captureCtx = null;
    },
    enqueue(id, pcm) {
      playCtx ??= new AudioContext({ sampleRate: XAI_SAMPLE_RATE });
      const t = tracks.get(id) ?? { sources: [], firstStart: null, endAt: 0, complete: false, startedReported: false };
      tracks.set(id, t);
      const buf = playCtx.createBuffer(1, pcm.length, XAI_SAMPLE_RATE);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 0x8000;
      const src = playCtx.createBufferSource(); src.buffer = buf; src.connect(playCtx.destination);
      const startAt = Math.max(playCtx.currentTime + 0.02, t.endAt);
      src.start(startAt);
      t.firstStart ??= startAt; t.endAt = startAt + buf.duration; t.sources.push(src);
      ticker ??= window.setInterval(tick, 200);
    },
    markComplete(id) { const t = tracks.get(id); if (t) t.complete = true; },
    clear(id) {
      let played = 0;
      for (const [key, t] of [...tracks]) {
        if (id && key !== id) continue;
        if (key === id) played = playedMs(key);
        for (const s of t.sources) { try { s.stop(); } catch { /* already stopped */ } }
        tracks.delete(key);
      }
      return played;
    },
    onPlayback(cb) { listener = cb; },
    dispose() { this.stopCapture(); this.clear(null); void playCtx?.close(); playCtx = null; if (ticker != null) window.clearInterval(ticker); ticker = null; },
  };
}
