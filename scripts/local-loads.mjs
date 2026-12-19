// ── scripts/local-loads.mjs (v6.8.8.9 session 9, Gate 0.2) — a record of every local model load, kept on the Mac ──
//
// Why: Gemma's kept start was off all morning on 12-19 (`prime-unsupported`, 0 cached) and on at 12:20 the same day. It
// differs by load, and nothing recorded which feature each load turned on or off, or what turned one off afterwards.
// This records it; it changes nothing about how the cache or any feature behaves.
//
// `.locai/tai/local-loads.jsonl`, the last 50 rows. Numbers, codes and the worker's own short reasons only (the worker's
// reasons are its own text about its probes, never anything he said). Never posted; the probe reads counts from it.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const LOCAL_LOADS_KEEP = 50;
export const LOCAL_LOAD_FEATURES = Object.freeze(['prefixCache', 'prefillAbort', 'tools', 'pictures', 'audio']);
export const localLoadsPath = selfRoot => join(selfRoot, '.locai', 'tai', 'local-loads.jsonl');
const why = (v, n = 120) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : null);
const num = v => (Number.isFinite(v) ? Math.round(v) : null);

/** One feature's state from the worker's health: on or off, and its reason. `pictures` is the load's vision check. Pure. */
export function featureStates(health) {
  const f = health?.features ?? {};
  const out = {};
  for (const k of LOCAL_LOAD_FEATURES) {
    if (k === 'pictures') {
      const v = health?.visionCheck;
      out.pictures = v ? { on: v.ok === true || v.passed === true, why: why(v.reason ?? v.code ?? (v.ok ? 'vision check passed' : 'vision check did not pass')) } : { on: null, why: 'not checked at load' };
      continue;
    }
    const x = f[k];
    out[k] = x && typeof x === 'object' ? { on: x.enabled === true, why: why(x.reason) } : { on: null, why: 'not reported' };
  }
  return out;
}

/** The load's row: when, which model, seconds, memory before, each feature, the probe's reused tokens, the kept check. Pure. */
export function loadRow({ at, profile, health, launchedAt, readyAt, room }) {
  const pc = health?.features?.prefixCache ?? {};
  return {
    kind: 'load', at, model: String(profile ?? '').slice(0, 40),
    seconds: Number.isFinite(launchedAt) && Number.isFinite(readyAt) ? Math.round((readyAt - launchedAt) / 100) / 10 : null,
    loadMs: num(health?.loadMs), selfCheckMs: num(health?.selfCheckMs),
    memoryBefore: room ? { availableMb: num(room.availableMb), pressure: why(room.pressure, 20) } : null,
    features: featureStates(health),
    probeReusedTokens: num(pc.probeCachedTokens),
    keptCheck: pc.keptCheck ? { boundaryTokens: num(pc.keptCheck.boundaryTokens), cachedTokens: num(pc.keptCheck.cachedTokens), ...(pc.keptCheck.notChecked ? { notChecked: why(pc.keptCheck.notChecked) } : {}) } : null,
    prime: { supported: health?.prime?.supported ?? null, why: why(health?.prime?.reason) },
  };
}

/** v6.8.8.9 s10 (Z6): the launcher loads a model once more because it came up without a kept start: the worker's own reason,
 *  which reading said so (`load-probe`: the load's own probe; `kept-check`: a completed check of her real start), its numbers. Pure. */
export function reloadRow({ at, profile, health }) {
  const pc = health?.features?.prefixCache ?? {}, kc = pc.keptCheck;
  const completed = !!kc && kc.cachedTokens != null && !kc.notChecked;
  return { kind: 'reload', at, model: String(profile ?? '').slice(0, 40), why: why(pc.reason, 240), stage: completed ? 'kept-check' : 'load-probe',
    probeReusedTokens: num(pc.probeCachedTokens), keptCheck: completed ? { boundaryTokens: num(kc.boundaryTokens), cachedTokens: num(kc.cachedTokens) } : null };
}

