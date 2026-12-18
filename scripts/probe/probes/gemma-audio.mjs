// ── scripts/probe/probes/gemma-audio.mjs (v6.8.8.9 session 7, Gate A3) — Gemma hears a clip, measured only ──
//
// Ty, 12-18: Gemma's audio input comes into v6.8.8.9; this measures it, and a conversation does not use it yet. Run with
// `--only gemma-audio --model gemma4-e4b` (stage replay-1). The recordings are made on his Mac at run time with macOS's own
// `say` and `afconvert`, from made-up sentences and twenty made-up names, kept in the probe's own temp folder and removed at
// its end. No private-cloud call, $0. Numbers only on the receipt:
//   - seconds to her first word with a 5, 15 and 30 s clip, against the same words as text;
//   - MLX peak memory with a clip;
//   - cached prompt tokens on a second turn, with and without a clip;
//   - made-up names she gets right of twenty, from the sound alone;
//   - the same sentence as a statement and as a question, told apart, of ten.
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localStream, withSeatQwen } from './replay-readers-lib.mjs';

const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const runCmd = (cmd, args) => new Promise(resolve => execFile(cmd, args, { timeout: 60000 }, (err) => resolve({ ok: !err })));

/** Twenty made-up names (no real person). */
export const AUDIO_NAMES = Object.freeze(['Orlavin', 'Teskoury', 'Brimwell', 'Quenta', 'Dovrasa', 'Halvick', 'Merrowyn', 'Pelzaro', 'Tindrel', 'Vossamy',
  'Kelbrook', 'Ostriel', 'Farnaby', 'Lusenko', 'Ambrin', 'Corvaleth', 'Yarrowby', 'Nesbitha', 'Gildemar', 'Prawlin']);
/** Ten made-up sentences, each said as a statement and as a question. */
export const AUDIO_PAIRS = Object.freeze(['The train leaves at noon', 'The bakery opens early on Sundays', 'You moved the blue chair', 'The garden needs water today',
  'The letter came this morning', 'We are meeting at the library', 'The kettle is already on', 'You finished the puzzle', 'The lake froze last night', 'The parcel went to the wrong door']);
/** Made-up words for the 5, 15 and 30 s clips (about 180 words a minute). */
const FILL = 'The lighthouse keeper counted the boats each evening, wrote their names in a green book, and walked the cliff path home past the orchard, where the pears were nearly ripe and the wind smelled of salt and cut grass.';
export const AUDIO_LENGTHS = Object.freeze([{ seconds: 5, words: 14 }, { seconds: 15, words: 42 }, { seconds: 30, words: 84 }]);
const wordsOf = (n) => { const w = FILL.split(/\s+/); return Array.from({ length: n }, (_, i) => w[i % w.length]).join(' ').replace(/[,.]$/, '') + '.'; };

/** A recorded clip's seconds from its 16 kHz mono 16-bit WAV size. Pure. */
export const wavSeconds = (bytes) => Math.max(0, (bytes - 44) / 32000);
/** The answer's letters, for a name. Pure. */
const letters = (s) => String(s ?? '').toLowerCase().replace(/[^a-z]/g, '');
/** Is a name heard right: her answer holds its letters. Pure. */
export const nameRight = (answer, name) => letters(answer).includes(letters(name));
/** Her answer read as "question" or "statement" (or neither). Pure. */
export const toldAs = (answer) => { const a = String(answer ?? '').toLowerCase(); const q = a.includes('question'), s = a.includes('statement'); return q && !s ? 'question' : s && !q ? 'statement' : null; };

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
  const record = async (text) => {
    const n = ++seq, aiff = join(dir, `c${n}.aiff`), wav = join(dir, `c${n}.wav`);
    if (!(await sh('say', ['-r', '180', '-o', aiff, text])).ok) return null;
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
      // 3. Twenty made-up names from the sound alone.
      let names = 0;
      for (const [i, name] of AUDIO_NAMES.entries()) {
        const clip = await record(`The guest's name is ${name}.`);
        const r = clip ? await ask(ctx, `name${i}`, [system, { role: 'user', content: 'Spell the name you hear. Reply with the name only.' }], clip) : { ok: false };
        m.audioAsked++; if (!r.ok) m.audioFailed++; else if (nameRight(r.text, name)) names++;
      }
      m.namesRight = names; m.namesAsked = AUDIO_NAMES.length;
      // 4. The same sentence as a statement and as a question, told apart.
      let apart = 0;
      for (const [i, s] of AUDIO_PAIRS.entries()) {
        const q = 'Is what you hear a question or a statement? Reply with one word: question or statement.';
        const a = await record(`${s}.`), b = await record(`${s}?`);
        const ra = a ? await ask(ctx, `pair${i}s`, [system, { role: 'user', content: q }], a) : { ok: false };
        const rb = b ? await ask(ctx, `pair${i}q`, [system, { role: 'user', content: q }], b) : { ok: false };
        m.audioAsked += 2; m.audioFailed += (ra.ok ? 0 : 1) + (rb.ok ? 0 : 1);
        if (ra.ok && rb.ok && toldAs(ra.text) === 'statement' && toldAs(rb.text) === 'question') apart++;
      }
      m.pairsToldApart = apart; m.pairsAsked = AUDIO_PAIRS.length;
      say(ctx, `  gemma-audio: first word ${AUDIO_LENGTHS.map(L => `${L.seconds} s clip ${m[`clip${L.seconds}FirstMs`]} ms / text ${m[`text${L.seconds}FirstMs`]} ms`).join(', ')}; peak ${m.clipPeakGb} GB; second turn cached ${m.secondTurnCachedWithClip} with a clip, ${m.secondTurnCachedWithoutClip} without; names ${names}/20; told apart ${apart}/10.`);
      return { status: 'pass', code: 'MEASURED', metrics: m };
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
