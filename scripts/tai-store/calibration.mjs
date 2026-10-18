// ── scripts/tai-store/calibration.mjs (v6.8.5 voice closure) — TAI's saved voice calibration, on this Mac only ──
//
// One versioned file, `.locai/tai/calibration/voice-calibration.json`, owned by the launcher (as memory and telemetry
// are), so a future desktop app reads the same file and LocAI Voice gets the owner's accepted values on every capture,
// including after it restarts. Written only when the owner clicks "Save calibration": an applied experiment is never
// saved by itself. The previous saved file is kept beside it (`voice-calibration.previous.json`). Scalars only.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { VOICE_TUNING_DEFAULTS, VOICE_TUNING_SCHEMA, validateVoiceTuning, voiceTuningHash } from '../tai-native/voice-tuning.mjs';

export const calibrationDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'calibration');

export function createCalibrationStore({ dir, now = () => Date.now() }) {
  const file = join(dir, 'voice-calibration.json'), previous = join(dir, 'voice-calibration.previous.json');

  /** { source: 'defaults' | 'saved' | 'unreadable', values, savedAt?, hash, note? }. An unreadable file is kept as is. */
  function load() {
    if (!existsSync(file)) return { source: 'defaults', values: { ...VOICE_TUNING_DEFAULTS }, hash: voiceTuningHash(VOICE_TUNING_DEFAULTS) };
    try {
      const doc = JSON.parse(readFileSync(file, 'utf8'));
      if (doc?.schema !== VOICE_TUNING_SCHEMA) throw new Error(`unknown schema ${String(doc?.schema).slice(0, 60)}`);
      // Forward-compatible read: a value this build does not know is ignored; a known value out of range refuses the file.
      const known = Object.fromEntries(Object.entries(doc.values ?? {}).filter(([k]) => k in VOICE_TUNING_DEFAULTS));
      const v = validateVoiceTuning(known);
      if (!v.ok) throw new Error(v.errors.join('; '));
      return { source: 'saved', values: v.values, savedAt: Number(doc.savedAt) || null, hash: voiceTuningHash(v.values), ...(doc.note ? { note: String(doc.note).slice(0, 200) } : {}) };
    } catch (e) {
      return { source: 'unreadable', values: { ...VOICE_TUNING_DEFAULTS }, hash: voiceTuningHash(VOICE_TUNING_DEFAULTS), note: `The saved calibration could not be read (${String(e?.message ?? e).slice(0, 160)}); recommended values are in use and the file was kept unchanged.` };
    }
  }

  /** Saves a complete, valid set. Atomic (temporary file, then rename); the file it replaces becomes the previous one. */
  function save(values, { voiceBuild = null, note = '' } = {}) {
    const v = validateVoiceTuning(values);
    if (!v.ok) return { ok: false, errors: v.errors };
    mkdirSync(dir, { recursive: true });
    const doc = { schema: VOICE_TUNING_SCHEMA, savedAt: now(), values: v.values, hash: voiceTuningHash(v.values), voiceBuild, ...(note ? { note: String(note).slice(0, 200) } : {}),
      basis: 'TAI Tuning voice calibration accepted by the owner; scalars only, no audio' };
    if (existsSync(file)) copyFileSync(file, previous);
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n');
    renameSync(tmp, file);
    return { ok: true, ...load() };
  }

  return { load, save, path: file };
}
