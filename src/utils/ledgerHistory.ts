/** v6.8.4.2 read-only historical Ledger seam. No billing, wallet or migration authority.
 * One consistent read transaction per query; bounded top-K paging instead of a retained all-history array.
 * Cost O(N log pageSize), memory O(pageSize + bounded aggregate dimensions). No IndexedDB schema change.
 * Cursor v1 is a live at/id/storage-key boundary, not an immutable cross-page snapshot: late receipt
 * corrections may update amounts. Each returned page and aggregate share the same read transaction.
 */
import { idbVisitPrefixStrict } from './idb';
import type { LedgerRow } from './ledger';
import { canonicalExecutionIdentity } from './telemetry';

export type LedgerConfidence = 'recorded' | 'derived' | 'actual' | 'unknown';
export type HistoryRow = LedgerRow & { storageKey: string };
export interface LedgerHistoryFilter {
  from?: number; to?: number; provider?: string; model?: string; space?: string; walletId?: string;
  confidence?: LedgerConfidence; jobId?: string; attemptId?: string; requestId?: string;
  granularity?: 'day' | 'week' | 'month'; order?: 'newest' | 'oldest';
}
export interface LedgerHistoryCursor { version: 1; scope: string; at: number; id: string; key: string }
export interface LedgerGroup { id: string; knownUsd: number; count: number; unknown: number; inputTokens: number; outputTokens: number; tokenSamples: number }
export interface LedgerBucket extends LedgerGroup { providers: Record<string, number>; evidenceIds: string[] }
export interface LedgerHistorySummary {
  count: number; knownUsd: number; recordedUsd: number; derivedUsd: number; actualUsd: number; partialKnownUsd: number;
  cacheSavedUsd: number; cacheSamples: number; actualSamples: number; derivedSamples: number; recordedSamples: number; signedCredits: number;
  unknown: number; inputTokens: number; outputTokens: number; tokenSamples: number;
  providers: LedgerGroup[]; models: LedgerGroup[]; spaces: LedgerGroup[]; buckets: LedgerBucket[];
  jobs: number; jobCountIsLowerBound: boolean; unreadable: number; persistedRows: number;
}
export interface LedgerHistoryPage { version: 1; rows: HistoryRow[]; nextCursor: LedgerHistoryCursor | null; summary: LedgerHistorySummary; complete: boolean; scanned: number; elapsedMs: number }
export const ledgerProvider = (provider: string) => canonicalExecutionIdentity(provider, '').provider;
export function ledgerConfidence(row: LedgerRow): LedgerConfidence {
  if (!Number.isFinite(row.usd) || row.spendClassification === 'unknown' || row.billing?.pricingConfidence === 'unknown') return 'unknown';
  if (row.billing?.pricingConfidence === 'actual' || row.billing?.reconciliationStatus === 'provider-actual') return 'actual';
  return row.spendClassification === 'derived' || row.billing?.pricingConfidence === 'derived' ? 'derived' : 'recorded';
}
export function ledgerKnownUsd(row: LedgerRow): number { return Number.isFinite(row.usd) ? row.usd : 0; }
export const compareLedgerRows = (a: HistoryRow, b: HistoryRow) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : a.storageKey < b.storageKey ? -1 : a.storageKey > b.storageKey ? 1 : 0);
export function matchesLedgerHistory(row: LedgerRow, f: LedgerHistoryFilter): boolean {
  return (f.from == null || row.at >= f.from) && (f.to == null || row.at < f.to)
    && (!f.provider || ledgerProvider(row.provider) === ledgerProvider(f.provider)) && (!f.model || row.model === f.model)
    && (!f.space || row.space === f.space) && (!f.walletId || row.walletId === f.walletId)
    && (!f.confidence || ledgerConfidence(row) === f.confidence) && (!f.jobId || row.jobId === f.jobId)
    && (!f.attemptId || row.attemptId === f.attemptId) && (!f.requestId || (row.economicRequestId ?? row.id) === f.requestId);
}
/** Small min heap, retaining the newest K without sorting or holding all persistent rows. */
class NewestRows {
  rows: HistoryRow[] = [];
  constructor(private limit: number, private compare = compareLedgerRows) {}
  add(row: HistoryRow) {
    const a = this.rows;
    if (a.length < this.limit) {
      a.push(row); let i = a.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (this.compare(a[p], a[i]) <= 0) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
    } else if (this.compare(row, a[0]) > 0) {
      a[0] = row; let i = 0;
      for (;;) { let c = i * 2 + 1; if (c >= a.length) break; if (c + 1 < a.length && this.compare(a[c + 1], a[c]) < 0) c++; if (this.compare(a[i], a[c]) <= 0) break; [a[i], a[c]] = [a[c], a[i]]; i = c; }
    }
  }
  sorted() { return this.rows.sort((a, b) => this.compare(b, a)); }
}
function parseRow(key: string, value: unknown): HistoryRow | null {
  try { const row = JSON.parse(String(value)) as LedgerRow; if (!row || !Number.isFinite(row.at) || !Number.isFinite(new Date(row.at).getTime()) || typeof row.provider !== 'string' || typeof row.space !== 'string') return null; return { ...row, id: row.id || key.slice(7), storageKey: key }; } catch { return null; }
}
export async function readLedgerHotTail(): Promise<LedgerRow[]> {
  const newest = new NewestRows(4000);
  await idbVisitPrefixStrict('ledger:', (key, value) => { const r = parseRow(key, value); if (r) newest.add(r); });
  return newest.sorted().reverse().map(({ storageKey: _key, ...row }) => row);
}
function bucketKey(at: number, granularity: LedgerHistoryFilter['granularity']) {
  const d = new Date(at); d.setUTCHours(0, 0, 0, 0);
  if (granularity === 'week') d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  if (granularity === 'month') d.setUTCDate(1);
  return d.toISOString().slice(0, 10);
}
const emptyGroup = (id: string): LedgerGroup => ({ id, knownUsd: 0, count: 0, unknown: 0, inputTokens: 0, outputTokens: 0, tokenSamples: 0 });
function addGroup(group: LedgerGroup, row: LedgerRow) {
  group.count++; group.knownUsd += ledgerKnownUsd(row); if (ledgerConfidence(row) === 'unknown') group.unknown++;
  if (Number.isFinite(row.inputTokens) && Number.isFinite(row.outputTokens)) { group.inputTokens += row.inputTokens!; group.outputTokens += row.outputTokens!; group.tokenSamples++; }
}
export async function queryLedgerHistory(filter: LedgerHistoryFilter = {}, options: { limit?: number; cursor?: LedgerHistoryCursor | null } = {}): Promise<LedgerHistoryPage> {
  const started = performance.now(), limit = Math.max(1, Math.min(200, Math.floor(options.limit ?? 50)));
  const scope = JSON.stringify(Object.entries(filter).filter(([, v]) => v !== undefined && v !== '').sort(([a], [b]) => a.localeCompare(b)));
  const cursor = options.cursor;
  if (cursor && (cursor.version !== 1 || cursor.scope !== scope)) throw new Error('Historical cursor does not match this query; restart at the first page.');
  const order = filter.order === 'oldest' ? -1 : 1;
  const selected = new NewestRows(limit + 1, (a,b)=>order*compareLedgerRows(a,b)), providers = new Map<string, LedgerGroup>(), models = new Map<string, LedgerGroup>(), spaces = new Map<string, LedgerGroup>(), buckets = new Map<string, LedgerBucket>(), jobs = new Set<string>();
  const summary: LedgerHistorySummary = { count: 0, knownUsd: 0, recordedUsd: 0, derivedUsd: 0, actualUsd: 0, partialKnownUsd: 0, cacheSavedUsd: 0, cacheSamples: 0, actualSamples: 0, derivedSamples: 0, recordedSamples: 0, signedCredits: 0, unknown: 0, inputTokens: 0, outputTokens: 0, tokenSamples: 0, providers: [], models: [], spaces: [], buckets: [], jobs: 0, jobCountIsLowerBound: false, unreadable: 0, persistedRows: 0 };
  const add = (map: Map<string, LedgerGroup>, id: string, max: number, row: LedgerRow) => { const key = map.has(id) || map.size < max ? id : 'Other · grouped'; const group = map.get(key) ?? emptyGroup(key); addGroup(group, row); map.set(key, group); };
  await idbVisitPrefixStrict('ledger:', (key, value) => {
    summary.persistedRows++; const row = parseRow(key, value); if (!row) { summary.unreadable++; return; }
    if (!matchesLedgerHistory(row, filter)) return;
    summary.count++; if(row.usd<0)summary.signedCredits++; const usd = ledgerKnownUsd(row), confidence = ledgerConfidence(row); summary.knownUsd += usd;
    if (confidence === 'unknown') { summary.unknown++; summary.partialKnownUsd += usd; } else if (confidence === 'actual') { summary.actualUsd += usd; summary.actualSamples++; } else if (confidence === 'derived') { summary.derivedUsd += usd; summary.derivedSamples++; } else { summary.recordedUsd += usd; summary.recordedSamples++; }
    if (Number.isFinite(row.inputTokens) && Number.isFinite(row.outputTokens)) { summary.inputTokens += row.inputTokens!; summary.outputTokens += row.outputTokens!; summary.tokenSamples++; }
    if (Number.isFinite(row.cacheSavedUsd)) { summary.cacheSavedUsd += row.cacheSavedUsd!; summary.cacheSamples++; }
    if (row.jobId) { if (jobs.size < 5000 || jobs.has(row.jobId)) jobs.add(row.jobId); else summary.jobCountIsLowerBound = true; }
    const provider = ledgerProvider(row.provider); add(providers, provider, 64, row); add(models, `${provider}\u0000${row.model ?? 'Unrecorded model'}`, 512, row); add(spaces, row.space || 'Unrecorded surface', 64, row);
    let day = bucketKey(row.at, filter.granularity ?? 'day'); if (!buckets.has(day) && buckets.size >= 3660) day = 'Other dates · grouped';
    const bucket = buckets.get(day) ?? { ...emptyGroup(day), providers: {}, evidenceIds: [] }; addGroup(bucket, row); if(bucket.evidenceIds.length<3)bucket.evidenceIds.push(row.economicRequestId??row.id); const p = Object.prototype.hasOwnProperty.call(bucket.providers, provider) || Object.keys(bucket.providers).length < 64 ? provider : 'Other · grouped'; bucket.providers[p] = (bucket.providers[p] ?? 0) + usd; buckets.set(day, bucket);
    if (!cursor || order * compareLedgerRows(row, { at: cursor.at, id: cursor.id, storageKey: cursor.key } as HistoryRow) < 0) selected.add(row);
  });
  summary.providers = [...providers.values()]; summary.models = [...models.values()]; summary.spaces = [...spaces.values()]; summary.buckets = [...buckets.values()].sort((a, b) => a.id.localeCompare(b.id)); summary.jobs = jobs.size;
  const all = selected.sorted(), rows = all.slice(0, limit), last = rows.at(-1);
  return { version: 1, rows, nextCursor: all.length > limit && last ? { version: 1, scope, at: last.at, id: last.id, key: last.storageKey } : null, summary, complete: summary.unreadable === 0, scanned: summary.persistedRows, elapsedMs: performance.now() - started };
}

/** Bounded caller-owned accumulator for an explicitly requested historical report. No retained row array. */
export async function visitLedgerHistory(filter: LedgerHistoryFilter, visit: (row: HistoryRow) => void): Promise<{persistedRows:number;unreadable:number}> {
  let persistedRows=0,unreadable=0;
  await idbVisitPrefixStrict('ledger:',(key,value)=>{persistedRows++;const row=parseRow(key,value);if(!row){unreadable++;return;}if(matchesLedgerHistory(row,filter))visit(row);});
  return {persistedRows,unreadable};
}
