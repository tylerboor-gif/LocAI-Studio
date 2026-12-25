// ── memory/thread.ts (v6.8.7.4 D3) — a conversation that starts soon after the last one carries on from it ──
// When Ty starts talking within four hours of the END of his last conversation, the new one continues it: the saved
// summary of the last conversation (its episode, when the Mac-side noticer has written one) and its last two turns
// come along as the starting history, marked as earlier context. Every carried turn keeps its source restrictions
// (sourcePolicy.ts, lineage included), and the summary carries the restrictions of the whole conversation it stands
// for, so a restricted earlier turn stays restricted. After four hours it starts fresh.
//
// Only Ty's own local conversations continue: the earlier one must have been a model-backed conversation on this Mac
// with no turn from a paired device or a trigger, and the new turn must be his own (withHandoverNote checks its origin).
// Reuses what exists: the Mac-side transcript store and the saved summaries. Nothing new is stored.
import type { TaiPaidSource, TaiRestrictedSource, TaiTurnV1 } from '../sessionProtocol';
import { effectiveRestrictions, RESTRICTED_SOURCES, type PaidSeeable } from '../sourcePolicy';
import { taiHistoryIndex, loadTaiTranscript, type TaiHistoryIndex, type TaiTranscriptRecord } from '../transcriptStore';
import { memorySearch } from './client';
import { clockTime } from './handoverNote';
import { leftOutTurns, actionNotDone, cutOffReply, notDoneExchanges } from './rollingSummary';
import { modelTurn } from '../hostText';
import { replayRunning } from '../telemetry/replayGate';
import { errandsList, type Errand } from '../standing/client';

export const THREAD_WINDOW_MS = 4 * 3_600_000;
export const CARRIED_TURNS = 2;
/** Modes whose earlier conversation may be carried on (TAI's own learning modes, matching memory/observer.ts). */
export const THREAD_FROM_MODES: ReadonlySet<string> = new Set(['qwen-apple', 'apple-intelligence', 'qwen-local', 'qwen-text', 'macgpt']);
/** Modes that carry a thread in. MacGPT is left out: its answers are made off this Mac, and an earlier conversation is
 *  not sent anywhere it was not already going. */
export const THREAD_INTO_MODES: ReadonlySet<string> = new Set(['qwen-apple', 'apple-intelligence', 'qwen-local', 'qwen-text']);

export interface PriorConversation { sessionId: string; mode: string; endedAt: number; turns: TaiTurnV1[];
  /** The record kept each turn's restrictions (saved by this build or later). Unknown restrictions are never carried. */
  restrictionsKnown: boolean }
export interface CarriedThread { fromSessionId: string; endedAt: number; gapMinutes: number; turns: TaiTurnV1[]; carriedTurns: number; summarized: boolean }

export interface ThreadDeps {
  index?: () => Promise<TaiHistoryIndex>;
  load?: (id: string) => Promise<TaiTranscriptRecord | null>;
  /** The saved summary (episode) of a conversation, or null. */
  summary?: (sessionId: string) => Promise<string | null>;
  now?: () => number;
  /** v6.8.8.8 s1 (D1): the errands as the store has them now (default standing/client.ts errandsList). */
  errands?: () => Promise<{ errands: Errand[] }>;
}

/** Ty's last own local conversation other than `excluding` (the one starting now), or null.
 *  v6.8.8.8 s1 (B1): a conversation of the conversation replay is never his own (its mark, on the index entry and on its
 *  record), so the conversation he has after a replay carries nothing from it. */
export async function lastOwnConversation(excluding: string | undefined, deps: ThreadDeps = {}): Promise<PriorConversation | null> {
  const index = await (deps.index ?? taiHistoryIndex)();
  const entries = [...index.entries].filter(e => e.id !== excluding && !e.replay).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5);
  for (const e of entries) {
    const r = await (deps.load ?? loadTaiTranscript)(e.id).catch(() => null);
    const s = r?.session;
    if (!s || s.replay || !THREAD_FROM_MODES.has(s.mode)) continue;
    if (s.turns.some(t => t.role === 'user' && !!t.from)) continue;   // a paired device or a trigger took part: not his own local conversation
    if (!s.turns.some(t => t.role === 'user')) continue;
    return { sessionId: s.sessionId, mode: s.mode, endedAt: s.endedAt ?? e.updatedAt, turns: s.turns, restrictionsKnown: r!.restrictionsKept === true };
  }
  return null;
}

