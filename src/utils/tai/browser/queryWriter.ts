// ── browser/queryWriter.ts (v6.8.8.6 session 5B, R4) — one way to decide what to search for ──
/* Measured on Ty's Mac (route-1 on ee3c34dc): the heard-word check got 9 of 14 under h0, h1 and h2, missed five of the
   seven misheard sentences and said "nothing misheard" to the bread question both times in about 0.7 s. In tai-mxc8s1ad
   "Sure, go ahead." after her "Want me to look?" searched nothing (read as resume; no offer had been recorded, because an
   offer was recorded only when a seat's call for the web went unmet), and "That didn't work. Can you try again?" was
   searched as those words. The heard-word check, the five-word offer rule and the explicit-query skip are retired. One
   query writer reads his turn and the exchange before it (what she said last, his turn before, and the last search and
   whether it found anything) and returns the search to run, or that no search is asked. It is the only place a query
   is written: a turn the decision marks fresh, a seat's hand-up, his answer to her question, "try again" after a search,
   and an explicit "search for X" all go through it.

   Two candidates, chosen by route-1's query part on Ty's Mac (the 14 heard sentences and the exchange cases): Apple on
   device (a typed call) and the private cloud (one line back, read by the host). LIVE_QUERY_WRITER names the one in use;
   the winner goes there by a one-line change. Bounded (QUERY_WRITER_MS): a late or failed answer means his words as
   heard, and the route says so (`query.outcome`). No word list reads what he means. */
import { nativeInvoke } from '../nativeClient';
import { PERSONA_RECORD } from '../personaRecord';

export const QUERY_WRITERS = Object.freeze(['apple', 'pcc'] as const);
export type QueryWriterId = typeof QUERY_WRITERS[number];
/** The writer in use. After Ty's route-1, the winner goes here (one line). */
export const LIVE_QUERY_WRITER: QueryWriterId = 'apple';
/** How long a lookup waits for the query before it searches his words as heard. */
export const QUERY_WRITER_MS = 2500;

/** The exchange before his turn, as the writer reads it (made from the conversation's own turns and routes). */
export interface SearchExchange {
  /** His turn before this one. */ hisLast?: string;
  /** Her reply to it (what was delivered). */ herLast?: string;
  /** The last search in this conversation, its words and whether it found something she could use. */ lastSearch?: { query: string; found: boolean } | null;
}
export type QueryOutcome = 'search' | 'no-search' | 'late' | 'failed' | 'unusable';
export interface WrittenQuery { outcome: QueryOutcome; query: string | null; ms: number; by: QueryWriterId }

const TIA = PERSONA_RECORD.spokenName;
export const QUERY_INSTRUCTIONS = `You write the web search for ${TIA}'s next lookup, from Ty's message and the exchange before it. The message was heard by speech recognition, so a word may be heard wrong; write what he means. Search when the message asks for something to be looked up: a question that needs current or online facts, a yes to her offer to look something up (search what she offered), or asking her to try again (search the same subject, worded better). A word he spelled out or corrected replaces the word he was heard saying. A message on a new subject searches only the new subject. No search when the message asks for none: a statement, thanks, a no, or anything answered without the web.`;
export const QUERY_SCHEMA = Object.freeze({ name: 'TaiSearchQuery', fields: Object.freeze([
  Object.freeze({ name: 'search', kind: 'boolean', description: 'True when the message asks for something to be looked up now.' }),
  Object.freeze({ name: 'query', kind: 'string', description: 'The web search words, at most twelve, as Ty means them. Empty when search is false.' }),
]) });
/** The private cloud answers in one line, read by the host (it takes no schema). */
export const QUERY_PCC_FORMAT = 'Reply with one line only: SEARCH: followed by the search words, or NO SEARCH.';

/** The writer's prompt: the exchange, then his message. Pure. */
export function queryPrompt(turn: string, ex: SearchExchange = {}): string {
  const lines: string[] = [];
  if (ex.hisLast) lines.push(`Ty said before: ${ex.hisLast.slice(0, 400)}`);
  if (ex.herLast) lines.push(`${TIA} replied: ${ex.herLast.slice(0, 600)}`);
  if (ex.lastSearch) lines.push(`Her last web search: "${ex.lastSearch.query.slice(0, 200)}" (${ex.lastSearch.found ? 'it found an answer' : 'it found nothing she could use'}).`);
  return `${lines.length ? `${lines.join('\n')}\n\n` : ''}Ty's message now: ${turn.slice(0, 600)}`;
}

