// ── scripts/tai-standing/timers.mjs (v6.8.8.7 session 4, Gate C1) — Ty's timers, held by the launcher ──
//
// "Set a timer for ten minutes." A timer is a label (optional), when it was set and when it ends. The launcher holds them in
// one small file beside the standing state (`.locai/tai/preferences/timers.json`), on this Mac only, so a reload of the page
// keeps them. Up to TIMERS_MAX run at once. The page counts down, rings and speaks at zero (src/utils/tai/standing/timers.ts);
// this file only keeps them well formed:
//   · set: a whole number of seconds from 5 seconds to 24 hours, a label of at most 40 characters; a sixth is refused;
//   · cancel: by id, or the one with that label, or the only one; with several and nothing to tell them apart, it is refused
//     and the list is returned (she asks which);
//   · rung: the page marks a timer rung once it has rung (it is then gone from the list); a timer whose end passed while no
//     page was open is kept until the page reads it, which rings it late, once ("Your tea timer finished at 3:14").
// Numbers and its label only; nothing here speaks or notifies.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

export const TIMERS_SCHEMA = 'locai-tai-timers/1';
export const TIMERS_MAX = 5;
export const TIMER_MIN_S = 5, TIMER_MAX_S = 24 * 3600;
/** A timer that ended this long ago and was never read is dropped (no ring days later). */
export const TIMER_STALE_MS = 12 * 3600_000;
const ID = /^timer-[a-z0-9]{6,24}$/;
const label = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) : '');

/** A timer as it is kept, or null. Pure. */
export function sanitizeTimer(t) {
  if (!t || typeof t !== 'object' || !ID.test(String(t.id ?? ''))) return null;
  const setAt = Number(t.setAt), endsAt = Number(t.endsAt);
  if (!Number.isFinite(setAt) || !Number.isFinite(endsAt) || endsAt <= setAt || endsAt - setAt > TIMER_MAX_S * 1000 + 1000) return null;
  return { id: t.id, label: label(t.label), setAt, endsAt };
}
/** Which timer a cancel names: by id, else by label (case ignored), else the only one. Pure. */
export function timerNamed(list, { id, label: l } = {}) {
  if (id) return list.find((t) => t.id === id) ?? null;
  const want = label(l).toLowerCase();
  if (want) { const hit = list.filter((t) => t.label.toLowerCase() === want || t.label.toLowerCase().includes(want)); return hit.length === 1 ? hit[0] : null; }
  return list.length === 1 ? list[0] : null;
}

export function createTimerStore({ dir, now = () => Date.now() }) {
  const file = join(dir, 'timers.json');
  const read = () => {
    try { const d = JSON.parse(readFileSync(file, 'utf8')); return d?.schema === TIMERS_SCHEMA && Array.isArray(d.timers) ? d.timers.map(sanitizeTimer).filter(Boolean) : []; } catch { return []; }
  };
  const write = (timers) => { mkdirSync(dir, { recursive: true }); const tmp = `${file}.tmp`; writeFileSync(tmp, JSON.stringify({ schema: TIMERS_SCHEMA, timers }, null, 2)); renameSync(tmp, file); };
  const live = () => read().filter((t) => now() - t.endsAt < TIMER_STALE_MS).sort((a, b) => a.endsAt - b.endsAt);
  return {
    /** Every timer not yet rung, soonest first (one that ended while no page was open is among them). */
    list: () => live(),
    set(body) {
      const seconds = Math.round(Number(body?.seconds));
      if (!Number.isFinite(seconds) || seconds < TIMER_MIN_S || seconds > TIMER_MAX_S) return { ok: false, code: 422, error: 'A timer runs from 5 seconds to 24 hours.' };
      const timers = live();
      if (timers.length >= TIMERS_MAX) return { ok: false, code: 409, error: `Five timers are already running; cancel one first.`, timers };
      const t = now(), timer = { id: `timer-${randomBytes(6).toString('hex')}`, label: label(body?.label), setAt: t, endsAt: t + seconds * 1000 };
      write([...timers, timer]);
      return { ok: true, timer, timers: live() };
    },
    cancel(body) {
      const timers = live(), hit = timerNamed(timers, body ?? {});
      if (!hit) return { ok: false, code: timers.length ? 409 : 404, error: timers.length ? 'Which timer?' : 'No timer is running.', timers };
      write(timers.filter((t) => t.id !== hit.id));
      return { ok: true, cancelled: hit, timers: live() };
    },
    rung(id) {
      const timers = read();
      if (!timers.some((t) => t.id === id)) return { ok: true, timers: live() };
      write(timers.filter((t) => t.id !== id));
      return { ok: true, timers: live() };
    },
    exists: () => existsSync(file),
  };
}
