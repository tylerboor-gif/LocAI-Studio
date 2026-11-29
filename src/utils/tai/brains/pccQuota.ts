// ── brains/pccQuota.ts (v6.8.7.3 D1) — how much of Apple's private cloud is left, and whether TIA may reach for it ──
// Two sources, never mixed up on screen:
//   · Apple's own report, read through LocAI Senses (module privateCloud, op quota). Apple gives three states and a
//     reset date, not a percentage: below the limit, approaching the limit, limit reached.
//   · When that read does not work on this Mac: LocAI's own count of the escalations it made today, labelled as
//     LocAI's count. A quota error from the "TAI Cloud" shortcut then means "spent until tomorrow".
// Automatic escalation stops when little is left (Apple says "approaching the limit"), keeping the rest for "think
// harder"; when it is spent, TIA says so instead of running the shortcut and failing. Choices and counts only: no
// prompt or reply text is kept here.
import { nativeInvoke } from '../nativeClient';
import { taiPrefGet, taiPrefSet } from '../prefsStore';

export type PccLevel = 'plenty' | 'low' | 'spent' | 'unknown';
export interface PccQuota {
  /** `apple`: Apple's report. `locai-count`: the read is not available here; LocAI counts its own escalations. */
  basis: 'apple' | 'locai-count';
  level: PccLevel;
  /** When the quota refreshes (Apple's date), or the start of tomorrow for a spent LocAI count. */
  resetAt: number | null;
  /** LocAI's own escalations today (always kept; shown only on the `locai-count` basis). */
  countToday: number;
  /** Why Apple's report is not used, when it is not. */
  readProblem?: string;
  at: number;
}

const KEY = 'locai:tai:pcc-usage:v1';
const dayOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const tomorrow = (t: number) => { const d = new Date(t); d.setHours(24, 0, 0, 0); return d.getTime(); };
interface Usage { day: string; count: number; spentUntil: number | null }
function readUsage(now: number): Usage {
  try {
    const v = JSON.parse(taiPrefGet(KEY) ?? 'null') as Partial<Usage> | null;
    if (v && v.day === dayOf(now) && Number.isInteger(v.count)) return { day: v.day, count: v.count!, spentUntil: typeof v.spentUntil === 'number' && v.spentUntil > now ? v.spentUntil : null };
    if (v && typeof v.spentUntil === 'number' && v.spentUntil > now) return { day: dayOf(now), count: 0, spentUntil: v.spentUntil };
  } catch { /* a damaged count starts again at zero */ }
  return { day: dayOf(now), count: 0, spentUntil: null };
}
const writeUsage = (u: Usage) => { try { taiPrefSet(KEY, JSON.stringify(u)); } catch { /* counting is best effort */ } };

/** One escalation through the "TAI Cloud" shortcut left this Mac (explicit or automatic). */
export function notePccEscalation(now = Date.now()): void { const u = readUsage(now); writeUsage({ ...u, count: u.count + 1 }); invalidate(); }
/** The shortcut failed with a quota error: treated as spent until tomorrow (or Apple's reset date when known). */
export function notePccQuotaError(now = Date.now(), resetAt: number | null = null): void { const u = readUsage(now); writeUsage({ ...u, spentUntil: resetAt && resetAt > now ? resetAt : tomorrow(now) }); invalidate(); }
/** Whether a failed run's error text reads like a quota error (Apple's wording varies; "limit" and "quota" are stable). */
export const looksLikeQuotaError = (raw: string | undefined | null) => !!raw && /\b(quota|usage limit|limit (was |has been )?reached|daily limit|too many requests|rate limit)\b/i.test(raw);

type QuotaRead = { basis?: string; availability?: string; state?: string; limitReached?: boolean; resetAtMs?: number | null };
export type QuotaReader = () => Promise<QuotaRead>;
const senseRead: QuotaReader = async () => (await nativeInvoke<QuotaRead>('senses', 'privateCloud', 'quota', {}, { deadlineMs: 4000, trace: false })).result;

