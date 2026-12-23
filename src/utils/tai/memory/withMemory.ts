// ── memory/withMemory.ts (v6.8.5 M7) — every local TAI option recalls from the one master memory ──
// Before each turn, recall once from the launcher store and give the brain both packings (Apple reads the compact
// one, Qwen the full one). A recall that fails or finds nothing changes nothing: the turn goes on without memory.
import { earlyKey, registerEarlyWork, takeEarly } from '../floor/earlyStart';
import { noteTurnWait, timedWait } from '../telemetry/turnTimings';
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { TaiTurnRoute } from '../sessionProtocol';
import { memoryList, memorySearch } from './client';
import { noteEligible } from './handoverNote';
import { packMemory, dayOf, type PackedMemory, type ActionRecord } from './packer';
import { actionRecords as browserActionRecords, actionState as browserActionState, type ActionRecord as BrowserActionRecord } from '../capabilities/actionRecords';
import { activityEntry, activityList, type ActivityEntry } from '../activity/client';
import type { MemoryHit } from '../contracts';
import { dispatchCapability } from '../capabilities/dispatch';
import { calendarReadRequest, calendarChangeRequest } from '../senses/calendarRange';
import { simpleTurn } from '../router/router';
import type { TaiMemory } from '../contracts';
import { closeRecall, noteRecall, pastConversationQuestion, type RecalledItem } from './usage';
import { askWhichIfUnclear } from './askWhich';
import { pointingSentence, recallQuery, topicLine, topicAfter, noteNextTopic, upcomingTopic } from './recallTopic';
import { noteTurnRecallQuery } from '../telemetry/continuity';
import { learnedNow } from '../telemetry/client';
import { PERSONA_RECORD } from '../personaRecord';
import { replayRunning } from '../telemetry/replayGate';

/** A verified memory of a calendar action TIA performed (it cites the event id). */
export const isCalendarActionMemory = (m: Pick<TaiMemory, 'source' | 'sourceRefs' | 'text'>) =>
  m.source === 'tai-verified' && ((m.sourceRefs ?? []).some(r => String(r).startsWith('eventId:')) || /\bto the calendar for\b/.test(m.text));

/** v6.8.6.5 Gate 5: `fallback` says recall answered by keyword because the query embedding was slow (never hidden). */
export interface TurnMemory { full: PackedMemory; compact: PackedMemory; ms: number; fallback?: string;
  /** v6.8.7.3 Checkpoint A: the past conversations supplied for this turn (newest first), so the date can be added when the reply leaves it out. */
  episodes?: Array<{ text: string; day: string }>;
  /** v6.8.8 Gate M (item 3): each packed memory's raw similarity from the store (the score before tier and recency
   *  weighting), keyed by id, so the turn record can carry it beside the id. Numbers only. */
  scores?: Record<string, number>;
  /** v6.8.8.2 D4: the learned fit applied to this recall (memories under `minScore` were not supplied). */
  fit?: { minScore: number; dropped: number };
  /** v6.8.8.10 s2 (0.1): LocAI's own action records packed into this recall (its `action:*` ids), kept so a recall of
   *  her memories of him can carry them beside the memories (aboutHimRecall). */
  records?: ActionRecord[];
  /** v6.8.8.11 s4 (B1): how many topics the question named among them, and how many came along a link. Numbers only. */
  labelsMatched?: number; linked?: number }
/** v6.8.8.2 D4 (only what fits the turn): a recalled memory reaches the turn only when its raw score is at least the fit
 *  the sleep pass learned from Ty's own records (sleepLearn.mjs recallFit: the score most of his used memories reach). No
 *  word list; with no learned fit yet, recall is as before. Verified action records (LocAI's own Activity facts) stay. Pure. */
/* v6.8.8.11 s4 (B1): the learned floor is a floor on likeness. A memory whose topic he names, or that came along a link, was not
   found by likeness, so the floor does not judge it. */
