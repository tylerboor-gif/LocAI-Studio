// ── scripts/smart-turn.mjs (v6.8.8.6 session 3, Gate C1) — Smart Turn in the close, scored in the launcher ──────────────
// Before: Smart Turn was a measurement only (scripts/turn-trial.mjs). Now, while Ty's switch is on (the default), LocAI
// Voice asks before it closes a turn: it sends the last 8 s it heard as a `turnScoreAsk` broker event; this module scores
// it with the same model and code the trial uses (onnxruntime-node on the CPU, Whisper features) and the launcher answers
// with the `turnScore` op. A "not finished" score holds the close (LocAI Voice: until new speech, or SMART_TURN_HOLD_MS).
// LocAI Voice waits at most SMART_TURN_WAIT_MS for the answer and closes as before when none comes. GATE_C.md has the design.
//   · the model is Ty's pinned file from `npm run turn:setup` (house rule 5: never downloaded here);
//   · loaded once, at the first capture start with the switch on, then kept; a warm-up score runs at load;
//   · the audio is scored in memory and dropped: never written, logged or sent anywhere;
//   · the switch is kept in .locai/tai/smart-turn.json ({ enabled }), on when the file is missing or unreadable.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { turnModelPath } from './turn-setup.mjs';

/** P(complete) at or above this: finished. Below: LocAI Voice holds the close. The trial's own line (turn-trial.mjs). */
export const SMART_TURN_COMPLETE = 0.5;
/** LocAI Voice's two bounds, mirrored here for the page, turn-1 and the tests (BargeIn.swift is the one that acts). */
// Session 4 (S1): the wait is 250 ms (was 100; the scorer answered in 80 to 104 ms on Ty's Mac).
export const SMART_TURN_WAIT_MS = 250, SMART_TURN_HOLD_MS = 1500;
export const SMART_TURN_RATE = 16000;
export const smartTurnSettingsPath = (root) => join(root, '.locai', 'tai', 'smart-turn.json');

/** Pure: the last 8 s, zeros in front when shorter (Smart Turn judges the end of the speech). */
export function lastEightSeconds(samples, rate = SMART_TURN_RATE) {
  const n = 8 * rate;
  if (samples.length >= n) return samples.slice(samples.length - n);
  const out = new Float32Array(n); out.set(samples, n - samples.length); return out;
}
/** Pure: 16-bit little-endian PCM (base64) as floats (−1…1), or null when it is not whole samples. */
export function pcmFromBase64(b64) {
  if (typeof b64 !== 'string' || !b64) return null;
  const buf = Buffer.from(b64, 'base64');
  if (!buf.length || buf.length % 2) return null;
  const out = new Float32Array(buf.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = buf.readInt16LE(i * 2) / 32768;
  return out;
}

/** The scorer (the trial's): returns (samples) => { complete, ms }. Throws when the runtime or the model does not load. */
// The runtime's names are not literals, so a bundler that packs the launcher for a test never tries to pack the native
// onnxruntime binding; Node resolves them only when Smart Turn actually loads (on the Mac, with the switch on).
const ORT = 'onnxruntime-node', TRANSFORMERS = '@huggingface/transformers';
export async function scorer(modelPath) {
  const mod = await import(/* @vite-ignore */ ORT), ort = mod.default ?? mod;
  const { WhisperFeatureExtractor } = await import(/* @vite-ignore */ TRANSFORMERS);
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

/** Ty's switch, as kept. On when the file is missing or unreadable (the default). */
export function readSmartTurnSetting(root) {
  try { const v = JSON.parse(readFileSync(smartTurnSettingsPath(root), 'utf8')); return { enabled: v?.enabled !== false }; } catch { return { enabled: true }; }
}
export function writeSmartTurnSetting(root, enabled) {
  const p = smartTurnSettingsPath(root), tmp = `${p}.tmp`;
  mkdirSync(dirname(p), { recursive: true, mode: 0o700 });
  writeFileSync(tmp, JSON.stringify({ enabled: !!enabled }) + '\n', { mode: 0o600 }); renameSync(tmp, p);
  return { enabled: !!enabled };
}

/** Reasons the switch is on and nothing is scored, in Ty's words (the card shows them). */
export const UNAVAILABLE_WORDS = {
  'not-installed': 'The Smart Turn model is not installed. Run npm run turn:setup, then start a new conversation.',
  'load-failed': 'The Smart Turn model did not load, so turns close as before.',
};

/**
 * The launcher's Smart Turn: Ty's switch, the scorer (loaded once), and its own numbers.
 * `load` and `rss` are seams for the tests (no model in a container).
 */
export function createSmartTurn({ root, load = scorer, exists = existsSync, rss = () => process.memoryUsage().rss, log = () => {} } = {}) {
  let setting = readSmartTurnSetting(root);
  let loading = null, score = null, reason = null, loadRssMb = null, warmMs = null;
  const counts = { asked: 0, scored: 0, errors: 0 };
  /** Load the model when the switch is on (once; a failed load is not retried until LocAI restarts). */
  async function ensure() {
    if (!setting.enabled) return state();
    if (score || reason) return state();
    loading ??= (async () => {
      const path = turnModelPath(root);
      if (!exists(path)) { reason = 'not-installed'; return; }
      const before = rss();
      try {
        const s = await load(path);
        const w = await s(new Float32Array(8 * SMART_TURN_RATE));   // warm-up: the first real score is not the slow one
        score = s; warmMs = w.ms; loadRssMb = Math.max(0, Math.round((rss() - before) / 1048576));
        log(`[smart-turn] loaded (${loadRssMb} MB, warm-up ${warmMs} ms)`);
      } catch (e) { reason = 'load-failed'; log(`[smart-turn] did not load: ${String(e?.message ?? e).slice(0, 200)}`); }
    })();
    await loading;
    return state();
  }
  /** What LocAI Voice is told: on and able to score, or why not. */
  function forVoice() { return setting.enabled ? (score ? { enabled: true, available: true } : { enabled: true, available: false, reason: reason ?? 'not-loaded' }) : { enabled: false }; }
  function state() {
    return { enabled: setting.enabled, available: !!score, reason: setting.enabled && !score ? (reason ?? 'not-loaded') : null, reasonWords: reason ? UNAVAILABLE_WORDS[reason] ?? null : null,
      loadRssMb, warmMs, counts: { ...counts }, completeAt: SMART_TURN_COMPLETE, waitMs: SMART_TURN_WAIT_MS, holdMs: SMART_TURN_HOLD_MS };
  }
  /** Score one ask from LocAI Voice. Never throws: { complete, ms } or { error }. */
  async function scoreAsk(ask) {
    counts.asked++;
    if (!score) { counts.errors++; return { error: reason ?? 'not-loaded' }; }
    const samples = pcmFromBase64(ask?.pcm);
    if (!samples || Number(ask?.rate ?? SMART_TURN_RATE) !== SMART_TURN_RATE) { counts.errors++; return { error: 'bad-audio' }; }
    try { const r = await score(samples); counts.scored++; return { complete: Math.round(r.complete * 1000) / 1000, ms: r.ms }; }
    catch { counts.errors++; return { error: 'score-failed' }; }
  }
  return {
    ensure, forVoice, state, scoreAsk,
    setEnabled(on) { setting = writeSmartTurnSetting(root, on); return state(); },
    reload() { setting = readSmartTurnSetting(root); return state(); },
  };
}
