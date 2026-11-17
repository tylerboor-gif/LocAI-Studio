// ── scripts/tai-standing/governor.mjs (v6.8.7.4 Gate 5, D5) — TAI's own footprint under memory pressure ──
//
// The launcher's memory governor for TAI's own work, from macOS's memory pressure (the health sampler):
//   · normal (or not measured): nothing is held back;
//   · warning: heavy idle work waits (Qwen's, the brief, a check-up nobody asked for). v6.8.7.4 (the close, Ty's answer 5):
//     work on Apple's on-device model (the handover note, memory noticing) runs under "warning" and waits only under
//     "critical" (kind `apple`);
//   · critical: also TAI's own idle parts are released from memory (an unused voice model is unloaded). Nothing is ever
//     deleted (house rule 5). He says so once per critical spell, on the board, naming the largest apps when Ty lets TAI
//     see which apps are running.
// What it never holds back: a conversation turn, Qwen's warm read before or after a turn (part of the conversation), and
// anything Ty asked for himself. Ty's receipts show "warning" on about half of all turns (76 of 149 in a week), so holding
// those back would stall TAI's own conversation. Every time it acts is counted (`acts`), so the probe can say how often.
export const GOVERNOR_FRESH_MS = 10_000;
export const LEVELS = Object.freeze(['normal', 'warning', 'critical', 'unknown']);
/** Kinds of TAI's own work: `idle` (Qwen's and the brief), `checkup` (one nobody asked for), `apple` (Apple's on-device
 *  model: the handover note and memory noticing). */
export const WORK_KINDS = Object.freeze(['idle', 'checkup', 'apple']);
/** Does this level hold back this kind of work? `apple` waits only under critical; the rest under warning too. Pure. */
export function holds(level, kind = 'idle') { return kind === 'apple' ? level === 'critical' : level === 'warning' || level === 'critical'; }

export function createGovernor({ readPressure, release = async () => [], notify = () => {}, largestApps = async () => [], now = () => Date.now() } = {}) {
  let level = 'unknown', since = now(), readAt = -Infinity, reading = null, criticalNoticeFor = null;
  const acts = { warning: 0, critical: 0, idleHeld: 0, checkupsHeld: 0, appleHeld: 0, appleRanUnderWarning: 0, released: 0, notices: 0, turnsHeld: 0, warmReadsHeld: 0 };
  const count = (kind, held, l) => {
    if (held) { if (kind === 'checkup') acts.checkupsHeld++; else if (kind === 'apple') acts.appleHeld++; else acts.idleHeld++; }
    else if (kind === 'apple' && l === 'warning') acts.appleRanUnderWarning++;
  };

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
    const ok = !holds(l, kind);
    count(kind, !ok, l);
    return { ok, level: l, ...(ok ? {} : { why: kind === 'apple' ? `Memory pressure is ${l}: work on Apple's on-device model waits until it is no longer critical.` : `Memory pressure is ${l}: TAI's own background work waits until it is normal.` }) };
  }
  /** The same rule from the level last read, without waiting (for a caller that cannot wait). Counted the same way. */
  function heldNow(kind = 'idle') {
    const held = holds(level, kind);
    count(kind, held, level);
    return held;
  }
  return {
    refresh, mayRunHeavyIdle, heldNow,
    state: () => ({ level, since, readAt: Number.isFinite(readAt) ? readAt : null, acts: { ...acts } }),
  };
}