let cache: PccQuota | null = null;
const listeners = new Set<() => void>(); let revision = 0;
function invalidate() { cache = null; revision++; for (const f of listeners) f(); }
export const subscribePccQuota = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const pccQuotaRevision = () => revision;
export const PCC_QUOTA_TTL_MS = 60_000;

/** The quota state, read at most once a minute. Never throws: an unreadable quota falls back to LocAI's count. */
export async function readPccQuota(deps: { read?: QuotaReader; now?: () => number; fresh?: boolean } = {}): Promise<PccQuota> {
  const now = (deps.now ?? Date.now)();
  if (!deps.fresh && !deps.read && cache && now - cache.at < PCC_QUOTA_TTL_MS) return cache;
  const usage = readUsage(now);
  let out: PccQuota;
  try {
    const r = await (deps.read ?? senseRead)();
    const level: PccLevel = r.limitReached === true || r.state === 'limit-reached' ? 'spent' : r.state === 'approaching-limit' ? 'low' : r.state === 'below-limit' ? 'plenty' : 'unknown';
    if (level === 'unknown') throw new Error(`Apple reported no quota state (${String(r.state ?? 'none').slice(0, 40)})`);
    out = { basis: 'apple', level, resetAt: typeof r.resetAtMs === 'number' ? r.resetAtMs : null, countToday: usage.count, at: now };
  } catch (e) {
    out = { basis: 'locai-count', level: usage.spentUntil ? 'spent' : 'unknown', resetAt: usage.spentUntil, countToday: usage.count, readProblem: String((e as Error)?.message ?? e).slice(0, 160), at: now };
  }
  if (!deps.read) { cache = out; }
  return out;
}

/** May TIA escalate by herself right now? Low keeps the rest for "think harder"; spent never runs. */
export function autoEscalationAllowed(q: PccQuota): { allowed: boolean; reason?: string } {
  if (q.level === 'spent') return { allowed: false, reason: `Apple's private cloud is used up${resetPhrase(q)}; answered on this Mac.` };
  if (q.level === 'low') return { allowed: false, reason: `Apple's private cloud is running low${resetPhrase(q)}, so TIA is keeping the rest for when you say "think harder"; answered on this Mac.` };
  return { allowed: true };
}
/** What TIA says instead of running the shortcut when the quota is spent and the owner asked for the cloud. */
export function spentNotice(q: PccQuota): string { return `Apple's private cloud is used up${resetPhrase(q)}, so here's my answer from this Mac.`; }

const resetPhrase = (q: PccQuota) => q.resetAt ? ` until ${resetDay(q.resetAt, q.at)}` : '';
export function resetDay(resetAt: number, now: number): string {
  const d = new Date(resetAt), today = new Date(now);
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (days <= 0) return `${time} today`;
  if (days === 1) return 'tomorrow';
  return days < 7 ? d.toLocaleDateString(undefined, { weekday: 'long' }) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
/** v6.8.8.4 Gate B (4): the one wording for Apple's own state, wherever LocAI shows it (the top-bar chip, Health, the
 *  Routing tab, "Private cloud today"). Before, the chip said "approaching the limit", Health "running low" and the
 *  day's line "below the limit" for the same reading. */
export const APPLE_STATE_WORDS: Readonly<Record<'plenty' | 'low' | 'spent', string>> = Object.freeze({ plenty: 'plenty left', low: 'running low', spent: 'used up' });
/** One plain line for Health and the Routing tab. */
export function pccQuotaLine(q: PccQuota): string {
  if (q.basis === 'apple') {
    const left = APPLE_STATE_WORDS[q.level === 'plenty' || q.level === 'low' ? q.level : 'spent'];
    return `Apple's private cloud: ${left}${q.resetAt ? `, resets ${resetDay(q.resetAt, q.at)}` : ''}`;
  }
  const n = q.countToday === 1 ? '1 time' : `${q.countToday} times`;
  return q.level === 'spent' ? `Apple's private cloud: used up${resetPhrase(q)} (LocAI's count: used ${n} today)` : `Apple's private cloud: used ${n} today (LocAI's count; Apple's own figure can't be read on this Mac)`;
}
export function resetPccQuotaForTests(): void { cache = null; }
