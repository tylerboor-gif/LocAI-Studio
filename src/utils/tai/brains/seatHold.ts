// ── brains/seatHold.ts (v6.8.8.9 session 10, Z3) — the page's side of the seat hold ───────────────────────────────────────
// One local model at a time is a fact nobody can break (scripts/local-seat-hold.mjs). Cause (Ty's close-9 run of 12-19):
// while the probe seated Gemma, this page's readiness started its own chosen brain again, and the probe measured Qwen under
// Gemma's name. Now:
//   · while another owner (the probe kit, the check-up) holds the seat, the page's launches and stops are refused by the
//     launcher with `seat-held`, and the page reads that as "a check is running": quiet, no error card, no retry loop
//     (`seatHeldOf`, taiReadiness.ts, qwenResponder.ts);
//   · the conversation replay, which seats a brain for its run, holds the seat itself (`holdSeat('replay')`), and every
//     call this page makes to the local seat names the page's hold while it is open (`seatHoldHeaders`).
import { SEAT_HELD, SEAT_HOLD_HEADER, seatHeldLine, type SeatHoldView } from '../../../../scripts/local-seat-hold-words.mjs';   // no Node import: the browser build reads it

export { SEAT_HELD, seatHeldLine };
export type { SeatHoldView };
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
let pageHold: string | null = null;

/** The header naming the page's own hold, while it holds the seat (none otherwise). */
export const seatHoldHeaders = (): Record<string, string> => (pageHold ? { [SEAT_HOLD_HEADER]: pageHold } : {});
/** Does the page hold the seat now? */
export const pageHoldsSeat = (): boolean => pageHold != null;

/** The launcher's refusal body: a held seat, or null. Pure. */
export function seatHeldOf(status: number, body: unknown): SeatHoldView | { by: string } | null {
  const b = body as { code?: unknown; hold?: unknown } | null;
  if (status !== 423 || b?.code !== SEAT_HELD) return null;
  return b.hold && typeof b.hold === 'object' ? b.hold as SeatHoldView : { by: 'unknown' };
}
/** A held seat as the status says it (another owner's), or null. The page's own hold is not "held" for the page. Pure. */
export const heldByOther = (status: { seatHold?: unknown } | null | undefined): SeatHoldView | null =>
  (!pageHold && status?.seatHold && typeof status.seatHold === 'object' ? status.seatHold as SeatHoldView : null);

/** Opens the page's hold for a run (the replay). Resolves to what ends it; null when another owner holds the seat (the run
 *  then does not seat anything) or the launcher is older than the hold (it carries on without one). */
export async function holdSeat(by: 'replay', fetchImpl: typeof fetch = (...a) => fetch(...a)): Promise<{ release: () => Promise<void>; held: boolean } | null> {
  let r: Response;
  try { r = await fetchImpl('/launcher/tai/local/hold', { method: 'POST', headers: HEADERS, body: JSON.stringify({ action: 'open', by }) }); }
  catch { return { release: async () => undefined, held: false }; }
  const b = await r.json().catch(() => ({})) as { hold?: { id?: unknown } };
  if (r.status === 423) return null;
  if (!r.ok || typeof b.hold?.id !== 'string') return { release: async () => undefined, held: false };
  const id = b.hold.id; pageHold = id;
  return { held: true, release: async () => {
    if (pageHold === id) pageHold = null;
    await fetchImpl('/launcher/tai/local/hold', { method: 'POST', headers: HEADERS, body: JSON.stringify({ action: 'close', id }) }).catch(() => undefined);
  } };
}
/** Test hook. */
export const resetSeatHoldForTests = (): void => { pageHold = null; };
