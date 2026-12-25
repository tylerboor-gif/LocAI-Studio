// ── turnsView.ts (v6.8.7.2 D7) — plain-words facts about one stored turn, for the Turns tab ──
// Pure: nothing here reads the network or computes a verdict (verdicts come from insights/verdicts.ts).
import { localKeyOfRecord, localNameOfKey, seatedName } from '../../utils/tai/localModels';   // v6.8.8.9 s5 (0.3, 0.4)
import type { TaiTurnRecord } from '../../utils/tai/telemetry/types';
import type { ModelSawRecord } from '../../utils/knowing/modelSaw';
import { hybridSeat, type ContextManifest } from '../../utils/tai/sessionProtocol';
import { deepLabelOf, type DeepBrainValue } from '../../utils/tai/brains/deepBrainNames';
import { whoReadLabel } from '../../utils/tai/conversationBrains';
import { paidModelOf } from '../../utils/tai/brains/paidChoice';

export const WHO_LABEL: Record<string, string> = { apple: 'Apple', get qwen() { return seatedName(); }, get 'apple-then-qwen'() { return `Apple then ${seatedName()}`; }, cloud: 'TAI Cloud', none: 'Rules only' };
/** v6.8.8.2 Gate B (B6): a deep turn names who sat in the deep seat. */
const deepOf = (r: TaiTurnRecord) => (r.route as { deepBrain?: DeepBrainValue } | null | undefined)?.deepBrain;
/* v6.8.8.8 s7B (F7): the deep seat's name comes from one place (brains/deepBrainNames.ts deepLabelOf: the private cloud, Qwen,
   Apple on device, Cloud Pro, or the paid model by its name), and a turn LocAI ran a Mac command on says who read it and
   who did it (conversationBrains.ts whoReadLabel), as Conversations and the session's evidence say it. */
export const whoLabel = (r: TaiTurnRecord) => {
  /* v6.8.8.9 s9 (Gate B3): the local model the record names (its own `localModel`, from the turn's model when the route has
     none) is the one the label names: never "Qwen" on a Gemma row. */
  const route0 = r.route as Parameters<typeof deepLabelOf>[0] & { macCommand?: { by?: unknown } | null } | null | undefined;
  const route = route0 && route0.localModel == null && typeof r.localModel === 'string' ? { ...route0, localModel: r.localModel } : route0;
  const read = whoReadLabel({ answeredBy: r.answeredBy, route });
  if (read) return read;
  // s9 (B3): a paid turn by its model's name, as the brain list names it (deepLabelOf keeps the id: its module stays light)
  const deep = deepOf(r), name0 = deepLabelOf(route), name = deep === 'paid' && name0 ? paidModelOf(name0)?.label ?? name0 : name0;
  // v6.8.8.2 B7: Apple on device answering in the deep seat (the private cloud's fallback, or a picture it looked at).
  if (deep === 'apple' && r.answeredBy === 'qwen') return 'Apple on device (deep seat)';
  if (deep === 'apple' && r.answeredBy === 'apple-then-qwen') return 'Apple, then Apple on device (deep seat)';
  if (name && r.answeredBy === 'qwen') return name;
  if (name && r.answeredBy === 'apple-then-qwen') return `Apple then ${deep === 'pcc' ? 'private cloud' : name}`;
  // v6.8.8.4 B3: a hybrid deep turn with no seat recorded (it ended before the seat reported) names no brain.
  if (!deep && (r.answeredBy === 'qwen' || r.answeredBy === 'apple-then-qwen') && r.mode !== 'qwen-local' && r.mode !== 'qwen-text') return r.answeredBy === 'qwen' ? 'Deep brain (not recorded)' : 'Apple, then the deep brain (not recorded)';
  if (r.answeredBy === 'qwen' && localKeyOfRecord(r)) return localNameOfKey(localKeyOfRecord(r));   // s5 (0.4): a local model alone
  return WHO_LABEL[r.answeredBy] ?? 'Not recorded';
};
/** v6.8.8.4 B3: a count over many turns by who answered (a tile, a chart key), not one record: the deep seat's turns are
 *  "Deep brain", whoever sat in it on each. */
export const whoAggregateLabel = (answeredBy: string) => answeredBy === 'qwen' ? 'Deep brain' : answeredBy === 'apple-then-qwen' ? 'Apple then the deep brain' : WHO_LABEL[answeredBy] ?? answeredBy;
const TIER_LABEL: Record<string, string> = { rules: 'Rules', 'apple-model': "Apple's decision", 'keyword-fallback': 'Keyword fallback' };
export const WEB_LABEL = 'Looked up on the web';

export interface WebSource { label: string; title: string; url: string }
const routeOf = (r: TaiTurnRecord) => (r.route ?? null) as (TaiTurnRecord['route'] & { webLookup?: unknown }) | null;

