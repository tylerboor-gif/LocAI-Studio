// ── standing/timers.ts (v6.8.8.7 session 4, Gate C) — the countdown: his timers, and anything counting down ──
// C1 · "Set a timer for ten minutes": the launcher holds the timers (scripts/tai-standing/timers.mjs; they survive a
//      reload; up to five). Set, cancel and "how long is left" come from the on-device command read or the deep brain's
//      tools, through mac/commands.ts (setting and cancelling go through the dispatcher, `timer.set` and `timer.cancel`).
// C2 · One visual for anything counting down (TaiCountdowns.tsx): every running timer, and the ten-minute mark of an event or
//      a reminder (standing/dueClock.ts offers it here, noteDueCountdown), as the same pill; the horizon's outer rim drains
//      for the soonest one.
// C3 · At zero: a short sound, her line through speakUp as something Ty set (it waits for him or her to finish, as a Say
//      does; quiet hours do not silence a timer he set), and the native notification as the backup when the page is closed
//      (scheduled for the end time when the timer is set or read; withdrawn when the page rings it itself).
// C4 · Today lists the running timers (TaiToday reads countdownsNow()).
import { afterReplay as replayOver } from '../telemetry/replayGate';
import { afterFirstLight } from '../../firstLight';
import { nativeNotify, nativeNotifyCancel } from './live';
import { notifyId } from './dueClock';

