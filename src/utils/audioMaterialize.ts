// ── audioMaterialize.ts (v6.6.6.1 §15) — SOURCE BYTES → EXACT CLIP → REAL FILE ─
//
//   source bytes → Web Audio decode → PCM → waveform → exact selected samples
//               → normalized 16-bit PCM WAV → written to the contained workspace
//
// ⚠️ THE DEFECT THIS REPLACES. `slicePcmWavBase64` could cut ONLY an
// uncompressed PCM WAV; every other format threw. And the "contained file" was
// a string: `path: '/inputs/audio/<name>'` assembled in `setSettings` while the
// bytes lived in `payloadBase64`. A path is not a file. §15.3: "only exists if
// actual bytes are written there."
//
// THE §A2 SPLIT, HONESTLY. `decodeAudioData` needs a browser AudioContext and
// the builder never launches a browser. So the DECODER IS INJECTED: production
// hands in the real `AudioContext`; the deterministic harness hands in a mock
// that returns known PCM. Everything downstream of decode — sample math, the
// encoder, hashing, the file handoff, failure behaviour — is proven exactly.
// Real MP3/AAC decode is OWNER_SMOKE (`audio.browser_codec_decode`) and this
// module does not pretend otherwise: there is no Node MP3 decoder here.

export interface DecodedPcm {
  sampleRate: number;
  channels: Float32Array[];
  /** Frames per channel. */
  length: number;
  durationSeconds: number;
}

/** The one method the adapter needs. Structural, so a mock satisfies it. */
export interface AudioDecoder {
  decodeAudioData(data: ArrayBuffer): Promise<{
    sampleRate: number; numberOfChannels: number; length: number; duration: number;
    getChannelData(channel: number): Float32Array;
  }>;
}

export class AudioDecodeError extends Error {
  readonly capability: string;
  constructor(message: string, capability: string) { super(message); this.name = 'AudioDecodeError'; this.capability = capability; }
}

/** §15.1 — decode through whatever decoder the runtime actually has. */
export async function decodeToPcm(bytes: Uint8Array, decoder: AudioDecoder | null | undefined, format: string): Promise<DecodedPcm> {
  if (!decoder) {
    throw new AudioDecodeError(
      `This runtime has no audio decoder, so ${format || 'this file'} cannot be decoded locally. Controlled Dependency Access can supply approved media tooling instead.`,
      'web-audio-decode',
    );
  }
  const copy = bytes.slice().buffer as ArrayBuffer;
  let buffer: Awaited<ReturnType<AudioDecoder['decodeAudioData']>>;
  try { buffer = await decoder.decodeAudioData(copy); } catch (error) {
    throw new AudioDecodeError(
      `The local decoder could not decode ${format || 'this file'}: ${error instanceof Error ? error.message : String(error)}. Controlled Dependency Access can supply approved media tooling instead.`,
      `web-audio-decode:${(format || 'unknown').toLowerCase()}`,
    );
  }
  const channels: Float32Array[] = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(buffer.getChannelData(c));
  if (!channels.length || !buffer.length) throw new AudioDecodeError('The decoder returned no audio.', 'web-audio-decode:empty');
  return { sampleRate: buffer.sampleRate, channels, length: buffer.length, durationSeconds: buffer.length / buffer.sampleRate };
}

/** §15.1 — exact selected samples. Frame-accurate, never re-encoded. */
export function sliceSamples(pcm: DecodedPcm, startSeconds: number, endSeconds: number): DecodedPcm {
  const first = Math.max(0, Math.min(pcm.length, Math.round(startSeconds * pcm.sampleRate)));
  const last = Math.max(first, Math.min(pcm.length, Math.round(endSeconds * pcm.sampleRate)));
  const channels = pcm.channels.map(ch => ch.subarray(first, last));
  return { sampleRate: pcm.sampleRate, channels, length: last - first, durationSeconds: (last - first) / pcm.sampleRate };
}

