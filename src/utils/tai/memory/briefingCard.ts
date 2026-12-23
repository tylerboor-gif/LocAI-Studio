// ── memory/briefingCard.ts (v6.8.8.11 s4, Gate B2) — the Briefing Card as each brain reads it ──
// The card itself is made on the Mac from the memories each time it is read (scripts/tai-store/briefing.mjs: what is always
// true about Ty, the topics she has notes on, the last conversations). This file turns it into text within a budget: about
// 250 tokens for a deep brain, one line of topics for Apple's compact note.
//
// Where it goes: at the end of a deep brain's system message, the same text all conversation long (withHandoverNote.ts), so
// it is read once with her start and costs a turn nothing. The handover note's lines still go only with the turns they fit.
import { sayDate } from '../dateWords';
import { ownerWords } from './packer';

export type BriefingSection = 'core' | 'topics' | 'threads';
/** One line. `key` names what it stands for (`memory:<id>`, `topic:<label>`), so his own version takes the place of LocAI's. */
export interface BriefingLine { key: string; text: string; /** his: kept word for word */ pinned?: true; edited?: true;
  /** core: whose words it is, and the memory; `pinnedMemory`: he pinned the memory itself */ source?: string; memoryId?: string; pinnedMemory?: true;
  /** topics */ label?: string; notes?: number; chats?: number; gist?: string; /** threads */ at?: number; labels?: string[] }
export interface BriefingCard { schema: 'locai-tai-briefing/1'; /** changes when a line does */ rev: string; sections: Record<BriefingSection, BriefingLine[]> }

/** 4 characters a token: about 250 tokens, everything on the card included. */
export const BRIEFING_MAX_CHARS = 1000;
/** Apple's one line of topics, inside its compact note. */
export const BRIEFING_COMPACT_CHARS = 170;
const SECTIONS: readonly BriefingSection[] = ['core', 'topics', 'threads'];
const TITLE: Readonly<Record<BriefingSection, string>> = { core: 'About Ty:', topics: 'Topics you have notes on:', threads: 'Recent conversations:' };
const cut = (s: string, n: number) => { if (s.length <= n) return s; const w = s.slice(0, n - 1); return `${w.slice(0, Math.max(w.lastIndexOf(' '), Math.floor(n * 0.6)))}…`; };
const his = (l: BriefingLine) => !!(l.pinned || l.edited);

/** One line as she reads it. His own lines are never shortened. */
function lineText(k: BriefingSection, l: BriefingLine, now?: number): string {
  const day = l.at != null ? `${sayDate(l.at, { now })}: ` : '';
  if (his(l)) return `- ${day}${ownerWords({ source: l.source ?? '', text: l.text }, l.text)}`;
  if (k === 'core') return `- ${day}${cut(ownerWords({ source: l.source ?? '', text: l.text }, l.text), 140)}`;
  if (k === 'topics') return cut(l.text, 110);
  return `${day}${l.text}${l.labels?.length ? ` (${l.labels.map(x => `#${x}`).join(' ')})` : ''}`;
}

/** The card within `max` characters, or '' when there is nothing on it. When not all of it fits: his own lines first, then
 *  what he pinned, the newest conversation and the first topics, then the rest. Whole lines only. Pure. */
export function renderBriefing(card: BriefingCard | null | undefined, max = BRIEFING_MAX_CHARS, now?: number): string {
  if (!card) return '';
  const all = SECTIONS.flatMap(k => (card.sections[k] ?? []).map((l, i) => ({ k, i, l, text: lineText(k, l, now) })));
  const first = (x: typeof all[number]) => his(x.l) ? 0 : x.l.pinnedMemory ? 1 : (x.k === 'threads' && x.i === 0) || (x.k === 'topics' && x.i < 3) ? 2 : x.k === 'core' ? 3 : 4;
  const take = new Set<typeof all[number]>(), open = new Set<BriefingSection>();
  let used = 0;
  for (const x of [...all].sort((a, b) => first(a) - first(b) || SECTIONS.indexOf(a.k) - SECTIONS.indexOf(b.k) || a.i - b.i)) {
    const cost = x.text.length + 1 + (open.has(x.k) ? 0 : TITLE[x.k].length + 1);
    if (used + cost > max) continue;
    take.add(x); open.add(x.k); used += cost;
  }
  return SECTIONS.flatMap(k => { const lines = all.filter(x => x.k === k && take.has(x)).map(x => x.text); return lines.length ? [TITLE[k], ...lines] : []; }).join('\n');
}

/** Apple's line: her topics with how many notes and conversations each has, or '' when there are none. Pure. */
export function briefingTopicsLine(card: BriefingCard | null | undefined, max = BRIEFING_COMPACT_CHARS): string {
  const lead = 'Topics you have notes on: ';
  let out = '';
  for (const t of card?.sections.topics ?? []) {
    const one = t.label ? `#${t.label} (${(t.notes ?? 0) + (t.chats ?? 0)})` : t.text;
    if (lead.length + out.length + one.length + 3 > max) break;
    out += out ? `, ${one}` : one;
  }
  return out ? `${lead}${out}.` : '';
}
