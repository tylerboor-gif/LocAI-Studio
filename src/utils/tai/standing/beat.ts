// ── standing/beat.ts (v6.8.7.4 Gate 6, D6) — what one heartbeat does ──
//
// Each beat reads cheaply first: what's next on the calendar, reminders due today, new Mail since the last beat (counts
// only), job states, open loops getting old, and the Mac sense. No model is woken: every line the beat writes comes from a
// fixed template (a model would be woken only when something changed and needs words; nothing here does).
//   · Mail: only mail that arrived since the marker (the newest message already counted: a date, never content). The
//     first read ever counts only today's. Mail stays under its containment: the count reaches the board and nothing else;
//     no sender or subject is kept, spoken, put in a notification, memory or the private cloud.
//   · Reads go through the ordinary capability path, so Ty's switches and consents decide: a read that is off is skipped.
//   · Something due within ten minutes is offered to "speak up" (speakUp.ts decides); so is a job Ty asked for that
//     finished. "Since last time" goes to the board (and is spoken only with Chatty, when he comes back).
//   · v6.8.8.6 session 2 (Gate B1): a calendar or reminders read that answered also schedules the ten-minute marks ahead
//     (dueClock.ts), so the mark is offered on time rather than at the next beat. A failed read schedules nothing and
//     cancels nothing. A timed reminder inside its ten minutes is offered like an event.
import type { Job } from '../jobs/queue';
import type { CalendarEvent } from '../senses/calendar';
import type { MacReading, OpenLoop, StandingState } from './client';
import { changedLoops, droppedLoops, mailLine, sinceLastTime, type MailCount, suggest, updateLoops, type JobRow, type NoticedCommitment, type Suggestion } from './board';
import type { BeatReason } from './heartbeat';
import { DUE_SOON_MIN, type SpeakUpKind } from './speakUp';
import { DUE_MARK_MS, DUE_MARKS_MAX, dueKey, dueMarks, type DueMark, type DueSource } from './dueClock';

export interface BeatReads {
  state(): Promise<StandingState>;
  mac(): Promise<MacReading | null>;
  /** today's events (null when the calendar read is off or failed) */
  calendar(): Promise<CalendarEvent[] | null>;
  remindersDueToday(): Promise<number | null>;
  /** v6.8.8.6 B1: today's reminders with their due times (one read; when given, it is used for the count as well) */
  remindersToday?(): Promise<{ count: number; items: ReadonlyArray<{ title: string; due?: string; allDay?: boolean }> } | null>;
  /** messages since an ISO time: newest date and how many; never content (null when Mail reading is off or failed) */
  mailSince(sinceIso: string, markers: Readonly<Record<string, string>>): Promise<MailCount | null>;
  jobs(): readonly Job[];
  /** v6.8.8.6 session 2 (Gate A3): the jobs the store kept (finished ones too), so a job missing from this page's board
   *  is "no longer known" only once they were read. Null or a throw: not read this beat. */
  jobHistory?(): Promise<readonly JobRow[] | null>;
  noticed(): Promise<NoticedCommitment[]>;
}
export interface BeatActs {
  /** `loops`: only the loops this beat added or changed (the launcher merges them by id); `dropLoops`: closed loops whose
   *  source is gone. Resolves to the merged state when the launcher answers with one. */
  patch(p: Partial<Pick<StandingState, 'loops' | 'mailMarker' | 'mailMarkers'>> & { dropLoops?: string[] }): Promise<unknown>;
  note(n: { kind: 'since' | 'mail' | 'notice'; text: string; why?: string }): Promise<unknown>;
  /** offer one line to speak up (the speaker applies the setting, the turn rules and Stop) */
  speakUp(text: string, kind: SpeakUpKind, o?: { dueInMin?: number; key: string }): Promise<unknown>;
  /** v6.8.8.6 B1: replace one source's ten-minute marks (only after a read that answered) */
  schedule?(source: DueSource, marks: DueMark[]): Promise<unknown>;
}
/** v6.8.8.6 session 3 (Gate T): a timed event or reminder still ahead today, and its ten-minute mark (when she tells him). */
export interface AheadItem { source: DueSource; title: string; at: number; tellAt: number }
export interface BeatSummary { reason: BeatReason; at: number; since: number | null; mailCount: number | null; mailAtLeast?: boolean; remindersDue: number | null; events: number | null; loops: OpenLoop[]; suggestions: Suggestion[]; since_: string[]; offered: string[]; modelWoken: false;
  /** Gate T: what is timed and still ahead today, earliest first (Today's Next up and the rest of its day). Absent from a
   *  summary made before this build. `reminders` false: the reminders read was off or failed (only events are listed). */
  ahead?: AheadItem[]; aheadRead?: { calendar: boolean; reminders: boolean } }

const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const safe = async <T,>(f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch { return null; } };

