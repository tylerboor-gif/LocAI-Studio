// ── tai-native/timer-units.mjs (v6.8.8.10 session 2, Gate B1) — the one reading of a timer's unit ──
// Cause (Ty's 12-20 Gemma check-up, uses-her-tools mh5 "Start a 45-second timer.": `command: set_timer` expected and read,
// and the row failed): a unit other than exactly "seconds", "minutes" or "hours" (a model's "second", "Seconds" or "sec")
// was read as minutes, by the app (mac/macCommand.ts timerLength) and by the check-up's judge alike, so a 45-second timer
// would have run 45 minutes. Both read the unit here: any case, singular or plural, and the usual short forms.
const UNITS = Object.freeze({ s: 'seconds', sec: 'seconds', secs: 'seconds', second: 'seconds', seconds: 'seconds',
  m: 'minutes', min: 'minutes', mins: 'minutes', minute: 'minutes', minutes: 'minutes',
  h: 'hours', hr: 'hours', hrs: 'hours', hour: 'hours', hours: 'hours' });
/** The unit as LocAI holds it, or null when it is none of them. Pure. */
export function timerUnitOf(unit) {
  const u = String(unit ?? '').trim().toLowerCase().replace(/\.$/, '');
  return Object.prototype.hasOwnProperty.call(UNITS, u) ? UNITS[u] : null;
}
