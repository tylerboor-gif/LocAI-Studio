import { abortable } from './abortable';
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
import { PcmResampler } from './pcmResampler';

const WORKLET = `class LocaiPcm16 extends AudioWorkletProcessor {
  process(inputs) { const ch = inputs[0] && inputs[0][0]; if (ch) { const out = new Int16Array(ch.length);
    for (let i = 0; i < ch.length; i++) { const s = Math.max(-1, Math.min(1, ch[i])); out[i] = s < 0 ? s * 0x8000 : s * 0x7fff; }
    this.port.postMessage(out.buffer, [out.buffer]); } return true; } }
registerProcessor('locai-pcm16', LocaiPcm16);`;

export function createBrowserAudio(options: { inputSampleRateHz?: number; outputSampleRateHz?: number; precisePlayback?:boolean } = {}): RealtimeAudioIO {
  const inputRate = options.inputSampleRateHz ?? XAI_SAMPLE_RATE, outputRate = options.outputSampleRateHz ?? XAI_SAMPLE_RATE;
  let captureEpoch = 0;
  let cancelCapture: (() => void) | null = null;
  let micStream: MediaStream | null = null, captureCtx: AudioContext | null = null, node: AudioWorkletNode | null = null;
  let playCtx: AudioContext | null = null;
  const tracks = new Map<string, { sources: AudioBufferSourceNode[]; intervals:Array<{start:number;end:number}>; firstStart: number | null; endAt: number; complete: boolean; startedReported: boolean }>();
  let listener: Parameters<RealtimeAudioIO['onPlayback']>[0] = () => {};
  let ticker: number | null = null;

  const playedMs = (id: string) => {
    const t = tracks.get(id);
    if (!t || t.firstStart == null || !playCtx) return 0;
    if(options.precisePlayback)return t.intervals.reduce((n,p)=>n+Math.max(0,Math.min(playCtx!.currentTime,p.end)-p.start),0)*1000;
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
    async startCapture(onChunk, options) {
      this.stopCapture();
      const epoch = ++captureEpoch, attempt = new AbortController();
      let stream: MediaStream | null = null, context: AudioContext | null = null, worklet: AudioWorkletNode | null = null;
      const cleanup = () => {
        stream?.getTracks().forEach(t => t.stop());
        worklet?.disconnect();
        if (context && context.state !== 'closed') void context.close().catch(() => undefined);
        if (epoch === captureEpoch) { micStream = null; captureCtx = null; node = null; }
      };
      const cancel = () => { attempt.abort(); cleanup(); };
      cancelCapture = cancel;
      const signal = options?.signal;
      signal?.addEventListener('abort', cancel, { once: true });
      // Allow-this-time remains native. An unanswered prompt cannot hold session ownership forever.
      const deadline = globalThis.setTimeout(cancel, 60_000);
      let url: string | null = null;
      try {
        if (signal?.aborted || !navigator.mediaDevices?.getUserMedia) return 'unavailable';
        const permission = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }).then(granted => {
          stream = granted;
          if (attempt.signal.aborted || epoch !== captureEpoch) { cleanup(); throw new DOMException('Capture cancelled', 'AbortError'); }
          return granted;
        });
        await abortable(permission, attempt.signal);
        options?.onPermission?.();
        context = new AudioContext({ sampleRate: inputRate });
        const resampler = new PcmResampler(context.sampleRate, inputRate);
        url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
        await abortable(context.audioWorklet.addModule(url), attempt.signal);
        if (context.state === 'suspended') await abortable(context.resume(), attempt.signal);
        if (attempt.signal.aborted || epoch !== captureEpoch) return 'unavailable';
        worklet = new AudioWorkletNode(context, 'locai-pcm16');
        let pending: Int16Array[] = [], count = 0;
        worklet.port.onmessage = m => {
          if (attempt.signal.aborted || epoch !== captureEpoch) return;
          const chunk = resampler.push(new Int16Array(m.data as ArrayBuffer));
          pending.push(chunk); count += chunk.length;
          if (count >= inputRate / 10) { const out = new Int16Array(count); let offset = 0; for (const part of pending) { out.set(part, offset); offset += part.length; } pending = []; count = 0; onChunk(out); }
        };
        const silent = context.createGain(); silent.gain.value = 0;
        context.createMediaStreamSource(stream!).connect(worklet).connect(silent).connect(context.destination);
        micStream = stream; captureCtx = context; node = worklet;
        return 'granted';
      } catch (error) {
        cleanup();
        return (error as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'unavailable';
      } finally {
        globalThis.clearTimeout(deadline);
        if (url) URL.revokeObjectURL(url);
        // Keep cancellation wired while capture is active, remove it on stop.
        if (!node || epoch !== captureEpoch) { cleanup(); signal?.removeEventListener('abort', cancel); }
        else cancelCapture = () => { signal?.removeEventListener('abort', cancel); cancel(); };
      }
    },
    stopCapture() {
      cancelCapture?.(); cancelCapture = null;
      captureEpoch++;
      micStream?.getTracks().forEach(t => t.stop()); micStream = null;
      node?.disconnect(); node = null;
      if (captureCtx && captureCtx.state !== 'closed') void captureCtx.close().catch(() => undefined);
      captureCtx = null;
    },
    enqueue(id, pcm) {
      playCtx ??= new AudioContext({ sampleRate: outputRate });
      if (playCtx.state === 'suspended') void playCtx.resume().catch(() => undefined);
      const t = tracks.get(id) ?? { sources: [], intervals:[], firstStart: null, endAt: 0, complete: false, startedReported: false };
      tracks.set(id, t);
      const buf = playCtx.createBuffer(1, pcm.length, outputRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 0x8000;
      const src = playCtx.createBufferSource(); src.buffer = buf; src.connect(playCtx.destination);
      const startAt = Math.max(playCtx.currentTime + 0.02, t.endAt);
      src.start(startAt);
      t.intervals.push({start:startAt,end:startAt+buf.duration});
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
