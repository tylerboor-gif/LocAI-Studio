// ── capabilities/pendingActivity.ts (v6.8.6.3 Gate A, audit A03) — the durable pending-action journal ─────────────────
//
// The Activity Ledger guarantee: an action TIA ran is always recorded, and a recording failure is visible, never silent.
//   1. Before a recordable action (create/send/delete/unknown) executes, the dispatcher writes a PENDING record here
//      (browser storage, synchronous, independent of the launcher whose storage may be the thing that is failing).
//   2. When the run ends, the record is completed with the final Activity entry; phase 2 appends it to the ledger and
//      clears it.
//   3. If the append fails three times, the record stays here as UNRECORDED: the turn shows a chip and TAI Activity a
//      banner, and recovery retries.
//   4. Recovery (host start, TAI Activity open, a timer while anything is unrecorded) appends what is left. "Already
//      exists" counts as recorded. A record that was still RUNNING in an earlier page (LocAI closed mid-action) is
//      appended as `uncertain` ("outcome unknown; check it"; `interrupted` before v6.8.6.6). Recovery NEVER re-executes an action: it only writes the
//      record of one.
//   5. v6.8.8.3 Gate A: a record the Activity store itself refuses as invalid is tried INVALID_TRIES times, then SET
//      ASIDE: recovery stops retrying it, and TIA Activity shows it once as "couldn't be recorded", with what ran and
//      when, until Ty dismisses it. (Eight records of a kind the store did not accept were retried every minute for
//      two weeks.) Only the store's own `invalid` answer sets a record aside: a launcher that is down, a timeout or a
//      network fault can pass, so those keep retrying.
// The journal holds the same bounded fields as the ledger entry (no message bodies; inputs are the ledger's brief form).
import type { ActivityEntryInput } from '../activity/client';

