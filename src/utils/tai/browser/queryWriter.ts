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
/* v6.8.8.6 session 6B (C1). Whether to look has exactly two sources: the routing decision's needs-fresh field for this
   turn, and his yes to a search she offered or his asking her to try a search again. On e31728bc (tai-mxchz042) he told
   her he has ADHD, after a question of hers, and she searched it; then she searched it again when he asked her to
   remember his trip. Cause: every turn after a reply of hers that asked him something went to this writer, and its
   "search" alone started a lookup. The writer now says which kind of ask it read (`kind`): a question that needs the web,
   a yes to her offer to look, a retry of her last search, or none; and the host starts a search outside a fresh-marked
   turn only for a yes after a reply of hers that asked him something, or a retry after a search (`startsSearch`). Its
   "no search" stands everywhere. A seat's hand-up no longer starts one (hybridBrain.ts): she offers instead. The private
   cloud writes (route-1 on e31728bc: 22 of 25 at a median 667 ms, Apple 18 at 747 ms); a conversation that holds
   private-source facts is written on the Mac (Apple), so nothing private leaves it. */
import { nativeInvoke } from '../nativeClient';
import { bindSignalToTurn, resolveOrigin } from '../origin/turnOrigin';
import { PERSONA_RECORD } from '../personaRecord';
import { pccCallFactsOf, type PccCallFacts } from '../sessionProtocol';

/* v6.8.8.7 s3 (F6). On 12-08 every private-cloud call got "not available in this context", so the private-cloud writer
   failed each time and his sentence was searched as heard: "Yes, please…" after her offer to look something up was
   searched as "Yes, please". Now one way, on whoever can answer: the writer is asked of the first brain in the depth chart
   that can answer now (the paid brain when he has chosen it, the private cloud, Cloud Pro: the deep seat says which, by
   `setQueryWriterChain`), each in turn inside the one bound; if none can, Apple's typed writer is asked. His sentence as
   heard is never searched on its own: a turn no writer could read searches nothing, and she says she could not look it up
   just now (webLookup.ts). */
export const QUERY_WRITERS = Object.freeze(['apple', 'pcc', 'cloud-pro', 'paid'] as const);
export type QueryWriterId = typeof QUERY_WRITERS[number];
/** The writer of route-1's choice, first in the chain while nothing else is known (the private cloud). */
export const LIVE_QUERY_WRITER: QueryWriterId = 'pcc';
/** The chart's writers that can answer now, in the chart's order (Apple's typed writer is always asked last). */
let chainNow: () => Promise<readonly QueryWriterId[]> = async () => [LIVE_QUERY_WRITER];
export function setQueryWriterChain(f: (() => Promise<readonly QueryWriterId[]>) | null): void { chainNow = f ?? (async () => [LIVE_QUERY_WRITER]); }
/** L1: the paid brain's writer (set while he has chosen a paid model; null otherwise). */
let paidAsk: QueryAsk | null = null;
export function setPaidQueryAsk(f: QueryAsk | null): void { paidAsk = f; }
/** How long a lookup waits for the query before it searches his words as heard. */
export const QUERY_WRITER_MS = 2500;

/** The exchange before his turn, as the writer reads it (made from the conversation's own turns and routes). */
export interface SearchExchange {
  /** His turn before this one. */ hisLast?: string;
  /** Her reply to it (what was delivered). */ herLast?: string;
  /** The last search in this conversation, its words and whether it found something she could use. */ lastSearch?: { query: string; found: boolean } | null;
}
export type QueryOutcome = 'search' | 'no-search' | 'late' | 'failed' | 'unusable';
/** C1: what kind of ask the writer read: a question that needs the web, a yes to her offer to look, a retry of her last search, or none. */
export const QUERY_KINDS = Object.freeze(['question', 'yes', 'again', 'none'] as const);
export type QueryKind = typeof QUERY_KINDS[number];
export interface WrittenQuery { outcome: QueryOutcome; query: string | null; ms: number; by: QueryWriterId; /** C1 */ kind?: QueryKind; /** 6C (K5): a failed private-cloud call's facts */ call?: PccCallFacts;
  /** v6.8.8.7 s3 (F6): the writers asked, in order, before this answer (or none answered) */ tried?: QueryWriterId[] }
