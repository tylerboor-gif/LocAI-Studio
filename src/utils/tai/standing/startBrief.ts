// ── standing/startBrief.ts (v6.8.8.7 session 4, Gate D1, D2) — the brief at LocAI's start ──
// Once per start of LocAI, and only when something was missed, she says a brief of at most about 20 seconds: reminders and
// Says that came due while LocAI was closed, what is next on today's calendar, how many things are waiting, and any new
// model (the separate new-model line folds into it; live.ts). Gathered by the host, as triggers/brief.ts gathers the
// morning brief, through the governed dispatcher (the calendar read is the ordinary one, so a calendar he turned off is
// never read). Written on device (Apple, no tools; its text is used only if every time it names is in the facts and it fits
// the bound; otherwise LocAI's own wording). Said through the Say path (sayAloud), never in a conversation, so nothing of it
// enters a conversation's transcript. During quiet hours (or while a conversation is live) it is not spoken: Mini TIA shows
// it in her dialog until he closes it (TaiMiniConversation.tsx MiniBrief).
import type { CalendarEvent } from '../senses/calendar';

/** About 20 seconds of speech. */
export const START_BRIEF_MAX_CHARS = 320;
/** When LocAI was last open (written each minute while it is), so "while LocAI was closed" has a start. */
export const LAST_OPEN_KEY = 'locai.tai.lastOpenAt.v1';
export interface StartBriefFacts {
  /** Says and reminders that came due while LocAI was closed (their names) */ missed: string[];
  /** the next timed event today, "Mix review at 3:00 PM", or null */ next: string | null;
  /** what is waiting ("2 changes overnight"), or null */ waiting: string | null;
  /** new models a provider listed, by name */ models: string[];
}
/** Only when something was missed: a reminder or Say that came due while LocAI was closed, or a new model. Pure. */
export const startBriefWanted = (f: StartBriefFacts) => f.missed.length > 0 || f.models.length > 0;
const list = (xs: readonly string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
/** The facts, one per line, for the on-device writer and the check. Pure. */
export function startBriefFacts(f: StartBriefFacts): string {
  return [f.missed.length ? `Came due while LocAI was closed: ${list(f.missed.slice(0, 4))}${f.missed.length > 4 ? ` and ${f.missed.length - 4} more` : ''}.` : '',
    f.next ? `Next today: ${f.next}.` : '', f.waiting ? `Waiting for you: ${f.waiting}.` : '',
    f.models.length ? `New model${f.models.length === 1 ? '' : 's'} listed: ${list(f.models.slice(0, 3))}.` : ''].filter(Boolean).join('\n');
}
/** LocAI's own wording, within the bound. Pure. */
export function startBriefTemplate(f: StartBriefFacts): string {
  const parts = [f.missed.length ? `While LocAI was closed, ${list(f.missed.slice(0, 3))}${f.missed.length > 3 ? ` and ${f.missed.length - 3} more` : ''} came due.` : '',
    f.next ? `Next today: ${f.next}.` : '', f.waiting ? `Waiting for you: ${f.waiting}.` : '',
    f.models.length ? `${list(f.models.slice(0, 2))} ${f.models.length === 1 ? 'is' : 'are'} new; it's in the Hub when you want it.` : ''].filter(Boolean);
  let out = '';
  for (const p of parts) { if ((out ? `${out} ${p}` : p).length > START_BRIEF_MAX_CHARS) break; out = out ? `${out} ${p}` : p; }
  return out;
}
/** The writer's text, if it may be used: within the bound, and every clock time it names is in the facts. Pure. */
export function writtenBriefOk(text: string, facts: string): boolean {
  const t = text.trim();
  return !!t && t.length <= START_BRIEF_MAX_CHARS && (t.match(/\b\d{1,2}:\d{2}\b/g) ?? []).every(x => facts.includes(x)) && !/\b(i (?:have|did|booked|sent|ordered))\b/i.test(t);
}
export const START_BRIEF_PROMPT = (facts: string) => `Write a short spoken greeting brief for Ty, at most two or three sentences, using ONLY these facts. Keep every time exactly as written. Add nothing.\n\n${facts}`;

export interface StartBriefDeps {
  now(): number;
  /** when LocAI was last open (null: never recorded; then the last 12 hours count) */ lastOpenAt(): number | null;
  /** trigger runs (Says, reminders she was set) the launcher recorded as missed, with when they were due */ missedRuns(): Promise<Array<{ name: string; scheduledFor: number | null; finishedAt: number | null }>>;
  /** reminders due between two times (names only) */ remindersDue(from: number, to: number): Promise<string[]>;
  /** today's calendar, through the ordinary read */ calendarToday(): Promise<CalendarEvent[] | null>;
  waiting(): string | null;
  /** new chat models a provider listed that she has not said, by name */ newModels(): Array<{ name: string; key: string }>;
  compose?(prompt: string): Promise<string>;
}
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** Gather the facts (host-first reads; nothing here leaves the Mac). */
export async function gatherStartBrief(d: StartBriefDeps): Promise<{ facts: StartBriefFacts; modelKeys: string[] }> {
  const now = d.now(), since = d.lastOpenAt() ?? now - 12 * 3600_000;
  const runs = await d.missedRuns().catch(() => []);
  const says = runs.filter(r => (r.scheduledFor ?? r.finishedAt ?? 0) >= since && (r.scheduledFor ?? 0) <= now).map(r => r.name);
  const rems = await d.remindersDue(since, now).catch(() => []);
  const events = await d.calendarToday().catch(() => null);
  const next = (events ?? []).filter(e => !e.allDay && Date.parse(e.start) > now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
  const models = d.newModels();
  return { facts: { missed: [...new Set([...says, ...rems])].slice(0, 8), next: next ? `${next.title} at ${clock(next.start)}` : null, waiting: d.waiting(), models: models.map(m => m.name) }, modelKeys: models.map(m => m.key) };
}
/** The brief's words: written on device when it passes the check, else LocAI's. */
export async function writeStartBrief(f: StartBriefFacts, compose?: (prompt: string) => Promise<string>): Promise<{ text: string; by: 'apple-on-device' | 'template' }> {
  const facts = startBriefFacts(f);
  if (compose) { try { const out = (await compose(START_BRIEF_PROMPT(facts))).trim(); if (writtenBriefOk(out, facts)) return { text: out, by: 'apple-on-device' }; } catch { /* LocAI's wording */ } }
  return { text: startBriefTemplate(f), by: 'template' };
}

/* ── D2: the brief held for Mini TIA's dialog (quiet hours, or a conversation was live) ── */
let shown: { text: string; at: number } | null = null, revision = 0;
const listeners = new Set<() => void>();
export const startBriefShown = () => shown;
export const subscribeStartBrief = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const startBriefRevision = () => revision;
export function showStartBrief(text: string | null, at = Date.now()): void { shown = text ? { text, at } : null; revision++; for (const f of [...listeners]) { try { f(); } catch { /* never breaks */ } } }
