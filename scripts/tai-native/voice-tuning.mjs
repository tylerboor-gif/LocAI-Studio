// ── scripts/tai-native/voice-tuning.mjs (v6.8.5 voice closure) — the TAI Tuning allowlist, launcher side ──
//
// Mirrors VoiceTurnEngine.parameters (scripts/tai-native/Voice/BargeIn.swift); tests/live-session/tai-voice-tuning.ts
// compares the two (and src/utils/tai/tuning/voiceTuning.ts, the owner-facing labels). Only these values can be changed
// while LocAI Voice runs. Echo rejection, the two-word and stop-command rules, the recognition window, microphone
// consent, the device and the audio format are not adjustable here.

export const VOICE_TUNING_SCHEMA = 'locai-tai-voice-calibration/1';

export const VOICE_TUNING_PARAMETERS = Object.freeze([
  { key: 'speechHoldMs', min: 80, max: 600, default: 200, integer: true },
  { key: 'dipToleranceMs', min: 0, max: 400, default: 180, integer: true },
  { key: 'relativeThreshold', min: 0.2, max: 0.9, default: 0.5, integer: false },
  { key: 'noiseFloorMultiplier', min: 1.5, max: 6, default: 3, integer: false },
  { key: 'startThresholdMilli', min: 4, max: 40, default: 20, integer: false },
  { key: 'minimumThresholdMilli', min: 1, max: 20, default: 2, integer: false },   // v6.8.8.2 Gate F (F2): BargeIn.swift echoFloor keeps her echo out
  { key: 'partialTurnDelayMs', min: 800, max: 4000, default: 1600, integer: true },
  { key: 'finalTurnDelayMs', min: 400, max: 3000, default: 900, integer: true },
  { key: 'sentenceGraceMs', min: 200, max: 1500, default: 600, integer: true },
].map(Object.freeze));

export const VOICE_TUNING_DEFAULTS = Object.freeze(Object.fromEntries(VOICE_TUNING_PARAMETERS.map(p => [p.key, p.default])));

/**
 * Validates a complete or partial set onto `base` (defaults when omitted). Refuses unknown keys, non-numbers and
 * out-of-range values; refuses the whole set if any value is refused. Same rounding and cross-rules as the Swift engine.
 */
export function validateVoiceTuning(values, base = VOICE_TUNING_DEFAULTS) {
  const errors = [];
  if (!values || typeof values !== 'object' || Array.isArray(values)) return { ok: false, errors: ['values must be an object'] };
  for (const k of Object.keys(values).sort()) if (!VOICE_TUNING_PARAMETERS.some(p => p.key === k)) errors.push(`${String(k).slice(0, 40)}: not an adjustable value`);
  const out = { ...VOICE_TUNING_DEFAULTS, ...base };
  for (const p of VOICE_TUNING_PARAMETERS) {
    if (!(p.key in values)) continue;
    const n = values[p.key];
    if (typeof n !== 'number' || !Number.isFinite(n)) { errors.push(`${p.key}: must be a number`); continue; }
    if (n < p.min || n > p.max) { errors.push(`${p.key}: must be between ${p.min} and ${p.max}`); continue; }
    out[p.key] = p.integer ? Math.round(n) : Math.round(n * 100) / 100;
  }
  if (!errors.length && out.dipToleranceMs > out.speechHoldMs) errors.push('dipToleranceMs: must not exceed speechHoldMs');
  if (!errors.length && out.minimumThresholdMilli > out.startThresholdMilli) errors.push('minimumThresholdMilli: must not exceed startThresholdMilli');
  return errors.length ? { ok: false, errors } : { ok: true, values: out };
}

export const sameVoiceTuning = (a, b) => VOICE_TUNING_PARAMETERS.every(p => Number(a?.[p.key]) === Number(b?.[p.key]));

/** A short stable fingerprint of a value set (FNV-1a over the sorted key=value list), for receipts and the export. */
export function voiceTuningHash(values) {
  const text = VOICE_TUNING_PARAMETERS.map(p => `${p.key}=${Number(values?.[p.key])}`).join(';');
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