/** The saved summary of one conversation: its episode in the memory store (the noticer links it by `transcript:`). */
export async function savedSummary(sessionId: string): Promise<string | null> {
  const r = await memorySearch({ text: '', limit: 5, kinds: ['episode'], recent: true } as Parameters<typeof memorySearch>[0]);
  return r.hits.find(h => h.memory.kind === 'episode' && (h.memory.sourceRefs ?? []).includes(`transcript:${sessionId}`))?.memory.text ?? null;
}

/* v6.8.8.2 Gate C (C2): read through hostText.modelTurn, so a reminder LocAI said before her answer is never carried into
   the next conversation as something said ("Stretch your legs"). */
const delivered = (turn: TaiTurnV1) => { const t = modelTurn(turn); return t.role === 'user' ? (t.status === 'final' ? t.text.trim() : '') : (t.delivery === 'cancelled' || t.delivery === 'interrupted' ? (t.heardText ?? '').trim() : t.generatedText.trim()); };
/** v6.8.8.13 s5. Cause: only the five private sources went along, so an answer made from what a paid brain may not see (LocAI's source, what he had
 *  open, his calendar) lost its mark with the conversation and the next one's paid brain was sent it. The paid lane's own sources go along too. */
const marks = (sources: readonly TaiRestrictedSource[], paid: readonly PaidSeeable[] = []) => {
  const own = paid.filter((x): x is TaiPaidSource => !(RESTRICTED_SOURCES as readonly string[]).includes(x) && x !== 'memory');   // carried is her memory of him by itself (sourcePolicy.ts)
  return { ...(sources.length ? { restrictedSources: [...sources] } : {}), ...(own.length ? { paidSources: own } : {}) };
};

/* v6.8.8.8 s1 (D1). Cause (the private cloud's replay of 12-09: "Who are you?" and "Remember that my brother's name is
   Oswin." were answered with a parking errand's question from the conversation before): an errand's turn is LocAI's own
   line (host-marked whole, errands/errand.ts routeOf), so the carry left it out as nothing she said, and carried Ty's
   request alone. The new conversation opened on an errand request with no answer, and the deep brain started it again
   (start_errand found the same open errand and asked its question). An exchange whose reply was an errand's or a
   booking's turn, and the message of his it answered, is never carried; while an errand of that conversation is open,
   one line of LocAI's says it is waiting in Today, and never asks her to carry it on. */
/** The turn ids of the earlier conversation's errand exchanges (the errand's or booking's turn, and the user turn it
 *  answered), and the errand ids they name. Pure. */
export function errandExchanges(turns: readonly TaiTurnV1[]): { ids: Set<string>; errandIds: Set<string> } {
  const ids = new Set<string>(), errandIds = new Set<string>();
  turns.forEach((t, i) => {
    if (t.role !== 'assistant' || !(t.route?.errand?.id || t.route?.booking?.id)) return;
    ids.add(t.id);
    if (t.route.errand?.id) errandIds.add(t.route.errand.id);
    for (let j = i - 1; j >= 0; j--) { const u = turns[j]!; if (u.role === 'user') { ids.add(u.id); break; } if (u.role === 'assistant' && ids.has(u.id)) break; }
  });
  return { ids, errandIds };
}
/** What a new conversation is told about an open errand of the earlier one: it is waiting in Today. Never a question and
 *  never an ask to carry it on. */
export const ERRAND_WAITING_LINE = 'LocAI\u2019s note, not Ty\u2019s words: an errand he asked for in that conversation is waiting in Today.';
/** Is an errand of the earlier conversation still open (one its turns name, or one started in it)? Pure. */
export function errandOpenFrom(prior: Pick<PriorConversation, 'sessionId'>, named: ReadonlySet<string>, errands: readonly Errand[] | null): boolean {
  return !!errands?.some(e => e.state !== 'closed' && (named.has(e.id) || e.sessionId === prior.sessionId));
}

