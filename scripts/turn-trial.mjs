// ── scripts/turn-trial.mjs (v6.8.8.4 Gate A4) — the Smart Turn trial: a measurement, never part of how TIA listens ──
//
//   npm run turn:setup             once: Ty downloads the model (house rule 5; scripts/turn-setup.mjs)
//   npm run turn:trial -- on       the switch on: LocAI Voice keeps the last 8 s of input and writes a clip at each close
//   npm run turn:trial             score the clips, print the counts, delete the clips and turn the switch off
//   npm run turn:trial -- off      the switch off (and the clips deleted) without scoring
//
// Each clip is .locai/tai/turn-trial/<close time ms>-<turn id>.wav (16 kHz mono, written by LocAI Voice, TurnTrial.swift).
// For each, the Smart Turn model says whether the speaker had finished; LocAI Voice's event log (the launcher's
// /tai/speech/voice-log, times and counts) says what Ty actually did next: did a new recognizer result arrive within 3 s of
// the close? It prints numbers only. The clips never leave the Mac and are deleted after scoring. Needs LocAI running.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TURN_MODEL, turnModelPath } from './turn-setup.mjs';

export const KEPT_TALKING_MS = 3000;
export const trialDir = (root) => join(root, '.locai', 'tai', 'turn-trial');
const switchFile = (root) => join(trialDir(root), 'enabled');

/** Pure: a clip's close time and turn id from its file name, or null. */
export function clipOf(name) {
  const m = /^(\d{10,16})-([A-Za-z0-9-]{1,40})\.wav$/.exec(name);
  return m ? { at: Number(m[1]), turnId: m[2] } : null;
}
/** Pure: a 16-bit PCM mono WAV's samples as floats (−1…1), or null when it is not one. */
export function wavSamples(buf) {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return null;
  let o = 12, fmt = null;
  while (o + 8 <= buf.length) {
    const id = buf.toString('ascii', o, o + 4), size = buf.readUInt32LE(o + 4), body = o + 8;
    if (id === 'fmt ') fmt = { channels: buf.readUInt16LE(body + 2), rate: buf.readUInt32LE(body + 4), bits: buf.readUInt16LE(body + 14) };
    if (id === 'data' && fmt && fmt.channels === 1 && fmt.bits === 16) {
      const n = Math.floor(Math.min(size, buf.length - body) / 2), out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(body + i * 2) / 32768;
      return { rate: fmt.rate, samples: out };
    }
    o = body + size + (size % 2);
  }
  return null;
}
/** Pure: the last 8 s, zeros in front when shorter (Smart Turn judges the end of the speech). */
export function lastEightSeconds(samples, rate = 16000) {
  const n = 8 * rate;
  if (samples.length >= n) return samples.slice(samples.length - n);
  const out = new Float32Array(n); out.set(samples, n - samples.length); return out;
}
/** Pure: did Ty keep talking after this close? A recognizer result within KEPT_TALKING_MS after it (any turn). */
export function keptTalking(events, closeAt) {
  return events.some((e) => e?.kind === 'result' && e.at > closeAt && e.at - closeAt <= KEPT_TALKING_MS);
}
/** Pure: the close event for a clip (same turn id, nearest time within 2 s), or null. */
export function closeFor(events, clip) {
  const c = events.filter((e) => e?.kind === 'close' && e.turnId === clip.turnId && Math.abs(e.at - clip.at) <= 2000);
  return c.sort((a, b) => Math.abs(a.at - clip.at) - Math.abs(b.at - clip.at))[0] ?? null;
}
/** Pure: the trial's counts. `rows`: [{ complete: probability 0…1, kept: boolean, ms }]. The model "would hold" a close
 *  when it reads the speaker as not finished (complete < 0.5). */
export function trialCounts(rows) {
  const scored = rows.filter((r) => Number.isFinite(r.complete));
  const kept = scored.filter((r) => r.kept), done = scored.filter((r) => !r.kept);
  const ms = scored.map((r) => r.ms).filter(Number.isFinite).sort((a, b) => a - b);
  return { closesScored: scored.length, closesWhereHeKeptTalking: kept.length, modelWouldHaveHeld: kept.filter((r) => r.complete < 0.5).length,
    closesModelWouldDelayWrongly: done.filter((r) => r.complete < 0.5).length, scoringMedianMs: ms.length ? ms[Math.floor(ms.length / 2)] : null };
}

