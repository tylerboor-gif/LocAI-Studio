// ── acceptanceStore.ts (v6.8.5.1, #54) — Acceptance results outlive the panel that shows them ──
// The Acceptance panel used to keep its results in component state, so leaving Test Lab (or folding the panel) lost
// them before the owner exported the report. The results now live here for as long as LocAI is open, shared by the
// panel and by Vision Evidence's grading. Nothing is written to disk: the exported report remains the record.
import type { CheckRecord, MacLoop } from './acceptance';

export interface AcceptanceSnapshot { records: Readonly<Record<string, CheckRecord>>; loop: MacLoop | 'all' }
let snapshot: AcceptanceSnapshot = { records: {}, loop: 'C' };
const listeners = new Set<() => void>();
const emit = () => { for (const fn of listeners) { try { fn(); } catch { /* a listener never breaks the store */ } } };

export const acceptanceSnapshot = (): AcceptanceSnapshot => snapshot;
export function subscribeAcceptance(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function setAcceptanceRecord(record: CheckRecord): void { snapshot = { ...snapshot, records: { ...snapshot.records, [record.id]: record } }; emit(); }
export function updateAcceptanceRecord(id: string, change: (r: CheckRecord) => CheckRecord): void {
  const r = snapshot.records[id];
  if (r) setAcceptanceRecord(change(r));
}
export function setAcceptanceLoop(loop: MacLoop | 'all'): void { if (snapshot.loop !== loop) { snapshot = { ...snapshot, loop }; emit(); } }
/** Tests only. */
export function resetAcceptanceForTests(): void { snapshot = { records: {}, loop: 'C' }; emit(); }
