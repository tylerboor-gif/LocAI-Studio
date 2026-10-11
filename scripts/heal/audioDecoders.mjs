/**
 * scripts/heal/audioDecoders.mjs (v6.6.6.1) — THE REAL DECODE CONTRACT.
 *
 * ⚠️ WHAT THIS REPLACES. An earlier version of the CDA audio fallback required
 * an acquired package to export `decodeToPcm(bytes, format)`. No package does.
 * That contract was invented, real package names were listed against it, and
 * the fixture passed because its fake acquirer honoured the invention. The
 * approval button would have acquired a real package and then refused it.
 *
 * These are the ACTUAL APIs, verified against the published packages:
 *
 *   @wasm-audio-decoders/flac  →  new FLACDecoder()      → await .ready
 *   ogg-opus-decoder           →  new OggOpusDecoder()   → await .ready
 *   mpg123-decoder             →  new MPEGDecoder()      → await .ready
 *
 *   await decoder.decodeFile(Uint8Array)
 *     → { channelData: Float32Array[], samplesDecoded, sampleRate, bitDepth, errors }
 *   decoder.free()
 *
 * All three are the same family and share that shape, which is why the adapter
 * below is one function rather than three.
 */

/**
 * The only media tools acquisition may fetch for audio, per format.
 * `className` is the named export the adapter constructs — a real export of a
 * real package, not a convention this project wishes existed.
 */
export const APPROVED_MEDIA_TOOLS = {
  flac: { name: '@wasm-audio-decoders/flac', version: '0.2.3', className: 'FLACDecoder', ecosystem: 'npm', registry: 'registry.npmjs.org' },
  ogg: { name: 'ogg-opus-decoder', version: '1.6.16', className: 'OggOpusDecoder', ecosystem: 'npm', registry: 'registry.npmjs.org' },
  opus: { name: 'ogg-opus-decoder', version: '1.6.16', className: 'OggOpusDecoder', ecosystem: 'npm', registry: 'registry.npmjs.org' },
  mp3: { name: 'mpg123-decoder', version: '1.0.4', className: 'MPEGDecoder', ecosystem: 'npm', registry: 'registry.npmjs.org' },
};

export function approvedMediaTool(format) {
  return APPROVED_MEDIA_TOOLS[String(format || '').toLowerCase()] ?? null;
}

/**
 * Drive an acquired decoder through its real API.
 *
 * `mod` is the loaded package namespace. The class is looked up by the name the
 * package actually exports; a package that does not export it is refused by
 * name rather than by a vague contract error, so the owner can see exactly what
 * was wrong with the thing they approved.
 */
export async function decodeWithApprovedTool(mod, tool, bytes) {
  const Ctor = mod?.[tool.className] ?? mod?.default?.[tool.className];
  if (typeof Ctor !== 'function') {
    throw new Error(`${tool.name} does not export ${tool.className}; nothing was decoded.`);
  }
  const decoder = new Ctor();
  try {
    if (decoder.ready && typeof decoder.ready.then === 'function') await decoder.ready;
    const result = await decoder.decodeFile(bytes);
    const channels = Array.isArray(result?.channelData) ? result.channelData : [];
    const sampleRate = Number(result?.sampleRate) || 0;
    if (!channels.length || !sampleRate || !Number(result?.samplesDecoded)) {
      const why = Array.isArray(result?.errors) && result.errors.length ? `: ${result.errors[0]?.message ?? result.errors[0]}` : '';
      throw new Error(`${tool.name} decoded no audio from this file${why}.`);
    }
    return { channels, sampleRate, samplesDecoded: Number(result.samplesDecoded) };
  } finally {
    try { decoder.free?.(); } catch { /* the decode already succeeded or failed on its own terms */ }
  }
}

/** Frame-exact cut + 16-bit PCM WAV, identical to the browser path's encoder. */
export function cutToWav(pcm, startSeconds, endSeconds) {
  const first = Math.max(0, Math.round(startSeconds * pcm.sampleRate));
  const last = Math.max(first, Math.round(endSeconds * pcm.sampleRate));
  const frames = Math.min(last, pcm.channels[0].length) - first;
  if (frames <= 0) throw new Error('The selected range is empty after decoding.');
  const blockAlign = pcm.channels.length * 2;
  const wav = Buffer.alloc(44 + frames * blockAlign);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + frames * blockAlign, 4); wav.write('WAVE', 8);
  wav.write('fmt ', 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(pcm.channels.length, 22);
  wav.writeUInt32LE(pcm.sampleRate, 24); wav.writeUInt32LE(pcm.sampleRate * blockAlign, 28);
  wav.writeUInt16LE(blockAlign, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(frames * blockAlign, 40);
  let at = 44;
  for (let i = 0; i < frames; i++) {
    for (const ch of pcm.channels) {
      const v = Math.max(-1, Math.min(1, ch[first + i] ?? 0));
      wav.writeInt16LE(Math.round(v < 0 ? v * 0x8000 : v * 0x7fff), at); at += 2;
    }
  }
  return wav;
}