/** §15.1 — normalized output: 16-bit PCM WAV, channels preserved. */
export function encodeWav16(pcm: DecodedPcm): Uint8Array {
  const channels = pcm.channels.length;
  const blockAlign = channels * 2;
  const dataBytes = pcm.length * blockAlign;
  const out = new Uint8Array(44 + dataBytes);
  const v = new DataView(out.buffer);
  const ascii = (at: number, s: string) => { for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i); };
  ascii(0, 'RIFF'); v.setUint32(4, 36 + dataBytes, true); ascii(8, 'WAVE');
  ascii(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, channels, true);
  v.setUint32(24, pcm.sampleRate, true); v.setUint32(28, pcm.sampleRate * blockAlign, true);
  v.setUint16(32, blockAlign, true); v.setUint16(34, 16, true);
  ascii(36, 'data'); v.setUint32(40, dataBytes, true);
  let at = 44;
  for (let i = 0; i < pcm.length; i++) {
    for (let c = 0; c < channels; c++) {
      const s = Math.max(-1, Math.min(1, pcm.channels[c][i] ?? 0));
      v.setInt16(at, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      at += 2;
    }
  }
  return out;
}

/** §14.1 — amplitude peaks for the waveform, one 0..1 value per bucket. */
export function waveformPeaks(pcm: DecodedPcm, buckets: number): number[] {
  const n = Math.max(1, Math.min(buckets, pcm.length));
  const per = pcm.length / n;
  const peaks: number[] = [];
  for (let b = 0; b < n; b++) {
    const from = Math.floor(b * per), to = Math.max(from + 1, Math.floor((b + 1) * per));
    let peak = 0;
    for (const ch of pcm.channels) for (let i = from; i < to; i++) { const a = Math.abs(ch[i] ?? 0); if (a > peak) peak = a; }
    peaks.push(Math.min(1, peak));
  }
  return peaks;
}

/** §15.3 — `solo_take__01m32s-02m17s.wav`. */
export function clipFileName(sourceName: string, startSeconds: number, endSeconds: number): string {
  const base = sourceName.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 80) || 'clip';
  const t = (s: number) => { const r = Math.round(s); return `${String(Math.floor(r / 60)).padStart(2, '0')}m${String(r % 60).padStart(2, '0')}s`; };
  return `${base}__${t(startSeconds)}-${t(endSeconds)}.wav`;
}

export async function sha256Of(bytes: Uint8Array): Promise<string> {
  const view = new Uint8Array(bytes);
  const digest = await crypto.subtle.digest('SHA-256', view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** §15.3 — everything the derivative must carry. */
export interface MaterializedClip {
  fileName: string;
  wav: Uint8Array;
  clipSha256: string;
  sourceSha256: string;
  sourceName: string;
  sourceFormat: string;
  fullDurationSeconds: number;
  startMs: number;
  endMs: number;
  selectedDurationSeconds: number;
  normalizedFormat: 'wav-pcm16';
  sampleRate: number;
  channels: number;
  materializer: 'web-audio' | 'pcm-wav-passthrough';
}

/**
 * §15.1/§15.3 — the whole local path, decode injected. Returns the bytes and
 * the provenance; the CALLER writes the file through the contained workspace
 * (`materializeClipToWorkspace`), which is what turns a path into a file.
 */
export async function materializeClip(args: {
  sourceBytes: Uint8Array; sourceName: string; sourceFormat: string;
  startSeconds: number; endSeconds: number;
  decoder: AudioDecoder | null | undefined;
}): Promise<MaterializedClip> {
  const pcm = await decodeToPcm(args.sourceBytes, args.decoder, args.sourceFormat);
  const start = Math.max(0, Math.min(args.startSeconds, pcm.durationSeconds));
  const end = Math.max(start, Math.min(args.endSeconds, pcm.durationSeconds));
  const sliced = sliceSamples(pcm, start, end);
  const wav = encodeWav16(sliced);
  const [clipSha256, sourceSha256] = await Promise.all([sha256Of(wav), sha256Of(args.sourceBytes)]);
  return {
    fileName: clipFileName(args.sourceName, start, end),
    wav, clipSha256, sourceSha256,
    sourceName: args.sourceName, sourceFormat: args.sourceFormat,
    fullDurationSeconds: pcm.durationSeconds,
    startMs: Math.round(start * 1000), endMs: Math.round(end * 1000),
    selectedDurationSeconds: sliced.durationSeconds,
    normalizedFormat: 'wav-pcm16', sampleRate: pcm.sampleRate, channels: pcm.channels.length,
    materializer: 'web-audio',
  };
}

/** Base64 without blowing the call stack on large buffers. */
export function bytesToBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function base64ToBytes(b64: string): Uint8Array {
  const raw = atob(b64); const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