export function fitHits<T extends { score: number; memory: { source?: string }; labels?: number; via?: string }>(hits: readonly T[], minScore: number | null | undefined): { kept: T[]; dropped: number } {
  if (minScore == null || !Number.isFinite(minScore)) return { kept: [...hits], dropped: 0 };
  const kept = hits.filter(h => h.memory.source === 'tai-verified' || !!h.labels || !!h.via || h.score >= minScore);
  return { kept, dropped: hits.length - kept.length };
}
/** v6.8.8 Gate M (item 3): the recalled ids' raw similarities, rounded to two decimals, in the same order as the ids.
 *  Cause: route.memory said which memories rode along but not how close each was, so the recall floor (cosine > 0.2)
 *  and limit (12) could not be set from Ty's transcripts (on 2026-11-21 unrelated questions carried 1 to 7 memories).
 *  The floor, the limit and the ranking are not changed here. */
export const recallScores = (ids: readonly string[], scores: Readonly<Record<string, number>> = {}): number[] =>
  ids.map(id => { const v = Number(scores[id]); return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0; });

const DATE_SAID = /\b(january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|yesterday|this morning|last night|\d{4})\b/i;
const contentWords = (t: string) => new Set(t.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 5));
/** When a reply answers from a past conversation without saying when it was, the date is added (the plan: "answered
 *  from episodes, with the date"). Deterministic: the conversation whose summary shares the most words with the reply
 *  (at least three), and only when the reply names no date itself. Returns the sentence to add, or ''. */
export function episodeDateNote(reply: string, episodes: TurnMemory['episodes']): string {
  if (!episodes?.length || !reply.trim() || DATE_SAID.test(reply)) return '';
  const said = contentWords(reply);
  let best: { day: string; n: number } | null = null;
  for (const e of episodes) { let n = 0; for (const w of contentWords(e.text)) if (said.has(w)) n++; if (n >= 3 && (!best || n > best.n)) best = { day: e.day, n }; }
  return best ? ` That conversation was on ${best.day}.` : '';
}

/** v6.8.6.2 Gate S R4 (FINAL-01): each recalled verified memory (written only by the verifier, citing its Activity entry)
 *  becomes an action record: the memory's sentence, the Activity entry's current outcome, and any later repeat of the same
 *  action that the duplicate guard stopped. The memory store and the Activity Ledger are the provenance; nothing is
 *  inferred from conversation text. An unavailable ledger leaves the record without those facts (never invents them). */
export interface ActionRecordDeps { entry?: (id: string) => Promise<ActivityEntry>; list?: () => Promise<ActivityEntry[]> }
export async function actionRecords(hits: readonly MemoryHit[], deps: ActionRecordDeps = {}, signal?: AbortSignal): Promise<ActionRecord[]> {
  const verified = hits.filter(h => h.memory.source === 'tai-verified').slice(0, 4);
  if (!verified.length) return [];
  const getEntry = deps.entry ?? ((id: string) => activityEntry(id, signal)), getList = deps.list ?? (() => activityList({ limit: 200 }));
  /* v6.8.6.5 Gate 5 (TAI10 residual): the (at most four) verified-action lookups run together, not one after another, and
     the duplicate list is read once, shared. Output order and provenance are unchanged. */
  let all: Promise<ActivityEntry[]> | null = null;
  const one = async (h: MemoryHit): Promise<ActionRecord> => {
    const ref = (h.memory.sourceRefs ?? []).find(x => String(x).startsWith('activity:'));
    const e = ref ? await getEntry(String(ref).slice(9)).catch(() => null) : null;
    let line = h.memory.text.trim();
    if (!e) return { id: h.memory.id, line: `${line} (LocAI's Activity record for it is unavailable right now.)` };
    line += e.outcome === 'verified' ? ' LocAI verified it.' : ` LocAI's Activity record now says: ${e.outcome ?? 'no outcome'}.`;
    if (e.duplicateKey) {
      all ??= getList().catch(() => []);
      const repeats = (await all).filter(x => x.capabilityId === e.capabilityId && x.status === 'duplicate' && x.duplicateKey === e.duplicateKey && x.createdAt > e.createdAt).length;
      if (repeats) line += ` Later, ${repeats === 1 ? 'a request to do it again was' : `${repeats} requests to do it again were`} stopped as a duplicate and not repeated; that does not undo this action.`;
    }
    return { id: h.memory.id, line };
  };
  return Promise.all(verified.map(one));
}

