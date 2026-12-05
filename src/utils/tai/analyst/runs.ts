// ── analyst/runs.ts (v6.8.8 Gate A, item 2) — a packet run's progress, for the New models card (light: no web, no model) ──
import type { PacketResult } from './packet';

export interface PacketRun { key: string; state: 'running' | 'done' | 'web-off' | 'failed' | 'stopped'; step: string; done: number; total: number; at: number; text?: string; result?: PacketResult;
  /** v6.8.8.5 session 3 (Gate C1): what TIA is searching for now, or the pages she is reading now */
  searching?: string; reading?: string[] }
const runs = new Map<string, PacketRun>();
const listeners = new Set<() => void>();
let revision = 0;
export const subscribePacketRuns = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const packetRunsRevision = () => revision;
export const packetRunFor = (key: string): PacketRun | null => runs.get(key) ?? null;
export function setPacketRun(r: PacketRun): void { runs.set(r.key, r); revision++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks the run */ } } }
export function resetPacketRunsForTests(): void { runs.clear(); revision++; }
export const WEB_OFF_TEXT = 'Web pages are off in What TIA can do, so TIA read nothing. Turn them on there and ask again.';

/* v6.8.8 Gate A (item 2): the New models card asks; TIA's host runs. Cause: the card is a Hub surface, and importing the
   runner from it put Shortcuts within reach of the Hub through the capability dispatcher (the TIA-only boundary,
   tests/live-session/v686-shortcuts-boundary.ts). So the card only leaves a request here; TaiAppHost registers the runner
   (analyst/live.ts preparePacketFor), and this file imports nothing that acts. */
export interface PacketRequestTarget { provider: string; model: string; firstSeenAt: number; account?: unknown; facts?: unknown }
type PacketRunner = (target: PacketRequestTarget) => Promise<unknown>;
let runner: PacketRunner | null = null;
/** TIA's host registers what runs a packet; returns its undo. */
export function setPacketRunner(f: PacketRunner): () => void { runner = f; return () => { if (runner === f) runner = null; }; }
/** Ask TIA to gather a model's facts. Throws when TIA's host is not mounted (nothing was started). */
export async function requestPacketRun(target: PacketRequestTarget): Promise<void> {
  if (!runner) throw new Error('TIA is not ready in this window yet. Try again in a moment.');
  await runner(target);
}
