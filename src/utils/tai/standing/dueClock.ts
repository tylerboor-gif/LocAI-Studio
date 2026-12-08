// ── standing/dueClock.ts (v6.8.8.6 session 2, Gate B1) — the ten-minute mark, on time ──────────────────────────────────
// Before: "due within ten minutes" was seen only by a heartbeat (every 15 minutes), so an event could be announced with
// four minutes left, or not at all. Now each calendar read and each reminders read schedules the ten-minute mark of every
// timed event and timed reminder still ahead today:
//   · a page timer at the mark offers the line to speak up (speakUp.ts decides: the setting, quiet hours, the turn rules);
//   · a native notification (Gate B2) one minute after the mark, as the backup when the page is closed or asleep. The page
//     cancels it when it handles the mark itself, so Ty sees one, not two. It is scheduled only when the speak-up setting
//     is not Off and the mark is outside quiet hours. Its line says the clock time, so a late banner is still true.
//   · offered once: the key is the event's id plus its start (a reminder: its title plus its due time), shared with the
//     beat's own due-soon check;
//   · a moved event moves its mark (same id, new time); a deleted one, or one no longer timed, cancels it. A read that
//     failed changes nothing: marks are only replaced by a read that answered.
// v6.8.8.6 session 3 (Gate N): a deleted or moved event's backup never fires, also after a reload. Cause (GATE_B question
// 2): the backups this page scheduled were known only in its memory (`held`), so after a reload a deleted event's backup
// stayed scheduled in macOS. Now every read that answered also asks Senses which of TIA's notifications are still waiting
// (`pending`, ids and times only) and withdraws each of this source's backups that the read no longer wants, or whose time
// differs from its mark's backup time. The first read after a start-up is the start-up reconcile. Each backup scheduled or
// withdrawn is reported (onNative) for its TIA Activity row.
// Pure planning (dueMarks) plus a small scheduler with injected timers and native calls.
import { DUE_SOON_MIN } from './speakUp';

export const DUE_MARK_MS = DUE_SOON_MIN * 60_000;
/** The native backup comes this long after the mark: the page, when it is awake, handles the mark first. */
export const NATIVE_BACKUP_MS = 60_000;
export const DUE_MARKS_MAX = 12;
export type DueSource = 'calendar' | 'reminders';

export interface DueMark {
  /** the notification id: stable per event (moves replace it) */
  id: string;
  /** offered once per this key (shared with the beat's due-soon check) */
  key: string;
  source: DueSource;
  /** the ten-minute mark */
  at: number;
  /** the start or due time */
  dueAt: number;
  title: string;
}
export interface DueItem { id?: string; title: string; at: number; allDay?: boolean }

const clockWords = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** Notification ids: letters, digits, dot, colon, dash, underscore (NotifyModule's rule). */
export const notifyId = (raw: string) => raw.replace(/[^A-Za-z0-9.:_-]+/g, '-').slice(0, 110);
/** The key the beat and the clock share: one offer per event and start. */
export const dueKey = (source: DueSource, item: Pick<DueItem, 'id' | 'title' | 'at'>) => source === 'calendar' ? `due:${item.id || item.title}:${item.at}` : `due:reminder:${item.title}:${item.at}`;

/** The marks still ahead: timed items only, starting after now, whose mark has not passed (a mark already passed is the
 *  beat's to offer at once). Earliest first, at most DUE_MARKS_MAX. Pure. */
export function dueMarks(source: DueSource, items: readonly DueItem[], now: number): DueMark[] {
  return items.filter(i => !i.allDay && Number.isFinite(i.at) && i.at - DUE_MARK_MS > now)
    .sort((a, b) => a.at - b.at).slice(0, DUE_MARKS_MAX)
    .map(i => ({ id: notifyId(`${source === 'calendar' ? 'cal' : 'rem'}:${source === 'calendar' ? (i.id || i.title) : `${i.title}:${i.at}`}`), key: dueKey(source, i), source, at: i.at - DUE_MARK_MS, dueAt: i.at, title: i.title.slice(0, 80) }));
}
/** What is spoken at the mark (minutes left, as the beat says it). Pure. */
export function dueLine(m: Pick<DueMark, 'source' | 'title' | 'dueAt'>, now: number): string {
  const mins = Math.max(1, Math.round((m.dueAt - now) / 60_000));
  return m.source === 'calendar' ? `${m.title} starts in ${mins} minute${mins === 1 ? '' : 's'}.` : `${m.title} is due in ${mins} minute${mins === 1 ? '' : 's'}.`;
}
/** The native backup's line: the clock time, so it is true whenever it is seen. Pure. */
export function dueNotice(m: Pick<DueMark, 'source' | 'title' | 'dueAt'>): string {
  return m.source === 'calendar' ? `${m.title} starts at ${clockWords(m.dueAt)}.` : `${m.title} is due at ${clockWords(m.dueAt)}.`;
}

export interface DueClockDeps {
  now(): number;
  setTimer(f: () => void, ms: number): unknown;
  clearTimer(h: unknown): void;
  /** offer the line at the mark (the caller applies "offered once" and speakUp) */
  offer(m: DueMark): Promise<unknown>;
  /** may a native backup be shown at this time? (the setting is not Off, the time is outside quiet hours) */
  nativeAllowed(at: number): Promise<boolean>;
  showNative(id: string, body: string, atIso: string): Promise<boolean>;
  cancelNative(id: string): Promise<unknown>;
  /** TIA's notifications still waiting in macOS (ids as shown here); null when Senses could not say. */
  listNative?(): Promise<ReadonlyArray<{ id: string; at?: string | number | null }> | null>;
  /** a backup was scheduled, or withdrawn (for TIA Activity) */
  onNative?(e: NativeEvent): void;
}
export type NativeEvent =
  | { kind: 'scheduled'; mark: DueMark; showAt: number; ok: boolean }
  | { kind: 'withdrawn'; id: string; showAt: number | null; why: string };
/** The notification id prefix each source's backups carry (dueMarks). Other ids (speak-up lines) are never touched. */
export const NATIVE_PREFIX: Record<DueSource, string> = { calendar: 'cal:', reminders: 'rem:' };
export const WITHDRAWN_WHY = {
  handled: 'LocAI was open at the ten-minute mark and handled it.',
  moved: 'the time changed.',
  gone: 'it is no longer on your calendar or reminders, or no longer timed.',
  passed: 'its ten-minute mark passed while LocAI was open, so LocAI handled it.',
} as const;
const timeOf = (v: string | number | null | undefined): number | null => (typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v) : NaN) || null;
/** Which pending backups of a source a read no longer wants: not among its marks, or at another time. Pure. */
export function staleNative(source: DueSource, marks: readonly DueMark[], pending: ReadonlyArray<{ id: string; at?: string | number | null }>, now: number): { id: string; showAt: number | null; why: string }[] {
  const want = new Map(marks.map(m => [m.id, m.at + NATIVE_BACKUP_MS]));
  const out: { id: string; showAt: number | null; why: string }[] = [];
  for (const p of pending) {
    if (!p.id.startsWith(NATIVE_PREFIX[source])) continue;
    const showAt = timeOf(p.at);
    if (!want.has(p.id)) out.push({ id: p.id, showAt, why: showAt != null && showAt - NATIVE_BACKUP_MS <= now ? WITHDRAWN_WHY.passed : WITHDRAWN_WHY.gone });
    else if (showAt != null && Math.abs(showAt - want.get(p.id)!) > 1000) out.push({ id: p.id, showAt, why: WITHDRAWN_WHY.moved });
  }
  return out;
}
export interface DueClock {
  /** replace one source's marks with the ones from a read that answered */
  sync(source: DueSource, marks: readonly DueMark[]): Promise<void>;
  pending(): DueMark[];
  stop(): void;
}

