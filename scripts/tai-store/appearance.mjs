// ── scripts/tai-store/appearance.mjs (v6.8.5.1 #57) — TAI's saved appearance, on this Mac only ──
//
// The same pattern as the voice calibration (calibration.mjs): one versioned file owned by the launcher,
// `.locai/tai/preferences/appearance.json`, written only when the owner clicks "Save appearance", with the previous
// save kept beside it (`appearance.previous.json`) so one step back is always possible. It holds the owner's chosen
// look for the one companion (mini and full share it): render quality choice, volatility, Calm motion and the Event
// Horizon settings. Never adaptive step-downs, canvas fallbacks, session, microphone, permission or authority state.
//
// Reading is forgiving across upgrades: a value this build does not know, or one of the wrong type, is dropped and
// named; a number out of range is clamped; everything else survives. A file in an unknown schema is kept untouched.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

export const APPEARANCE_SCHEMA = 'locai-tai-appearance/1';
export const APPEARANCE_QUALITY = ['auto', 'high', 'balanced', 'low'];
/** Ranges of the companion's own controls (TaiCompanion.tsx); a parity test keeps the two tables equal. */
export const APPEARANCE_LIMITS = Object.freeze({
  volatility: [0, 1],
  horizon: Object.freeze({ intensity: [0, 1.5], opacity: [0, 1], depth: [0, 1], blackPoint: [0, 1], speechRipples: [0, 1], warp: [0, 1], hexBreath: [0, 1], bend: [0, 1.6], size: [0.85, 1.3], drag: [0, 1.2], ring: [0, 1.5],
    // v6.8.5.3 Gate D — the Hex Tunnel (durations in ms; the rest as fractions).
    tunnelQuickMs: [300, 900], tunnelAskMs: [400, 1400], tunnelDepth: [0, 1.5], tunnelAccel: [0, 1.5], tunnelShear: [0, 1.5], tunnelGlow: [0, 1.5],
    // v6.8.8.11 s2 (Gate A) — the Dreaming look: shapeshift depth, chromatophore richness, camouflage fade.
    dreamShape: [0, 1], dreamChroma: [0, 1], dreamFade: [0, 1] }),
});
const clamp = (n, [lo, hi]) => Math.min(hi, Math.max(lo, n));
const num = (v) => typeof v === 'number' && Number.isFinite(v);

/** { appearance, dropped }: only known, well-typed values; numbers clamped to the control's range. */
export function sanitizeAppearance(raw) {
  const dropped = [], out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { appearance: out, dropped: ['(not an object)'] };
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'quality') { if (APPEARANCE_QUALITY.includes(v)) out.quality = v; else dropped.push(k); }
    else if (k === 'volatility') { if (num(v)) out.volatility = clamp(v, APPEARANCE_LIMITS.volatility); else dropped.push(k); }
    else if (k === 'calm') { if (typeof v === 'boolean') out.calm = v; else dropped.push(k); }
    else if (k === 'horizon' && v && typeof v === 'object' && !Array.isArray(v)) {
      const h = {};
      for (const [hk, hv] of Object.entries(v)) {
        if (hk === 'enabled') { if (typeof hv === 'boolean') h.enabled = hv; else dropped.push(`horizon.${hk}`); }
        else if (hk === 'restFps') { if (hv === 30 || hv === 60) h.restFps = hv; else dropped.push(`horizon.${hk}`); }
        else if (hk in APPEARANCE_LIMITS.horizon && num(hv)) h[hk] = clamp(hv, APPEARANCE_LIMITS.horizon[hk]);
        else dropped.push(`horizon.${hk}`);
      }
      out.horizon = h;
    } else dropped.push(k);
  }
  return { appearance: out, dropped };
}

export const appearanceDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'preferences');

export function createAppearanceStore({ dir, now = () => Date.now() }) {
  const file = join(dir, 'appearance.json'), previous = join(dir, 'appearance.previous.json');
  const read = (path) => {
    const doc = JSON.parse(readFileSync(path, 'utf8'));
    if (doc?.schema !== APPEARANCE_SCHEMA) throw new Error(`unknown schema ${String(doc?.schema).slice(0, 60)}`);
    const { appearance, dropped } = sanitizeAppearance(doc.appearance);
    return { savedAt: Number(doc.savedAt) || null, appVersion: typeof doc.appVersion === 'string' ? doc.appVersion.slice(0, 40) : null, appearance, dropped };
  };

  /** { source: 'none' | 'saved' | 'unreadable', … , hasPrevious }. An unreadable file is kept as is. */
  function load() {
    const hasPrevious = existsSync(previous);
    if (!existsSync(file)) return { schema: APPEARANCE_SCHEMA, source: 'none', hasPrevious };
    try { return { schema: APPEARANCE_SCHEMA, source: 'saved', ...read(file), hasPrevious }; }
    catch (e) { return { schema: APPEARANCE_SCHEMA, source: 'unreadable', hasPrevious, note: `The saved appearance could not be read (${String(e?.message ?? e).slice(0, 160)}); TIA keeps its current look and the file was kept unchanged.` }; }
  }

  const writeAtomic = (path, text) => {
    mkdirSync(dir, { recursive: true });
    const tmp = `${path}.${process.pid}.tmp`;
    writeFileSync(tmp, text);
    renameSync(tmp, path);
  };
  const write = (doc) => writeAtomic(file, JSON.stringify(doc, null, 2) + '\n');

  /** Saves the owner's look. Atomic (temporary file, then rename); the file it replaces becomes the previous one. */
  function save(raw, { appVersion = null } = {}) {
    const { appearance, dropped } = sanitizeAppearance(raw);
    if (!Object.keys(appearance).length) return { ok: false, error: 'Nothing to save: no recognised appearance values.' };
    if (dropped.length) return { ok: false, error: `Not saved: unrecognised appearance values (${dropped.slice(0, 8).join(', ')}).` };
    if (existsSync(file)) copyFileSync(file, previous);
    write({ schema: APPEARANCE_SCHEMA, savedAt: now(), appVersion, appearance, basis: "The owner's chosen look for TIA (mini and full); presentation only." });
    return { ok: true, ...load() };
  }

  /** One step back: the previous save becomes current, and the current one becomes previous (so it can be undone). */
  function restorePrevious() {
    if (!existsSync(previous)) return { ok: false, error: 'There is no previous save to restore.' };
    try { read(previous); } catch (e) { return { ok: false, error: `The previous save could not be read (${String(e?.message ?? e).slice(0, 160)}); nothing was changed.` }; }
    const before = existsSync(file) ? readFileSync(file, 'utf8') : null;
    const back = JSON.parse(readFileSync(previous, 'utf8'));
    write(back);
    if (before !== null) writeAtomic(previous, before);
    return { ok: true, ...load() };
  }

  return { load, save, restorePrevious, path: file };
}
