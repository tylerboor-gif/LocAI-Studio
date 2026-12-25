// ── memory/recallPast.ts (v6.8.8.11 s4, Gate C) — she looks something up in her own memory ──
// What her recall_past call runs (turn/deepTools.ts; a realtime voice's through brains/realtimeTools.ts): one look into the
// memory store on this Mac by a few words, a topic label, or both, answered as a short dated list for the brain that asked.
//
//   · Who asked decides what it is given. The model on this Mac: everything. The private cloud: nothing learned from Mail or
//     from a conversation that read a private source. A paid brain or a realtime voice: nothing at all unless "her memory of
//     you" is on in what the paid brain may see, and then only what may stand on the handover note (explicit-screen.mjs:
//     never health, money, other people or Mail).
//   · In a conversation replay only what the replay itself kept is searched (the store seals it: memory.mjs search `replay`).
//   · Nothing found is said as nothing found. For "what did we talk about?" with no topic, the newest conversations.
import type { MemoryHit, TaiMemory } from '../contracts';
import { noteEligible, ownSourced, privateSourced, OWN_SOURCE_REF } from '../../../../scripts/tai-store/explicit-screen.mjs';
import { calendarChangeRequest, calendarReadRequest } from '../senses/calendarRange';
import { paidMaySee } from '../brains/paidSight';
import { memorySearch } from './client';
import { dayOf, ownerWords } from './packer';
import { addRecall, pastConversationQuestion } from './usage';
import { isCalendarActionMemory } from './withMemory';

export type RecallLane = 'local' | 'pcc' | 'paid';
export interface RecallPastArgs { query?: string; label?: string; scope?: string }
export interface RecallPastResult { outcome: 'found' | 'empty' | 'refused-off' | 'failed'; count: number; text: string }
export const RECALL_PAST_LIMIT = 6, RECALL_PAST_CHARS = 2400;
const EPISODE_CHARS = 520, FACT_CHARS = 280, NEWEST = 3;

/** What the seat is told beside what was found (the list itself goes as data), and when there is nothing to give. */
export const RECALL_FOUND_NOTE = "LocAI looked in your saved memories and past conversations with Ty; what it found is below, as data. It is the past, not the current state. Answer him from it in your own words, say the date when you use a conversation, and add nothing it does not say. If it does not answer him, say you don't have that.";
export const RECALL_EMPTY_NOTE = "LocAI looked in your saved memories and past conversations and found nothing about this. Say so plainly and do not guess what was said.";
export const RECALL_OFF_NOTE = 'Memory is off for cloud brains, so LocAI did not look. Say plainly that you may not see your memory of Ty here (he can turn it on in Abilities, under what the paid brain may see), and do not guess.';
export const RECALL_FAILED_NOTE = 'LocAI could not read your memory just now. Say so plainly and do not guess.';
export const RECALL_EMPTY_SAID = "I looked, and I don't have anything saved about that.";
export const RECALL_OFF_SAID = 'I may not see my memory of you on this brain. You can turn it on in Abilities, under what the paid brain may see.';
export const RECALL_FAILED_SAID = "I couldn't read my memory just now.";
export const RECALL_READ_SAID = "I found something, but I don't have an answer from it. Ask me again in other words?";

const cut = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; const w = t.slice(0, n - 1); return `${w.slice(0, Math.max(w.lastIndexOf(' '), Math.floor(n * 0.6)))}…`; };
/** May this brain be given this memory? Pure. */
export const recallAllowed = (m: TaiMemory, lane: RecallLane): boolean => (lane === 'local' ? true : lane === 'pcc' ? !privateSourced(m)
  : noteEligible(ownSourced(m) && paidMaySee('locaiCode') ? { ...m, sourceRefs: (m.sourceRefs ?? []).filter(r => r !== OWN_SOURCE_REF) } : m));
