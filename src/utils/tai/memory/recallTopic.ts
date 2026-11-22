// ── memory/recallTopic.ts (v6.8.7.4 D3) — recall follows the topic ──
// Memory used to be searched with the last sentence alone, so "and that one?" found nothing useful and "what is this?"
// found anything at all. Now the search carries the conversation's topic line as well. The topic line is derived here,
// cheaply and deterministically (no model on the turn's path): the content words of the owner's recent turns and of a
// carried earlier conversation's summary. A short pointing sentence with no topic recalls nothing.
//
// The early memory search (floor/earlyStart.ts) and the turn build the query the same way (`recallQuery`), so a search
// begun on a partial transcript is still reused when the final words and the topic are the same.
import type { TaiTurnV1 } from '../sessionProtocol';

const STOP = new Set(['what', 'when', 'where', 'which', 'who', 'whom', 'whose', 'why', 'how', 'this', 'that', 'these', 'those', 'there', 'here', 'with', 'from', 'about', 'into', 'have', 'been', 'were', 'will', 'would', 'could', 'should', 'shall', 'might', 'must', 'does', 'doing', 'done', 'just', 'like', 'really', 'very', 'some', 'something', 'anything', 'thing', 'things', 'stuff', 'then', 'than', 'them', 'they', 'their', 'your', 'yours', 'mine', 'tell', 'know', 'think', 'want', 'need', 'please', 'thanks', 'thank', 'okay', 'yeah', 'also', 'again', 'still', 'maybe', 'well', 'right', 'good', 'great', 'sure', 'tai', 'hey', 'look', 'show', 'said', 'says', 'saying', 'going', 'make', 'made', 'kind', 'sort', 'mean', 'other', 'another', 'more', 'most', 'much', 'many', 'only', 'even', 'over', 'back', 'earlier', 'conversation', 'summary', 'owner', 'boss', "boss's", "tia's", "owner's", 'words', 'prepared', 'ended', "that's", "what's", "it's", "there's", "here's", 'today', 'tomorrow', 'yesterday']);
const DEICTIC = /\b(this|that|these|those|it|one|ones|here|there|him|her|them)\b/i;
const tokens = (s: string) => (s.toLowerCase().replace(/[‘’]/g, "'").match(/[a-z0-9']+/g) ?? []);
const content = (s: string) => tokens(s).filter(w => w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w));

/** "what is this?", "and that one?", "what about those?": short, points at something, names nothing. */
export function pointingSentence(text: string): boolean {
  const t = tokens(text);
  return t.length > 0 && t.length <= 7 && DEICTIC.test(text) && content(text).length === 0;
}

const TOPIC_WORDS = 6, OWNER_TURNS = 3;
const turnText = (t: TaiTurnV1) => (t.role === 'user' ? t.text : '');
/** Carried earlier-conversation turns (memory/thread.ts) are marked by their id. */
export const isCarriedSummary = (t: TaiTurnV1) => t.id.startsWith('carried-summary:');
/**
 * The conversation's topic line: up to six content words, the most mentioned first (ties: the most recent), from the
 * owner's last three turns before this one and a carried earlier conversation's summary. '' when nothing names a topic.
 * `currentTurnId`/`currentText` leave the turn being answered out (it is the sentence the topic goes with).
 */
export function topicLine(history: readonly TaiTurnV1[] | undefined, current?: { turnId?: string; text?: string }, o: { own?: boolean } = {}): string {
  // `own`: only what was said in this conversation (a carried earlier conversation's summary and turns are left out).
  const turns = (history ?? []).filter(t => !o.own || !(isCarriedSummary(t) || t.id.startsWith('carried:')));
  const last = turns.at(-1);
  if (last && last.role === 'user' && (last.id === current?.turnId || (current?.text != null && last.text.trim() === current.text.trim()))) turns.pop();
  return topicOf(turns, []);
}
/** The topic line the NEXT turn will have: this one's history with this turn's own words added (for the early search). */
export function topicAfter(history: readonly TaiTurnV1[] | undefined, current: { turnId?: string; text: string }): string {
  const turns = (history ?? []).filter(t => !(t.role === 'user' && (t.id === current.turnId || (t === history!.at(-1) && t.text.trim() === current.text.trim()))));
  return topicOf(turns, [current.text]);
}
function topicOf(turns: readonly TaiTurnV1[], extra: readonly string[]): string {
  const owner = [...turns.filter(t => t.role === 'user' && !isCarriedSummary(t) && t.status === 'final').map(turnText), ...extra].filter(t => !pointingSentence(t)).slice(-OWNER_TURNS);
  const summary = turns.filter(isCarriedSummary).at(-1);
  const sources = [...(summary ? [turnText(summary)] : []), ...owner];   // oldest first, the newest last
  const score = new Map<string, { n: number; last: number }>();
  sources.forEach((s, i) => { for (const w of content(s)) { const x = score.get(w) ?? { n: 0, last: 0 }; x.n++; x.last = i; score.set(w, x); } });
  return [...score.entries()].sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last).slice(0, TOPIC_WORDS).map(([w]) => w).join(' ');
}

/** The memory search's query: the sentence, then the topic line. Built the same way by the early search and the turn. */
export const recallQuery = (text: string, topic: string): string => (topic ? `${text} (${topic})` : text);

/* What the next turn's early search uses before the turn itself knows its history: the topic as of the last turn (or a
   carried conversation). When it turns out different, the early search is simply not reused. */
let nextTopic = '';
export function noteNextTopic(topic: string): void { nextTopic = topic; }
export const upcomingTopic = (): string => nextTopic;
export function resetRecallTopicForTests(): void { nextTopic = ''; }
