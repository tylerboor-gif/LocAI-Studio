// ── scripts/tai-store/voices.mjs (v6.8.6.1 Gate E) — TAI's saved voices, on this Mac only ──
//
// A saved voice is a short reference clip and its EXACT transcript, kept together (the Qwen3-TTS Base model clones a
// voice from both). `.locai/tai/voices/<id>/ref.wav` + `meta.json`, owned by the launcher beside TAI's calibration and
// appearance files. Small, and never expiring: only the owner deletes one. Storing the clip and the text together under
// a fresh id is what avoids VoiceDesign's overwrite-prone `audio_000.wav` (the owner hit that by hand).
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

export const voicesDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'voices');
export const VOICE_LIMITS = Object.freeze({ maxClipBytes: 8 * 1024 * 1024, maxRefTextChars: 600, maxNameChars: 60, maxVoices: 50, minClipSec: 1, maxClipSec: 45 });
const ORIGINS = new Set(['designed', 'imported', 'recorded']);
const ID = /^v-[0-9a-f]{12}$/;

/** WAV facts from the header (PCM or float), or an error string. The clip must be a real WAV of 1–45 s. */
export function wavFacts(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return { error: 'The clip is not a WAV file.' };
  let off = 12, fmt = null, dataBytes = null;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4), size = buf.readUInt32LE(off + 4);
    if (size > buf.length - off - 8) return { error: 'The WAV file is truncated.' };
    if (id === 'fmt ' && size < 16) return { error: 'The WAV format header is truncated.' };
    if (id === 'fmt ') fmt = { format: buf.readUInt16LE(off + 8), channels: buf.readUInt16LE(off + 10), sampleRate: buf.readUInt32LE(off + 12), bits: buf.readUInt16LE(off + 22) };
    if (id === 'data') { dataBytes = Math.min(size, buf.length - off - 8); break; }
    off += 8 + size + (size % 2);
  }
  if (fmt && (![1, 3].includes(fmt.format) || ![8, 16, 24, 32].includes(fmt.bits) || fmt.channels > 2 || fmt.sampleRate > 192000)) return { error: 'Use a PCM or float WAV with one or two channels.' };
  if (!fmt || dataBytes == null || !fmt.sampleRate || !fmt.channels || !fmt.bits) return { error: 'The WAV file has no audio data.' };
  const durationSec = dataBytes / (fmt.sampleRate * fmt.channels * (fmt.bits / 8));
  return { ...fmt, durationSec };
}

export function createVoiceStore({ dir, now = () => Date.now() }) {
  const ensure = () => mkdirSync(dir, { recursive: true });
  const metaOf = (id) => { try { return JSON.parse(readFileSync(join(dir, id, 'meta.json'), 'utf8')); } catch { return null; } };
  function list() {
    if (!existsSync(dir)) return [];
    return readdirSync(dir).filter(id => ID.test(id)).map(metaOf).filter(Boolean).sort((a, b) => a.createdAt - b.createdAt);
  }
  /** Save a clip and its exact transcript. Validates everything; writes atomically (a temp folder renamed into place). */
  function save({ name, origin, refText, audio }) {
    const n = String(name ?? '').trim(), t = String(refText ?? '').trim();
    if (!n || n.length > VOICE_LIMITS.maxNameChars) return { error: `A voice needs a name (1–${VOICE_LIMITS.maxNameChars} characters).` };
    if (!ORIGINS.has(origin)) return { error: 'origin must be designed, imported or recorded.' };
    if (!t) return { error: 'Enter the clip’s exact transcript: cloning uses the clip and its words together.' };
    if (t.length > VOICE_LIMITS.maxRefTextChars) return { error: `The transcript is longer than ${VOICE_LIMITS.maxRefTextChars} characters; use a shorter clip.` };
    if (!Buffer.isBuffer(audio) || audio.length > VOICE_LIMITS.maxClipBytes) return { error: 'The clip must be a WAV file under 8 MB.' };
    const f = wavFacts(audio);
    if (f.error) return { error: f.error };
    if (f.durationSec < VOICE_LIMITS.minClipSec || f.durationSec > VOICE_LIMITS.maxClipSec) return { error: `The clip is ${f.durationSec.toFixed(1)} s; use 1–45 s of clear speech.` };
    if (list().length >= VOICE_LIMITS.maxVoices) return { error: 'There are already 50 saved voices; delete one first.' };
    ensure();
    const id = `v-${randomBytes(6).toString('hex')}`, tmp = join(dir, `.tmp-${id}`);
    const meta = { id, name: n, origin, refText: t, createdAt: now(), durationSec: Math.round(f.durationSec * 100) / 100, sampleRate: f.sampleRate, channels: f.channels, bytes: audio.length };
    mkdirSync(tmp, { recursive: true });
    writeFileSync(join(tmp, 'ref.wav'), audio); writeFileSync(join(tmp, 'meta.json'), JSON.stringify(meta, null, 2));
    renameSync(tmp, join(dir, id));
    return { voice: meta };
  }
  function rename(id, name) {
    const m = ID.test(id) ? metaOf(id) : null, n = String(name ?? '').trim();
    if (!m) return { error: 'No such voice.' };
    if (!n || n.length > VOICE_LIMITS.maxNameChars) return { error: 'A voice needs a name.' };
    const next = { ...m, name: n };
    writeFileSync(join(dir, id, 'meta.json'), JSON.stringify(next, null, 2));
    return { voice: next };
  }
  function remove(id) {
    if (!ID.test(id) || !metaOf(id)) return { error: 'No such voice.' };
    rmSync(join(dir, id), { recursive: true, force: true });
    return { ok: true };
  }
  const get = (id) => (ID.test(id) ? metaOf(id) : null);
  const clipPath = (id) => join(dir, id, 'ref.wav');
  const clip = (id) => { try { return readFileSync(clipPath(id)); } catch { return null; } };
  return { list, save, rename, remove, get, clipPath, clip, dir };
}
