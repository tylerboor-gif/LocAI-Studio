// ── scripts/tai-native/background.mjs (v6.8.5 M9) — TAI's background layer while LocAI is open ──
//
// With "Always on" switched on, the launcher keeps a calendar watch: it reads the next 24 hours through LocAI Senses
// (only while the owner's "Calendar read" consent is armed) and queues a reminder shortly before each event, for TAI to
// raise the next time Test Lab is visible. Reads are bounded (every 10 minutes at most, and when Always on or the
// consent changes); reminders fire from timers set at their due time, not by polling. Reminders hold the event's title
// and time locally (`.locai/tai/background/state.json`); they are never sent anywhere or written to telemetry.
//
//   GET  /tai/background/status       always on, watch state and reason, next read, pending reminders
//   POST /tai/background/always-on    {enabled, leadMinutes?}
//   GET  /tai/background/reminders    pending (due and not yet raised) reminders
//   POST /tai/background/raised       {id}  TAI raised it (or the owner dismissed it)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { guardRequest, readBoundedJson } from '../locai-local-services.mjs';

export const READ_EVERY_MS = 10 * 60 * 1000;
export const backgroundDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'background');

export function createBackgroundLayer({ dir, native, now = () => Date.now(), log = () => {}, setTimer = setTimeout, clearTimer = clearTimeout, persist = true }) {
  const file = join(dir, 'state.json');
  let state = { alwaysOn: false, leadMinutes: 10, reminders: [] };
  try { state = { ...state, ...JSON.parse(readFileSync(file, 'utf8')) }; } catch { /* first run */ }
  const save = () => { if (!persist) return; try { mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(file, JSON.stringify(state), { mode: 0o600 }); } catch { /* in memory still */ } };
  let readTimer = null, nextReadAt = null, watch = { state: 'off', reason: 'Always on is off.' };
  const fireTimers = new Map();

  const due = (r) => r.dueAt <= now() && !r.raised;
  function schedule(r) {
    if (r.raised || fireTimers.has(r.id)) return;
    const t = setTimer(() => { fireTimers.delete(r.id); log(`[tai-background] reminder due: ${r.id}`); }, Math.max(0, r.dueAt - now()));
    t?.unref?.(); fireTimers.set(r.id, t);
  }
  async function read() {
    readTimer = null; nextReadAt = null;
    if (!state.alwaysOn) { watch = { state: 'off', reason: 'Always on is off.' }; return; }
    const allowed = native.consent.authorize('calendar', 'upcoming', { days: 1, limit: 20 }, null);
    if (!allowed.ok) watch = { state: 'paused', reason: 'Turn on "Calendar read" in Decision Lab → Native capabilities to get reminders.' };
    else {
      try {
        await native.ready('senses');
        allowed.consume();
        const out = await native.supervisor.invoke('senses', 'calendar', 'upcoming', { days: 1, limit: 20 }, { deadlineMs: 15000 });
        const lead = state.leadMinutes * 60000;
        for (const e of out.result.events ?? []) {
          if (e.allDay) continue;
          const start = Date.parse(e.start);
          if (!(start > now())) continue;
          const id = createHash('sha256').update(`${e.title}\n${e.start}`).digest('hex').slice(0, 16);
          if (state.reminders.some(r => r.id === id)) continue;
          const r = { id, title: String(e.title ?? '').slice(0, 200), start: e.start, location: String(e.location ?? '').slice(0, 200), dueAt: start - lead, raised: false };
          state.reminders.push(r); schedule(r);
        }
        state.reminders = state.reminders.filter(r => !r.raised || Date.parse(r.start) > now() - 86400000).slice(-200);
        save();
        watch = { state: 'watching', reason: `Reading your next 24 hours every ${READ_EVERY_MS / 60000} minutes; reminders ${state.leadMinutes} minutes before.` };
      } catch (e) { watch = { state: 'paused', reason: `Calendar could not be read: ${String(e?.message ?? e).slice(0, 160)}` }; }
    }
    nextReadAt = now() + READ_EVERY_MS;
    readTimer = setTimer(() => void read(), READ_EVERY_MS); readTimer?.unref?.();
  }
  const reschedule = () => { if (readTimer) clearTimer(readTimer); readTimer = null; return read(); };
  native.consent.onChange((e) => { if (e.capability === 'calendar-read' && state.alwaysOn) void reschedule(); });
  for (const r of state.reminders) schedule(r);

  const status = () => ({ alwaysOn: state.alwaysOn, leadMinutes: state.leadMinutes, watch: watch.state, reason: watch.reason, nextReadAt, pending: state.reminders.filter(due).length, upcoming: state.reminders.filter(r => !r.raised && r.dueAt > now()).length });
  async function setAlwaysOn(enabled, leadMinutes) {
    state.alwaysOn = enabled === true;
    if (Number.isInteger(leadMinutes) && leadMinutes >= 1 && leadMinutes <= 120) state.leadMinutes = leadMinutes;
    save();
    if (!state.alwaysOn) { if (readTimer) clearTimer(readTimer); readTimer = null; nextReadAt = null; watch = { state: 'off', reason: 'Always on is off.' }; }
    else await reschedule();
    return status();
  }

  async function handle(url, req, json) {
    if (!url.pathname.startsWith('/tai/background/')) return false;
    const isGet = req.method === 'GET';
    const g = guardRequest(req, { mutating: !isGet });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const p = url.pathname.slice('/tai/background/'.length);
    if (isGet && p === 'status') { json(200, status()); return true; }
    if (isGet && p === 'reminders') { json(200, { reminders: state.reminders.filter(due) }); return true; }
    if (isGet) { json(404, { error: 'unknown background route' }); return true; }
    const { body, error } = await readBoundedJson(req, 16 * 1024);
    if (error) { json(400, { error: 'Bad request.' }); return true; }
    if (p === 'always-on') { json(200, await setAlwaysOn(body?.enabled, body?.leadMinutes)); return true; }
    if (p === 'raised') { const r = state.reminders.find(x => x.id === String(body?.id ?? '')); if (r) { r.raised = true; save(); } json(200, { ok: !!r }); return true; }
    json(404, { error: 'unknown background route' }); return true;
  }
  if (state.alwaysOn) void read();
  return { handle, status, setAlwaysOn, read: reschedule, shutdown() { if (readTimer) clearTimer(readTimer); for (const t of fireTimers.values()) clearTimer(t); fireTimers.clear(); } };
}