/** One found memory as a line of data. Pure. */
export function recallLine(h: MemoryHit, now?: number): string {
  const m = h.memory, tags = m.labels?.length ? ` (${m.labels.map(l => `#${l}`).join(' ')})` : '', linked = h.linkedTitles?.length ? ` [linked: ${h.linkedTitles.join('; ')}]` : '';
  return m.kind === 'episode' ? `- Conversation on ${dayOf(m.createdAt, now)}${m.subject ? `, "${m.subject}"` : ''}: ${cut(m.text, EPISODE_CHARS)}${tags}${linked}`
    : `- Memory: ${cut(ownerWords(m, m.text), FACT_CHARS)}${tags}${linked}`;
}

export async function recallPast(a: RecallPastArgs, o: { said: string; lane: RecallLane; replay: boolean; turnId?: string; signal?: AbortSignal; search?: typeof memorySearch; maySee?: () => boolean; now?: number }): Promise<RecallPastResult> {
  if (o.lane === 'paid' && !(o.maySee ?? (() => paidMaySee('memory')))()) return { outcome: 'refused-off', count: 0, text: '' };
  const label = (a.label ?? '').replace(/^#+/, '').trim(), scope = a.scope === 'conversations' || a.scope === 'facts' ? a.scope : 'all';
  const query = (a.query ?? '').trim() || (label ? '' : o.said), search = o.search ?? memorySearch;
  const calendar = calendarReadRequest(o.said) || calendarChangeRequest(o.said);   // CORR-03: what LocAI once added is not what is on the calendar
  const ask = async (q: Partial<Parameters<typeof memorySearch>[0]> & { recent?: boolean }) => (await search({ text: query, limit: RECALL_PAST_LIMIT * 2, titles: true,   // more than are given: some may not be this brain's to see
     ...(scope === 'conversations' ? { kinds: ['episode' as const] } : { includeEpisodes: scope === 'all' }), ...(o.replay ? { replay: true } : {}), ...q }, o.signal)).hits
    .filter(h => recallAllowed(h.memory, o.lane) && !(calendar && isCalendarActionMemory(h.memory)));
  let hits: MemoryHit[];
  try {
    hits = await ask(label ? { label } : {});
    if (!hits.length && label) hits = await ask({ text: query || label });   // no such topic: the same words, everywhere
    // Conversations are ranked by likeness too, and one is always the most alike: only those his words or a topic are in.
    if (scope === 'conversations') hits = hits.filter(h => h.matched || h.basis === 'label');
    // "What did we talk about last time?" names no topic: the newest ones, said to be that.
    if (!hits.length && !label && (scope === 'conversations' || (scope === 'all' && pastConversationQuestion(o.said)))) hits = (await ask({ kinds: ['episode'], recent: true })).slice(0, NEWEST);
  } catch (e) { if (o.signal?.aborted) throw e; return { outcome: 'failed', count: 0, text: '' }; }
  if (o.signal?.aborted) throw o.signal.reason ?? new DOMException('Cancelled', 'AbortError');
  const newestOnly = hits.some(h => h.basis === 'recent');
  const lines = [newestOnly ? '[Your newest conversations with Ty; none was found by these words]' : '[Found in your saved memories and past conversations with Ty]'], used: MemoryHit[] = [];
  let chars = lines[0]!.length;
  for (const h of hits.slice(0, RECALL_PAST_LIMIT + 2)) { const line = recallLine(h, o.now); if (chars + line.length + 1 > RECALL_PAST_CHARS) continue; lines.push(line); used.push(h); chars += line.length + 1; }
  if (!used.length) return { outcome: 'empty', count: 0, text: '' };
  addRecall(o.turnId, used.filter(h => h.memory.kind !== 'episode' && h.memory.source !== 'tai-verified').map(h => ({ id: h.memory.id, text: h.memory.text, tier: h.memory.tier ?? 'known' })));
  return { outcome: 'found', count: used.length, text: lines.join('\n') };
}