async function scorer(modelPath) {
  const ort = (await import('onnxruntime-node')).default ?? (await import('onnxruntime-node'));
  const { WhisperFeatureExtractor } = await import('@huggingface/transformers');
  const session = await ort.InferenceSession.create(modelPath);
  const fe = new WhisperFeatureExtractor({ feature_size: 80, sampling_rate: 16000, hop_length: 160, chunk_length: 8, n_fft: 400, padding_value: 0, return_attention_mask: false, do_normalize: true, n_samples: 128000, nb_max_frames: 800 });
  const input = session.inputNames[0], output = session.outputNames[0];
  return async (samples) => {
    const t0 = performance.now();
    const f = await fe(lastEightSeconds(samples), { max_length: 128000 });
    const out = await session.run({ [input]: new ort.Tensor('float32', f.input_features.data, f.input_features.dims) });
    const v = Number(out[output].data[0]);
    return { complete: v >= 0 && v <= 1 ? v : 1 / (1 + Math.exp(-v)), ms: Math.round(performance.now() - t0) };
  };
}
function clearClips(root) {
  const dir = trialDir(root); let n = 0;
  if (existsSync(dir)) for (const f of readdirSync(dir)) if (f.endsWith('.wav')) { rmSync(join(dir, f), { force: true }); n++; }
  return n;
}

export async function main({ root, args = process.argv.slice(2), log = console.log, fetchImpl = fetch } = {}) {
  const verb = args[0] ?? 'score', dir = trialDir(root);
  if (verb === 'on') {
    mkdirSync(dir, { recursive: true, mode: 0o700 }); chmodSync(dir, 0o700); writeFileSync(switchFile(root), 'on\n', { mode: 0o600 });
    log('The turn trial is ON. Start a new voice conversation (it takes effect when the microphone starts). Run `npm run turn:trial` afterwards.');
    return 0;
  }
  if (verb === 'off') { rmSync(switchFile(root), { force: true }); log(`The turn trial is OFF. Deleted ${clearClips(root)} clip(s).`); return 0; }
  if (verb !== 'score') { log('Use: npm run turn:trial [-- on | off]'); return 2; }
  const modelPath = turnModelPath(root);
  if (!existsSync(modelPath)) { log(`The turn model is not installed. Run: npm run turn:setup (${TURN_MODEL.file}).`); return 1; }
  const clips = existsSync(dir) ? readdirSync(dir).map((f) => ({ f, c: clipOf(f) })).filter((x) => x.c) : [];
  if (!clips.length) { log('No clips. Turn the trial on (npm run turn:trial -- on), start a new voice conversation, and talk first.'); return 1; }
  const from = Math.min(...clips.map((x) => x.c.at)) - 60_000;
  let events;
  try {
    const r = await fetchImpl(`http://127.0.0.1:8890/tai/speech/voice-log?from=${from}&to=${Date.now()}`, { headers: { 'x-locai-client': 'locai-app' } });
    events = (await r.json()).events;
    if (!Array.isArray(events)) throw new Error('no events');
  } catch { log('LocAI is not answering, so what happened after each close cannot be read. Start LocAI (npm run dev) and run this again; the clips are kept.'); return 1; }
  let score;
  try { score = await scorer(modelPath); } catch (e) { log(`The turn model did not load: ${String(e?.message ?? e).slice(0, 200)}. The clips are kept.`); return 1; }
  const rows = [];
  let unmatched = 0;
  for (const { f, c } of clips) {
    const close = closeFor(events, c);
    if (!close) { unmatched++; continue; }
    const wav = wavSamples(readFileSync(join(dir, f)));
    if (!wav || wav.rate !== 16000) { unmatched++; continue; }
    rows.push({ ...(await score(wav.samples)), kept: keptTalking(events, close.at) });
  }
  const m = trialCounts(rows);
  log(`closes scored: ${m.closesScored}`);
  log(`closes where you kept talking within ${KEPT_TALKING_MS / 1000} s: ${m.closesWhereHeKeptTalking}`);
  log(`of those, the model would have held: ${m.modelWouldHaveHeld}`);
  log(`closes the model would have delayed wrongly: ${m.closesModelWouldDelayWrongly}`);
  log(`scoring time (median): ${m.scoringMedianMs ?? 'n/a'} ms`);
  if (unmatched) log(`clips with no matching close in the log: ${unmatched}`);
  rmSync(switchFile(root), { force: true });
  log(`Deleted ${clearClips(root)} clip(s). The trial is now off.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  process.exitCode = await main({ root });
}
