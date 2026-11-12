// ── memory/packer.ts (v6.8.5 M7) — memory within each brain's budget ──
// Compact for Apple's model (small context window), full for Qwen. The same recalled memories feed both, so every
// local option recalls the same facts; only how many fit differs.
import type { MemoryHit } from '../contracts';
import type { PersonaRendering } from '../contracts';

import { sliceChars } from '../context/budget';
/* v6.8.7.1 Gate 4 (D5): the memory budgets derive from the context packer's memory slice (8% of the window): compact for
   Apple's window (runtime-reported on macOS 27, 4K fallback), full for Qwen's 16K. Read each time (Apple's window can be
   reported after start). */
export const MEMORY_BUDGETS: Readonly<Record<'compact' | 'full', { chars: number; items: number }>> = Object.freeze({
  get compact() { return { chars: sliceChars('apple', 'memory'), items: 5 }; },
  get full() { return { chars: sliceChars('qwen', 'memory'), items: 12 }; },
});
// Gate S R2: memories describe the past; they are never the current calendar, notes or state (Round 2: Qwen, with calendar
// reading off, recalled a deleted smoke event as if it were on the calendar).
const HEADER = "What you remember about the owner (TAI's memory on this Mac): past notes that may be out of date, never the current state; only LocAI's reads this turn say what is there now:";

// v6.8.6.2 Gate S R4 (FINAL-01): LocAI's own verified action records are not "past notes that may be out of date": they
// say what LocAI did, with the verifier's proof. They come first, under their own header, with each record's Activity
// outcome and any later repeat the duplicate guard stopped (Round 4: after a declined repeat, Qwen denied a verified save).
const RECORDS_HEADER = {
  full: "What LocAI did (its own verified action records): these are authoritative about whether LocAI did these things, so answer from them when asked. A later repeat that was stopped as a duplicate or that the owner declined does not undo an earlier action. They do not say what is in Notes or on the calendar right now:",
  compact: "What LocAI did (verified records; authoritative about these past actions, not about what exists now; a declined repeat does not undo them):",
} as const;
/** One verified action record for packing: the memory id and its full line (memory text + Activity facts). */
export interface ActionRecord { id: string; line: string }

export interface PackedMemory { text: string; ids: string[]; chars: number; basis: 'embedding' | 'keyword' | 'none' }
export function packMemory(hits: readonly MemoryHit[], rendering: 'compact' | 'full', basis: 'embedding' | 'keyword' = 'keyword', records: readonly ActionRecord[] = []): PackedMemory {
  const budget = MEMORY_BUDGETS[rendering];
  const lines: string[] = [], ids: string[] = [], recordLines: string[] = [];
  const recorded = new Set(records.map(r => r.id));
  let used = 0;
  for (const r of records) {
    if (ids.length >= budget.items) break;
    const line = `- ${r.line.length > 360 && rendering === 'compact' ? `${r.line.slice(0, 357)}…` : r.line}`;
    if (used + RECORDS_HEADER[rendering].length + line.length + 1 > budget.chars) continue;
    recordLines.push(line); ids.push(r.id); used += line.length + 1;
  }
  if (recordLines.length) used += RECORDS_HEADER[rendering].length;
  used += HEADER.length;
  for (const h of hits) {
    if (recorded.has(h.memory.id)) continue;
    if (ids.length >= budget.items) break;
    const line = `- ${h.memory.text.length > 280 && rendering === 'compact' ? `${h.memory.text.slice(0, 277)}…` : h.memory.text}`;
    if (used + line.length + 1 > budget.chars) continue;
    lines.push(line); ids.push(h.memory.id); used += line.length + 1;
  }
  const text = [...(recordLines.length ? [RECORDS_HEADER[rendering], ...recordLines] : []), ...(lines.length ? [HEADER, ...lines] : [])].join('\n');
  return ids.length ? { text, ids, chars: used, basis } : { text: '', ids: [], chars: 0, basis: 'none' };
}
export const renderingFor = (persona: PersonaRendering): 'compact' | 'full' => (persona === 'compact' ? 'compact' : 'full');