/** The pages an answer used: parsed from the "Sources:" line LocAI adds to a web answer, else the route's own list. */
export function webSources(r: TaiTurnRecord): WebSource[] {
  const out: WebSource[] = [];
  const tail = /Sources: ([\s\S]*)$/.exec(r.text?.response ?? '')?.[1] ?? '';
  for (const m of tail.matchAll(/\[(W\d+)\]\s+(.*?)\s+—\s+(\S+?)(?:\s+\(fetched[^)]*\))?(?:;|\.\s|\.$|$)/g)) out.push({ label: m[1], title: m[2], url: m[3].replace(/[.;]$/, '') });
  if (out.length) return out;
  const w = routeOf(r)?.webLookup;
  const list = Array.isArray(w) ? w : Array.isArray((w as { sources?: unknown } | null)?.sources) ? (w as { sources: unknown[] }).sources : [];
  return list.flatMap((s, i) => (s && typeof s === 'object' && typeof (s as { url?: unknown }).url === 'string')
    ? [{ label: `W${i + 1}`, title: String((s as { title?: unknown }).title ?? (s as { url: string }).url), url: (s as { url: string }).url }] : []);
}
export const usedWeb = (r: TaiTurnRecord) => !!routeOf(r)?.webLookup || !!r.route?.contextManifest?.supplied.some(s => s.kind === 'web-passage') || webSources(r).length > 0;
export const routeLabel = (r: TaiTurnRecord) => (usedWeb(r) ? WEB_LABEL : r.route?.tier ? TIER_LABEL[r.route.tier] ?? 'Not recorded' : 'Not recorded');