/** Z6: a warm read refused as unsupported (`prime-unsupported`): the worker's reason and its feature states at that moment. Pure. */
export function warmRefusedRow({ at, profile, health, reason }) {
  return { kind: 'warm-refused', at, model: String(profile ?? '').slice(0, 40), code: 'prime-unsupported', why: why(reason, 240),
    features: health ? featureStates(health) : null, prime: health ? { supported: health.prime?.supported ?? null, why: why(health.prime?.reason) } : null };
}

/**
 * The record, per service. `observe(health, ctx)` is called with every health the launcher reads: the first ready health of
 * a worker writes its load row; afterwards a feature that was on and is now off writes a row naming what turned it off
 * (the worker's own reason); the kept check's two numbers, when they first arrive, write their own row.
 */
export function createLocalLoads({ path, now = () => Date.now(), keep = LOCAL_LOADS_KEEP } = {}) {
  let worker = null;   // { id, seen: {feature: on}, kept: the last kept check written (its JSON) or null }
  const write = row => {
    if (!path) return;
    try {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      appendFileSync(path, JSON.stringify(row) + '\n', { mode: 0o600 });
      const lines = readFileSync(path, 'utf8').split('\n').filter(Boolean);
      if (lines.length > keep) { writeFileSync(path + '.tmp', lines.slice(-keep).join('\n') + '\n', { mode: 0o600 }); renameSync(path + '.tmp', path); }
    } catch { /* a record that cannot be written never stops a load */ }
  };
  return {
    observe(health, { workerId, profile, launchedAt, readyAt, room } = {}) {
      if (!health || health.state !== 'ready' || workerId == null) return;
      const states = featureStates(health);
      if (!worker || worker.id !== workerId) {
        const kc0 = health.features?.prefixCache?.keptCheck;
        worker = { id: workerId, seen: Object.fromEntries(Object.entries(states).map(([k, v]) => [k, v.on])), kept: kc0 ? JSON.stringify(kc0) : null };
        write(loadRow({ at: now(), profile, health, launchedAt, readyAt, room }));
        return;
      }
      for (const [k, v] of Object.entries(states)) {
        if (worker.seen[k] === true && v.on === false) write({ kind: 'off', at: now(), model: String(profile ?? '').slice(0, 40), feature: k, why: v.why, sinceLoadS: Number.isFinite(readyAt) ? Math.round((now() - readyAt) / 1000) : null });
        if (v.on !== null) worker.seen[k] = v.on;
      }
      // Z6: a check not completed (an error, or cut short) is asked again at the next pin: each new reading writes its row.
      const kc = health.features?.prefixCache?.keptCheck;
      if (kc && worker.kept !== JSON.stringify(kc)) {
        worker.kept = JSON.stringify(kc);
        write({ kind: 'kept-check', at: now(), model: String(profile ?? '').slice(0, 40), boundaryTokens: num(kc.boundaryTokens), cachedTokens: num(kc.cachedTokens), ms: num(kc.ms), prefixCacheOn: health.features?.prefixCache?.enabled === true, ...(kc.notChecked ? { notChecked: why(kc.notChecked) } : {}) });
      }
    },
    /** Z6: the launcher reloads a model that came up without a kept start (reloadRow). */
    reload({ profile, health }) { write(reloadRow({ at: now(), profile, health })); },
    /** Z6: a warm read refused as unsupported, with the worker's feature states then (warmRefusedRow). */
    warmRefused({ profile, health, reason }) { write(warmRefusedRow({ at: now(), profile, health, reason })); },
    rows(limit = keep) { return readLocalLoads(path, limit); },
  };
}

/** The last `limit` rows, oldest first; [] when there is none or the file cannot be read. */
export function readLocalLoads(path, limit = LOCAL_LOADS_KEEP) {
  if (!path || !existsSync(path)) return [];
  try { return readFileSync(path, 'utf8').split('\n').filter(Boolean).slice(-Math.max(1, Math.min(LOCAL_LOADS_KEEP, limit))).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); }
  catch { return []; }
}
