// ── memory/packer.ts (v6.8.5 M7) — memory within each brain's budget ──
// Compact for Apple's model (small context window), full for Qwen. The same recalled memories feed both, so every
// local option recalls the same facts; only how many fit differs.
import type { MemoryBasis, MemoryHit } from '../contracts';
import type { PersonaRendering } from '../contracts';

import { sliceChars } from '../context/budget';
import { sayDate } from '../dateWords';
/* v6.8.7.1 Gate 4 (D5): the memory budgets derive from the context packer's memory slice (8% of the window): compact for
   Apple's window (runtime-reported on macOS 27, 4K fallback), full for Qwen's 16K. Read each time (Apple's window can be
   reported after start). */
export const MEMORY_BUDGETS: Readonly<Record<'compact' | 'full', { chars: number; items: number }>> = Object.freeze({
  get compact() { return { chars: sliceChars('apple', 'memory'), items: 5 }; },
  get full() { return { chars: sliceChars('qwen', 'memory'), items: 12 }; },
});
// Gate S R2: memories describe the past; they are never the current calendar, notes or state (Round 2: Qwen, with calendar
// reading off, recalled a deleted smoke event as if it were on the calendar).
/* v6.8.8 U3 (item 4a): the compact rendering (Apple's light turns) has its own header. Cause (strong; the probe part
   `light-facts` measures it): the one header closed with "only LocAI's reads this turn say what is there now", the block
   sits ahead of "Ty says:" on every light turn, and recall's floor lets unrelated notes ride along, so Apple's
   model treated the notes as the only source and answered "What is the capital of Australia?" from them. The compact
   header says what the notes are for; a question about anything else is answered from what the model knows (or handed
   up by the line that follows it in the prompt). It is no longer than the header it replaces (174 characters), so Apple's
   memory budget holds what it held. The full header (Qwen) is unchanged. */
export const MEMORY_HEADERS = Object.freeze({
  full: "What you remember about Ty (TIA's memory on this Mac): past notes, maybe stale, not tasks, never the current state; only LocAI's reads this turn say what is there now:",
  compact: "What you remember about Ty (notes: maybe stale, not tasks, never the current state). Use one only if Ty's message is about it; else answer from what you know:",
} as const);

// v6.8.6.2 Gate S R4 (FINAL-01): LocAI's own verified action records are not "past notes that may be out of date": they
// say what LocAI did, with the verifier's proof. They come first, under their own header, with each record's Activity
// outcome and any later repeat the duplicate guard stopped (Round 4: after a declined repeat, Qwen denied a verified save).
// v6.8.8.6 session 2 (Gate A6): the browser's action records join them (withMemory.recordedActionLines); one whose outcome
// is not known is said to be uncertain.
const RECORDS_HEADER = {
  full: "What LocAI did (its own verified action records): these are authoritative about whether LocAI did these things, so answer from them when asked. A later repeat that was stopped as a duplicate or that Ty declined does not undo an earlier action. They do not say what is in Notes or on the calendar right now. A record whose outcome is not known means it is uncertain whether it happened: say that, never that it was done:",
  compact: "What LocAI did (verified records; authoritative about these past actions, not about what exists now; a declined repeat does not undo them; an unknown outcome means uncertain, never done):",
} as const;
/** One verified action record for packing: the memory id and its full line (memory text + Activity facts). */
export interface ActionRecord { id: string; line: string }

/** v6.8.7.3 D2: the first time TAI uses a memory he merely noticed, he confirms it in passing, once (house rule 4: a
 *  noticed memory is not claimed as certain the first time). */
/* v6.8.8 U4 (item 3): the note gave a phrase to paste ('like "…, right?"') and said "if you use it" loosely. Cause: on
   Ty's Mac Qwen ended an answer about something else (a violin) with ", right?": he copied the phrase onto an answer
   the note had nothing to do with. It now says what to do, in his own words, and only when this note is what the
   answer is built on. No phrase to copy. */