export function createDueClock(deps: DueClockDeps): DueClock {
  const held = new Map<string, { mark: DueMark; timer: unknown; native: boolean }>();
  const told = (e: NativeEvent) => { try { deps.onNative?.(e); } catch { /* a reporter never breaks the clock */ } };
  const drop = (id: string, cancelNative: boolean, why: string | null) => {
    const h = held.get(id); if (!h) return;
    deps.clearTimer(h.timer); held.delete(id);
    if (cancelNative && h.native) void deps.cancelNative(id).catch(() => undefined);
    if (h.native && why) told({ kind: 'withdrawn', id, showAt: h.mark.at + NATIVE_BACKUP_MS, why });
  };
  const fire = (id: string) => {
    const h = held.get(id); if (!h) return;
    held.delete(id);
    // The page is awake at the mark: it handles it, and the native backup is withdrawn.
    if (h.native) { void deps.cancelNative(id).catch(() => undefined); told({ kind: 'withdrawn', id, showAt: h.mark.at + NATIVE_BACKUP_MS, why: WITHDRAWN_WHY.handled }); }
    void deps.offer(h.mark).catch(() => undefined);
  };
  return {
    async sync(source, marks) {
      const want = new Map(marks.map(m => [m.id, m]));
      // A moved mark keeps its id (the new show replaces the old banner); its old row is noted withdrawn when the time changed.
      for (const [id, h] of [...held]) if (h.mark.source === source && (!want.has(id) || want.get(id)!.at !== h.mark.at || want.get(id)!.title !== h.mark.title))
        drop(id, !want.has(id), !want.has(id) ? WITHDRAWN_WHY.gone : want.get(id)!.at !== h.mark.at ? WITHDRAWN_WHY.moved : null);
      for (const m of marks) {
        if (held.has(m.id)) continue;
        const timer = deps.setTimer(() => fire(m.id), Math.max(0, m.at - deps.now()));
        const entry = { mark: m, timer, native: false };
        held.set(m.id, entry);
        const backupAt = m.at + NATIVE_BACKUP_MS;
        // Showing under the same id replaces the earlier one (a moved event). When no backup is shown (not allowed, or
        // the show failed), any earlier one under this id is withdrawn, so a moved event never keeps its old banner.
        const shown = await deps.nativeAllowed(backupAt).catch(() => false) && await deps.showNative(m.id, dueNotice(m), new Date(backupAt).toISOString()).catch(() => false);
        // The mark may have fired, or been replaced, while the show was in flight: then the backup is withdrawn at once.
        if (held.get(m.id) === entry) entry.native = shown;
        if (!shown || held.get(m.id) !== entry) void deps.cancelNative(m.id).catch(() => undefined);
        if (shown) told({ kind: 'scheduled', mark: m, showAt: backupAt, ok: true });
        if (shown && held.get(m.id) !== entry) told({ kind: 'withdrawn', id: m.id, showAt: backupAt, why: WITHDRAWN_WHY.handled });
      }
      // The reconcile: what macOS still holds for this source that this read does not want (a reload forgot it).
      const pending = deps.listNative ? await deps.listNative().catch(() => null) : null;
      for (const p of pending ? staleNative(source, marks, pending, deps.now()) : []) {
        if (held.has(p.id) && p.why === WITHDRAWN_WHY.moved) continue;   // just rescheduled above under the same id
        void deps.cancelNative(p.id).catch(() => undefined);
        told({ kind: 'withdrawn', id: p.id, showAt: p.showAt, why: p.why });
      }
    },
    pending: () => [...held.values()].map(h => h.mark).sort((a, b) => a.at - b.at),
    stop() { for (const id of [...held.keys()]) drop(id, false, null); },
  };
}