/** 6C (K5): a writer that failed carries what its call got back (the private cloud's numbers and codes), when it knows. */
export class QueryCallFailed extends Error { constructor(readonly call: PccCallFacts | undefined, code: string) { super(code); this.name = 'QueryCallFailed'; } }

const TIA = PERSONA_RECORD.spokenName;
export const QUERY_INSTRUCTIONS = `You write the web search for ${TIA}'s next lookup, from Ty's message and the exchange before it, and say what kind of ask it is. The message was heard by speech recognition, so a word may be heard wrong; write what he means. Search when the message asks for something to be looked up: a question that needs current or online facts, a yes to her offer to look something up (search what she offered), or asking her to try her last search again (search the same subject, worded better). A word he spelled out or corrected replaces the word he was heard saying. A message on a new subject searches only the new subject. No search when the message asks for none: telling her something about himself, asking her to remember something, answering a question of hers that did not offer to look anything up, thanks, a no, or anything answered without the web.`;
export const QUERY_SCHEMA = Object.freeze({ name: 'TaiSearchQuery', fields: Object.freeze([
  Object.freeze({ name: 'search', kind: 'boolean', description: 'True when the message asks for something to be looked up now.' }),
  Object.freeze({ name: 'asks', kind: 'enum', choices: [...QUERY_KINDS], description: `question: he asks something that needs current or online facts. yes: he says yes to ${TIA}'s offer to look something up. again: he asks her to try her last search again. none: he asks for no search.` }),
  Object.freeze({ name: 'query', kind: 'string', description: 'The web search words, at most twelve, as Ty means them. Empty when search is false.' }),
]) });
/** The private cloud answers in one line, read by the host (it takes no schema). */
export const QUERY_PCC_FORMAT = `Reply with one line only: SEARCH: and the search words, when he asks something that needs current or online facts; YES: and the search words, when he says yes to ${TIA}'s offer to look something up; AGAIN: and the search words, when he asks her to try her last search again; or NO SEARCH.`;

/** The writer's prompt: the exchange, then his message. Pure. */
export function queryPrompt(turn: string, ex: SearchExchange = {}): string {
  const lines: string[] = [];
  if (ex.hisLast) lines.push(`Ty said before: ${ex.hisLast.slice(0, 400)}`);
  if (ex.herLast) lines.push(`${TIA} replied: ${ex.herLast.slice(0, 600)}`);
  if (ex.lastSearch) lines.push(`Her last web search: "${ex.lastSearch.query.slice(0, 200)}" (${ex.lastSearch.found ? 'it found an answer' : 'it found nothing she could use'}).`);
  return `${lines.length ? `${lines.join('\n')}\n\n` : ''}Ty's message now: ${turn.slice(0, 600)}`;
}

/** A writer's answer, read by the host: the search to run, no search, or unusable. Pure. */
export function writtenOf(values: unknown): { search: true; query: string; kind: QueryKind } | { search: false; kind: 'none' } | null {
  const o = values as Record<string, unknown> | null;
  if (!o || typeof o.search !== 'boolean') return null;
  // C1: an answer with no kind (an older writer) reads as a question; a search the writer called none is no search.
  const kind: QueryKind = (QUERY_KINDS as readonly unknown[]).includes(o.asks) ? o.asks as QueryKind : 'question';
  if (!o.search || kind === 'none') return { search: false, kind: 'none' };
  const q = typeof o.query === 'string' ? o.query.replace(/\s+/g, ' ').trim().replace(/^["“]|["”]$/g, '').trim() : '';
  return q.length >= 2 && q.length <= 200 ? { search: true, query: q, kind } : null;
}
/** The private cloud's line as the same values (its leading word is the kind). Pure. */
export function pccLineValues(text: string): { search: boolean; query?: string; asks: QueryKind } | null {
  const line = String(text ?? '').trim().split('\n').map(l => l.trim()).find(Boolean) ?? '';
  if (/^no search\b/i.test(line)) return { search: false, asks: 'none' };
  const m = /^(search|yes|again):\s*(.+)$/i.exec(line);
  return m ? { search: true, query: m[2], asks: m[1].toLowerCase() === 'search' ? 'question' : m[1].toLowerCase() as QueryKind } : null;
}
/** C1: does the host start a search? On a turn the routing decision marked fresh, whenever the writer wrote one. On any
 *  other turn only for a yes to her offer, after a reply of hers that asked him something (`herAsked`), or a retry after
 *  a search (`lastSearch`); a question, a statement or a late, failed or unusable writer starts nothing there. Pure. */
