// ── scripts/tai-standing/governor.mjs (v6.8.7.4 Gate 5, D5) — TAI's own footprint under memory pressure ──
//
// The launcher's memory governor for TAI's own work, from macOS's memory pressure (the health sampler):
//   · normal (or not measured): nothing is held back;
//   · warning: heavy idle work waits (the handover note, memory noticing, the brief, a check-up nobody asked for);
//   · critical: also TAI's own idle parts are released from memory (an unused voice model is unloaded). Nothing is ever
//     deleted (house rule 5). He says so once per critical spell, on the board, naming the largest apps when Ty lets TAI
//     see which apps are running.
// What it never holds back: a conversation turn, Qwen's warm read before or after a turn (part of the conversation), and
// anything Ty asked for himself. Ty's receipts show "warning" on about half of all turns (76 of 149 in a week), so holding
// those back would stall TAI's own conversation. Every time it acts is counted (`acts`), so the probe can say how often.
export const GOVERNOR_FRESH_MS = 10_000;
export const LEVELS = Object.freeze(['normal', 'warning', 'critical', 'unknown']);

export function createGovernor({ readPressure, release = async () => [], notify = () => {}, largestApps = async () => [], now = () => Date.now() } = {}) {
  let level = 'unknown', since = now(), readAt = -Infinity, reading = null, criticalNoticeFor = null;
  const acts = { warning: 0, critical: 0, idleHeld: 0, checkupsHeld: 0, released: 0, notices: 0, turnsHeld: 0, warmReadsHeld: 0 };

  async function refresh(force = false) {
    if (!force && now() - readAt < GOVERNOR_FRESH_MS) return level;
    if (reading) return reading;
    reading = (async () => {
      let next = 'unknown';
      try { const p = await readPressure(); next = LEVELS.includes(p) ? p : 'unknown'; } catch { next = 'unknown'; }
      readAt = now();
      if (next !== level) {
        const was = level; level = next; since = now();
        if (next === 'warning' && was !== 'critical') acts.warning++;
        if (next === 'critical') {
          acts.critical++;
          const released = await release().catch(() => []);
          acts.released += Array.isArray(released) ? released.length : 0;
          if (criticalNoticeFor === null) {   // once per critical spell
            criticalNoticeFor = since; acts.notices++;
            const apps = await largestApps().catch(() => []);
            try { notify({ level: 'critical', at: since, released: Array.isArray(released) ? released : [], apps: Array.isArray(apps) ? apps.slice(0, 3) : [] }); } catch { /* the board is best effort */ }
          }
        }
        if (next === 'normal') criticalNoticeFor = null;
      }
      return level;
    })().finally(() => { reading = null; });
    return reading;
  }

  /** May heavy idle work start now? Conversation work never asks: it is never held back. */
  async function mayRunHeavyIdle(kind = 'idle') {
    const l = await refresh();
    const ok = l === 'normal' || l === 'unknown';
    if (!ok) { if (kind === 'checkup') acts.checkupsHeld++; else acts.idleHeld++; }
    return { ok, level: l, ...(ok ? {} : { why: `Memory pressure is ${l}: TAI's own background work waits until it is normal.` }) };
  }
  /** The same rule from the level last read, without waiting (for a caller that cannot wait). Counted the same way. */
  function heldNow(kind = 'idle') {
    const held = level === 'warning' || level === 'critical';
    if (held) { if (kind === 'checkup') acts.checkupsHeld++; else acts.idleHeld++; }
    return held;
  }
  return {
    refresh, mayRunHeavyIdle, heldNow,
    state: () => ({ level, since, readAt: Number.isFinite(readAt) ? readAt : null, acts: { ...acts } }),
  };
}
