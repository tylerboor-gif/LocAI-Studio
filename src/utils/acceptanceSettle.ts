// v6.8.7.5 Gate 6a — a check does not end while a host call it started is in flight.
//
// In the Checkpoint 2 run, c2's last click started a model.invoke and c2 ended at once; c3 began 184 ms later on the same
// host session. c2's receipt landed in c3's slice, and c3's own first request (the same body) was refused by the broker's
// no-silent-re-send guard. The acceptance driver now settles each check's calls before judging it: it waits for them for
// at most the host's own limit for one call, then cancels whatever is left and waits briefly for the cancelled receipts.
import { runtimeInFlight, runtimeInFlightIds, cancelRuntimeRequest, RUNTIME_DEFAULT_TIMEOUT_MS } from './artifactRuntimeHost';

/** After cancelling, how long the receipts of cancelled calls get to land. */
export const SETTLE_AFTER_CANCEL_MS = 2000;

const sleep = (ms: number) => new Promise(res => setTimeout(res, ms));

export async function settleCheckCalls(sessionId: string, signal?: AbortSignal, limitMs: number = RUNTIME_DEFAULT_TIMEOUT_MS): Promise<{ waitedMs: number; cancelled: number }> {
  const t0 = Date.now();
  while (runtimeInFlight(sessionId) > 0 && Date.now() - t0 < limitMs && !signal?.aborted) await sleep(25);
  const waitedMs = Date.now() - t0;
  const left = runtimeInFlightIds(sessionId);
  if (!left.length) return { waitedMs, cancelled: 0 };
  for (const id of left) cancelRuntimeRequest(sessionId, id, 'owner');
  const t1 = Date.now();
  while (runtimeInFlight(sessionId) > 0 && Date.now() - t1 < SETTLE_AFTER_CANCEL_MS) await sleep(25);
  return { waitedMs, cancelled: left.length };
}
