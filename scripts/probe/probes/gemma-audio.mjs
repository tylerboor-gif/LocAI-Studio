// ── scripts/probe/probes/gemma-audio.mjs (v6.8.8.9 session 7, Gate A3) — Gemma hears a clip, measured only ──
//
// Ty, 12-18: Gemma's audio input comes into v6.8.8.9; this measures it, and a conversation does not use it yet. Run with
// `--only gemma-audio --model gemma4-e4b` (stage replay-1). The recordings are made on his Mac at run time with macOS's own
// `say` and `afconvert`, from made-up sentences, kept in the probe's own temp folder and removed at
// its end. No private-cloud call, $0. Numbers only on the receipt (v6.8.8.9 session 8, A1: a fair measure):
//   - seconds to her first word with a 5, 15 and 30 s clip, against the same words as text;
//   - MLX peak memory with a clip;
//   - cached prompt tokens on a second turn, with and without a clip;
//   - twenty made-up sentences of ordinary words, each with one common first name and one city, ten in each of two macOS voices;
//     she writes what was said: the share of each sentence's words she got (averaged, percent), the names right of twenty and the cities right of twenty.
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localStream, withSeatQwen } from './replay-readers-lib.mjs';

const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const runCmd = (cmd, args) => new Promise(resolve => execFile(cmd, args, { timeout: 60000 }, (err) => resolve({ ok: !err })));

/** Twenty common first names and twenty real cities, each in exactly one made-up sentence below. */
export const AUDIO_NAMES = Object.freeze(['Maria', 'James', 'Linda', 'Robert', 'Susan', 'David', 'Karen', 'Michael', 'Emily', 'Daniel',
  'Laura', 'Peter', 'Sarah', 'Thomas', 'Anna', 'Mark', 'Julia', 'Paul', 'Nancy', 'Henry']);
export const AUDIO_CITIES = Object.freeze(['Denver', 'Boston', 'Chicago', 'Seattle', 'Austin', 'Portland', 'Atlanta', 'Phoenix', 'Dallas', 'Miami',
  'Houston', 'Nashville', 'Sacramento', 'Orlando', 'Detroit', 'Tucson', 'Memphis', 'Omaha', 'Madison', 'Raleigh']);
const FRAMES = Object.freeze([
  (n, c) => `Ask ${n} to bring the blue folder to ${c} on Friday.`, (n, c) => `${n} left the green umbrella on the train to ${c}.`,
  (n, c) => `Please tell ${n} that the museum in ${c} opens early.`, (n, c) => `${n} wants to visit the old bakery in ${c} next week.`,
  (n, c) => `We should send ${n} a postcard from ${c} soon.`]);
/** Twenty made-up sentences: one name and one city each (the i-th of each list). */
export const AUDIO_SENTENCES = Object.freeze(AUDIO_NAMES.map((name, i) => Object.freeze({ name, city: AUDIO_CITIES[i], text: FRAMES[i % FRAMES.length](name, AUDIO_CITIES[i]) })));
/** Two voices `say -v` commonly lists on a Mac; a missing one falls back to the default voice. */
export const AUDIO_VOICES = Object.freeze(['Samantha', 'Daniel']);
/** Made-up words for the 5, 15 and 30 s clips (about 180 words a minute). */
const FILL = 'The lighthouse keeper counted the boats each evening, wrote their names in a green book, and walked the cliff path home past the orchard, where the pears were nearly ripe and the wind smelled of salt and cut grass.';
export const AUDIO_LENGTHS = Object.freeze([{ seconds: 5, words: 14 }, { seconds: 15, words: 42 }, { seconds: 30, words: 84 }]);
const wordsOf = (n) => { const w = FILL.split(/\s+/); return Array.from({ length: n }, (_, i) => w[i % w.length]).join(' ').replace(/[,.]$/, '') + '.'; };

/** A recorded clip's seconds from its 16 kHz mono 16-bit WAV size. Pure. */
export const wavSeconds = (bytes) => Math.max(0, (bytes - 44) / 32000);
/** The words of a text: lower case, letters and digits only, punctuation dropped. Pure. */
export const wordsOfText = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
/** The share (0..1) of the expected sentence's words that she wrote. Compared as a bag (order ignored; a word counts once per time it was said),
 *  case- and punctuation-insensitive, so an extra word she added costs nothing and a missing one costs its share. Pure. */
export function wordScore(answer, expected) {
  const want = wordsOfText(expected); if (!want.length) return 0;
  const have = new Map(); for (const w of wordsOfText(answer)) have.set(w, (have.get(w) ?? 0) + 1);
  let got = 0; for (const w of want) { const k = have.get(w) ?? 0; if (k > 0) { got++; have.set(w, k - 1); } }
  return got / want.length;
}
/** Is a name (or city) heard right: her answer holds it as a whole word, case- and punctuation-insensitive. Pure. */
export const wordRight = (answer, word) => wordsOfText(answer).includes(wordsOfText(word).join(' ')) || (wordsOfText(word).length > 1 && wordsOfText(answer).join(' ').includes(wordsOfText(word).join(' ')));