/** Seconds from the end of what Ty said (or the route start) to the first words, as the launcher's own summary measures it. */
export function firstWordsSeconds(r: Pick<TaiTurnRecord, 'stages'>): number | null {
  const s = r.stages ?? {};
  const start = s.transcriptFinal ?? s.routeStart ?? s.turnStart, end = s.firstAudioOut ?? s.brainFirstToken;
  return Number.isFinite(start) && Number.isFinite(end) && (end as number) >= (start as number) ? ((end as number) - (start as number)) / 1000 : null;
}
export const firstWords = (prompt: string, max = 64) => { const t = (prompt ?? '').replace(/\s+/g, ' ').trim(); return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`; };

export interface StageSegment { id: 'understood' | 'routed' | 'first-words' | 'finished'; label: string; ms: number | null }
/** heard → understood → routed → first words → finished: the time each step took, null where a stage was not recorded. */
export function stageSegments(r: Pick<TaiTurnRecord, 'stages'>): StageSegment[] {
  const s = r.stages ?? {};
  const marks = [s.speechEnd ?? s.turnStart, s.transcriptFinal, s.routeEnd, s.firstAudioOut ?? s.brainFirstToken, s.turnEnd];
  const names: Array<[StageSegment['id'], string]> = [['understood', 'Understood'], ['routed', 'Routed'], ['first-words', 'First words'], ['finished', 'Finished']];
  return names.map(([id, label], i) => {
    const a = marks[i], b = marks[i + 1];
    return { id, label, ms: typeof a === 'number' && typeof b === 'number' && b >= a ? b - a : null };
  });
}
/** The slowest step before the first words, only when the first words were not Good. Null otherwise. */
export function slowStage(segs: StageSegment[], firstWordsWord: string): StageSegment['id'] | null {
  if (firstWordsWord === 'Good' || firstWordsWord === 'Not measured yet') return null;
  const before = segs.slice(0, 3).filter(s => s.ms != null);
  if (!before.length) return null;
  return before.reduce((a, b) => ((b.ms as number) > (a.ms as number) ? b : a)).id;
}
export const seconds = (ms: number | null) => (ms == null ? 'not recorded' : ms < 1000 ? `${Math.max(0, Math.round(ms))} ms` : `${(ms / 1000).toFixed(1)} s`);

/** v6.8.8.4 A5: the hybrid follows its deep seat: "Qwen with Apple's help" only while Qwen sits in it. */
export const MODE_LABEL: Record<string, string> = { get 'qwen-local'() { return `${seatedName()} on its own`; }, 'apple-local': 'Apple on its own', 'apple-intelligence': 'Apple on its own', text: 'Typed chat', get 'qwen-text'() { return `${seatedName()}, typed`; }, macgpt: 'TAI Cloud', 'xai-realtime': 'Cloud voice', 'gemini-live-free': 'Cloud voice', 'gemini-live-paid': 'Cloud voice', 'openai-live': 'Cloud voice', fixture: 'Test voice' };
export const modeLabel = (m: string) => m === 'qwen-apple' ? (hybridSeat() === 'qwen' ? `${seatedName()} with Apple's help` : "Apple with the private cloud") : MODE_LABEL[m] ?? m;

export type ModelFilter = 'all' | 'apple' | 'qwen' | 'apple-then-qwen' | 'cloud' | 'private-cloud' | /** v6.8.8.9 s5 (0.4): one local model */ `local:${string}`;
export type RouteFilter = 'all' | 'rules' | 'apple-model' | 'keyword-fallback' | 'web';
export interface TurnFilters { model: ModelFilter; route: RouteFilter; slow: boolean; reasked: boolean; rated: boolean; sources: boolean }
export const NO_FILTERS: TurnFilters = { model: 'all', route: 'all', slow: false, reasked: false, rated: false, sources: false };
export function filterTurns(turns: TaiTurnRecord[], f: TurnFilters, isSlow: (r: TaiTurnRecord) => boolean, ratingOf: (r: TaiTurnRecord) => number | null): TaiTurnRecord[] {
  return turns.filter(r =>
    // s7B (F7): "Deep brain" and "Apple then the deep brain" are every deep turn, whoever sat in the seat.
    (f.model === 'all' || (f.model.startsWith('local:') ? localKeyOfRecord(r) === f.model.slice(6) : f.model === 'private-cloud' ? deepOf(r) === 'pcc' && (r.answeredBy === 'qwen' || r.answeredBy === 'apple-then-qwen') : r.answeredBy === f.model))
    && (f.route === 'all' || (f.route === 'web' ? usedWeb(r) : !usedWeb(r) && r.route?.tier === f.route))
    && (!f.slow || isSlow(r)) && (!f.reasked || r.outcome?.reaskedWithin30s === true)
    && (!f.rated || ratingOf(r) != null) && (!f.sources || usedWeb(r)));
}

// ── what the model was given ──
export interface GivenView {
  full: string[]; partial: string[]; byName: string[]; summaries: string[]; leftOut: Array<{ what: string; why: string }>;
  basis: 'recorded' | 'budget-only' | 'none';
}
const OMIT_WHY: Record<string, string> = { 'passage-budget': 'it did not fit the room set aside for passages', 'memory-budget': 'it did not fit the room set aside for memories', 'history-budget': 'it did not fit the room set aside for earlier turns', overflow: 'the whole request was too long' };
export const omitReason = (reason: string) => OMIT_WHY[reason] ?? reason;
const item = (s: { kind: string; id: string; chars?: number | null; tokens?: number; span?: { unit: string; start: number; end: number } }) =>
  `${s.kind} ${s.id}${s.span ? ` (${s.span.unit} ${s.span.start}–${s.span.end})` : ''}${s.chars != null ? `, ${s.chars.toLocaleString()} characters` : s.tokens != null ? `, about ${s.tokens.toLocaleString()} tokens` : ''}`;
/** The model-saw record for this turn when one was kept in this browser, else what the context manifest recorded. */
export function givenView(r: TaiTurnRecord, saw: ModelSawRecord | null): GivenView {
  if (saw) return {
    basis: 'recorded',
    full: saw.supplied.filter(s => s.extent === 'full').map(item), partial: saw.supplied.filter(s => s.extent === 'partial').map(item), byName: saw.supplied.filter(s => s.extent === 'listed').map(item),
    summaries: saw.summaries.map(s => `${s.id}, standing for ${s.covered.length} earlier turn${s.covered.length === 1 ? '' : 's'}`),
    leftOut: saw.omitted.map(o => ({ what: `${o.kind} ${o.id}`, why: omitReason(o.reason) })),
  };
  const m = r.route?.contextManifest;
  if (!m) return { basis: 'none', full: [], partial: [], byName: [], summaries: [], leftOut: [] };
  const cut = new Set(m.truncated.map(t => t.id));
  return {
    basis: 'budget-only',
    full: m.supplied.filter(s => !cut.has(s.id)).map(item),
    partial: m.truncated.map(t => `${t.kind} ${t.id}, cut from ${t.fromChars.toLocaleString()} to ${t.toChars.toLocaleString()} characters`),
    byName: [], summaries: [],
    leftOut: m.omitted.map(o => ({ what: `${o.kind} ${o.id}`, why: omitReason(o.reason) })),
  };
}
export interface BudgetView { used: string; window: string; reserve: string; counting: string; over: boolean; slices: Array<{ label: string; text: string }> }
export function budgetView(m: ContextManifest | undefined | null): BudgetView | null {
  if (!m) return null;
  const n = (x: number) => x.toLocaleString();
  const sl = m.slices;
  return {
    used: `${n(m.totalTokens)} tokens`, window: `${n(m.windowTokens)} tokens`, reserve: `${n(m.outputReserve)} tokens`,
    counting: m.counting === 'exact' ? 'Counted exactly' : 'Estimated, not counted exactly', over: m.overBudget,
    slices: [['Instructions and tools', { tokens: m.fixedTokens, budget: null as number | null }], ['Task', sl.task], ['Passages', sl.passages], ['Memories', sl.memory], ['Earlier turns', sl.history], ['Your message', { tokens: sl.message.tokens, budget: null }]]
      .map(([label, u]) => { const x = u as { tokens: number; budget: number | null }; return { label: label as string, text: x.budget != null ? `${n(x.tokens)} of ${n(x.budget)} tokens` : `${n(x.tokens)} tokens` }; }),
  };
}
