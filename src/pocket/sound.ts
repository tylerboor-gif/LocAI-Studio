// ── pocket/sound.ts (v6.8.8.14 session 1, Gate B) — this phone's microphone and speaker, and nothing about her ──
//
// iOS lets a page make sound only from a tap, so `unlock` is called inside one. The microphone is opened by `openMic` and closed by stopping
// its track: that is what turns off the light at the top of the phone, and what Mute does (a track that is only disabled keeps
// the microphone). Sound that cannot be heard now (the phone is locked, the app is behind another) is refused, never saved up.
export interface Mic { close(): void; /** the device's own rate, for the check */ rate: number; label: string }
export interface Sound {
  /** In a tap: her voice may be heard from now on. */ unlock(): void;
  openMic(give: (pcm: Int16Array, level: number) => void, lost: () => void): Promise<Mic>;
  /** One piece of her voice, after the ones before it. False: it cannot be heard now, and is gone. */ play(pcm: string, rate: number): boolean;
  /** Called once everything given so far has been heard. */ whenHeard(f: () => void): void;
  quiet(): void; level(): number; close(): void;
}
export class MicError extends Error { constructor(message: string, readonly kind: 'denied' | 'none' | 'in-use' | 'unsupported' | 'failed') { super(message); } }
/** What went wrong, in his words. */
export function micError(e: unknown): MicError {
  const name = (e as { name?: string })?.name ?? '';
  if (e instanceof MicError) return e;
  if (name === 'NotAllowedError' || name === 'SecurityError') return new MicError('This iPhone has not let TIA use the microphone. You can allow it in Settings › Apps › Safari › Microphone.', 'denied');
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return new MicError('This iPhone gave no microphone.', 'none');
  if (name === 'NotReadableError' || name === 'AbortError') return new MicError('Another app has the microphone now.', 'in-use');
  return new MicError(`The microphone did not open (${name || String((e as Error)?.message ?? e).slice(0, 80)}).`, 'failed');
}
/** Little-endian 16-bit sound as base64, and back. */
export function pcmToBase64(pcm: Int16Array): string { const b = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }
export function base64ToFloats(text: string): Float32Array<ArrayBuffer> { const s = atob(text), n = s.length >> 1, out = new Float32Array(n); for (let i = 0; i < n; i++) { const v = s.charCodeAt(i * 2) | (s.charCodeAt(i * 2 + 1) << 8); out[i] = (v > 32767 ? v - 65536 : v) / 32768; } return out; }

/** iOS has kept the microphone from TIA for this long: it is not hers any more. */
export const MUTED_MS = 1500;
export interface SoundParts { AudioContext?: typeof AudioContext; AudioWorkletNode?: typeof AudioWorkletNode; media?: Pick<MediaDevices, 'getUserMedia'>; hidden?: () => boolean; worklet?: string }
export function createSound(p: SoundParts = {}): Sound {
  const Ctx = p.AudioContext ?? globalThis.AudioContext, hidden = p.hidden ?? (() => document.visibilityState === 'hidden');
  let ctx: AudioContext | null = null, out: AnalyserNode | null = null, nextAt = 0, loaded: Promise<void> | null = null, heard: (() => void) | null = null;
  const playing = new Set<AudioBufferSourceNode>();
  /** Safari's own switch for what kind of sound this is: with it her voice is not muted by the ring switch while he talks to her. */
  const session = (type: string) => { const a = (navigator as { audioSession?: { type: string } }).audioSession; if (a) try { a.type = type; } catch { /* an older iOS */ } };
  function context(): AudioContext { if (!ctx || ctx.state === 'closed') { if (!Ctx) throw new MicError('This browser cannot take sound from a page.', 'unsupported'); ctx = new Ctx({ latencyHint: 'interactive' }); out = ctx.createAnalyser(); out.fftSize = 512; out.connect(ctx.destination); loaded = null; nextAt = 0; } return ctx; }
  const maybeHeard = () => { if (!playing.size && heard) { const f = heard; heard = null; f(); } };
  return {
    unlock() { try { session('play-and-record'); const c = context(); if (c.state !== 'running') void c.resume().catch(() => undefined); const b = c.createBufferSource(); b.buffer = c.createBuffer(1, 1, 22_050); b.connect(c.destination); b.start(); } catch { /* said when it is needed */ } },
    async openMic(give, lost) {
      const c = context(), media = p.media ?? navigator.mediaDevices, Node = p.AudioWorkletNode ?? globalThis.AudioWorkletNode;
      if (!media?.getUserMedia) throw new MicError('This browser gives no page the microphone.', 'unsupported');
      if (!c.audioWorklet || !Node) throw new MicError('This browser cannot read the microphone as sound (no AudioWorklet).', 'unsupported');
      let stream: MediaStream;
      try { stream = await media.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }); } catch (e) { throw micError(e); }
      const tracks = stream.getAudioTracks();
      let open = true, node: AudioWorkletNode | null = null, source: MediaStreamAudioSourceNode | null = null;
      const close = () => { if (!open) return; open = false; for (const t of tracks) { t.onended = t.onmute = null; t.stop(); } try { source?.disconnect(); node?.port.close(); node?.disconnect(); } catch { /* gone */ } };
      try {
        await (loaded ??= c.audioWorklet.addModule(p.worklet ?? '/remote/ears.js').catch((e) => { loaded = null; throw e; }));
        if (c.state !== 'running') await c.resume();
        source = c.createMediaStreamSource(stream); node = new Node(c, 'tia-ears', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
        node.port.onmessage = (m: MessageEvent<{ pcm: Int16Array; level: number }>) => { if (open) give(m.data.pcm, m.data.level); };
        source.connect(node);
        const still = c.createGain(); still.gain.value = 0; node.connect(still).connect(c.destination);   // Safari runs a worklet only while it leads somewhere; nothing of it is heard
      } catch (e) { close(); throw micError(e); }
      for (const t of tracks) {
        const gone = () => { if (open) { close(); lost(); } };
        t.onended = gone;   // iOS took it for good
        t.onmute = () => { setTimeout(() => { if (t.muted) gone(); }, MUTED_MS); };   // a call or Siri: iOS holds it back, and may give it again at once
      }
      return { close, rate: c.sampleRate, label: tracks[0]?.label ?? '' };
    },
    play(pcm, rate) {
      if (hidden() || !ctx || ctx.state !== 'running' || !out) return false;
      const f = base64ToFloats(pcm); if (!f.length) return true;
      const b = ctx.createBuffer(1, f.length, rate); b.copyToChannel(f, 0);
      const s = ctx.createBufferSource(); s.buffer = b; s.connect(out); nextAt = Math.max(nextAt, ctx.currentTime + 0.08); s.start(nextAt); nextAt += b.duration;
      playing.add(s); s.onended = () => { playing.delete(s); maybeHeard(); };
      return true;
    },
    whenHeard(f) { heard = f; maybeHeard(); },
    quiet() { heard = null; nextAt = 0; for (const s of [...playing]) { s.onended = null; try { s.stop(); } catch { /* it had not begun */ } } playing.clear(); },
    level() { if (!out || !playing.size) return 0; const d = new Uint8Array(out.fftSize); out.getByteTimeDomainData(d); let n = 0; for (const v of d) n += ((v - 128) / 128) ** 2; return Math.min(1, Math.sqrt(n / d.length) * 3.2); },
    close() { this.quiet(); const c = ctx; ctx = null; out = null; loaded = null; session('auto'); if (c && c.state !== 'closed') void c.close().catch(() => undefined); },
  };
}