export async function runBeat(reason: BeatReason, since: number | null, now: number, reads: BeatReads, acts: BeatActs, o: { announced?: Set<string>; comingBack?: boolean } = {}): Promise<BeatSummary> {
  const announced = o.announced ?? new Set<string>();
  const state = await safe(() => reads.state());
  const [mac, events, remindersRead, noticed, history] = await Promise.all([safe(() => reads.mac()), safe(() => reads.calendar()),
    safe(async () => (reads.remindersToday ? reads.remindersToday() : (async () => { const n = await reads.remindersDueToday(); return n == null ? null : { count: n, items: [] }; })())), safe(() => reads.noticed()), safe(async () => (reads.jobHistory ? reads.jobHistory() : null))]);
  const remindersDue = remindersRead?.count ?? null;
  const reminderTimes = (remindersRead?.items ?? []).filter(r => !r.allDay && r.due).map(r => ({ title: r.title, at: Date.parse(r.due!) })).filter(r => Number.isFinite(r.at));
  // Mail: since the marker; the very first read counts only today's.
  const marker = state?.mailMarker ?? new Date(startOfDay(now)).toISOString();
  // Gate A4: each account is counted since its own marker; the shared one is the start for an account without one.
  const markers = state?.mailMarkers ?? {};
  const mail = await safe(() => reads.mailSince(marker, markers));
  const jobs = reads.jobs();
  // Gate A3: a failed state read (null) changes no loop this beat: the list it would replace was never read. A failed read
  // of the commitments or of the kept jobs leaves what they decide as it was (updateLoops).
  const prevLoops = state?.loops ?? [];
  const loops = state ? updateLoops(prevLoops, now, { jobs, noticed, history }) : [];
  const suggestions = suggest({ now, mac, jobs, loops, dismissals: state?.dismissals ?? {} });
  const ended = (state: Job['state']) => jobs.filter(j => j.origin === 'conversation' && j.state === state && (j.endedAt ?? 0) > (since ?? now - 15 * 60_000));
  const finished = ended('done');
  const upcoming = (events ?? []).filter(e => !e.allDay).map(e => ({ id: e.eventId, title: e.title, start: Date.parse(e.start) })).filter(e => Number.isFinite(e.start) && e.start > now).sort((a, b) => a.start - b.start);
  const lines = sinceLastTime({ since, mailCount: mail?.count ?? null, mailAtLeast: mail?.atLeast, jobsFinished: finished.length, jobsFailed: ended('failed').length, jobsCancelled: ended('cancelled').filter(j => j.why !== 'owner-stop' && j.why !== 'never-mind').length, nextEvent: upcoming[0] ?? null, remindersDue });
  const offered: string[] = [];
  const loopPatch = state ? { loops: changedLoops(prevLoops, loops), dropLoops: droppedLoops(prevLoops, loops) } : {};
  const merged = await acts.patch({ ...loopPatch, ...(mail ? { mailMarkers: mail.markers, mailMarker: mail.newest && Date.parse(mail.newest) > Date.parse(marker) ? new Date(mail.newest).toISOString() : (state?.mailMarker ?? marker) } : {}) }).catch(() => undefined) as Partial<StandingState> | undefined;
  const loopsNow = Array.isArray(merged?.loops) ? merged.loops : loops;
  if (mail?.count) await acts.note({ kind: 'mail', text: mailLine(mail.count, mail.atLeast, new Date(since ?? startOfDay(now)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) }).catch(() => undefined);
  const others = lines.filter(l => !/new emails? since/.test(l));
  if (others.length && reason !== 'timer') await acts.note({ kind: 'since', text: others.join(' '), why: reason === 'wake' ? 'the Mac woke' : 'LocAI started' }).catch(() => undefined);
  // B1: the marks ahead, from the reads that answered (the clock offers each at its mark).
  if (acts.schedule) {
    if (events) await acts.schedule('calendar', dueMarks('calendar', (events ?? []).map(e => ({ id: e.eventId, title: e.title, at: Date.parse(e.start), allDay: e.allDay })), now)).catch(() => undefined);
    if (remindersRead && reads.remindersToday) await acts.schedule('reminders', dueMarks('reminders', reminderTimes, now)).catch(() => undefined);
  }
  // Due within ten minutes now (its mark already passed): offered once per event (its id and start), and per timed reminder.
  const dueNow = [...upcoming.map(e => ({ key: dueKey('calendar', { id: e.id, title: e.title, at: e.start }), at: e.start, line: (m: string) => `${e.title.slice(0, 80)} starts in ${m}.` })),
    ...reminderTimes.filter(r => r.at > now).map(r => ({ key: dueKey('reminders', r), at: r.at, line: (m: string) => `${r.title.slice(0, 80)} is due in ${m}.` }))].sort((a, b) => a.at - b.at);
  for (const e of dueNow) {
    const mins = (e.at - now) / 60_000;
    if (mins > DUE_SOON_MIN || announced.has(e.key)) continue;
    announced.add(e.key); offered.push(e.key);
    const m = Math.max(1, Math.round(mins));
    await acts.speakUp(e.line(`${m} minute${m === 1 ? '' : 's'}`), 'due-soon', { dueInMin: mins, key: e.key }).catch(() => undefined);
  }
  // Chatty: "Since last time" when Ty comes back (offered; the setting decides).
  if (o.comingBack && others.length) { offered.push('since-last-time'); await acts.speakUp(others.join(' '), 'since-last-time', { key: `since:${now}` }).catch(() => undefined); }
  const ahead: AheadItem[] = [...upcoming.map(e => ({ source: 'calendar' as const, title: e.title.slice(0, 80), at: e.start })),
    ...reminderTimes.filter(r => r.at > now).map(r => ({ source: 'reminders' as const, title: r.title.slice(0, 80), at: r.at }))]
    .sort((a, b) => a.at - b.at).slice(0, DUE_MARKS_MAX).map(i => ({ ...i, tellAt: i.at - DUE_MARK_MS }));
  return { reason, at: now, since, mailCount: mail?.count ?? null, mailAtLeast: mail?.atLeast ?? false, remindersDue, events: events ? events.length : null, loops: loopsNow, suggestions, since_: lines, offered, modelWoken: false,
    ahead, aheadRead: { calendar: events != null, reminders: remindersRead != null && !!reads.remindersToday } };
}
