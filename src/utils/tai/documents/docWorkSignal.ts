// ── documents/docWorkSignal.ts (v6.8.8.10 session 5, Gate C2) — "a document tool is running", for her Document work look ──
// [Ty, 12-21: TIA shifts into Document work while she works on a document.] Every operation of the `document` tool that runs
// (read, edit, create, export: turn/deepTools.ts `work`) is bracketed here, as hands/events.ts publishExecution brackets her
// hands: on as it starts, off in `finally` whatever happens (done, failed, stopped). Counted, so two overlapping operations
// keep it on until both end. TaiAppHost reads it and hands TaiCompanion the 'document-edit' state. Presentation only: it
// carries the operation's kind, never a name, a path or a word of the document.
export type DocumentWorkOp = 'read' | 'edit' | 'create' | 'export';
let running = 0, lastOp: DocumentWorkOp | null = null, rev = 0;
const listeners = new Set<() => void>();
const emit = () => { rev++; for (const f of [...listeners]) { try { f(); } catch { /* one reader never stops the rest */ } } };
export const documentWorkActive = (): boolean => running > 0;
export const documentWorkOp = (): DocumentWorkOp | null => (running > 0 ? lastOp : null);
export const documentWorkRevision = () => rev;
export const subscribeDocumentWork = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** It started; the returned function ends it (once, however often it is called). */
export function beginDocumentWork(op: DocumentWorkOp): () => void {
  running++; lastOp = op; emit();
  let ended = false;
  return () => { if (ended) return; ended = true; running = Math.max(0, running - 1); emit(); };
}
/** Runs `f` as document work: on before it starts, off in `finally`. */
export async function withDocumentWork<T>(op: DocumentWorkOp, f: () => Promise<T>): Promise<T> {
  const end = beginDocumentWork(op);
  try { return await f(); } finally { end(); }
}
/** Tests only. */
export function resetDocumentWorkForTests(): void { running = 0; lastOp = null; rev++; }
