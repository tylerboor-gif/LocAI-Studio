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
/* v6.8.8.8 s9 (Y6). Cause (Ty's turn-1 of 12-12: the read begun early in hand on 0 of 1 command turns): one taker whose
   final words differed from the partial (memory, the routing decision) dropped the whole run, the command gate's work
   with it, and the gate itself was adopted only on the same words exactly, though the recognizer's final re-forms the
   partial it settles ("8 p.m." for "8 PM", a numeral for a number word). Now each piece of work has its own signal: a taker
   whose words differ aborts its own piece only; and a piece may be taken by "the same turn's words" (`sameTurnWords`)
   where being early on a re-formed sentence is safe (the command gate: a yes runs the reader on the final words, a no
   sends the turn to the deep brain with every tool). */
let run: { key: string; ac: Map<string, AbortController>; results: Map<string, Promise<unknown>>; settled: Set<string>; taken: Set<string> } | null = null;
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
  for (const [name, ac] of r.ac) if (!r.taken.has(name)) ac.abort();   // work someone adopted keeps its signal; the turn's own signal governs it from here
}
/** The partial transcript has been stable: start the registered work on it. A different text replaces what was begun. */
export function beginEarly(text: string): void {
  try {
    const key = earlyKey(text);
    if (!key || run?.key === key) return;
    drop();
    if (!works.size) return;
    const ac = new Map<string, AbortController>(), results = new Map<string, Promise<unknown>>(), settled = new Set<string>();
    for (const [name, work] of works) {
      const c = new AbortController(); ac.set(name, c);
      let p: Promise<unknown>;
      try { p = work(text, c.signal); } catch (e) { p = Promise.reject(e); }
      p.then(() => settled.add(name), () => settled.add(name));
      results.set(name, p);
    }
    run = { key, ac, results, settled, taken: new Set() };
    earlyStats.begun++;
  } catch { /* early work never breaks a turn */ }
}
/** Y6: the final words are the same turn's as the partial's: at least 60% of the final's words are among the partial's,
 *  and the partial holds at least 60% as many words (re-formed numbers, times and punctuation aside). Pure. */
export function sameTurnWords(partialKey: string, finalKey: string): boolean {
  const p = partialKey.split(' ').filter(Boolean), f = finalKey.split(' ').filter(Boolean);
  if (!p.length || !f.length) return false;
  const have = new Set(p), shared = f.filter(w => have.has(w)).length;
  return shared / f.length >= 0.6 && p.length / f.length >= 0.6;
}
/** What one taker got: the work's promise, and whether it had already finished when it was taken (`inHand`). */
export interface EarlyTaken<T> { result: Promise<T>; inHand: boolean }
/** The early work for `name`, when it was begun on text that says the same as `finalText` (or, with `sameTurn`, the same
 *  turn's words: sameTurnWords); otherwise null, and that work, begun on other words, is cancelled. A rejected early
 *  result is the caller's to handle (it should redo the work). */
export function takeEarlyOf<T>(name: string, finalText: string, o: { sameTurn?: boolean } = {}): EarlyTaken<T> | null {
  if (!run) return null;
  const p = run.results.get(name);
  if (!p || run.taken.has(name)) return null;
  const finalKey = earlyKey(finalText);
  const done = () => { if (run && run.taken.size >= run.results.size) run = null; };   // every piece taken: the next partial begins afresh
  if (run.key !== finalKey && !(o.sameTurn && sameTurnWords(run.key, finalKey))) { run.ac.get(name)?.abort(); run.taken.add(name); done(); return null; }
  run.taken.add(name); earlyStats.used++;
  const inHand = run.settled.has(name);
  done();
  return { result: p as Promise<T>, inHand };
}
/** The early work for `name` begun on the same words as `finalText`, or null (see takeEarlyOf). */
export function takeEarly<T>(name: string, finalText: string): Promise<T> | null { return takeEarlyOf<T>(name, finalText)?.result ?? null; }
/** Whether anything was begun early for the turn now (Y6's record: none begun, against begun on other words). */
export const earlyBegun = (name: string): boolean => !!run?.results.has(name);
/** The turn ended, was abandoned, or the words changed: nothing begun early is kept. */
export function discardEarly(): void { drop(); }
export function resetEarlyStartForTests(): void { if (run) for (const c of run.ac.values()) c.abort(); run = null; works.clear(); earlyStats.begun = earlyStats.used = earlyStats.discarded = 0; }
