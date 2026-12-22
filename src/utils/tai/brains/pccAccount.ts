// ── brains/pccAccount.ts (v6.8.8.7 session 2, Gate A) — what LocAI knows about its allowance on Apple's cloud ──
// The launcher keeps the account (scripts/locai-pcc-account.mjs, from the usage log every call writes): for each route to
// Apple's cloud, the calls of the last 24 hours by what they were for, each refusal for the limit with the count that stood
// when it came, the limit as learned on this Mac (or an outside estimate, said as one), and whether the route is limited
// and until when. Here: reading it (at most every 15 seconds; a turn that saw a refusal reads it fresh) and saying it in
// words for the chip on TIA's tab, Health's line and "Private cloud today". Apple's own gauge (pccQuota.ts) is Apple's
// three-state quota for apps that hold Apple's entitlement: it does not count fm serve, so it is shown once, in the detail,
// as what it is. Reading sends nothing to Apple.

import { sayDate } from '../dateWords';

export type AccountRoute = 'pcc' | 'cloud-pro';
/** v6.8.8.7 s3: what a call was for. `overrides`: run under Ty's "Run it anyway" (F3); `proving`: the launcher's own call
 *  that proves a route reaches Apple at start (F5). */
export type AccountKind = 'conversation' | 'sleep' | 'checks' | 'overrides' | 'proving';
export type KindCounts = Record<AccountKind, number>;
export interface RouteAccount {
  /** F1: `used` and `answered` are both the calls Apple answered; refused calls are beside them, never added in. A call that
   *  never reached Apple (its Terminal window not open) is `notReached`. */
  route: AccountRoute; used: number; answered: number; refused?: number; notReached?: number; byKind: KindCounts; refusedByKind?: KindCounts;
  refusals: Array<{ at: number; stood: number; purpose: string }>;
  limit: { value: number; basis: 'learned' | 'outside-estimate'; at: number | null; from: number };
  left: number; limited: { since: number; lastAt: number; until: number; refusals: number } | null; turnFirst: boolean; reserve: number;
}
export interface PccAccount {
  at: number; windowMs: number; routes: Record<AccountRoute, RouteAccount>;
  checks: { used: number; budget: number; left: number; sleepUsed: number; sleepCap: number; sleepLeft: number };
  /** F5: while the private cloud's Terminal window is not open: what LocAI says, and whether it is reopening it. */
  down?: { why: 'not-in-this-context'; at: number; reopening: boolean; line: string } | null;
}

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setPccAccountTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); cache = null; }
const HEADERS = { 'X-LocAI-Client': 'locai-app' };
export const PCC_ACCOUNT_TTL_MS = 15_000;
let cache: PccAccount | null = null, cacheAt = 0;
const listeners = new Set<() => void>(); let revision = 0;
export const subscribePccAccount = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const pccAccountRevision = () => revision;
/** Something changed it (a turn's call refused or answered): the next read is fresh and the chip reads again. */
export function invalidatePccAccount(): void { cache = null; revision++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks it */ } } }

/** The account now, or null when the launcher does not answer (an older launcher, or LocAI's launcher is down). */
export async function readPccAccount(opts: { fresh?: boolean; now?: () => number; signal?: AbortSignal } = {}): Promise<PccAccount | null> {
  const now = (opts.now ?? Date.now)();
  /* v6.8.8.11 s3 (Gate C). Cause: "its window is not open" ends by itself in seconds (the launcher reopens it), but a reading kept
     from that moment was served for 15 more, and each turn in them left deep brain first for the on-device split. */
  if (!opts.fresh && cache && !cache.down && now - cacheAt < PCC_ACCOUNT_TTL_MS) return cache;
  try {
    const r = await fetchImpl('/launcher/tai/pcc/account', { headers: HEADERS, signal: opts.signal });
    if (!r.ok) return null;
    const a = await r.json() as PccAccount;
    if (!a?.routes?.pcc) return null;
    cache = a; cacheAt = now;
    return a;
  } catch { return null; }
}

/* Who answers while the private cloud is limited, in words: the depth chart (deepSeat.ts) tells this module. */
let meanwhile: () => string = () => "Apple's on-device model answers deep questions meanwhile.";
export function setMeanwhileWords(f: (() => string) | null): void { meanwhile = f ?? (() => "Apple's on-device model answers deep questions meanwhile."); }
export const meanwhileWords = () => meanwhile();

