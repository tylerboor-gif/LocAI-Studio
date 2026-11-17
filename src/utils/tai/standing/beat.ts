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
import type { Job } from '../jobs/queue';
import type { CalendarEvent } from '../senses/calendar';
import type { MacReading, OpenLoop, StandingState } from './client';
import { sinceLastTime, suggest, updateLoops, type NoticedCommitment, type Suggestion } from './board';
import type { BeatReason } from './heartbeat';
import { DUE_SOON_MIN, type SpeakUpKind } from './speakUp';

export interface BeatReads {
  state(): Promise<StandingState>;
  mac(): Promise<MacReading | null>;
  /** today's events (null when the calendar read is off or failed) */
  calendar(): Promise<CalendarEvent[] | null>;
  remindersDueToday(): Promise<number | null>;
  /** messages since an ISO time: newest date and how many; never content (null when Mail reading is off or failed) */
  mailSince(sinceIso: string): Promise<{ count: number; newest: string | null } | null>;
  jobs(): readonly Job[];
  noticed(): Promise<NoticedCommitment[]>;
}
export interface BeatActs {
  patch(p: Partial<Pick<StandingState, 'loops' | 'mailMarker'>>): Promise<unknown>;
  note(n: { kind: 'since' | 'mail' | 'notice'; text: string; why?: string }): Promise<unknown>;
  /** offer one line to speak up (the speaker applies the setting, the turn rules and Stop) */
  speakUp(text: string, kind: SpeakUpKind, o?: { dueInMin?: number; key: string }): Promise<unknown>;
}
export interface BeatSummary { reason: BeatReason; at: number; since: number | null; mailCount: number | null; remindersDue: number | null; events: number | null; loops: OpenLoop[]; suggestions: Suggestion[]; since_: string[]; offered: string[]; modelWoken: false }

const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const safe = async <T,>(f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch { return null; } };

export async function runBeat(reason: BeatReason, since: number | null, now: number, reads: BeatReads, acts: BeatActs, o: { announced?: Set<string>; comingBack?: boolean } = {}): Promise<BeatSummary> {
  const announced = o.announced ?? new Set<string>();
  const state = await safe(() => reads.state());
  const [mac, events, remindersDue, noticed] = await Promise.all([safe(() => reads.mac()), safe(() => reads.calendar()), safe(() => reads.remindersDueToday()), safe(() => reads.noticed())]);
  // Mail: since the marker; the very first read counts only today's.
  const marker = state?.mailMarker ?? new Date(startOfDay(now)).toISOString();
  const mail = await safe(() => reads.mailSince(marker));
  const jobs = reads.jobs();
  const loops = updateLoops(state?.loops ?? [], now, { jobs, noticed: noticed ?? [] });
  const suggestions = suggest({ now, mac, jobs, loops, dismissals: state?.dismissals ?? {} });
  const finished = jobs.filter(j => j.origin === 'conversation' && j.state === 'done' && (j.endedAt ?? 0) > (since ?? now - 15 * 60_000));
  const upcoming = (events ?? []).filter(e => !e.allDay).map(e => ({ title: e.title, start: Date.parse(e.start) })).filter(e => Number.isFinite(e.start) && e.start > now).sort((a, b) => a.start - b.start);
  const lines = sinceLastTime({ since, mailCount: mail?.count ?? null, jobsFinished: finished.length, nextEvent: upcoming[0] ?? null, remindersDue });
  const offered: string[] = [];
  await acts.patch({ loops, ...(mail ? { mailMarker: mail.newest && Date.parse(mail.newest) > Date.parse(marker) ? new Date(mail.newest).toISOString() : (state?.mailMarker ?? marker) } : {}) }).catch(() => undefined);
  if (mail?.count) await acts.note({ kind: 'mail', text: `${mail.count} new email${mail.count === 1 ? '' : 's'} since ${new Date(since ?? startOfDay(now)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` }).catch(() => undefined);
  const others = lines.filter(l => !/new emails? since/.test(l));
  if (others.length && reason !== 'timer') await acts.note({ kind: 'since', text: others.join(' '), why: reason === 'wake' ? 'the Mac woke' : 'LocAI started' }).catch(() => undefined);
  // Due within ten minutes: offered once per event.
  for (const e of upcoming) {
    const mins = (e.start - now) / 60_000, key = `due:${e.title}:${e.start}`;
    if (mins > DUE_SOON_MIN || announced.has(key)) continue;
    announced.add(key); offered.push(key);
    await acts.speakUp(`${e.title.slice(0, 80)} starts in ${Math.max(1, Math.round(mins))} minute${Math.round(mins) <= 1 ? '' : 's'}.`, 'due-soon', { dueInMin: mins, key }).catch(() => undefined);
  }
  // Chatty: "Since last time" when Ty comes back (offered; the setting decides).
  if (o.comingBack && others.length) { offered.push('since-last-time'); await acts.speakUp(others.join(' '), 'since-last-time', { key: `since:${now}` }).catch(() => undefined); }
  return { reason, at: now, since, mailCount: mail?.count ?? null, remindersDue, events: events ? events.length : null, loops, suggestions, since_: lines, offered, modelWoken: false };
}