const KEY = 'locai:tai:activity-pending:v1';
const MAX = 200;
/** One id per page load: a RUNNING record from another page cannot still be running. */
const PAGE = `page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export type PendingState = 'running' | 'ended' | 'unrecorded' | 'set-aside';
/** How many times a record the store refuses as invalid is tried before it is set aside. */
export const INVALID_TRIES = 3;
/** The Activity store's own refusal of a record's shape (scripts/tai-store/activity.mjs `invalid`, HTTP 422). */
const INVALID_CODE = 'invalid';
export interface PendingRecord { activityId: string; state: PendingState; pageId: string; at: number; turnId: string | null; title: string; entry: ActivityEntryInput; attempts: number; lastError: string | null;
  /** v6.8.8.3 Gate 0 (G0.3): the last failure's code (the activity client's own `code`, else the error's kind), for the
   *  g0-activity-stuck probe. Never the message. */
  lastCode?: string }
/** The code of an append failure: the activity client's `code` (its server code or `http-<status>`), else what kind of
 *  failure it was. Read from the error's structure, never its words. */
export function failureCode(e: unknown): string {
  const c = (e as { code?: unknown } | null)?.code, name = (e as { name?: unknown } | null)?.name;
  if (typeof c === 'string' && /^[A-Za-z0-9_.-]{1,40}$/.test(c)) return c.toLowerCase();
  if (name === 'AbortError' || name === 'TimeoutError') return 'timeout';
  if (name === 'TypeError') return 'network';
  return 'unknown';
}
export interface PendingSummary { unrecorded: number; running: number; /** Refused by the store as invalid and no longer retried; shown until dismissed. */ setAside: number; storageError: string | null; lastRecovered: { at: number; count: number } | null }

let storageError: string | null = null, lastRecovered: PendingSummary['lastRecovered'] = null, revision = 0;
let memoryFallback: PendingRecord[] | null = null;
const listeners = new Set<() => void>();
const changed = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* a listener never breaks the journal */ } } scheduleRow(); };

function read(): PendingRecord[] {
  if (memoryFallback) return memoryFallback;
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    if (!raw) return [];
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((r): r is PendingRecord => !!r && typeof r === 'object' && typeof r.activityId === 'string' && !!r.entry) : [];
  } catch (e) {
    storageError = `TIA’s pending-action records could not be read (${String((e as Error)?.message ?? e).slice(0, 80)}).`;
    return [];
  }
}
function write(list: PendingRecord[]): void {
  const bounded = list.slice(-MAX);
  try {
    if (!globalThis.localStorage) throw new Error('browser storage is unavailable');
    globalThis.localStorage.setItem(KEY, JSON.stringify(bounded));
    memoryFallback = null;
    if (storageError) { storageError = null; }
  } catch (e) {
    // Not durable: keep them for this page and say so (the banner shows it), never pretend.
    memoryFallback = bounded;
    storageError = `TIA’s pending-action records are kept only until LocAI closes: browser storage refused them (${String((e as Error)?.message ?? e).slice(0, 80)}).`;
  }
  changed();
}
const upsert = (r: PendingRecord) => write([...read().filter(x => x.activityId !== r.activityId), r]);

export const pendingRecords = (): readonly PendingRecord[] => read();
export function pendingSummary(): PendingSummary {
  const list = read();
  return { unrecorded: list.filter(r => r.state !== 'set-aside' && (r.state === 'unrecorded' || r.pageId !== PAGE)).length, setAside: list.filter(r => r.state === 'set-aside').length, running: list.filter(r => r.state === 'running' && r.pageId === PAGE).length, storageError, lastRecovered };
}
export const subscribePendingActivity = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const pendingActivityRevision = () => revision;

/** Before execution. */
export function pendingBegin(entry: ActivityEntryInput, turnId: string | null): void {
  upsert({ activityId: entry.id, state: 'running', pageId: PAGE, at: Date.now(), turnId, title: entry.title, entry, attempts: 0, lastError: null });
}
/** After the run, with the final entry (phase 2 appends it next). */
export function pendingEnd(entry: ActivityEntryInput, turnId: string | null): void {
  const prior = read().find(r => r.activityId === entry.id);
  upsert({ activityId: entry.id, state: 'ended', pageId: PAGE, at: prior?.at ?? Date.now(), turnId, title: entry.title, entry, attempts: prior?.attempts ?? 0, lastError: prior?.lastError ?? null });
}
/** Phase 2 could not record it (three attempts). Kept for recovery; the caller shows the chip. */
export function pendingUnrecorded(entry: ActivityEntryInput, turnId: string | null, error: string, code?: string): void {
  const prior = read().find(r => r.activityId === entry.id);
  // Phase 2 has already tried three times: a record the store refuses as invalid is set aside now.
  upsert({ activityId: entry.id, state: code === INVALID_CODE ? 'set-aside' : 'unrecorded', pageId: PAGE, at: prior?.at ?? Date.now(), turnId, title: entry.title, entry, attempts: (prior?.attempts ?? 0) + 3, lastError: error.slice(0, 300), lastCode: code ?? 'unknown' });
}
/** Recorded in the ledger: nothing pending any more. */
export function pendingClear(activityId: string): void {
  const list = read();
  if (list.some(r => r.activityId === activityId)) write(list.filter(r => r.activityId !== activityId));
}

/** The records set aside, oldest first: what ran and when, for TIA Activity. */
export const pendingSetAside = (): readonly PendingRecord[] => read().filter(r => r.state === 'set-aside').sort((a, b) => a.at - b.at);
/** Ty dismissed a set-aside record (one, or all of them). Only a set-aside record can be dismissed. */
export function pendingDismiss(activityId?: string): number {
  const list = read(), gone = list.filter(r => r.state === 'set-aside' && (!activityId || r.activityId === activityId));
  if (gone.length) write(list.filter(r => !gone.includes(r)));
  return gone.length;
}

export const INTERRUPTED_REASON = 'LocAI stopped before this action finished, so its outcome is unknown. Check it before trying again.';
const alreadyRecorded = (e: unknown) => /already exists/i.test(String((e as Error)?.message ?? e));

/** Append what is left. Never re-executes anything. Returns the ids recorded now. */
export async function recoverPendingActivity(append: (entry: ActivityEntryInput) => Promise<unknown>, onRecorded?: (r: PendingRecord) => void): Promise<string[]> {
  const recorded: string[] = [];
  for (const r of read()) {
    if (r.state === 'set-aside') continue;   // refused as invalid: shown to Ty, never retried
    const stale = r.pageId !== PAGE;
    if (!stale && r.state !== 'unrecorded') continue;   // this page's running or ending record: its own run records it
    // v6.8.6.6 Gate 2a: an attempt that never got an outcome is UNCERTAIN (not done, not failed): check it, never re-run it.
    const entry: ActivityEntryInput = r.state === 'running' ? { ...r.entry, status: 'uncertain', reason: INTERRUPTED_REASON } : r.entry;
    try { await append(entry); recorded.push(r.activityId); }
    catch (e) {
      if (alreadyRecorded(e)) { recorded.push(r.activityId); continue; }
      const code = failureCode(e), attempts = r.attempts + 1;
      // What ran is kept as it was (a stale running record stays "outcome unknown" in what Ty is shown).
      upsert({ ...r, entry, state: code === INVALID_CODE && attempts >= INVALID_TRIES ? 'set-aside' : r.state, attempts, lastError: String((e as Error)?.message ?? e).slice(0, 300), lastCode: code });
      continue;
    }
    onRecorded?.(r);
  }
  if (recorded.length) { write(read().filter(x => !recorded.includes(x.activityId))); lastRecovered = { at: Date.now(), count: recorded.length }; changed(); }
  return recorded;
}

/* ── v6.8.8.3 Gate 0 (G0.3): the row probe step g0-activity-stuck reads ─────────────────────────────────────────────────
   "N actions TIA ran are not in this list yet" (TaiActivityLedger) is this journal, kept in the page's storage where no
   probe can read it. The page writes its counts to LocAI's local telemetry store (suite `activity-pending`) for this
   exact commit when the journal changes and once at start: how many, in which state, how old, how many attempts, and the
   failure codes. Counts and codes only: never a title, an id, an input or an error message (house rule 1). */
export const ACTIVITY_PENDING_SUITE = 'activity-pending';
const CODE_KEY = (c: string) => `code${c.split(/[^A-Za-z0-9]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join('') || 'None'}`.slice(0, 48);
/** Pure. */
export function pendingActivityRow(list: readonly PendingRecord[], page: string, now: number): Record<string, number | boolean> {
  const ages = list.map(r => Math.max(0, now - r.at) / 60_000);
  const row: Record<string, number | boolean> = {
    pending: list.length,
    shown: list.filter(r => r.state !== 'set-aside' && (r.state === 'unrecorded' || r.pageId !== page)).length,   // what the ledger's line counts
    setAside: list.filter(r => r.state === 'set-aside').length,
    unrecorded: list.filter(r => r.state === 'unrecorded').length,
    staleRunning: list.filter(r => r.state === 'running' && r.pageId !== page).length,
    staleEnded: list.filter(r => r.state === 'ended' && r.pageId !== page).length,
    runningNow: list.filter(r => r.state === 'running' && r.pageId === page).length,
    oldestMin: ages.length ? Math.round(Math.max(...ages)) : -1, newestMin: ages.length ? Math.round(Math.min(...ages)) : -1,
    attemptsMax: list.reduce((n, r) => Math.max(n, r.attempts), 0), attemptsTotal: list.reduce((n, r) => n + r.attempts, 0),
    neverRetried: list.filter(r => r.attempts === 0).length,
    storageError: storageError != null,
  };
  for (const r of list) { const k = CODE_KEY(r.lastCode ?? (r.lastError ? 'uncoded' : 'none')); row[k] = Number(row[k] ?? 0) + 1; }
  return row;
}
let rowTimer: ReturnType<typeof setTimeout> | null = null, rowsOn = true;
const inApp = () => typeof __LOCAI_SOURCE__ !== 'undefined';   // only the running app writes rows (tests never reach the network)
function scheduleRow(): void {
  if (!rowsOn || rowTimer || !inApp()) return;
  rowTimer = setTimeout(function activityPendingRowWrite() {
    rowTimer = null;
    const at = Date.now();
    void import('../telemetry/client').then(({ putBenchRun }) => putBenchRun({ id: `${ACTIVITY_PENDING_SUITE}-${PAGE}-${at}`, kind: 'probe', suiteId: ACTIVITY_PENDING_SUITE, at, event: ACTIVITY_PENDING_SUITE, runId: `${ACTIVITY_PENDING_SUITE}-${PAGE}`,
      source: __LOCAI_SOURCE__, metrics: pendingActivityRow(read(), PAGE, at) })).catch(() => null);
  }, 2000);
}
scheduleRow();   // once at start: what an earlier page left behind

export function resetPendingActivityForTests(): void { rowsOn = false; if (rowTimer) clearTimeout(rowTimer); rowTimer = null; memoryFallback = null; storageError = null; lastRecovered = null; try { globalThis.localStorage?.removeItem(KEY); } catch { /* none */ } changed(); }
/** Tests: simulate a page reload (records from before become stale). */
export const pendingPageIdForTests = () => PAGE;