export function startsSearch(w: Pick<WrittenQuery, 'outcome' | 'kind'>, o: { fresh: boolean; herAsked: boolean; lastSearch: boolean }): boolean {
  if (w.outcome !== 'search') return false;
  if (o.fresh) return true;
  return (w.kind === 'yes' && o.herAsked) || (w.kind === 'again' && o.lastSearch);
}

/** v6.8.8.7 s4 (P10, Ty 12-08: each paid turn made two paid calls). Whether the writer is asked for a turn at all: when the
 *  routing decision marked it as needing fresh facts, when the exchange before it holds her offer to look (her last reply
 *  was made on a turn that wanted the web and got none: route.webWanted), or when a search was just made. Never for every
 *  deep turn, and any other question of hers is not an offer. With the deep brain's turn tools on, its look_up replaces
 *  the writer (hybridBrain.ts). Pure. */
export function writerAsked(o: { fresh: boolean; herOffered: boolean; afterSearch: boolean }): boolean {
  return o.fresh || o.herOffered || o.afterSearch;
}

export type QueryAsk = (prompt: string, signal: AbortSignal, /** v6.8.8.7 s3 (F4): the conversation, for the account */ conversation?: string) => Promise<unknown>;
/** The one-line form a brain without a schema answers in (the private cloud, Cloud Pro, the paid brain). */
export const QUERY_LINE_SYSTEM = () => `${QUERY_INSTRUCTIONS} ${QUERY_PCC_FORMAT}`;
/** Apple on device: one typed call (the app's own decide). */
export const appleQueryAsk: QueryAsk = async (prompt, signal) => {
  const { result } = await nativeInvoke<{ values: Record<string, unknown> }>('senses', 'appleModel', 'decide',
    { prompt, instructions: QUERY_INSTRUCTIONS, schema: QUERY_SCHEMA, temperature: 0 }, { signal, deadlineMs: QUERY_WRITER_MS + 500, trace: false });
  return result.values;
};
/** The private cloud: one short chat through the launcher, its whole text. `purpose`: what the account counts it as. */
export async function pccAskText(system: string, prompt: string, o: { purpose: 'turn' | 'facts'; maxTokens: number; conversation?: string }, signal: AbortSignal): Promise<string> {
  const r = await fetch('/launcher/tai/pcc/chat', { method: 'POST', signal, headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: `${o.purpose === 'turn' ? 'query' : o.purpose}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, purpose: o.purpose, temperature: 0, maxTokens: o.maxTokens, ...(o.conversation ? { conversation: o.conversation } : {}),
      messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] }) });
  if (!r.ok) throw new QueryCallFailed({ code: `http-${r.status}`, httpStatus: r.status, finishReason: null, bytes: 0, ms: null }, `private cloud ${r.status}`);
  let text = '', failed = '', call: PccCallFacts | undefined;
  for (const line of (await r.text()).split('\n')) {
    if (!line.trim()) continue;
    const e = JSON.parse(line) as { type?: string; text?: string; code?: string; call?: unknown };
    if (e.type === 'text') text += e.text ?? ''; else if (e.type === 'error') { failed = e.code ?? 'error'; call = pccCallFactsOf(e.call); }
  }
  if (failed) throw new QueryCallFailed(call, failed);
  return text;
}
/** Its one line for the query writer, read by the host. */
export const pccQueryAsk: QueryAsk = async (prompt, signal, conversation) => pccLineValues(await pccAskText(`${QUERY_INSTRUCTIONS} ${QUERY_PCC_FORMAT}`, prompt, { purpose: 'turn', maxTokens: 40, conversation }, signal));
/** v6.8.8.7 s3 (F6): Cloud Pro: the same one-line ask through its shortcut (brains/cloudPro.ts), counted on its own route. */
export const cloudProQueryAsk: QueryAsk = async (prompt, signal, conversation) => {
  const { cloudProAsk } = await import('../brains/cloudPro');
  return pccLineValues(await cloudProAsk(`${QUERY_LINE_SYSTEM()}\n\n${prompt}`, signal, conversation));
};
const paidQueryAsk: QueryAsk = (prompt, signal, conversation) => { if (!paidAsk) return Promise.reject(new Error('no paid brain chosen')); return paidAsk(prompt, signal, conversation); };
export const QUERY_ASKS: Record<QueryWriterId, QueryAsk> = { apple: appleQueryAsk, pcc: pccQueryAsk, 'cloud-pro': cloudProQueryAsk, paid: paidQueryAsk };

/** Write the search for his turn. Never throws: late, failed and unusable say so (and the caller searches nothing).
 *  v6.8.8.7 s3 (F6): the writers are asked in the chart's order (`deps.chain`, else the deep seat's `setQueryWriterChain`),
 *  then Apple's typed writer, each in turn inside the one bound (QUERY_WRITER_MS); a writer that fails or answers
 *  unusably hands on to the next. `deps.writer` asks that one writer alone (a restricted conversation: Apple). */
export async function writeQuery(turn: string, ex: SearchExchange, deps: { writer?: QueryWriterId; chain?: readonly QueryWriterId[]; ask?: QueryAsk; asks?: Partial<Record<QueryWriterId, QueryAsk>>; signal?: AbortSignal; boundMs?: number; now?: () => number; conversation?: string } = {}): Promise<WrittenQuery> {
  const now = deps.now ?? Date.now, t0 = now();
  // One writer: `deps.writer`, or `deps.ask` with no chain (a caller's own writer); else the chain, then Apple.
  const order: QueryWriterId[] = deps.writer || (deps.ask && !deps.chain) ? [deps.writer ?? LIVE_QUERY_WRITER]
    : [...new Set([...(deps.chain ?? await chainNow().catch(() => [] as readonly QueryWriterId[])).filter(w => w !== 'apple'), 'apple' as const])];
  const askOf = (w: QueryWriterId): QueryAsk => (deps.ask && order.length === 1 ? deps.ask : deps.asks?.[w] ?? QUERY_ASKS[w]);
  const ac = new AbortController(), outer = deps.signal, stop = () => ac.abort();
  if (outer?.aborted) ac.abort(); else outer?.addEventListener('abort', stop, { once: true });
  if (outer) bindSignalToTurn(ac.signal, resolveOrigin({ signal: outer }).turnId);   // v6.8.8.13 s5 (Gate 0): still that turn's, for the brain a phone chose
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'late'>(res => { timer = setTimeout(() => { ac.abort(); res('late'); }, deps.boundMs ?? QUERY_WRITER_MS); });
  const tried: QueryWriterId[] = [];
  let last: WrittenQuery | null = null;
  try {
    for (const by of order) {
      tried.push(by);
      let call: PccCallFacts | undefined;
      const got = await Promise.race([askOf(by)(queryPrompt(turn, ex), ac.signal, deps.conversation).then(v => ({ v }), (e: unknown) => { if (e instanceof QueryCallFailed) call = e.call; return 'failed' as const; }), late]);
      const ms = Math.max(0, now() - t0);
      if (got === 'late') return { outcome: got, query: null, ms, by, tried };
      if (ac.signal.aborted) return { outcome: 'failed', query: null, ms, by, tried };
      // 6C (K5): a failed private-cloud call's facts are kept when a later writer fails without any of its own.
      // 6C (K5): a failed private-cloud call's facts, and the writer that made it, are kept when a later writer fails
      // without facts of its own; `tried` still names every writer asked.
      if (got === 'failed') { const prev = last as WrittenQuery | null, keep = !call && prev?.call ? prev : null; last = { outcome: got, query: null, ms, by: keep ? keep.by : by, tried: [...tried], ...(call ? { call } : keep ? { call: keep.call } : {}) }; continue; }
      const w = writtenOf(got.v);
      if (!w) { last = { outcome: 'unusable', query: null, ms, by, tried: [...tried] }; continue; }
      return w.search ? { outcome: 'search', query: w.query, ms, by, kind: w.kind, tried } : { outcome: 'no-search', query: null, ms, by, kind: 'none', tried };
    }
    return last ?? { outcome: 'failed', query: null, ms: Math.max(0, now() - t0), by: 'apple', tried };
  } finally { if (timer) clearTimeout(timer); outer?.removeEventListener('abort', stop); }
}
