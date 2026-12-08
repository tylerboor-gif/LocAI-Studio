// ── brains/pccAccount.ts (v6.8.8.7 session 2, Gate A) — what LocAI knows about its allowance on Apple's cloud ──
// The launcher keeps the account (scripts/locai-pcc-account.mjs, from the usage log every call writes): for each route to
// Apple's cloud, the calls of the last 24 hours by what they were for, each refusal for the limit with the count that stood
// when it came, the limit as learned on this Mac (or an outside estimate, said as one), and whether the route is limited
// and until when. Here: reading it (at most every 15 seconds; a turn that saw a refusal reads it fresh) and saying it in
// words for the chip on TIA's tab, Health's line and "Private cloud today". Apple's own gauge (pccQuota.ts) is Apple's
// three-state quota for apps that hold Apple's entitlement: it does not count fm serve, so it is shown once, in the detail,
// as what it is. Reading sends nothing to Apple.

export type AccountRoute = 'pcc' | 'cloud-pro';
export interface RouteAccount {
  route: AccountRoute; used: number; answered: number; byKind: { conversation: number; sleep: number; checks: number };
  refusals: Array<{ at: number; stood: number; purpose: string }>;
  limit: { value: number; basis: 'learned' | 'outside-estimate'; at: number | null; from: number };
  left: number; limited: { since: number; lastAt: number; until: number; refusals: number } | null; turnFirst: boolean; reserve: number;
}
export interface PccAccount {
  at: number; windowMs: number; routes: Record<AccountRoute, RouteAccount>;
  checks: { used: number; budget: number; left: number; sleepUsed: number; sleepCap: number; sleepLeft: number };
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
  if (!opts.fresh && cache && now - cacheAt < PCC_ACCOUNT_TTL_MS) return cache;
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
const dayClock = (t: number, now: number) => (new Date(t).toDateString() === new Date(now).toDateString() ? clock(t) : `${new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${clock(t)}`);
const whose = (r: RouteAccount, now: number) => (r.limit.basis === 'learned' ? `learned on this Mac ${dayClock(r.limit.at ?? now, now)}` : "an outside estimate; LocAI has not learned this Mac's figure yet");
const NAMES: Record<AccountRoute, string> = { pcc: "Apple's private cloud", 'cloud-pro': 'Cloud Pro' };

/** The chip's words (TIA's tab), short. Pure. */
export function accountChipWords(a: PccAccount | null): string {
  if (!a) return 'not known';
  const r = a.routes.pcc;
  return r.limited ? 'at its limit' : `${r.used} of about ${r.limit.value}`;
}
/** One line for the chip's detail and Health: what LocAI knows now, and who answers while the route is limited. Pure. */
export function accountLine(a: PccAccount | null, now = Date.now(), route: AccountRoute = 'pcc'): string {
  if (!a) return `${NAMES[route]}: LocAI's account of its calls cannot be read right now (the launcher did not answer).`;
  const r = a.routes[route];
  if (r.limited) return `${NAMES[route]}: at its limit since ${clock(r.limited.since)}. Trying again about ${clock(r.limited.until)}.${route === 'pcc' ? ` ${meanwhileWords()}` : ''}`;
  const used = `${r.used} used in the last 24 hours, of about ${r.limit.value} (${whose(r, now)})`;
  return r.turnFirst ? `${NAMES[route]}: ${used}. It refused for its limit and its wait has passed: your next question tries it first.` : `${NAMES[route]}: ${used}.`;
}
/** "Private cloud today": the day by what it was for, the refusals with the count that stood, Cloud Pro, the checks'
 *  budget, and Apple's gauge once, as what it is. Pure. */
export function accountDetail(a: PccAccount | null, appleGauge: string | null, now = Date.now()): string {
  if (!a) return "Private cloud, last 24 hours: not known (LocAI's launcher is not answering).";
  const r = a.routes.pcc, k = r.byKind;
  const parts = [`Private cloud, last 24 hours: ${r.used} call${r.used === 1 ? '' : 's'}: ${k.conversation} in conversation, ${k.checks} in check-ups and probes, ${k.sleep} while she slept`];
  if (r.refusals.length) parts.push(`refused for its limit ${r.refusals.length === 1 ? 'once' : `${r.refusals.length} times`} (${r.refusals.slice(-3).map(x => `${dayClock(x.at, now)}, after ${x.stood}`).join('; ')})`);
  parts.push(`about ${r.limit.value} fit (${whose(r, now)})`);
  const pro = a.routes['cloud-pro'];
  parts.push(pro.limited ? `Cloud Pro: at its limit until about ${clock(pro.limited.until)}` : `Cloud Pro: ${pro.used} of about ${pro.limit.value} (${pro.limit.basis === 'learned' ? 'learned on this Mac' : 'an outside estimate'})`);
  parts.push(`sleep, check-ups and probes: ${a.checks.left} of ${a.checks.budget} left, sleep at most ${a.checks.sleepCap}; conversation keeps at least ${r.reserve}`);
  if (appleGauge) parts.push(`Apple's gauge for apps, which does not count this route: ${appleGauge}`);
  return parts.join(' · ');
}
/** v6.8.8.7 s2 (Gate A4, J3): may a check spend `planned` private-cloud calls now? The launcher's plan, in words (what it
 *  will spend and what is left, or why not). Null when the launcher does not answer: then nothing may start. */
export interface PccPlan { allowed: boolean; why: string | null; line: string }
export async function planPccCalls(o: { purpose: 'checkup' | 'probe'; planned: number }): Promise<PccPlan | null> {
  try {
    const r = await fetchImpl('/launcher/tai/pcc/plan', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ purpose: o.purpose, planned: o.planned }) });
    if (!r.ok) return null;
    const p = await r.json() as PccPlan;
    return typeof p?.allowed === 'boolean' && typeof p.line === 'string' ? { allowed: p.allowed, why: p.why ?? null, line: p.line } : null;
  } catch { return null; }
}
export function resetPccAccountForTests(): void { cache = null; cacheAt = 0; revision = 0; setMeanwhileWords(null); }
