// ── memory/packer.ts (v6.8.5 M7) — memory within each brain's budget ──
// Compact for Apple's model (small context window), full for Qwen. The same recalled memories feed both, so every
// local option recalls the same facts; only how many fit differs.
import type { MemoryHit } from '../contracts';
import type { PersonaRendering } from '../contracts';

export const MEMORY_BUDGETS: Readonly<Record<'compact' | 'full', { chars: number; items: number }>> = Object.freeze({ compact: { chars: 600, items: 5 }, full: { chars: 3000, items: 12 } });
// Gate S R2: memories describe the past; they are never the current calendar, notes or state (Round 2: Qwen, with calendar
// reading off, recalled a deleted smoke event as if it were on the calendar).
const HEADER = "What you remember about the owner (TAI's memory on this Mac): past notes that may be out of date, never the current state; only LocAI's reads this turn say what is there now:";

export interface PackedMemory { text: string; ids: string[]; chars: number; basis: 'embedding' | 'keyword' | 'none' }
export function packMemory(hits: readonly MemoryHit[], rendering: 'compact' | 'full', basis: 'embedding' | 'keyword' = 'keyword'): PackedMemory {
  const budget = MEMORY_BUDGETS[rendering];
  const lines: string[] = [], ids: string[] = [];
  let used = HEADER.length;
  for (const h of hits) {
    if (ids.length >= budget.items) break;
    const line = `- ${h.memory.text.length > 280 && rendering === 'compact' ? `${h.memory.text.slice(0, 277)}…` : h.memory.text}`;
    if (used + line.length + 1 > budget.chars) continue;
    lines.push(line); ids.push(h.memory.id); used += line.length + 1;
  }
  return ids.length ? { text: [HEADER, ...lines].join('\n'), ids, chars: used, basis } : { text: '', ids: [], chars: 0, basis: 'none' };
}
export const renderingFor = (persona: PersonaRendering): 'compact' | 'full' => (persona === 'compact' ? 'compact' : 'full');