const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
// v6.8.8.8 s7 Gate S: another day is the one way she says a date (dateWords.ts); today is the time alone.
const dayClock = (t: number, now: number) => (new Date(t).toDateString() === new Date(now).toDateString() ? clock(t) : sayDate(t, { time: true, now }));
const whose = (r: RouteAccount, now: number) => (r.limit.basis === 'learned' ? `learned on this Mac ${dayClock(r.limit.at ?? now, now)}` : "an outside estimate; LocAI has not learned this Mac's figure yet");
const NAMES: Record<AccountRoute, string> = { pcc: "Apple's private cloud", 'cloud-pro': 'Cloud Pro' };

/** The chip's words (TIA's tab), short. Pure. */
export function accountChipWords(a: PccAccount | null): string {
  if (!a) return 'not known';
  if (a.down) return a.down.reopening ? 'reopening its window' : 'its window is not open';
  const r = a.routes.pcc;
  return r.limited ? 'at its limit' : `${r.answered} of about ${r.limit.value}${r.refused ? ` · ${r.refused} refused` : ''}`;
}
/** One line for the chip's detail and Health: what LocAI knows now, and who answers while the route is limited. Pure. */
export function accountLine(a: PccAccount | null, now = Date.now(), route: AccountRoute = 'pcc'): string {
  if (!a) return `${NAMES[route]}: LocAI's account of its calls cannot be read right now (the launcher did not answer).`;
  if (route === 'pcc' && a.down) return `${a.down.line} ${meanwhileWords()}`;
  const r = a.routes[route];
  if (r.limited) return `${NAMES[route]}: at its limit since ${clock(r.limited.since)}. Trying again about ${clock(r.limited.until)}.${route === 'pcc' ? ` ${meanwhileWords()}` : ''}`;
  const used = `${r.answered} answered in the last 24 hours, of about ${r.limit.value} (${whose(r, now)})${r.refused ? ` · ${r.refused} refused` : ''}`;
  return r.turnFirst ? `${NAMES[route]}: ${used}. It refused for its limit and its wait has passed: your next question tries it first.` : `${NAMES[route]}: ${used}.`;
}
/** "Private cloud today": the day by what it was for, the refusals with the count that stood, Cloud Pro, the checks'
 *  budget, and Apple's gauge once, as what it is. Pure. */
export function accountDetail(a: PccAccount | null, appleGauge: string | null, now = Date.now()): string {
  if (!a) return "Private cloud, last 24 hours: not known (LocAI's launcher is not answering).";
  const r = a.routes.pcc, k = r.byKind;
  const parts = [`Private cloud, last 24 hours: ${r.answered} answered: ${k.conversation} in conversation, ${k.checks} in check-ups and probes, ${k.sleep} while she slept${k.overrides ? `, ${k.overrides} you ran anyway` : ''}${k.proving ? `, ${k.proving} proving its window at start` : ''}${r.refused ? `; ${r.refused} refused` : ''}${r.notReached ? `; ${r.notReached} never reached Apple (its Terminal window was not open)` : ''}`];
  if (a.down) parts.push(a.down.line);
  if (r.refusals.length) parts.push(`refused for its limit ${r.refusals.length === 1 ? 'once' : `${r.refusals.length} times`} (${r.refusals.slice(-3).map(x => `${dayClock(x.at, now)}, after ${x.stood}`).join('; ')})`);
  parts.push(`about ${r.limit.value} fit (${whose(r, now)})`);
  const pro = a.routes['cloud-pro'];
  parts.push(pro.limited ? `Cloud Pro: at its limit until about ${clock(pro.limited.until)}` : `Cloud Pro: ${pro.answered} answered of about ${pro.limit.value} (${pro.limit.basis === 'learned' ? 'learned on this Mac' : 'an outside estimate'})${pro.refused ? ` · ${pro.refused} refused` : ''}`);
  parts.push(`sleep, check-ups and probes: ${a.checks.left} of ${a.checks.budget} left, sleep at most ${a.checks.sleepCap}; conversation keeps at least ${r.reserve}`);
  parts.push('every call, day by day and conversation by conversation: Check-up › System & Spend › Every brain’s use');
  if (appleGauge) parts.push(`Apple's gauge for apps, which does not count this route: ${appleGauge}`);
  return parts.join(' · ');
}
/** v6.8.8.7 s2 (Gate A4, J3): may a check spend `planned` private-cloud calls now? The launcher's plan, in words (what it
 *  will spend and what is left, or why not). Null when the launcher does not answer: then nothing may start. */
/** v6.8.8.7 s3 (F3): a plan the budget (not Apple's limit) refused is `overridable`: it says what it would spend and what
 *  would be left for conversation, and Ty may run it that once. */
