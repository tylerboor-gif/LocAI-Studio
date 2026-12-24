// ── analyst/runs.ts (v6.8.8 Gate A, item 2) — a packet run's progress, for the New models card (light: no web, no model) ──
import type { PacketResult } from './packet';
import type { FactReaderId } from '../../factReader';

export interface PacketRun { key: string; state: 'running' | 'done' | 'web-off' | 'failed' | 'stopped'; step: string; done: number; total: number; at: number; text?: string; result?: PacketResult;
  /** v6.8.8.5 session 3 (Gate C1): what TIA is searching for now, or the pages she is reading now */
  searching?: string; reading?: string[];
  /** v6.8.8.12 s2B (0.3): the brain reading the pages, by name ("Gemma 4 31B") */ reader?: string;
  /** v6.8.8.12 s3 (A1): what a paid reader cost (null: it reported none); absent for a free one */ usd?: number | null;
  /** the model's name as its provider writes it, for Mini TIA's pill */ name?: string }
const runs = new Map<string, PacketRun>();
const listeners = new Set<() => void>();
let revision = 0;
export const subscribePacketRuns = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const packetRunsRevision = () => revision;
/** v6.8.8.12 s2B (0.3): told only when this model's run changes. `packetRunFor(key)` is its snapshot: a new object per change. */
export const subscribePacketRun = (key: string, f: () => void) => { let last = runs.get(key); return subscribePacketRuns(() => { const now = runs.get(key); if (now !== last) { last = now; f(); } }); };
export const packetRunFor = (key: string): PacketRun | null => runs.get(key) ?? null;
/** The newest look-up still going, for Mini TIA; null when none is. The same object until it moves on. */
export const packetRunningNow = (): PacketRun | null => { let n: PacketRun | null = null; for (const r of runs.values()) if (r.state === 'running' && (!n || r.at >= n.at)) n = r; return n; };
export function setPacketRun(r: PacketRun): void { runs.set(r.key, r); revision++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks the run */ } } }
export function resetPacketRunsForTests(): void { runs.clear(); revision++; }
export const WEB_OFF_TEXT = 'Web pages are off in Abilities, so TIA read nothing. Turn them on there and ask again.';

/* v6.8.8 Gate A (item 2): the New models card asks; TIA's host runs. Cause: the card is a Hub surface, and importing the
   runner from it put Shortcuts within reach of the Hub through the capability dispatcher (the TIA-only boundary,
   tests/live-session/v686-shortcuts-boundary.ts). So the card only leaves a request here; TaiAppHost registers the runner
   (analyst/live.ts preparePacketFor), and this file imports nothing that acts. */
export interface PacketRequestTarget { provider: string; model: string; firstSeenAt: number; account?: unknown; facts?: unknown }
/** v6.8.8.12 s3 (A1): the reader he chose on the New models page, and where its cost goes. Without one, her free brains read. */
export interface PacketRequestOptions { reader?: FactReaderId; onSpend?: (usd: number | null, provider: string) => void }
type PacketRunner = (target: PacketRequestTarget, o: PacketRequestOptions) => Promise<unknown>;
let runner: PacketRunner | null = null;
/** Which of her free brains would read the pages now, as her settings stand. */
export interface PacketReader { label: string }
/** What says who would read, and when that may have changed (his Deep brain or cloud settings). */
export interface PacketReaderSource { now: () => PacketReader | null; subscribe: (f: () => void) => () => void }
let readers: PacketReaderSource | null = null;
const readerListeners = new Set<() => void>(), tellReaders = () => { for (const f of [...readerListeners]) f(); };
/** TIA's host registers what runs a packet, and what says who would read; returns its undo. */
export function setPacketRunner(f: PacketRunner, source: PacketReaderSource | null = null): () => void {
  runner = f; readers = source; const off = source?.subscribe(tellReaders); tellReaders();
  return () => { off?.(); if (runner === f) { runner = null; readers = null; tellReaders(); } };
}
/** Null: Apple's on-device model, or TIA's host is not here. */
export const packetReaderNow = (): PacketReader | null => { try { return readers?.now() ?? null; } catch { return null; } };
export const subscribePacketReader = (f: () => void) => { readerListeners.add(f); return () => { readerListeners.delete(f); }; };
/** The same as one text, for a page's snapshot. */
export const packetReaderKey = (): string => { const r = packetReaderNow(); return r?.label ?? ''; };
/** Ask TIA to gather a model's facts. Throws when TIA's host is not mounted (nothing was started). */
export async function requestPacketRun(target: PacketRequestTarget, o: PacketRequestOptions = {}): Promise<void> {
  if (!runner) throw new Error('TIA is not ready in this window yet. Try again in a moment.');
  await runner(target, o);
}