/* v6.8.8.6 session 2 (Gate A6) — "Did you save yesterday's notes?" is answered from the action records. Cause (read at
   0f9c92b5): only a verified memory (written after a verified outcome) reached the brains, so an action that never
   finished, or whose outcome is uncertain, left no trace in what she was given, and the answer was a guess. Now the
   browser's action records (capabilities/actionRecords.ts) of the last seven days feed the same pack both brains read:
   every one whose outcome is not known (no outcome, or uncertain) comes along; a finished one comes along when it shares
   a word with what Ty asked (its title or its parameters). Each says plainly what the record says. One pack, so Apple's
   on-device brain and the deep seat are given the same facts. */
export const ACTION_RECORD_DAYS = 7;
/* v6.8.8.6 session 4 (D7). Cause: an uncertain or in-progress action record rode along with every turn for seven days,
   whatever was asked (631 characters of a story request's prompt). Now an open record rides along on its own for
   ACTION_RECORD_OPEN_MS after it was attempted; after that it comes, like a finished one, only when the ask names it. */
export const ACTION_RECORD_OPEN_MS = 24 * 3_600_000;
const MAX_ACTION_RECORDS = 4;
const words4 = (t: string) => new Set(t.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4));
export function actionRecordReading(r: BrowserActionRecord): string {
  const s = browserActionState(r);
  if (s === 'completed') return 'LocAI recorded it as done.';
  if (s === 'failed') return `It failed${r.detail ? `: ${r.detail}` : '.'}`;
  if (s === 'in-progress') return 'It is still running in this window; its outcome is not known yet.';
  return `Uncertain: it started${r.detail ? ` (${r.detail})` : ''} and LocAI has no record of how it ended, so whether it happened is not known.`;
}
export function recordedActionLines(query: string, now: number, records: readonly BrowserActionRecord[] = browserActionRecords(), cited: ReadonlySet<string> = new Set()): ActionRecord[] {
  const asked = words4(query);
  // v6.8.8.8 s5 (Z2): a record whose effect LocAI withdrew (a replay's keep) is never offered as something that stands.
  const recent = records.filter(r => !r.withdrawnAt && now - r.attemptedAt <= ACTION_RECORD_DAYS * 86_400_000 && !cited.has(r.activityId)).sort((a, b) => b.attemptedAt - a.attemptedAt);
  const open = recent.filter(r => { const s = browserActionState(r); return (s === 'uncertain' || s === 'in-progress') && now - r.attemptedAt <= ACTION_RECORD_OPEN_MS; });
  const named = recent.filter(r => !open.includes(r) && [...words4(`${r.title} ${r.params}`)].some(w => asked.has(w)));
  return [...open, ...named].slice(0, MAX_ACTION_RECORDS).map(r => ({ id: `action:${r.actionId}`, line: `Action record: ${r.title} (${dayOf(r.attemptedAt)}${r.params ? `; ${r.params.slice(0, 120)}` : ''}). ${actionRecordReading(r)}` }));
}

/** v6.8.8 Gate M2 (item 1): the store keeps a memory only when it shares a content word with the sentence (`about`). A
 *  pointing sentence ("what about that one?") names nothing itself and is recalled by its topic (D3), so it sends no
 *  `about` and the store checks against the whole query (the sentence and the topic line). */
export const aboutOf = (text: string): { about?: string } => (pointingSentence(text) ? {} : { about: text });
/** v6.8.8.11 s4 (B1): a past conversation plainly about the question may ride along, never in a conversation replay (its
 *  conversations carry nothing of his earlier ones: telemetry/replayGate.ts). */
const withEpisodes = (): { includeEpisodes?: true } => (replayRunning() ? {} : { includeEpisodes: true });
/** v6.8.7.4 D3: `query` is what memory is searched with (the sentence and the conversation's topic line, recallTopic.ts);
 *  the sentence itself (`text`) still decides the calendar filter and whether past conversations are asked about. */
