// ── floor/earlyStart.ts (v6.8.7.4 D1.4) — begin a turn's read-only work on a half-finished sentence ──
//
// While LocAI waits to be sure Ty has finished, the transcript so far is usually already what he said. When a partial
// transcript has not changed for a moment, the voice path calls `beginEarly(text)`; each registered piece of work
// (memory recall, the routing decision) starts on that text. When the turn really begins, the piece of code that
// would have done the work asks `takeEarly(name, finalText)`: it gets the work already under way when the final text
// says the same thing, and nothing (the early work is cancelled) when it differs.
//
// Only read-only work may be registered. Nothing is spoken, shown or done on a partial.
// v6.8.8.8 s8 (Gate V2): registered today: the memory search (memory/withMemory.ts), the routing decision and the command
// read's yes or no (brains/hybridBrain.ts; router/router.ts registerEarlyCommandGate: only that on-device question, never the
// reader's tool session, never a private-cloud or paid call). A partial that changes aborts the signal of what was begun.

/** Same words, whatever the capitals and punctuation (a final transcript often only adds a full stop). */
export const earlyKey = (text: string): string => text.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();

type Work = (text: string, signal: AbortSignal) => Promise<unknown>;
const works = new Map<string, Work>();
let run: { key: string; ac: AbortController; results: Map<string, Promise<unknown>>; taken: Set<string> } | null = null;
export const earlyStats = { begun: 0, used: 0, discarded: 0 };

/** Register a read-only piece of work to start early. Returns the unregister function. */
export function registerEarlyWork<T>(name: string, work: (text: string, signal: AbortSignal) => Promise<T>): () => void {
  works.set(name, work);
  return () => { if (works.get(name) === work) works.delete(name); };
}
function drop(): void {
  if (!run) return;
  const r = run; run = null;
  if (r.taken.size < r.results.size) earlyStats.discarded++;
  if (!r.taken.size) r.ac.abort();   // work someone adopted keeps its signal; the turn's own signal governs it from here
}
/** The partial transcript has been stable: start the registered work on it. A different text replaces what was begun. */
export function beginEarly(text: string): void {
  try {
    const key = earlyKey(text);
    if (!key || run?.key === key) return;
    drop();
    if (!works.size) return;
    const ac = new AbortController(), results = new Map<string, Promise<unknown>>();
    for (const [name, work] of works) {
      let p: Promise<unknown>;
      try { p = work(text, ac.signal); } catch (e) { p = Promise.reject(e); }
      p.catch(() => undefined);
      results.set(name, p);
    }
    run = { key, ac, results, taken: new Set() };
    earlyStats.begun++;
  } catch { /* early work never breaks a turn */ }
}
/** The early work for `name`, when it was begun on text that says the same as `finalText`; otherwise null, and whatever
 *  was begun on other words is cancelled. A rejected early result is the caller's to handle (it should redo the work). */
export function takeEarly<T>(name: string, finalText: string): Promise<T> | null {
  if (!run) return null;
  if (run.key !== earlyKey(finalText)) { drop(); return null; }
  const p = run.results.get(name);
  if (!p || run.taken.has(name)) return null;
  run.taken.add(name); earlyStats.used++;
  return p as Promise<T>;
}
/** The turn ended, was abandoned, or the words changed: nothing begun early is kept. */
export function discardEarly(): void { drop(); }
export function resetEarlyStartForTests(): void { run?.ac.abort(); run = null; works.clear(); earlyStats.begun = earlyStats.used = earlyStats.discarded = 0; }
