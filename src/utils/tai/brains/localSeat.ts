// ── src/utils/tai/brains/localSeat.ts (v6.8.8.9 session 1, Gate C) — a model on this Mac in the deep seat ────────────────
// His one switch, "Qwen uses her tools (trial)", off by default: with it on, the local seat (router/intents.ts `local`)
// reads tools on, deep brain first and the short list, as the private cloud does; LocAI's own checks run what she calls
// (turn/deepTools.ts). Off: Qwen answers as before, with no tools, and every request to her is what it was.
// Also whether the local seat can take a turn first: its worker is ready, or the launcher can start it (the profile's
// Python and model folder are there). A cloud block never applies to a model on this Mac.

export const QWEN_TOOLS_KEY = 'locai:tai:qwen-tools:v1';
export const QWEN_TOOLS_LABEL = 'Qwen uses her tools (trial)';
export const QWEN_TOOLS_LINE = 'Qwen answers first with the short tool list (look-ups, your calendar, sums, this Mac), and LocAI checks and runs what she calls, as it does for the private cloud. Nothing leaves this Mac for it.';

const store = (): Storage | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const listeners = new Set<(on: boolean) => void>();

/** His switch; anything but a saved "on" reads off. */
export function qwenToolsOn(): boolean {
  try { return store()?.getItem(QWEN_TOOLS_KEY) === 'on'; } catch { return false; }
}
export function setQwenTools(on: boolean): void {
  try { if (on) store()?.setItem(QWEN_TOOLS_KEY, 'on'); else store()?.removeItem(QWEN_TOOLS_KEY); } catch { /* storage refused: stays off */ }
  for (const l of [...listeners]) l(on);
}
export function onQwenTools(l: (on: boolean) => void): () => void { listeners.add(l); return () => { listeners.delete(l); }; }

/** What the launcher says of the local worker (scripts/locai-qwen-service.mjs status). */
export type LocalSeatStatus = { state?: string; configured?: { pythonExists?: boolean; modelExists?: boolean; profileKnown?: boolean } } | null;
/** The worker is ready, or it can be started (its profile is known and its Python and model folder are there). Pure. */
export const localSeatReadyOf = (s: LocalSeatStatus): boolean =>
  !!s && (s.state === 'ready' || (s.state !== 'failed' && s.configured?.profileKnown !== false && !!s.configured?.pythonExists && !!s.configured?.modelExists));
/** Reads the launcher's status (loopback); null when it cannot be read. */
export async function readLocalSeatStatus(fetchImpl: typeof fetch = fetch): Promise<LocalSeatStatus> {
  try { const r = await fetchImpl('/launcher/tai/local/status', { headers: { 'X-LocAI-Client': 'locai-app' } }); return r.ok ? await r.json() as LocalSeatStatus : null; }
  catch { return null; }
}

/* v6.8.8.9 s3 (A1). Cause (Ty's export of 12-14, turn 1): a conversation's end stopped Qwen's worker (qwenResponder.ts
   close), so every conversation loaded her again and read her stable start from nothing. While Qwen holds the deep seat with
   her tools, a conversation's end leaves her worker loaded with that start kept (scripts/locai-qwen-worker.py pin); LocAI
   holds the stop here and uses it the moment his Deep brain leaves Qwen or her tools go off (host.ts watches both). A
   conversation that prepares her takes the worker back (`claimLocalWorker`), so nothing stops it under a conversation. */
let keptStop: (() => Promise<unknown>) | null = null;
/** A conversation ended and left the worker loaded; `stop` stops it. */
export function keepLocalWorker(stop: () => Promise<unknown>): void { keptStop = stop; }
/** A conversation prepares the worker: it is not a kept worker any more. */
export function claimLocalWorker(): void { keptStop = null; }
/** Is a worker kept between conversations now? */
export const localWorkerKept = (): boolean => keptStop != null;
/** Stops a kept worker (nothing when none is kept). */
export async function releaseKeptLocalWorker(): Promise<void> { const s = keptStop; keptStop = null; if (s) await s().catch(() => undefined); }
