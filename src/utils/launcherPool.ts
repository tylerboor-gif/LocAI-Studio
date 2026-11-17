// ── launcherPool.ts (v6.8.7.4 corrective round 2, R4) — the page's requests to the launcher share six connections ──
//
// Ty's receipts (onit-a-load on 0f664d19): the browser held launcher requests 4.9–5.7 s typically and 10.8 s at worst
// before sending them. The page is served over plain HTTP/1.1 (the Vite dev server on localhost:5173, which relays
// `/launcher` to the launcher), and a browser keeps at most six connections to one host there. The page itself kept
// several of them open the whole time:
//   · the capture-shield poll (held 25 s, always) and the automation runner's poll (held 20 s, always);
//   · with Remote access on, the phone's inbox poll and its Stop poll (20 s each);
//   · in a conversation, LocAI Voice's event stream; during a reply, the model's stream; after a reply, Qwen's warm read;
//   · with the Desk Lab on, its frame stream.
// That is five to eight held connections against six, so every short call of a turn (the routing decision, memory, the
// desk picture) waited in the browser's queue until a poll came back.
//
// Two things here, both small:
//   1. a count of the held connections by kind, per turn (numbers only), so a receipt says how many were open;
//   2. `pollHoldMs`: while a conversation or the Desk Lab holds a stream, the always-on polls stop holding a connection
//      (they ask and get an answer at once, then ask again a second later). With nothing else open they hold as before.
// Nothing is delayed, retried or reordered by the count.

export type HeldKind = 'events' | 'reply' | 'desk' | 'poll' | 'warm' | 'call';
/** A stream of one of these kinds means the page is in use for a conversation or the desk: polls give way. */
const CROWDING: ReadonlySet<HeldKind> = new Set<HeldKind>(['events', 'reply', 'desk']);
export interface OpenSample { at: number; total: number; kinds: Partial<Record<HeldKind, number>> }

const open: Record<HeldKind, number> = { events: 0, reply: 0, desk: 0, poll: 0, warm: 0, call: 0 };
const log: OpenSample[] = [];
const waiters = new Set<() => void>();
const MAX = 600;

const snapshot = (at: number): OpenSample => {
  const kinds: Partial<Record<HeldKind, number>> = {};
  let total = 0;
  for (const k of Object.keys(open) as HeldKind[]) if (open[k] > 0) { kinds[k] = open[k]; total += open[k]; }
  return { at, total, kinds };
};
function changed() {
  try {
    log.push(snapshot(Date.now()));
    if (log.length > MAX) log.splice(0, log.length - MAX);
    if (crowded()) for (const w of [...waiters]) { try { w(); } catch { /* a listener never breaks a request */ } }
  } catch { /* counting never breaks a request */ }
}
/** A request of this kind is open from now until the returned function is called (once). */
export function holdOpen(kind: HeldKind): () => void {
  let done = false;
  try { open[kind]++; changed(); } catch { /* counting never breaks a request */ }
  return () => { if (done) return; done = true; try { open[kind] = Math.max(0, open[kind] - 1); changed(); } catch { /* same */ } };
}
/** `work`, counted as open of this kind until it settles. Same value, same error. */
export async function whileOpen<T>(kind: HeldKind, work: () => Promise<T>): Promise<T> {
  const release = holdOpen(kind);
  try { return await work(); } finally { release(); }
}
/** A conversation's or the Desk Lab's stream is open. */
export const crowded = (): boolean => { for (const k of CROWDING) if (open[k] > 0) return true; return false; };
/** How long an always-on poll may ask the launcher to hold its request: `longMs` when nothing else is open, 0 while a
 *  conversation or the Desk Lab holds a stream (the poll then asks again after `QUICK_POLL_GAP_MS`). */
export const pollHoldMs = (longMs: number): number => (crowded() ? 0 : longMs);
export const QUICK_POLL_GAP_MS = 1000;
/** Called when the page becomes crowded: a poll that is already holding a connection may give it back now. */
export function onCrowded(fn: () => void): () => void { waiters.add(fn); return () => { waiters.delete(fn); }; }
/** What was open now. */
export const openNow = (): OpenSample => snapshot(Date.now());
/** The most held connections at one moment in [from, to] (epoch ms), with what they were. Null: nothing was counted. */
export function openWorst(from: number, to: number): OpenSample | null {
  try {
    // what was open when the window began is the last change before it
    let worst: OpenSample | null = null;
    for (const s of log) {
      if (s.at > to) break;
      if (s.at < from) { worst = s; continue; }
      if (!worst || s.total > worst.total || worst.at < from && s.total >= worst.total) worst = s;
    }
    return worst && worst.total > 0 ? worst : null;
  } catch { return null; }
}
export function resetLauncherPoolForTests(): void { for (const k of Object.keys(open) as HeldKind[]) open[k] = 0; log.length = 0; waiters.clear(); }
