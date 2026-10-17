// ── instructions/store.ts (v6.8.5 M2) — the owner's saved edits to model-facing instructions ──
// Low-level and dependency-free on purpose: persona.ts and the Governor read overrides from here, and the registry
// (instructions/registry.ts) is the only writer, after checking the entry is editable. Locked entries are also
// ignored by their readers, so a stray stored value for a locked id changes nothing.
const KEY = 'locai-instruction-overrides-v1';
export interface InstructionOverride { text: string; version: number; editedAt: number }
type Stored = Record<string, InstructionOverride>;

const listeners = new Set<() => void>();
let cache: Stored | null = null;
function read(): Stored {
  if (cache) return cache;
  try { const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null; cache = raw ? JSON.parse(raw) as Stored : {}; }
  catch { cache = {}; }
  return cache!;
}
function write(next: Stored): void {
  cache = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable: edit lasts this session */ }
  for (const fn of [...listeners]) { try { fn(); } catch { /* listener */ } }
}
export const getOverride = (id: string): InstructionOverride | null => read()[id] ?? null;
export const allOverrides = (): Readonly<Stored> => ({ ...read() });
/** Internal: callers go through registry.setInstruction, which enforces locks and limits. */
export function writeOverride(id: string, text: string | null, now = Date.now()): InstructionOverride | null {
  const cur = read();
  if (text === null) { const { [id]: _drop, ...rest } = cur; write(rest); return null; }
  const next = { text, version: (cur[id]?.version ?? 0) + 1, editedAt: now };
  write({ ...cur, [id]: next });
  return next;
}
export function subscribeInstructionOverrides(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function resetInstructionOverridesForTests(): void { cache = null; try { localStorage.removeItem(KEY); } catch { /* none */ } }