/** A writer's answer, read by the host: the search to run, no search, or unusable. Pure. */
export function writtenOf(values: unknown): { search: true; query: string } | { search: false } | null {
  const o = values as Record<string, unknown> | null;
  if (!o || typeof o.search !== 'boolean') return null;
  if (!o.search) return { search: false };
  const q = typeof o.query === 'string' ? o.query.replace(/\s+/g, ' ').trim().replace(/^["“]|["”]$/g, '').trim() : '';
  return q.length >= 2 && q.length <= 200 ? { search: true, query: q } : null;
}
/** The private cloud's line as the same values. Pure. */
export function pccLineValues(text: string): { search: boolean; query?: string } | null {
  const line = String(text ?? '').trim().split('\n').map(l => l.trim()).find(Boolean) ?? '';
  if (/^no search\b/i.test(line)) return { search: false };
  const m = /^search:\s*(.+)$/i.exec(line);
  return m ? { search: true, query: m[1] } : null;
}

export type QueryAsk = (prompt: string, signal: AbortSignal) => Promise<unknown>;
/** Apple on device: one typed call (the app's own decide). */
export const appleQueryAsk: QueryAsk = async (prompt, signal) => {
  const { result } = await nativeInvoke<{ values: Record<string, unknown> }>('senses', 'appleModel', 'decide',
    { prompt, instructions: QUERY_INSTRUCTIONS, schema: QUERY_SCHEMA, temperature: 0 }, { signal, deadlineMs: QUERY_WRITER_MS + 500, trace: false });
  return result.values;
};
/** The private cloud: one short chat through the launcher; the line is read by the host. */
export const pccQueryAsk: QueryAsk = async (prompt, signal) => {
  const r = await fetch('/launcher/tai/pcc/chat', { method: 'POST', signal, headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: `query-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, purpose: 'turn', temperature: 0, maxTokens: 40,
      messages: [{ role: 'system', content: `${QUERY_INSTRUCTIONS} ${QUERY_PCC_FORMAT}` }, { role: 'user', content: prompt }] }) });
  if (!r.ok) throw new Error(`private cloud ${r.status}`);
  let text = '', failed = '';
  for (const line of (await r.text()).split('\n')) {
    if (!line.trim()) continue;
    const e = JSON.parse(line) as { type?: string; text?: string; code?: string };
    if (e.type === 'text') text += e.text ?? ''; else if (e.type === 'error') failed = e.code ?? 'error';
  }
  if (failed) throw new Error(failed);
  return pccLineValues(text);
};
export const QUERY_ASKS: Record<QueryWriterId, QueryAsk> = { apple: appleQueryAsk, pcc: pccQueryAsk };

/** Write the search for his turn. Never throws: late, failed and unusable say so, and the caller searches his words. */
export async function writeQuery(turn: string, ex: SearchExchange, deps: { writer?: QueryWriterId; ask?: QueryAsk; signal?: AbortSignal; boundMs?: number; now?: () => number } = {}): Promise<WrittenQuery> {
  const by = deps.writer ?? LIVE_QUERY_WRITER, ask = deps.ask ?? QUERY_ASKS[by], now = deps.now ?? Date.now, t0 = now();
  const ac = new AbortController(), outer = deps.signal, stop = () => ac.abort();
  if (outer?.aborted) ac.abort(); else outer?.addEventListener('abort', stop, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'late'>(res => { timer = setTimeout(() => { ac.abort(); res('late'); }, deps.boundMs ?? QUERY_WRITER_MS); });
  try {
    const got = await Promise.race([ask(queryPrompt(turn, ex), ac.signal).then(v => ({ v }), () => 'failed' as const), late]);
    const ms = Math.max(0, now() - t0);
    if (got === 'late' || got === 'failed') return { outcome: got, query: null, ms, by };
    const w = writtenOf(got.v);
    return !w ? { outcome: 'unusable', query: null, ms, by } : w.search ? { outcome: 'search', query: w.query, ms, by } : { outcome: 'no-search', query: null, ms, by };
  } finally { if (timer) clearTimeout(timer); outer?.removeEventListener('abort', stop); }
}