/** One generate through the launcher, read as text and numbers. */
async function ask(ctx, id, messages, clip) {
  const r = await localStream(ctx, 'generate', { requestId: `gemma-audio-${id}-${Date.now().toString(36)}`, temperature: 0, maxTokens: 40, messages, ...(clip ? { audio: { format: 'wav', data: clip.toString('base64') } } : {}) });
  if (!r.ok) { let code = `http-${r.status}`; try { const j = JSON.parse(r.text); code = String(j?.error?.code ?? j?.code ?? code).slice(0, 40); } catch { /* not JSON */ } return { ok: false, code }; }
  let text = '', m = {}, failed = null;
  for (const line of r.text.split('\n')) {
    if (!line.trim()) continue;
    let j; try { j = JSON.parse(line); } catch { continue; }
    if (j.type === 'text' && typeof j.text === 'string') text += j.text;
    if (j.type === 'metrics') m = { ...m, ...j };
    if (j.type === 'completed') m = { ...m, ...(j.metrics ?? {}) };
    if (j.type === 'error') failed = String(j.code ?? 'error');
  }
  if (failed) return { ok: false, code: failed };
  const n = (v) => (Number.isFinite(v) ? v : null);
  return { ok: true, text: text.trim(), firstMs: n(m.firstGeneratedTokenMs), cached: n(m.cachedPromptTokens) ?? 0, peakGb: n(m.mlxPeakMemoryGb) };
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const sh = ctx.run ?? runCmd, dir = mkdtempSync(join(ctx.tmpRoot ?? tmpdir(), 'locai-gemma-audio-'));
  /** A made-up sentence recorded as a clip: `say` to AIFF, `afconvert` to 16 kHz mono 16-bit WAV. */
  let seq = 0;
  const missing = new Set();   // voices `say` did not have: the default voice is used for them
  const record = async (text, voice) => {
    const n = ++seq, aiff = join(dir, `c${n}.aiff`), wav = join(dir, `c${n}.wav`);
    let said = false;
    if (voice && !missing.has(voice)) { said = (await sh('say', ['-v', voice, '-r', '180', '-o', aiff, text])).ok; if (!said) missing.add(voice); }
    if (!said && !(await sh('say', ['-r', '180', '-o', aiff, text])).ok) return null;
    if (!(await sh('afconvert', ['-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', aiff, wav])).ok) return null;
    try { const b = readFileSync(wav); return statSync(wav).size > 44 ? b : null; } catch { return null; }
  };
  try {
    return await withSeatQwen(ctx, 'audio', async () => {
      const m = { audioAsked: 0, audioFailed: 0 };
      const system = { role: 'system', content: 'You are a helpful assistant. Answer in one short sentence.' };
      // 1. First word: a clip against the same words as text.
      for (const L of AUDIO_LENGTHS) {
        const words = wordsOf(L.words), clip = await record(words);
        if (!clip) return { status: 'not-run', code: 'RECORDING_FAILED', metrics: m };
        m[`clip${L.seconds}Seconds`] = Math.round(wavSeconds(clip.length) * 10) / 10;
        const heard = await ask(ctx, `len${L.seconds}a`, [system, { role: 'user', content: 'What is this about?' }], clip);
        const read = await ask(ctx, `len${L.seconds}t`, [system, { role: 'user', content: `What is this about? ${words}` }], null);
        m.audioAsked += 2; m.audioFailed += (heard.ok ? 0 : 1) + (read.ok ? 0 : 1);
        if (!heard.ok && L.seconds === 5) return { status: 'not-run', code: `AUDIO_${String(heard.code).toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`, metrics: m };
        m[`clip${L.seconds}FirstMs`] = heard.firstMs ?? -1; m[`text${L.seconds}FirstMs`] = read.firstMs ?? -1;
        m.clipPeakGb = Math.max(m.clipPeakGb ?? 0, heard.peakGb ?? 0);
      }
      // 2. A second turn's cached prompt tokens, with and without a clip.
      const turn1 = [system, { role: 'user', content: 'Tell me about lighthouses in one sentence.' }];
      const first = await ask(ctx, 'cache1', turn1, null);
      const history = [...turn1, { role: 'assistant', content: first.ok ? first.text : 'They guide ships.' }];
      const short = await record(wordsOf(14));
      const withClip = await ask(ctx, 'cache2a', [...history, { role: 'user', content: 'And what about this?' }], short);
      const withoutClip = await ask(ctx, 'cache2t', [...history, { role: 'user', content: `And what about this? ${wordsOf(14)}` }], null);
      m.audioAsked += 3; m.secondTurnCachedWithClip = withClip.ok ? withClip.cached : -1; m.secondTurnCachedWithoutClip = withoutClip.ok ? withoutClip.cached : -1;
      // 3. Twenty made-up sentences, ten in each voice (a sentence once): she writes what was said.
      let names = 0, cities = 0, share = 0;
      for (const [i, sent] of AUDIO_SENTENCES.entries()) {
        const clip = await record(sent.text, AUDIO_VOICES[i % AUDIO_VOICES.length]);
        const r = clip ? await ask(ctx, `sent${i}`, [system, { role: 'user', content: 'Write exactly what was said. Reply with the sentence only.' }], clip) : { ok: false };
        m.audioAsked++; if (!r.ok) { m.audioFailed++; continue; }
        share += wordScore(r.text, sent.text); if (wordRight(r.text, sent.name)) names++; if (wordRight(r.text, sent.city)) cities++;
      }
      m.wordsPercent = Math.round((share / AUDIO_SENTENCES.length) * 1000) / 10;
      m.namesRight = names; m.namesAsked = AUDIO_SENTENCES.length; m.citiesRight = cities; m.citiesAsked = AUDIO_SENTENCES.length;
      m.voicesMissing = missing.size;   // how many of the two voices fell back to the default (a number only)
      say(ctx, `  gemma-audio: first word ${AUDIO_LENGTHS.map(L => `${L.seconds} s clip ${m[`clip${L.seconds}FirstMs`]} ms / text ${m[`text${L.seconds}FirstMs`]} ms`).join(', ')}; peak ${m.clipPeakGb} GB; second turn cached ${m.secondTurnCachedWithClip} with a clip, ${m.secondTurnCachedWithoutClip} without; words ${m.wordsPercent}%; names ${names}/20; cities ${cities}/20; voices missing ${m.voicesMissing}.`);
      return { status: 'pass', code: 'MEASURED', metrics: m };
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