export const CONFIRM_NOTE = '(you picked this up from conversation and have not checked it. Only when your answer rests on this note, check it with Ty once, briefly, in your own words. When your answer is about anything else, leave this note out and ask nothing about it.)';
const EPISODES_HEADER = "Past conversations with Ty (TIA's own summaries, newest first, each with its date; \"last time\" means the first one; when you answer from one, say its date, like \"On Friday, November 6, we…\"):";
export const dayOf = (at: number, now?: number) => sayDate(at, { now });   // v6.8.8.8 s7 Gate S: dateWords.ts
/** v6.8.8 Gate M2 (item 4): a memory the owner added himself is packed as his words. Cause (Ty's export of 2026-11-21):
 *  "My studio monitors are Mackie Thump Pro XLs" (source owner) was packed as bare first-person text, and Apple answered
 *  with it as its own sentence ("My studio monitors are…"). The short frame says the owner told TAI this. It is counted
 *  in the line, so the budget holds. The prompts' word for him is used (Block T renames it everywhere at once). */
export const OWNER_FRAME = 'Ty told you: ';
export const ownerWords = (m: { source: string; text: string }, body: string): string =>
  m.source === 'owner' && !/^(?:ty|the (?:boss|owner))\b/i.test(body.trim()) ? `${OWNER_FRAME}"${body}"` : body;
export interface PackOptions { /** the one noticed memory to confirm in passing this turn */ confirmId?: string; /** past conversations recalled for a question about one */ episodes?: readonly MemoryHit[];
  /** v6.8.8.11 s4 (Gate B1): past conversations plainly about an ordinary question: packed after the facts, in what room is left */ alongside?: readonly MemoryHit[] }

export interface PackedMemory { text: string; ids: string[]; chars: number; basis: MemoryBasis | 'none' }
export function packMemory(hits: readonly MemoryHit[], rendering: 'compact' | 'full', basis: MemoryBasis = 'keyword', records: readonly ActionRecord[] = [], opts: PackOptions = {}): PackedMemory {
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
  // Past conversations, when the owner asked about one: dated, newest first, ahead of ordinary memories.
  const packEpisodes = (episodes: readonly MemoryHit[] | undefined): string[] => {
   const episodeLines: string[] = [];
   for (const e of [...(episodes ?? [])].sort((a, b) => b.memory.createdAt - a.memory.createdAt)) {
    if (ids.length >= budget.items) break;
    const body = e.memory.text.length > 420 && rendering === 'compact' ? `${e.memory.text.slice(0, 417)}…` : e.memory.text;
    const line = `- ${dayOf(e.memory.createdAt)}: ${body}`;
    if (used + (episodeLines.length ? 0 : EPISODES_HEADER.length) + line.length + 1 > budget.chars) continue;
    if (!episodeLines.length) used += EPISODES_HEADER.length;
    episodeLines.push(line); ids.push(e.memory.id); used += line.length + 1;
   }
   return episodeLines;
  };
  const episodeLines = packEpisodes(opts.episodes);
  const HEADER = MEMORY_HEADERS[rendering];
  used += HEADER.length;
  // Core memories (what the owner told TAI to remember) are first in line for the budget; the store ranks the rest.
  const ordered = [...hits.filter(h => h.memory.tier === 'core'), ...hits.filter(h => h.memory.tier !== 'core')];
  for (const h of ordered) {
    if (recorded.has(h.memory.id) || h.memory.kind === 'episode') continue;
    if (ids.length >= budget.items) break;
    const line = `- ${ownerWords(h.memory, h.memory.text.length > 280 && rendering === 'compact' ? `${h.memory.text.slice(0, 277)}…` : h.memory.text)}${h.memory.id === opts.confirmId ? ` ${CONFIRM_NOTE}` : ''}`;
    if (used + line.length + 1 > budget.chars) continue;
    lines.push(line); ids.push(h.memory.id); used += line.length + 1;
  }
  const alongside = episodeLines.length ? [] : packEpisodes(opts.alongside);
  const text = [...(recordLines.length ? [RECORDS_HEADER[rendering], ...recordLines] : []), ...(episodeLines.length ? [EPISODES_HEADER, ...episodeLines] : []), ...(lines.length ? [HEADER, ...lines] : []), ...(alongside.length ? [EPISODES_HEADER, ...alongside] : [])].join('\n');
  return ids.length ? { text, ids, chars: used, basis } : { text: '', ids: [], chars: 0, basis: 'none' };
}
export const renderingFor = (persona: PersonaRendering): 'compact' | 'full' => (persona === 'compact' ? 'compact' : 'full');
