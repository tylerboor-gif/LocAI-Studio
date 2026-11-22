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
// The journal holds the same bounded fields as the ledger entry (no message bodies; inputs are the ledger's brief form).
import type { ActivityEntryInput } from '../activity/client';

const KEY = 'locai:tai:activity-pending:v1';
const MAX = 200;
/** One id per page load: a RUNNING record from another page cannot still be running. */
const PAGE = `page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export type PendingState = 'running' | 'ended' | 'unrecorded';
export interface PendingRecord { activityId: string; state: PendingState; pageId: string; at: number; turnId: string | null; title: string; entry: ActivityEntryInput; attempts: number; lastError: string | null }
export interface PendingSummary { unrecorded: number; running: number; storageError: string | null; lastRecovered: { at: number; count: number } | null }

let storageError: string | null = null, lastRecovered: PendingSummary['lastRecovered'] = null, revision = 0;
let memoryFallback: PendingRecord[] | null = null;
const listeners = new Set<() => void>();
const changed = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* a listener never breaks the journal */ } } };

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
  return { unrecorded: list.filter(r => r.state === 'unrecorded' || (r.pageId !== PAGE)).length, running: list.filter(r => r.state === 'running' && r.pageId === PAGE).length, storageError, lastRecovered };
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
export function pendingUnrecorded(entry: ActivityEntryInput, turnId: string | null, error: string): void {
  const prior = read().find(r => r.activityId === entry.id);
  upsert({ activityId: entry.id, state: 'unrecorded', pageId: PAGE, at: prior?.at ?? Date.now(), turnId, title: entry.title, entry, attempts: (prior?.attempts ?? 0) + 3, lastError: error.slice(0, 300) });
}
/** Recorded in the ledger: nothing pending any more. */
export function pendingClear(activityId: string): void {
  const list = read();
  if (list.some(r => r.activityId === activityId)) write(list.filter(r => r.activityId !== activityId));
}

export const INTERRUPTED_REASON = 'LocAI stopped before this action finished, so its outcome is unknown. Check it before trying again.';
const alreadyRecorded = (e: unknown) => /already exists/i.test(String((e as Error)?.message ?? e));

/** Append what is left. Never re-executes anything. Returns the ids recorded now. */
export async function recoverPendingActivity(append: (entry: ActivityEntryInput) => Promise<unknown>, onRecorded?: (r: PendingRecord) => void): Promise<string[]> {
  const recorded: string[] = [];
  for (const r of read()) {
    const stale = r.pageId !== PAGE;
    if (!stale && r.state !== 'unrecorded') continue;   // this page's running or ending record: its own run records it
    // v6.8.6.6 Gate 2a: an attempt that never got an outcome is UNCERTAIN (not done, not failed): check it, never re-run it.
    const entry: ActivityEntryInput = r.state === 'running' ? { ...r.entry, status: 'uncertain', reason: INTERRUPTED_REASON } : r.entry;
    try { await append(entry); recorded.push(r.activityId); }
    catch (e) {
      if (alreadyRecorded(e)) { recorded.push(r.activityId); continue; }
      upsert({ ...r, attempts: r.attempts + 1, lastError: String((e as Error)?.message ?? e).slice(0, 300) });
      continue;
    }
    onRecorded?.(r);
  }
  if (recorded.length) { write(read().filter(x => !recorded.includes(x.activityId))); lastRecovered = { at: Date.now(), count: recorded.length }; changed(); }
  return recorded;
}

export function resetPendingActivityForTests(): void { memoryFallback = null; storageError = null; lastRecovered = null; try { globalThis.localStorage?.removeItem(KEY); } catch { /* none */ } changed(); }
/** Tests: simulate a page reload (records from before become stale). */
export const pendingPageIdForTests = () => PAGE;