export async function recallFor(text: string, signal?: AbortSignal, search = memorySearch, deps: ActionRecordDeps = {}, turnId?: string, query: string = text): Promise<TurnMemory | null> {
  const t = performance.now();
  try {
    const r = await search({ text: query, limit: 12, ...withEpisodes(), ...aboutOf(text) }, signal);
    // v6.8.6.2 Gate S R3 (CORR-03): a calendar turn never recalls TIA's memories of past calendar actions ("Added … to
    // the calendar for …"): they describe what LocAI once did, not what is on the calendar now (Round 3: a deleted smoke
    // event was recalled as tomorrow's). Only this turn's calendar read says what is there.
    const asked = calendarReadRequest(text) || calendarChangeRequest(text) ? r.hits.filter(h => !isCalendarActionMemory(h.memory)) : r.hits;
    const minScore = learnedNow().fit?.minScore ?? null, fitted = fitHits(asked.filter(h => h.memory.kind !== 'episode'), minScore);   // v6.8.8.2 D4
    // v6.8.8.11 s4 (B1): what came along a link goes only with the memory it is linked to; a past conversation plainly about
    // the question rides after the facts, dated (packer.ts `alongside`).
    const stays = new Set(fitted.kept.map(h => h.memory.id)), hits = fitted.kept.filter(h => !h.via || stays.has(h.via)), alongside = asked.filter(h => h.memory.kind === 'episode');
    // v6.8.7.3 D2: a question about an earlier conversation also recalls past conversations (episodes), with their dates.
    // Checkpoint A: the two newest conversations always come along ("last time" names no topic for similarity to find),
    // then the ones whose summaries match the question.
    let episodes: MemoryHit[] = [];
    if (pastConversationQuestion(text)) {
      const [newest, similar] = await Promise.all([
        search({ text, limit: 2, kinds: ['episode'], recent: true } as Parameters<typeof search>[0], signal).then(e => e.hits, () => []),
        search({ text, limit: 4, kinds: ['episode'] }, signal).then(e => e.hits, () => [])]);
      const seen = new Set<string>();
      episodes = [...newest, ...similar].filter(h => h.memory.kind === 'episode' && !seen.has(h.memory.id) && !!seen.add(h.memory.id)).slice(0, 4);
    }
    // Gate A6: what the action records say (an unfinished or uncertain one always; a finished one when Ty names it).
    const cited = new Set(hits.flatMap(h => (h.memory.sourceRefs ?? []).filter(x => String(x).startsWith('activity:')).map(x => String(x).slice(9))));
    const recordedLines = (() => { try { return recordedActionLines(text, Date.now(), browserActionRecords(), cited); } catch { return []; } })();
    if (signal?.aborted || (!hits.length && !episodes.length && !alongside.length && !recordedLines.length)) return null;
    const fit = minScore != null ? { minScore, dropped: fitted.dropped } : undefined;
    const records = [...recordedLines, ...await actionRecords(hits, deps, signal).catch(() => [])];
    // The first use of a noticed memory is confirmed in passing, once: one per turn, the best-ranked unconfirmed one.
    const confirmId = hits.find(h => h.memory.tier === 'noticed' && !h.memory.confirmedAt)?.memory.id;
    const opts = { ...(confirmId ? { confirmId } : {}), episodes, alongside }, basis = r.basis === 'recent' ? 'keyword' : r.basis;
    const full = packMemory(hits, 'full', basis, records, opts), compact = packMemory(hits, 'compact', basis, records, opts);
    const packed = new Set(full.ids);
    noteRecall(turnId, hits.filter(h => packed.has(h.memory.id) && h.memory.source !== 'tai-verified').map((h): RecalledItem => ({ id: h.memory.id, text: h.memory.text, tier: h.memory.tier ?? 'known', ...(h.memory.id === confirmId ? { confirm: true } : {}) })));
    const supplied = episodes.filter(e => packed.has(e.memory.id)).sort((x, y) => y.memory.createdAt - x.memory.createdAt).map(e => ({ text: e.memory.text, day: dayOf(e.memory.createdAt) }));
    const scores: Record<string, number> = {};
    for (const h of [...hits, ...episodes, ...alongside]) if (packed.has(h.memory.id) && !(h.memory.id in scores)) scores[h.memory.id] = h.score;
    const keptRecords = records.filter(x => packed.has(x.id));
    return { full, compact, ms: Math.round(performance.now() - t), ...(r.fallback ? { fallback: r.fallback } : {}), ...(supplied.length ? { episodes: supplied } : {}), ...(r.labelsMatched ? { labelsMatched: r.labelsMatched } : {}), ...(hits.some(h => h.via) ? { linked: hits.filter(h => h.via).length } : {}), scores, ...(fit ? { fit } : {}), ...(keptRecords.length ? { records: keptRecords } : {}) };
  } catch { return null; }   // memory is an aid: an unreachable store never blocks a turn
}

