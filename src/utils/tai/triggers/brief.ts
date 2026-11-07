// ── triggers/brief.ts (v6.8.6.3 Stage 3 Gate G §9.2) — the morning brief: host-first reads, bounded on-device writing ────
// Gathered by the host, all reads, all through the governed dispatcher under the brief trigger's origin:
//   · today's calendar (`sense.calendar.read`, only with the standing calendar read consent; otherwise said so);
//   · weather, ONLY when the owner turned it on for the brief with saved coordinates AND allowed that egress for the
//     trigger (Open-Meteo; coordinates leave this Mac); otherwise said so;
//   · TAI Activity follow-ups (unverified / failed / needs-your-look actions this week, trigger approvals waiting);
//   · yesterday's verified calendar additions that fall today.
// Each section is bounded (8 lines, 160 characters each; the whole input ≤ 3,000 characters, longer sections are cut
// with "and N more" by the host before any model sees them). Written by the on-device Apple model when available
// (free, this Mac, no tools); its text is used only if every time it names appears in the facts. Otherwise LocAI's own
// template writes it, and the brief says which wrote it. Sections are a list, so later readers (Mail, Reminders) add one.
import { claimsAction } from '../capabilities/actionState';
import type { dispatchCapability as Dispatch } from '../capabilities/dispatch';
import type { CalendarEvent } from '../senses/calendar';
import type { ActivityEntry } from '../activity/client';
import { currentWeather } from '../freeWeather';

