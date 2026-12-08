// ── brains/pccServe.ts (v6.8.8.2 Gate A) — the page's view of Apple's private cloud through macOS 27's `fm serve` ──
// The launcher supervises `fm serve` and owns the client, the receipts and the usage log (scripts/locai-pcc-service.mjs).
// Here: reading its status for Native capabilities and Health, telling it about a call the "TAI Cloud" shortcut made (so
// the usage log counts every private-cloud call, whichever way it went), and the plain lines both pages show. Nothing
// here sends a prompt; Gate A changes nothing about how TIA answers.

import { APPLE_STATE_WORDS } from './pccQuota';
type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setPccServeTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

export type PccServeState = 'stopped' | 'starting' | 'ready' | 'restarting' | 'failed' | 'missing' | 'unsupported' | 'port-clash' | 'refused' | 'window-closed';
/** v6.8.8.2 A1b (Ty, 11-25): where fm serve runs. Apple serves `pcc` only to a process attached to a terminal. */
export type PccRoute = 'tty' | 'window' | 'plain';
export interface PccRouteCheck { route: PccRoute; ok: boolean; httpStatus: number | null; code: string; detail?: string }
export type AppleQuotaState = 'below-limit' | 'approaching-limit' | 'limit-reached';
export interface PccReceipt { id: string; at: number; model: 'pcc' | 'system'; purpose: string; ok: boolean; httpStatus: number | null; firstTextMs: number | null; totalMs: number | null;
  promptChars: number; outputChars: number; finishReason: string | null; toolCalls: number; error: { code: string; body: string; /** v6.8.8.7 s1 (P1): the type or code of Apple's own error object */ apple?: string } | null }
export interface PccToday { sleepCalls?: number; liveCalls?: number; /** v6.8.8.4 B4: check-ups, probes and tests (absent from an older launcher). */ checkCalls?: number; calls: number; answered: number; viaServe: number; viaShortcut: number; appleState: AppleQuotaState | null; appleStateAt: number | null; lastChangedAt: number | null; resetAt: number | null }
export interface PccLearned { learnedFrom: number; periods: number; beforeApproaching: number | null; beforeReached: number | null; approachingSamples: number; reachedSamples: number }
export interface PccServeStatus {
  state: PccServeState; reason: string | null; fm: string | null; flags: { port: boolean; host: boolean } | null; port: number | null; pid: number | null; owned: boolean;
  startedAt: number | null; readyAt: number | null; upMs: number | null; restarts: number; lastExit: { at: number; code: number | string | null; signal: string | null } | null;
  lastHealthAt: number | null; lastHealthOk: boolean | null; inFlight: number; receipts: PccReceipt[];
  usage: { today: PccToday; learned: PccLearned; keptDays: number } | null;
  /** Absent from a launcher older than A1b. */
  route?: PccRoute | null; routeLine?: string | null;
  pccCheck?: { available: boolean | null; via: PccRoute | null; checkedAt: number | null; checking: boolean; tried: PccRouteCheck[] };
  window?: { title: string; id: number; pid: number } | null;
}

export async function pccServeStatus(signal?: AbortSignal): Promise<PccServeStatus> {
  const r = await fetchImpl('/launcher/tai/pcc/status', { headers: HEADERS, signal });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((body as { error?: string }).error ?? `LocAI answered ${r.status}.`);
  return body as PccServeStatus;
}
export async function restartPccServe(): Promise<PccServeStatus> {
  const r = await fetchImpl('/launcher/tai/pcc/restart', { method: 'POST', headers: HEADERS, body: '{}' });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((body as { error?: string }).error ?? `LocAI answered ${r.status}.`);
  return body as PccServeStatus;
}

/** A call the "TAI Cloud" shortcut made reached (or tried to reach) Apple's private cloud: the launcher logs it with Apple's
 *  quota state read just after. Best effort, never awaited by a turn, never throws. */
export function notePccShortcutCall(ok: boolean): void {
  void fetchImpl('/launcher/tai/pcc/usage', { method: 'POST', headers: HEADERS, body: JSON.stringify({ via: 'shortcut', ok }) }).catch(() => undefined);
}
/** Shortcut outcomes where the shortcut ran (so Apple's private cloud may have been asked); the others never left LocAI. */
export const SHORTCUT_REACHED_CLOUD = Object.freeze(['ok', 'failed', 'timed-out', 'runner-lost', 'non-text']);

/** Apple's state in the one wording LocAI uses everywhere (pccQuota.ts APPLE_STATE_WORDS). */
const STATE_WORDS: Record<AppleQuotaState, string> = { 'below-limit': APPLE_STATE_WORDS.plenty, 'approaching-limit': APPLE_STATE_WORDS.low, 'limit-reached': APPLE_STATE_WORDS.spent };
const time = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const when = (t: number, now: number) => (new Date(t).toDateString() === new Date(now).toDateString() ? time(t) : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + time(t));