/* v6.8.8.6 session 5B (R6). tai-mxc8s1ad: "Tell me any facts you remember about me." recalled 0 memories and she recited
   the last conversation's summary; "What do you know about me?" recalled 0 too. Cause: the store keeps a memory only when
   it shares a content word with his sentence (memory.mjs turnGate, the `about` above), and an open question about him
   names no topic ("facts", or no noun at all), so nothing could pass. Recall does not read what he means (no word list);
   the typed decision does: a turn it calls about Ty (about_ty) whose recall supplied nothing is answered from her memories
   of him, the core ones her note about him is written from (handoverNote.ts noteSources), newest first. */
export const ABOUT_HIM_MAX = 8;
/** v6.8.8.10 s2 (0.1): `records` are the action records the turn's own recall packed; they ride along beside her memories
 *  of him (packed first, as recallFor packs them), so neither is lost. */
export async function aboutHimRecall(signal?: AbortSignal, turnId?: string, list: typeof memoryList = memoryList, records: readonly ActionRecord[] = []): Promise<TurnMemory | null> {
  const t = performance.now();
  try {
    const all = await list({ limit: 500 });
    if (signal?.aborted) return null;
    const mine = all.filter(m => noteEligible(m) && m.kind !== 'episode' && (m.tier === 'core' || m.tier === 'known'))
      .sort((a, b) => (a.tier === 'core' ? 0 : 1) - (b.tier === 'core' ? 0 : 1) || b.updatedAt - a.updatedAt).slice(0, ABOUT_HIM_MAX);
    if (!mine.length) return null;
    const hits: MemoryHit[] = mine.map(memory => ({ memory, score: 1 }) as MemoryHit);
    const full = packMemory(hits, 'full', 'keyword', records), compact = packMemory(hits, 'compact', 'keyword', records);
    const packed = new Set(full.ids);
    noteRecall(turnId, hits.filter(h => packed.has(h.memory.id)).map((h): RecalledItem => ({ id: h.memory.id, text: h.memory.text, tier: h.memory.tier ?? 'known' })));
    const keptRecords = records.filter(x => packed.has(x.id));
    return { full, compact, ms: Math.round(performance.now() - t), ...(keptRecords.length ? { records: keptRecords } : {}) };
  } catch { return null; }   // an unreachable store never blocks a turn
}

/* v6.8.8.10 s1 (0.2). Cause (Ty's 12-20 records, Qwen and Gemma: "Who am I and what do you remember about me?" recalled 0,
   reason 'no content words'): aboutHimRecall ran only on a turn Apple's routing decision called about_ty, and under deep
   brain first that decision is never asked. The store's own tagger already says the turn names no topic (no noun, name or
   adjective once her and his names are set aside: memory.mjs turnGate). Such a turn is about him when it speaks of him:
   a first-person word of his (the closed set below, grammar and not a reading of what he means) or his name. Then her
   memories of him are supplied, as the decision's about_ty supplies them. A greeting ("Hey, what's up?") speaks of no one,
   and "Thanks." is a simple turn that recalls nothing. */
/* v6.8.8.10 s3 (0.1). Cause (Ty's 12-20 tai-mxwh9j88, "Can you summarize what I just copied?"): any first-person word
   counted, so a request in which he is only the one acting ("I just copied", "do I have", "help me") was given her memories
   of him, unrelated studio memories on a clipboard request. A turn speaks of him only when he is what the question is
   about: his name; "my name"; "me" or "myself" after "about", "of" or "on", or after a verb of knowing or describing ("know me",
   "remember me", "describe me"); "who am I" or "who I am"; "am I" that ends its clause ("Who am I?", "What am I like?").
   Grammar, a closed set; never a reading of what he means. "What am I holding?" and "What file do I have selected?" speak
   of what he holds and has, not of him. */
