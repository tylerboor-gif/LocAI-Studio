// ── brains/localTurns.ts (v6.8.8.12 session 2B, 0.3) — her own work on the local model gives way to his turn ──
// The model on this Mac answers one request at a time. Work TIA does by herself on it (reading the pages about a new model) must
// never make him wait: his turn marks itself here before it asks the worker, which ends such work at once (the launcher cancels
// the request and lets the worker drain), and the work starts again once no turn of his is running. In memory only; a leaf.
let turns = 0;
const working = new Set<AbortController>(), idle = new Set<() => void>();
/** His turn is about to ask the local model. Returns what ends the mark (safe to call twice). */
export function beginLocalTurn(): () => void {
  turns++; for (const c of [...working]) c.abort();
  let open = true;
  return () => { if (!open) return; open = false; turns--; if (!turns) { const w = [...idle]; idle.clear(); for (const f of w) f(); } };
}
export const localTurnRunning = (): boolean => turns > 0;
const freed = (signal: AbortSignal) => new Promise<void>((res, rej) => {
  if (!turns) { res(); return; }
  const go = () => { signal.removeEventListener('abort', stop); res(); }, stop = () => { idle.delete(go); rej(new DOMException('Cancelled', 'AbortError')); };
  idle.add(go); signal.addEventListener('abort', stop, { once: true });
});
/** Runs `work` while no turn of his runs, from the start again when one interrupted it. At most `tries` starts; then it throws. */
export async function besideHisTurns<T>(work: (signal: AbortSignal) => Promise<T>, signal: AbortSignal, tries = 6): Promise<T> {
  for (let i = 0; i < tries; i++) {
    await freed(signal);
    const own = new AbortController(), stop = () => own.abort();
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    signal.addEventListener('abort', stop, { once: true }); working.add(own);
    try { return await work(own.signal); }
    catch (e) { if (signal.aborted || !own.signal.aborted) throw e; }   // his turn took the model: once more, after it
    finally { working.delete(own); signal.removeEventListener('abort', stop); }
  }
  throw new Error('the local model was busy with your conversation');
}
export function resetLocalTurnsForTests(): void { turns = 0; working.clear(); idle.clear(); }