export interface PccPlan { allowed: boolean; why: string | null; line: string; overridable?: boolean; overrideLine?: string; leftAfter?: number }
export async function planPccCalls(o: { purpose: 'checkup' | 'probe'; planned: number }): Promise<PccPlan | null> {
  try {
    const r = await fetchImpl('/launcher/tai/pcc/plan', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ purpose: o.purpose, planned: o.planned }) });
    if (!r.ok) return null;
    const p = await r.json() as PccPlan;
    return typeof p?.allowed === 'boolean' && typeof p.line === 'string' ? { allowed: p.allowed, why: p.why ?? null, line: p.line,
      ...(p.overridable === true ? { overridable: true, overrideLine: String(p.overrideLine ?? ''), ...(typeof p.leftAfter === 'number' ? { leftAfter: p.leftAfter } : {}) } : {}) } : null;
  } catch { return null; }
}
/** F3: Ty pressed "Run it anyway": the launcher grants this run's calls once (never past Apple's limit) and logs them as his
 *  override. Null when the launcher does not answer. */
export interface PccOverride { granted: boolean; why: string | null; line: string }
export async function overridePccCalls(o: { kind: 'checkup' | 'probe' | 'replay'; planned: number }): Promise<PccOverride | null> {
  try {
    const r = await fetchImpl('/launcher/tai/pcc/override', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
    if (!r.ok) return null;
    const g = await r.json() as PccOverride;
    return typeof g?.granted === 'boolean' ? { granted: g.granted, why: g.why ?? null, line: String(g.line ?? '') } : null;
  } catch { return null; }
}
/** F3: the run ended: its grant ends with it. Best effort (the grant also ends on its own clock). */
export async function endPccOverride(kind: 'checkup' | 'probe' | 'replay'): Promise<void> {
  try { await fetchImpl('/launcher/tai/pcc/override/end', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ kind }) }); } catch { /* ends on its own clock */ }
}

/* ── v6.8.8.7 s3 (F4): the use view (Check-up › System & Spend › Every brain's use) ── */
export interface UseCounts { answered: number; refused: number; notReached: number; byKind: Record<AccountKind, { answered: number; refused: number }> }
export interface UseRow { calls: number; routes: Record<AccountRoute, UseCounts> }
export interface PccUse { at: number; days: number; today: string; dayRows: Array<UseRow & { day: string }>; conversations: Array<UseRow & { id: string; named: boolean; first: number; last: number }> }
/** The use of the last 30 days, a row per day and a row per conversation today; null when the launcher does not answer. */
export async function readPccUse(signal?: AbortSignal): Promise<PccUse | null> {
  try {
    const r = await fetchImpl('/launcher/tai/pcc/use', { headers: HEADERS, signal });
    if (!r.ok) return null;
    const u = await r.json() as PccUse;
    return Array.isArray(u?.dayRows) && Array.isArray(u.conversations) ? u : null;
  } catch { return null; }
}
export const USE_KINDS: ReadonlyArray<{ kind: AccountKind; label: string }> = Object.freeze([
  { kind: 'conversation', label: 'Conversation' }, { kind: 'sleep', label: 'Sleep' }, { kind: 'checks', label: 'Check-ups and probes' },
  { kind: 'overrides', label: 'Run anyway' }, { kind: 'proving', label: 'Proving its window' }]);
/** Ty's export: one CSV line per day and per conversation today, by route and by kind (counts only). Pure. */
export function useCsv(u: PccUse): string {
  const head = ['row', 'when', 'route', 'answered', 'refused', 'never reached', ...USE_KINDS.flatMap(k => [`${k.label} answered`, `${k.label} refused`])];
  const line = (row: string, when: string, route: AccountRoute, c: UseCounts) => [row, when, route === 'pcc' ? 'private cloud' : 'Cloud Pro', c.answered, c.refused, c.notReached, ...USE_KINDS.flatMap(k => [c.byKind[k.kind]?.answered ?? 0, c.byKind[k.kind]?.refused ?? 0])];
  const rows: Array<Array<string | number>> = [head];
  for (const d of u.dayRows) for (const route of ['pcc', 'cloud-pro'] as const) rows.push(line('day', d.day, route, d.routes[route]));
  for (const c of u.conversations) for (const route of ['pcc', 'cloud-pro'] as const) rows.push(line(c.named ? `conversation ${c.id}` : c.id, new Date(c.first).toISOString(), route, c.routes[route]));
  return rows.map(r => r.map(v => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))).join(',')).join('\n') + '\n';
}
export function resetPccAccountForTests(): void { cache = null; cacheAt = 0; revision = 0; setMeanwhileWords(null); }