const ABOUT_WORDS = Object.freeze(['about', 'of', 'on']);
const KNOWING_VERBS = Object.freeze(['know', 'remember', 'recall', 'describe', 'recognize', 'recognise']);
const CLAUSE_ENDS_AFTER_AM_I = Object.freeze(['', 'and', 'like', 'really', 'to', 'for']);
/** 0.1/0.2: whether a turn the tagger found no content words in speaks of him (see above). Pure. */
export function speaksOfHim(text: string, names: readonly string[] = [PERSONA_RECORD.boss.name]): boolean {
  const clauses = String(text ?? '').toLowerCase().replace(/[’']/g, "'").split(/[.?!;,]+/);
  const his = new Set(names.map(n => n.toLowerCase()).filter(Boolean));
  return clauses.some(clause => {
    const w = clause.split(/[^a-z']+/).map(x => x.replace(/'(m|s|ve|d|ll)$/, '')).filter(Boolean);
    return w.some((x, i) => {
      if (his.has(x)) return true;
      const before = w[i - 1] ?? '', after = w[i + 1] ?? '';
      if ((x === 'me' || x === 'myself') && (ABOUT_WORDS.includes(before) || KNOWING_VERBS.includes(before))) return true;
      if (x === 'i' && before === 'am' && (w[i - 2] === 'who' || CLAUSE_ENDS_AFTER_AM_I.includes(after))) return true;
      if (x === 'i' && before === 'who' && after === 'am') return true;
      if (x === 'my' && after === 'name') return true;
      return false;
    });
  });
}
/** Checkpoint A (C4): the longest a turn waits for memory (ms). The search normally starts on the half-finished sentence
 *  and takes about 60 ms; with the Desk Lab running it took 3.6–7.6 s and held TIA's answer. Past this the turn goes on
 *  without memory (as it does when the store is unreachable) and the record says so (`memory-recall-gave-up`). */
export const MEMORY_WAIT_MS = 500;
/** v6.8.8 Gate M2 (item 3): what route.memory says when nothing was recalled. Cause (Ty's round A, 2026-11-21: "What
 *  monitors do I use in the studio?" recalled nothing and route.memory was absent): a recall that gave up, or found
 *  nothing, left route.memory out, so the record could not tell "nothing relevant" from "gave up". Now it is always
 *  there: recalled 0, and when it gave up, after how long. */
/** v6.8.8 M2b: what the record says about the shared-word check: `gate` (tagger or words), why the tagger did not run
 *  (`tagFailed`), and `reason: 'no content words'` when the turn had no noun, name or adjective. */
type GateSeen = Pick<NonNullable<TaiTurnRoute['memory']>, 'gate' | 'tagFailed' | 'reason'>;
export function gateOf(r: { gate?: string; tagFailed?: string; noContentWords?: boolean } | null | undefined): GateSeen | null {
  if (!r || (r.gate !== 'tagger' && r.gate !== 'words')) return null;
  return { gate: r.gate, ...(r.tagFailed === 'timeout' || r.tagFailed === 'error' ? { tagFailed: r.tagFailed } : {}), ...(r.noContentWords ? { reason: 'no content words' as const } : {}) };
}
export const noRecall = (ms: number, gaveUp: boolean): NonNullable<TaiTurnRoute['memory']> =>
  ({ recalled: 0, basis: 'none', ms: Math.round(ms), ids: [], scores: [], ...(gaveUp ? { gaveUpAfterMs: Math.round(ms) } : {}) });
export function withMemory<T extends TaiResponder>(responder: T, opts: { search?: typeof memorySearch; waitMs?: number; /** 0.2 */ aboutHim?: typeof aboutHimRecall } = {}): T {
  const wrapped = Object.create(responder) as T;
  // v6.8.7.4 D1.4: the memory search may begin on a partial transcript that has stopped changing (floor/earlyStart.ts).
  // It only reads. The turn uses it when the final words say the same; the recall itself (packing, the record of what
  // was recalled) still happens in the turn.
  // v6.8.7.4 D3: the search is built the same way early and in the turn (the sentence and the topic line); the early one
  // uses the topic as of the last turn and is reused only when the turn's own query is exactly the same.
  type Found = Awaited<ReturnType<typeof memorySearch>>;
  type Early = { query: string; found: Found | null } | null;
  registerEarlyWork<Early>('memory-search', async (t, signal) => {
    const topic = upcomingTopic();
    if (simpleTurn(t) || (pointingSentence(t) && !topic)) return null;
    const query = recallQuery(t, topic);
    return { query, found: await (opts.search ?? memorySearch)({ text: query, limit: 12, ...withEpisodes(), ...aboutOf(t) }, signal) };
  });
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    // v6.8.6.3 Gate S round 3 (TOOLS-01): a simple turn LocAI's rule recognizes (a greeting, arithmetic, a unit conversion, a
    // definition) recalls nothing (round 2 R.2: "12 plus 30" was answered after memory commentary).
    const topic = topicLine(context.history, { turnId: context.currentTurnId, text });
    noteNextTopic(topicAfter(context.history, { turnId: context.currentTurnId, text }));
    // v6.8.8.6 session 4B (Gate C4): a correction that could mean either of the memories her last reply used is answered by
    // her asking which (askWhich.ts); nothing changes until he answers (observer.ts).
    if (context.sessionId && !context.lookFirst) { const asked = await askWhichIfUnclear(text, context); if (asked != null) { closeRecall(context.currentTurnId); return asked; } }
    if (simpleTurn(text) || context.lookFirst) return responder.respond(text, context);   // C1: the desk answers a look, not memory
    // v6.8.7.4 D3: a short pointing sentence ("what is this?") with no topic recalls nothing; with a topic it recalls by it.
    // Checkpoint A (C4): a pointing sentence in a continued thread used to recall by the carried conversation's topic
    // (7.6 s in front of Ty's desk look). Only a topic named in this conversation counts for a pointing sentence.
    const skippedPointing = pointingSentence(text) && !(topic && topicLine(context.history, { turnId: context.currentTurnId, text }, { own: true }));
    noteTurnRecallQuery(context.currentTurnId, { topic: !!topic, skippedPointing });
    if (skippedPointing) return responder.respond(text, context);
    const query = recallQuery(text, topic);
    // v6.8.8 M2b: which shared-word check the store ran for this turn (Apple's tagger, or the word rule), for the record.
    let gate: GateSeen | null = null;
    // v6.8.6.2 Gate B — recall is capability `memory.recall` (read, this Mac) through the governed dispatcher.
    const recalling = dispatchCapability<TurnMemory | null>({ id: 'memory.recall', requestedBy: 'system', turnId: context.currentTurnId, signal: context.signal,
      exec: async () => {
        const early = takeEarly<Early>('memory-search', text), base = opts.search ?? memorySearch;
        let first = true;
        const search: typeof memorySearch = async (q, sig) => {
          const mine = first && early && q.text === query && q.limit === 12; first = false;
          const got = mine ? await early.catch(() => null) : null;
          return (got && earlyKey(got.query) === earlyKey(query) ? got.found : null) ?? base(q, sig);   // same words and topic (a final full stop aside)
        };
        const inner = early ? search : (opts.search ?? memorySearch);
        const seen: typeof memorySearch = async (q, sig) => { const r = await inner(q, sig); if (!gate && !q.kinds) gate = gateOf(r); return r; };
        return { value: await recallFor(text, context.signal, seen, {}, context.currentTurnId, query) };
      } });
    recalling.catch(() => undefined);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const waitMs = opts.waitMs ?? MEMORY_WAIT_MS, t0 = performance.now();
    const run = await timedWait(context.currentTurnId, 'memory-recall', Promise.race([recalling, new Promise<null>(r => { timer = setTimeout(() => r(null), waitMs); })]));   // v6.8.7.4 D0: named in the turn record
    clearTimeout(timer);
    if (!run) { noteTurnWait(context.currentTurnId, 'memory-recall-gave-up', waitMs); closeRecall(context.currentTurnId); }   // D2: a recall landing after this is discarded
    const memory = run && run.status === 'ran' ? run.result!.value : null;
    let noted = false;
    // 0.2: a turn that names no topic and speaks of him is given her memories of him (aboutHimRecall), within the same wait.
    // v6.8.8.10 s2 (0.1; Ty's tai-mxw7df8f turn 1: recalled 0, actionRecords 4, 'no content words'): recallFor answers with
    // LocAI's own action records whenever any are recent, so `!memory` alone skipped her memories of him. A recall that
    // holds only action records counts as no memory of him; the records ride along beside the memories (neither is lost).
    const seenGate = gate as GateSeen | null;
    const isRecord = (id: string) => String(id).startsWith('action:');
    const onlyRecords = !!memory && memory.full.ids.every(isRecord);
    if ((!memory || onlyRecords) && run && seenGate?.reason === 'no content words' && speaksOfHim(text)) {
      let t2: ReturnType<typeof setTimeout> | undefined;
      const about = await timedWait(context.currentTurnId, 'memory-about-him', Promise.race([(opts.aboutHim ?? aboutHimRecall)(context.signal, context.currentTurnId, undefined, memory?.records ?? []).catch(() => null), new Promise<null>(r => { t2 = setTimeout(() => r(null), waitMs); })]));
      clearTimeout(t2);
      if (about && !context.signal?.aborted) {
        const aboutIds = about.full.ids.filter(id => !isRecord(id)).slice(0, 12), aboutRecords = about.full.ids.filter(isRecord).length;
        const aboutRoute = { recalled: about.full.ids.length - aboutRecords, ...(aboutRecords ? { actionRecords: aboutRecords } : {}), basis: 'keyword' as const, ms: about.ms, aboutHim: true as const, ...seenGate, ids: aboutIds.map(id => String(id).slice(0, 80)), scores: recallScores(aboutIds, {}) };
        return responder.respond(text, { ...context, memory: about, recallRan: true, onRoute: route => { context.onRoute?.(noted ? route : { ...route, memory: route.memory ?? aboutRoute }); noted = true; } });
      }
    }
    if (!memory) {
      const none = { ...noRecall(run ? performance.now() - t0 : waitMs, !run), ...(gate ?? {}) };
      return responder.respond(text, { ...context, ...(run && run.status === 'ran' ? { recallRan: true } : {}), onRoute: route => { context.onRoute?.(noted ? route : { ...route, memory: route.memory ?? none }); noted = true; } });
    }
    /* v6.8.8.6 session 4 (D7; Ty's tai-mxbacz3g-sr88zx: a story request "recalled" one item, action:act-…, score 0). An
       action record is LocAI's own record of what it did, packed beside the memories; it was never searched or scored, and
       recallScores gave it 0. The route now lists memories (with their scores) and counts action records apart. */
    const ids = memory.full.ids.filter(id => !isRecord(id)).slice(0, 12), records = memory.full.ids.filter(isRecord).length;
    const recalled = { recalled: memory.full.ids.length - records, ...(records ? { actionRecords: records } : {}), basis: memory.full.basis === 'none' ? 'keyword' as const : memory.full.basis, ms: memory.ms, ...(memory.labelsMatched ? { labels: memory.labelsMatched } : {}), ...(memory.linked ? { linked: memory.linked } : {}), ...(memory.fallback ? { fallback: memory.fallback } : {}), ...(gate ?? {}),
      ids: ids.map(id => String(id).slice(0, 80)), scores: recallScores(ids, memory.scores), ...(memory.fit ? { fit: memory.fit } : {}) };
    const out = await responder.respond(text, { ...context, memory, recallRan: true,
      onRoute: route => { context.onRoute?.(noted ? route : { ...route, memory: recalled }); noted = true; } });
    const dated = context.signal?.aborted ? '' : episodeDateNote(out, memory.episodes);
    if (dated) context.onText?.(dated);
    return dated ? `${out}${dated}` : out;
  };
  return wrapped;
}