export interface BriefSection { id: 'calendar' | 'weather' | 'follow-ups' | 'carried'; title: string; lines: string[]; status: 'read' | 'off' | 'failed' | 'empty' }
export interface MorningBrief { headline: string; full: string; sections: BriefSection[]; composedBy: 'apple-on-device' | 'template'; notes: string[]; facts: string }
export interface BriefDeps {
  dispatch: typeof Dispatch; turnId: string; now?: Date; signal?: AbortSignal;
  weather?: { latitude: number; longitude: number } | null;
  activity?: () => Promise<ActivityEntry[]>; pendingApprovals?: number;
  compose?: (prompt: string, signal?: AbortSignal) => Promise<string>;
  fetchImpl?: typeof fetch;
}
const LINE = 160, LINES = 8, TOTAL = 3000;
const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const cut = (s: string) => (s.length > LINE ? `${s.slice(0, LINE - 1)}…` : s);
const bound = (lines: string[]) => lines.length > LINES ? [...lines.slice(0, LINES - 1).map(cut), `and ${lines.length - LINES + 1} more`] : lines.map(cut);
const WMO: Record<number, string> = { 0: 'clear', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'fog', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow', 80: 'rain showers', 81: 'rain showers', 82: 'heavy showers', 95: 'thunderstorms' };

/** A carried event's name: the saved title from the create receipt, else a real name after the Activity prefix, else ''. */
export function carriedName(activityTitle: string, savedTitle: unknown): string {
  const saved = typeof savedTitle === 'string' ? savedTitle.replace(/\s+/g, ' ').trim() : '';
  if (saved) return saved.slice(0, 120);
  const rest = String(activityTitle ?? '').replace(/^Add (?:a |an )?(?:calendar )?event:?\s*/i, '').replace(/^[“”"'\s:–—-]+|[“”"'\s]+$/g, '').trim();
  return rest && !/^add (?:a |an )?(?:calendar )?event$/i.test(rest) ? rest.slice(0, 120) : '';
}

export async function buildMorningBrief(d: BriefDeps): Promise<MorningBrief> {
  const now = d.now ?? new Date(), notes: string[] = [];
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()), end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
  const sections: BriefSection[] = [];
  // TAI Activity (LocAI's own record; no capability needed), read first so carried events can be matched to today's list.
  let entries: ActivityEntry[] = [];
  try { entries = d.activity ? await d.activity() : []; } catch { notes.push('TAI Activity could not be read.'); }
  const yStart = start.getTime() - 86400000;
  const carriedLines = entries.filter(e => e.capabilityId === 'sense.calendar.create' && e.status === 'ran' && e.outcome === 'verified' && e.createdAt >= yStart && e.createdAt < start.getTime())
    .map(e => { const ev = ((e as unknown as { evidence?: Record<string, unknown> }).evidence ?? {}); return { e, s: String(ev.savedStart ?? ''), eventId: String(ev.eventId ?? ''), name: carriedName(e.title, ev.savedTitle) }; })
    .filter(x => x.s && x.name && Date.parse(x.s) >= start.getTime() && Date.parse(x.s) < end.getTime())
    .map(x => ({ eventId: x.eventId, line: `You added ${x.name} yesterday for ${time(x.s)} today.` }));
  const carriedIds = new Set(carriedLines.map(x => x.eventId).filter(Boolean));
  let todayEvents: CalendarEvent[] = [];
  // 1. Calendar (standing read consent; never asked unattended)
  const cal = await d.dispatch<{ events: CalendarEvent[]; ms: number }>({ id: 'sense.calendar.read', requestedBy: 'system', turnId: d.turnId, signal: d.signal, args: { start: start.toISOString(), end: end.toISOString() }, why: 'Morning brief: today’s calendar' });
  if (cal.status === 'ran') {
    const seen = new Set<string>();
    const ev = [...(cal.result?.value.events ?? [])].filter(e => { const key = `${e.eventId ?? e.title}|${e.start}`; if (seen.has(key)) return false; seen.add(key); return true; }).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    todayEvents = ev;
    sections.push({ id: 'calendar', title: 'Today', status: ev.length ? 'read' : 'empty', lines: ev.length ? bound(ev.map(e => (e.allDay ? `All day: ${e.title}` : `${time(e.start)} ${e.title}${e.location ? ` (${e.location})` : ''}`) + (e.eventId && carriedIds.has(e.eventId) ? ' (TAI added it yesterday)' : ''))) : ['Nothing on your calendar today.'] });
  } else sections.push({ id: 'calendar', title: 'Today', status: cal.status === 'failed' ? 'failed' : 'off', lines: [`Calendar not read: ${cal.reason}`] });
  // 2. Weather (only if the owner turned it on for the brief; zero egress otherwise)
  if (d.weather) {
    const args = { latitude: d.weather.latitude, longitude: d.weather.longitude, nonCommercial: true };
    const w = await d.dispatch<Awaited<ReturnType<typeof currentWeather>>>({ id: 'retrieval.weather', args, requestedBy: 'system', turnId: d.turnId, signal: d.signal, callerAlwaysAsks: true, why: 'Morning brief: weather',
      exec: async (a) => ({ value: await currentWeather(a, d.signal ?? new AbortController().signal, d.fetchImpl) }) });
    if (w.status === 'ran') { const c = w.result!.value.current as Record<string, number>; sections.push({ id: 'weather', title: 'Weather', status: 'read', lines: [`Now ${Math.round(c.temperature_2m)}°, ${WMO[c.weather_code] ?? 'conditions unknown'}, wind ${Math.round(c.wind_speed_10m)} km/h (Open-Meteo).`] }); }
    else sections.push({ id: 'weather', title: 'Weather', status: w.status === 'failed' ? 'failed' : 'off', lines: [`Weather not included: ${w.reason}`] });
  } else notes.push('Weather is off for the brief (turn it on with your coordinates in the brief’s settings; the coordinates then go to Open-Meteo).');
  // 3–4. Follow-ups and carried events from TAI Activity (read above)
  const week = now.getTime() - 7 * 86400000;
  const seenTargets = new Set<string>();
  const follow = entries.slice().sort((a, b) => b.createdAt - a.createdAt).filter(e => {
    const target = `${e.capabilityId}|${e.evidence?.eventId ?? e.inputs ?? e.id}`;
    if (seenTargets.has(target)) return false; seenTargets.add(target);
    return e.createdAt > Math.max(week, now.getTime() - 86400000) && e.status === 'ran' && !!e.verification?.spec && ['unverified', 'failed', 'needs-owner-look'].includes(e.outcome ?? '');
  }).slice(0, 3).map(e => `Check: ${e.title} (${e.outcome === 'needs-owner-look' ? 'needs your look' : e.outcome})`);
  if (d.pendingApprovals) follow.push(`${d.pendingApprovals} trigger action${d.pendingApprovals === 1 ? '' : 's'} waiting for your approval in TAI Activity`);
  sections.push({ id: 'follow-ups', title: 'Follow-ups', status: follow.length ? 'read' : 'empty', lines: follow.length ? bound(follow) : ['Nothing waiting on you in TAI Activity.'] });
  /* v6.8.6.4 Gate 4 (#96): an event named only by its Activity title ("Add a calendar event") produced "You added  yesterday".
   * The name comes from the saved title in the create receipt (or a real name after the Activity prefix); an unnamed
   * event is left out rather than described badly, and one already listed under Today is marked there, not repeated. */
  const carried = carriedLines.filter(x => !(x.eventId && todayEvents.some(e => e.eventId === x.eventId))).map(x => x.line);
  if (carried.length) sections.push({ id: 'carried', title: 'From yesterday', status: 'read', lines: bound(carried) });

  let facts = sections.map(s => `${s.title}:\n${s.lines.map(l => `- ${l}`).join('\n')}`).join('\n\n');
  if (facts.length > TOTAL) facts = sections.map(s => `${s.title}:\n${s.lines.slice(0, 3).map(l => `- ${l}`).join('\n')}${s.lines.length > 3 ? `\n- and ${s.lines.length - 3} more` : ''}`).join('\n\n').slice(0, TOTAL);
  const greeting = now.getHours() < 12 ? 'Good morning.' : 'Here is your brief.';
  const template = `${greeting}\n\n${facts}`;
  let composed: string | null = null;
  if (d.compose) {
    try {
      const out = (await d.compose(`Write a cohesive brief using ONLY these facts. Include every fact line exactly once, grouped by its section; do not repeat a summary of calendar or weather. Keep every time exactly as written. Do not add events, numbers, completed actions or advice. Use a time-neutral opening.\n\n${facts}`, d.signal)).trim();
      const times = out.match(/\b\d{1,2}:\d{2}\b/g) ?? [];
      if (out && !claimsAction(out) && out.length < 6000 && times.every(t => facts.includes(t)) && sections.every(s => s.lines.every(line => out.split(line).length === 2)) && (now.getHours() < 12 || !/good morning/i.test(out))) composed = out; else notes.push('The on-device model’s wording omitted, repeated or named something not in the facts, so LocAI’s own wording is used.');
    } catch (e) { notes.push(`Apple Intelligence was not available (${String((e as Error)?.message ?? e).slice(0, 120)}); LocAI’s own wording is used.`); }
  }
  const body = composed ?? template;
  const headline = `${sections[0].title}: ${sections[0].lines[0]}`.slice(0, 280);
  return { headline, full: `${body}${notes.length ? `\n\n${notes.join(' ')}` : ''}`, sections, composedBy: composed ? 'apple-on-device' : 'template', notes, facts };
}