/** Native capabilities: where the private cloud runs, and what the start-up check said (A1b). */
export function pccRouteLine(s: PccServeStatus): string | null {
  const c = s.pccCheck;
  if (c?.checking) return "Checking Apple's private cloud with one short call…";
  const tried = (c?.tried ?? []).filter(t => t.code !== 'ok').map(t => `${t.route === 'tty' ? "LocAI's Terminal" : t.route === 'window' ? 'its own Terminal window' : t.route}: ${t.code === 'not-in-this-context' ? 'Apple said “not available in this context”' : t.code === 'automation-refused' ? 'macOS did not allow LocAI to control Terminal' : t.code === 'no-terminal' ? 'LocAI was not started from a Terminal' : t.code}`);
  // v6.8.8.4 B4: once fm serve answers, the start-up check's line is history, not news: it is not shown.
  const parts = [s.routeLine ?? null, c?.available === true && s.state !== 'ready' ? 'The start-up check answered.' : null, tried.length ? `Tried: ${tried.join('; ')}.` : null].filter(Boolean);
  return parts.length ? parts.join(' ') : null;
}

/** Native capabilities: one line for `fm serve`. */
export function pccServeLine(s: PccServeStatus, now = Date.now()): string {
  if (s.state === 'ready') return `fm serve running on 127.0.0.1:${s.port}${s.upMs != null ? ` · up ${Math.max(1, Math.round(s.upMs / 60_000))} min` : ''}${s.restarts ? ` · restarted ${s.restarts}×` : ''}${s.flags && !s.flags.port ? " · fm's default port" : ''}`;
  if (s.state === 'missing' || s.state === 'unsupported') return s.reason ?? 'fm is not on this Mac.';
  if (s.state === 'starting') return 'fm serve is starting…';
  if (s.state === 'stopped') return 'fm serve is not running (LocAI starts it on a Mac with macOS 27).';
  if (s.state === 'window-closed') return s.reason ?? "The “LocAI private cloud” Terminal window was closed, so Apple's private cloud is off. Press Restart to turn it back on.";
  return `${s.reason ?? `fm serve is ${s.state}`}${s.lastExit ? ` (last exit ${s.lastExit.signal ?? s.lastExit.code} at ${when(s.lastExit.at, now)})` : ''}`;
}

/** v6.8.8.7 s1 (P1): the last call that did not answer and what Apple said, in words (from the launcher's kept receipts),
 *  or null when the last call answered or Apple said nothing readable. Pure. */
export function lastFailureLine(receipts: readonly PccReceipt[] | undefined, now = Date.now()): string | null {
  const last = [...(receipts ?? [])].filter(r => r && r.model === 'pcc').sort((a, b) => a.at - b.at).at(-1);
  if (!last || last.ok || !last.error) return null;
  const said = String(last.error.body ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  return `Last call did not answer ${when(last.at, now)}: ${said ? `Apple said "${said}"` : 'Apple said nothing readable'} (${last.error.code}${last.httpStatus ? `, HTTP ${last.httpStatus}` : ''})`;
}

/** Health › "Private cloud today": calls today, Apple's state and when it last changed, and what LocAI has learned.
 *  v6.8.8.7 s1 (P1): and, when the last call failed, what Apple said. */
export function privateCloudTodayLine(s: Pick<PccServeStatus, 'usage'> & Partial<Pick<PccServeStatus, 'receipts'>> | null, now = Date.now()): string {
  const u = s?.usage;
  if (!u) return 'Private cloud today: not known (LocAI is not answering).';
  const t = u.today, calls = t.calls === 1 ? '1 call' : `${t.calls} calls`;
  // v6.8.8.3 Gate E2 / v6.8.8.4 B4: the day's calls by what they were for: conversation, check-ups and probes, sleep
  // (each part absent from an older launcher; none is made up).
  const check = t.checkCalls, talk = t.liveCalls ?? (t.sleepCalls != null ? t.calls - t.sleepCalls - (check ?? 0) : null);
  const split = t.calls && t.sleepCalls != null ? `: ${talk} in conversation${check != null ? `, ${check} in check-ups and probes` : ''}, ${t.sleepCalls} while she slept` : '';
  const parts = [`Private cloud today: ${calls}${split}${t.calls && t.answered !== t.calls ? ` (${t.answered} answered)` : ''}`];
  parts.push(t.appleState ? `Apple: ${STATE_WORDS[t.appleState]}${t.lastChangedAt ? `, changed ${when(t.lastChangedAt, now)}` : ''}` : "Apple's state not read yet");
  const l = u.learned;
  if (l.learnedFrom > 0) {
    const fit = [l.beforeApproaching != null ? `about ${l.beforeApproaching} calls before "approaching"` : null, l.beforeReached != null ? `about ${l.beforeReached} before "reached"` : null].filter(Boolean).join(', ');
    parts.push(`${fit} (learned from ${l.learnedFrom} day${l.learnedFrom === 1 ? '' : 's'}; LocAI's own calls only)`);
  } else parts.push("Apple has not changed its state on any day LocAI has counted, so how many calls fit is not known yet");
  const failed = lastFailureLine(s?.receipts, now);
  if (failed) parts.push(failed);
  return parts.join(' · ');
}