const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
export interface TaiTimer { id: string; label: string; setAt: number; endsAt: number }
type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setTimersTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
async function call<T>(path: string, body?: unknown): Promise<{ ok: boolean; status: number; body: T }> {
  const r = await fetchImpl(`/launcher/tai/standing/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: HEADERS, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { ok: r.ok, status: r.status, body: await r.json().catch(() => ({})) as T };
}
export const TIMERS_MAX = 5;

/* ── the countdowns the page knows (timers from the launcher; due marks from the due clock) ── */
export interface Countdown { id: string; kind: 'timer' | 'due'; label: string; startedAt: number; endsAt: number }
let timers: TaiTimer[] = [];
const dues = new Map<string, Countdown>();
let revision = 0;
const listeners = new Set<() => void>();
const changed = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks the clock */ } } };
export const subscribeCountdowns = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const countdownsRevision = () => revision;
export const timersNow = (): readonly TaiTimer[] => timers;
/** Everything counting down now, soonest first. */
export function countdownsNow(now = Date.now()): Countdown[] {
  for (const [k, d] of dues) if (d.endsAt <= now) dues.delete(k);
  return [...timers.map((t): Countdown => ({ id: t.id, kind: 'timer', label: t.label, startedAt: t.setAt, endsAt: t.endsAt })), ...dues.values()].sort((a, b) => a.endsAt - b.endsAt);
}
/** C2: the due clock's ten-minute mark ("due in 8 minutes") shows as the same pill until it is due. */
export function noteDueCountdown(m: { key: string; title: string; at: number; dueAt: number }): void { dues.set(m.key, { id: m.key, kind: 'due', label: m.title, startedAt: m.at, endsAt: m.dueAt }); changed(); }
/** How much of a countdown is left, 0..1 (the rim). Pure. */
export const fractionLeft = (c: Pick<Countdown, 'startedAt' | 'endsAt'>, now: number) => Math.max(0, Math.min(1, (c.endsAt - now) / Math.max(1, c.endsAt - c.startedAt)));

/* ── words ── */
/** "10 minutes", "1 minute 30 seconds", "45 seconds". Pure. */
export function durationWords(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const part = (n: number, w: string) => (n ? `${n} ${w}${n === 1 ? '' : 's'}` : '');
  return [part(h, 'hour'), part(m, 'minute'), h ? '' : part(r, 'second')].filter(Boolean).join(' ') || '0 seconds';
}
/** The pill's clock: "9:58", "1:02:05". Pure. */
export function clockLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}
const named = (t: Pick<TaiTimer, 'label'>) => (t.label ? `the ${t.label} timer` : 'the timer');
/** What she says at zero (a late one: when it finished). Pure. */
export function doneLine(t: TaiTimer, now: number): string {
  const late = now - t.endsAt > 90_000, at = new Date(t.endsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const head = t.label ? `Your ${t.label} timer` : 'Your timer';
  return late ? `${head} finished at ${at}.` : `${head} is done.`;
}
/** "4 minutes 30 seconds left on the tea timer." (several: each). Pure. */
export function leftLine(list: readonly TaiTimer[], now: number): string {
  if (!list.length) return 'No timer is running.';
  if (list.length === 1) return `${durationWords(list[0]!.endsAt - now)} left on ${named(list[0]!)}.`;
  return list.map(t => `${durationWords(t.endsAt - now)} on ${named(t)}`).join('; ') + '.';
}

/* ── the launcher's timers ── */
export async function readTimers(): Promise<TaiTimer[] | null> {
  try { const r = await call<{ timers?: TaiTimer[] }>('timers'); if (!r.ok) return null; timers = Array.isArray(r.body.timers) ? r.body.timers : []; changed(); schedule(); return timers; } catch { return null; }
}
export type TimerSet = { ok: true; timer: TaiTimer } | { ok: false; error: string };
export async function setTimer(seconds: number, label?: string | null): Promise<TimerSet> {
  const r = await call<{ timer?: TaiTimer; timers?: TaiTimer[]; error?: string }>('timer', { seconds: Math.round(seconds), ...(label ? { label: label.slice(0, 40) } : {}) });
  if (Array.isArray(r.body.timers)) { timers = r.body.timers; changed(); schedule(); }
  return r.ok && r.body.timer ? { ok: true, timer: r.body.timer } : { ok: false, error: r.body.error ?? 'The timer could not be set.' };
}
export type TimerCancel = { ok: true; timer: TaiTimer } | { ok: false; error: string; timers: TaiTimer[] };
export async function cancelTimer(o: { id?: string; label?: string | null } = {}): Promise<TimerCancel> {
  const r = await call<{ cancelled?: TaiTimer; timers?: TaiTimer[]; error?: string }>('timer/cancel', { ...(o.id ? { id: o.id } : {}), ...(o.label ? { label: o.label } : {}) });
  if (Array.isArray(r.body.timers)) { timers = r.body.timers; changed(); schedule(); }
  if (r.ok && r.body.cancelled) { void nativeNotifyCancel(nativeIdOf(r.body.cancelled)).catch(() => undefined); return { ok: true, timer: r.body.cancelled }; }
  return { ok: false, error: r.body.error ?? 'No timer was cancelled.', timers: r.body.timers ?? timers };
}

/* ── ringing (C3): the page rings each timer at its end; the native notification is the backup ── */
export interface TimerRinger {
  /** her line, through speakUp as something Ty set (quiet hours do not silence it) */ speak(text: string, key: string): Promise<unknown>;
  /** a short sound */ chime(): void;
}
let ringer: TimerRinger | null = null;
const due = new Map<string, ReturnType<typeof setTimeout>>();
const backups = new Set<string>();
export const nativeIdOf = (t: Pick<TaiTimer, 'id'>) => notifyId(`timer:${t.id}`);
function ring(t: TaiTimer): void {
  due.delete(t.id);
  if (!ringer) return;   // no page to ring it: the native backup does
  void nativeNotifyCancel(nativeIdOf(t)).catch(() => undefined); backups.delete(t.id);
  timers = timers.filter(x => x.id !== t.id); changed();
  void call('timer/rung', { id: t.id }).catch(() => undefined);
  // v6.8.8.7 s5 (U3): while a conversation replay runs, the chime and her line wait for it to end (telemetry/replayGate.ts).
  const r = ringer;
  void replayOver().then(afterFirstLight).then(() => {   // v6.9 s4: nor into First Light
    try { r.chime(); } catch { /* a sound never stops the line */ }
    void r.speak(doneLine(t, Date.now()), `timer:${t.id}`);
  });
}
function schedule(now = Date.now()): void {
  for (const [id, h] of [...due]) if (!timers.some(t => t.id === id)) { clearTimeout(h); due.delete(id); }
  for (const t of timers) {
    if (!backups.has(t.id) && t.endsAt > now) { backups.add(t.id); void nativeNotify(nativeIdOf(t), doneLine(t, t.endsAt), new Date(t.endsAt).toISOString()).catch(() => undefined); }
    if (due.has(t.id) || !ringer) continue;
    const h = setTimeout(() => ring(t), Math.max(0, t.endsAt - now));
    (h as { unref?: () => void }).unref?.();
    due.set(t.id, h);
  }
}
/** Start ringing (the standing layer, at LocAI's start): reads the launcher's timers; one that ended while no page was open
 *  rings once, late, saying when it finished. Returns the stop. */
export function startTimers(r: TimerRinger): () => void {
  ringer = r;
  void readTimers();
  return () => { ringer = null; for (const h of due.values()) clearTimeout(h); due.clear(); };
}
export function resetTimersForTests(): void { timers = []; dues.clear(); for (const h of due.values()) clearTimeout(h); due.clear(); backups.clear(); ringer = null; revision = 0; }

/** C3: a short chime from the page (two soft tones), when audio can play. */
export function chime(): void {
  try {
    const AC = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return;
    const ctx = new AC(), t0 = ctx.currentTime;
    for (const [i, f] of [[0, 880], [1, 1175]] as const) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.18); g.gain.exponentialRampToValueAtTime(0.18, t0 + i * 0.18 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.18 + 0.35);
      o.connect(g).connect(ctx.destination); o.start(t0 + i * 0.18); o.stop(t0 + i * 0.18 + 0.4);
    }
    setTimeout(() => { void ctx.close().catch(() => undefined); }, 1200);
  } catch { /* no audio here */ }
}