/** The earlier conversation as starting history, or null when it ended more than four hours ago (or cannot be carried). */
export function carryThread(prior: PriorConversation | null, summary: string | null, now: number, /** D1: is an errand of it still open (read by resolveThread) */ errandOpen = false): CarriedThread | null {
  if (!prior || !prior.restrictionsKnown) return null;
  const gap = now - prior.endedAt;
  if (gap < 0 || gap > THREAD_WINDOW_MS) return null;
  const eff = effectiveRestrictions(prior.turns);
  const all = [...new Set([...eff.values()].flat())];
  const paidEff = effectiveRestrictions(prior.turns, { paid: true }), paidAll = [...new Set([...paidEff.values()].flat())];
  const at = clockTime(prior.endedAt);
  /* v6.8.8 close (F16). Cause (Ty's run c, tai-mwtcq341-9oqqji, carried:apple-u9 and carried:a-apple-r4-yl5niw): the last
     CARRIED_TURNS delivered turns were taken blindly, so an echo of her reply (u9) came along as Ty's words. A user turn
     that is wordless or an echo of her reply before it, and every reply that answered one, is never carried
     (rollingSummary.ts leftOutTurns, with echo.ts's measure); the last turns are taken from what is left. */
  // v6.8.8.9 s2 (C4): and every exchange whose action was not done, found on all its turns (its reply may be LocAI's line alone).
  const skip = new Set([...leftOutTurns(prior.turns.filter(t => !!delivered(t)), delivered), ...notDoneExchanges(prior.turns, t => t.role === 'assistant' && (actionNotDone(t.route) || cutOffReply(t)))]);   // s9 (0.5): and a reply cut at its limit
  // D1: an errand's exchange is never carried as his words (see errandExchanges).
  const errands = errandExchanges(prior.turns);
  const last = prior.turns.filter(t => !!delivered(t) && !skip.has(t.id) && !errands.ids.has(t.id)).slice(-CARRIED_TURNS);
  const turns: TaiTurnV1[] = [];
  const s = summary?.replace(/\s+/g, ' ').trim();
  if (s) turns.push({ id: `carried-summary:${prior.sessionId}`, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: prior.endedAt, updatedAt: prior.endedAt,
    text: `Earlier conversation (it ended at ${at}; TIA's own summary of it, not Ty's words): ${s}`, ...marks(all, paidAll) });
  for (const t of last) {
    const own = eff.get(t.id) ?? [], paid = paidEff.get(t.id) ?? [];
    turns.push(t.role === 'user'
      ? { id: `carried:${t.id}`, role: 'user', source: t.source, recognizedOn: t.recognizedOn, status: 'final', revisions: 0, startedAt: t.startedAt, updatedAt: t.updatedAt, text: `(From the earlier conversation that ended at ${at}) ${delivered(t)}`, ...marks(own, paid) }
      : { id: `carried:${t.id}`, role: 'assistant', responseId: `carried:${t.responseId}`, source: t.source, generatedText: delivered(t), heardText: delivered(t), heardMs: 0, delivery: 'heard', startedAt: t.startedAt, updatedAt: t.updatedAt, ...marks(own, paid) } as TaiTurnV1);
  }
  // D1: while an errand of that conversation is open, LocAI's one line says it waits in Today (with the restrictions of
  // the turns it stands for).
  if (errands.ids.size && errandOpen) {
    const own = [...new Set([...errands.ids].flatMap(id => eff.get(id) ?? []))], paid = [...new Set([...errands.ids].flatMap(id => paidEff.get(id) ?? []))];
    turns.push({ id: `carried-errand:${prior.sessionId}`, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: prior.endedAt, updatedAt: prior.endedAt,
      text: `(From the earlier conversation that ended at ${at}) ${ERRAND_WAITING_LINE}`, ...marks(own, paid) });
  }
  if (!turns.length) return null;
  return { fromSessionId: prior.sessionId, endedAt: prior.endedAt, gapMinutes: Math.round(gap / 60_000), turns, carriedTurns: last.length, summarized: !!s };
}

/** Resolve the thread for a conversation starting now. Any failure is a fresh start.
 *  v6.8.8.8 s1 (B1): a conversation of the replay (it starts while the replay runs) carries nothing in. */
export async function resolveThread(sessionId: string | undefined, deps: ThreadDeps & { replay?: () => boolean } = {}): Promise<{ thread: CarriedThread | null; prior: PriorConversation | null }> {
  if ((deps.replay ?? replayRunning)()) return { thread: null, prior: null };
  const now = (deps.now ?? Date.now)();
  const prior = await lastOwnConversation(sessionId, deps).catch(() => null);
  if (!prior || now - prior.endedAt > THREAD_WINDOW_MS || now < prior.endedAt) return { thread: null, prior };
  const summary = await (deps.summary ?? savedSummary)(prior.sessionId).catch(() => null);
  // D1: an errand exchange's line is said only while one of its errands is open (an unread store: not said).
  const named = errandExchanges(prior.turns);
  const open = named.ids.size ? errandOpenFrom(prior, named.errandIds, await (deps.errands ?? errandsList)().then(r => r.errands, () => null)) : false;
  return { thread: carryThread(prior, summary, now, open), prior };
}
