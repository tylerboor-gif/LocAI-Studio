// ── router/router.ts (v6.8.5 M5) — typed, recorded routing for the "Qwen + Apple Intelligence" option ──
//
// Order: (1) deterministic rules — explicit owner commands, readiness; (2) one typed Apple-model decision per turn
// (intent, fast_lane_ok, needs_fresh_information, reasoning_depth, needs_frontier), fetched in parallel with the
// current routing rules; (3) when Apple's model is unavailable, the existing keyword rules run as a labelled
// fallback tier. Apple answers only intents in the fast set (default set, adapted by recorded outcomes, overridden
// by owner pins) when the turn is light, fast-lane-ok, needs nothing fresh and no frontier model. Fresh information
// goes to Qwen, whose existing tools ask Ty through approval cards: no new automatic egress.
// Every decision is written as a record (inputs, choice, alternatives, timings, outcome later). Never spoken aloud.
import { nativeInvoke, NativeCallError } from '../nativeClient';
import { hasWords } from '../../../../scripts/tai-native/has-words.mjs';   // v6.9 s6 (B3)
import { personaWrittenNamePattern, PERSONA_RECORD } from '../personaRecord';
import { musicLibraryHas, musicLibraryFind, musicLibraryReady } from '../mac/musicLibrary';
import { commandReadNow, readKindsAlone, LIVE_COMMAND_READ, readKindsNow, setLibraryReady, withinKinds, READ_KIND_OF, readCommand, askToolsBy, actQuestionLean, LAST_DID_LIVE, inAppOf, type CommandAsk, type CommandAskTools, type CommandReadArrangement, type CommandRead } from './commandRead';
import { timersNow } from '../standing/timers';   // v6.8.8.8 s6 (G4): "time left" and "cancel" need a timer running
import type { MacCommand } from '../mac/macCommand';
import { browserNamesNow } from '../mac/browsers';   // v6.8.8.8 s3 (C3): the browsers on this Mac, for the read's browser question
import { shortcutsForTools } from '../senses/shortcuts';
import { continuesTopicOf, requestOf, actForMeOf, ACT_CALL, ERRAND_INTENT, ABOUT_HER_INTENT, LIVE_ACT_ARRANGEMENT, type ActArrangement, TURN_FACTS_INSTRUCTIONS, turnFactsSchema, DEFAULT_FAST_SET, DESK_ROUTER_SCHEMA, decisionPrompt, deskLookOf, deskRouterInstructions, hubFieldsOf, hubRouterInstructions, hubRouterSchema, ROUTER_INSTRUCTIONS, ROUTER_SCHEMA, ROUTER_VERSION, validateTypedRoute, type DecisionExchange, type Intent, type TypedRoute } from './intents';
import { queueDecisionRecord, routingRulesForRouter, onRoutingRulesChanged, learnedNow, learnedRead, type RoutingRules } from '../telemetry/client';
import { modelConfigValues } from '../modelConfig';

/** v6.8.6.3: how long the fast path may decide from its copy of the routing rules. */
export const RULES_MAX_AGE_MS = 30_000;
/** v6.8.6.4 Gate 4 (TAI11): how long a model-path turn waits for the rules read before using its last copy. */
export const RULES_READ_BOUND_MS = 400;
import type { RouteDecision, TurnRouter } from '../brains/hybridBrain';
import type { TaiResponderContext } from '../responder';
import { calendarReadRequest } from '../senses/calendarRange';
import { registerEarlyWork, takeEarlyOf, earlyBegun, type EarlyTaken } from '../floor/earlyStart';   // v6.8.8.8 s8 (Gate V2): the read's yes or no on a partial that stopped changing

/** `parts` (v6.8.8 P1b item 3): the decision's time as LocAI Senses split it, and what it ran with.
 *  v6.8.8 Gate A item 7 (C): and what else Apple's model was doing (counts only, from LocAI Senses' own state): Apple replies
 *  in flight on a conversation session when the decision arrived and when it finished, how many of those ended or began
 *  while it ran, the other Apple model calls running when it arrived (another decision, a token count), and the page's own
 *  round trip (`roundTripMs` − `ms` is the launcher and bridge, outside LocAI Senses). In the app the decision takes 1.5 to
 *  3.3 s with queuedMs 0 and setupMs ≤ 3 ms, so the time is the model's; standalone it is 1.1 s. These name whether it
 *  shared the one on-device model with Apple's speculative answer, which hybridBrain starts just before it. */
export interface DecideParts { queuedMs?: number; setupMs?: number; modelMs?: number; fields?: number; instructionChars?: number; guardrails?: string;
  appleRepliesAtStart?: number; appleRepliesAtEnd?: number; appleRepliesEndedDuring?: number; appleRepliesBegunDuring?: number; otherAppleCallsAtStart?: number }
/** `roundTripMs` (Gate A item 7 C): the page's own time for the call; minus `ms` it is the launcher and bridge. Kept on the
 *  decision record (timings), not in `parts`, which stay exactly what LocAI Senses reported. */
export interface DecideResult { values: Record<string, unknown>; ms: number; parts?: DecideParts; roundTripMs?: number }
const DECIDE_PART_NUMBERS = ['queuedMs', 'setupMs', 'modelMs', 'fields', 'instructionChars', 'appleRepliesAtStart', 'appleRepliesAtEnd', 'appleRepliesEndedDuring', 'appleRepliesBegunDuring', 'otherAppleCallsAtStart'] as const;
/** The parts LocAI Senses reported, numbers only (pure, tested); a field it did not send is left out. */
export function decideParts(result: Record<string, unknown>): DecideParts | undefined {
  const parts: DecideParts = {};
  for (const k of DECIDE_PART_NUMBERS) { const v = result[k]; if (typeof v === 'number' && Number.isFinite(v)) parts[k] = v; }
  if (typeof result.guardrails === 'string') parts.guardrails = result.guardrails;
  return Object.keys(parts).length ? parts : undefined;
}
/** `deskFact` (v6.8.7.3 D11): the desk's fact in words while the Desk Lab is live; the decision then also fills in `needs_desk_look`. */
/** `hub` (v6.8.7.5 Gate 8): the Hub's fact line while its engine is registered with TAI; the decision then also fills in
 *  `work_size` (and `hub_request` / `hub_job` while TAI has Hub jobs of its own: `jobs`). */
/** `exchange` (v6.8.8 close, F2): on a follow-up, the exchange the message continues; it is asked ahead of the message
 *  (intents.ts decisionPrompt). `prompt` stays the message alone, so a decision's record and the rules read it as before. */
export type Decide = (prompt: string, signal?: AbortSignal, deskFact?: string, hub?: { fact: string; jobs: boolean }, exchange?: DecisionExchange | null) => Promise<DecideResult>;

/** The schema and instructions one decision is asked with. Pure (tested): without the desk and the Hub, exactly the base ones. */
/** `exchange` (v6.8.8.2 Gate F, F1): the decision is given the exchange the message continues (its prompt carries it).
 *  v6.8.8.3 G4: `continues_topic` is no longer added here; the turn's facts call asks it (turnFactsRequest). */
export function decisionRequest(deskFact?: string, hub?: { fact: string; jobs: boolean }, lessons?: string | null, exchange = false): { instructions: string; schema: { name: string; fields: readonly unknown[] } } {
  // v6.8.8.2 D7: the sleep pass's learned-lessons slice (examples from Ty's own turns, capped) follows the instructions.
  const base = `${deskFact ? deskRouterInstructions(deskFact) : ROUTER_INSTRUCTIONS}${lessons ? `\n${lessons}` : ''}`;
  void exchange;
  if (hub) return { instructions: hubRouterInstructions(base, hub.fact), schema: hubRouterSchema({ desk: !!deskFact, jobs: hub.jobs }) };
  return { instructions: base, schema: deskFact ? DESK_ROUTER_SCHEMA : ROUTER_SCHEMA };
}
/** v6.8.8.3 G4: the turn's facts call (request; continues_topic only with an exchange). Pure (tested). */
/** With an exchange, sleep's lessons follow (some correct continues_topic, which this call now asks); without one it is
 *  the one-field call. */
export function turnFactsRequest(exchange = false, lessons?: string | null, extra: readonly unknown[] = []): { instructions: string; schema: { name: string; fields: readonly unknown[] } } {
  const base = turnFactsSchema(exchange);
  return { instructions: `${TURN_FACTS_INSTRUCTIONS}${exchange && lessons ? `\n${lessons}` : ''}`, schema: extra.length ? { name: base.name, fields: [...base.fields, ...extra] } : base };
}
/** v6.8.8.3 G4: asks the turn's facts beside the routing decision (on device, same guardrails; never the private cloud). */
export type Facts = (prompt: string, signal?: AbortSignal, exchange?: DecisionExchange | null, /** v6.8.8.7 s4 (H5): the command read's fields (candidate turn-facts) */ extra?: readonly unknown[]) => Promise<{ values: Record<string, unknown>; ms?: number }>;
export const appleTurnFacts: Facts = async (prompt, signal, exchange, extra = []) => {
  let guardrails: string = 'default';
  try { guardrails = modelConfigValues().apple.guardrails; } catch { /* no stored settings: Default */ }
  const { result } = await nativeInvoke<{ values: Record<string, unknown>; ms: number }>('senses', 'appleModel', 'decide',
    { prompt: decisionPrompt(prompt, exchange), ...turnFactsRequest(!!exchange, exchange ? learnedNow().lessons?.text ?? null : null, extra), temperature: 0, ...(guardrails && guardrails !== 'default' ? { guardrails } : {}) }, { signal, deadlineMs: 8000, trace: false });
  return { values: result.values, ms: result.ms };
};
/** v6.8.8.6 session 5B R5 (arrangement `own-call`): "act for me" asked by a typed call of its own beside the decision. */
export type ActAsk = (prompt: string, signal?: AbortSignal) => Promise<{ values: Record<string, unknown>; ms?: number }>;
export const appleActCall: ActAsk = async (prompt, signal) => {
  const { result } = await nativeInvoke<{ values: Record<string, unknown>; ms: number }>('senses', 'appleModel', 'decide',
    { prompt: decisionPrompt(prompt, null), instructions: ACT_CALL.instructions, schema: ACT_CALL.schema, temperature: 0 }, { signal, deadlineMs: 8000, trace: false });
  return { values: result.values, ms: result.ms };
};
/** v6.8.8.7 s5 (F4): the turn facts' field for a turn while an errand waits on his answer to her question (the question
 *  is given to the read as data). True only when the read says his message answers it; never read from his words. Pure. */
export function errandAnswerField(question: string) {
  return Object.freeze({ name: 'answers_errand', kind: 'boolean', description: `True only if Ty's message answers this question about an errand: "${question.replace(/\s+/g, ' ').trim().slice(0, 300)}". False for anything else, such as a new request, a question, or something he asks ${PERSONA_RECORD.spokenName} to keep.` } as const);
}
/** v6.8.8.8 s3 (R1): one question of the command read (commandRead.ts), asked of Apple on this Mac about his message. */
export const appleCommandAsk = (said: string): CommandAsk => async (instructions, schema, signal, prompt) => {
  const { result } = await nativeInvoke<{ values: Record<string, unknown>; ms: number; prewarmed?: boolean }>('senses', 'appleModel', 'decide',
    { prompt: prompt ?? decisionPrompt(said, null), instructions, schema, temperature: 0 }, { signal, deadlineMs: 8000, trace: false });
  // v6.8.8.8 s5 (F8): whether Senses ran it on a session prewarmed for its instructions.
  return { values: result.values, ms: result.ms, ...(typeof result.prewarmed === 'boolean' ? { prewarmed: result.prewarmed } : {}) };
};
/** What the command read may choose from now: his approved shortcuts' names, and the browsers on this Mac. */
/** v6.8.8.8 s6 (G6): the tools session the tool-route candidates ask (gated, agreed, tools), through LocAI Senses: the app's
 *  own asker (commandRead.ts askToolsBy), as the probe measures it. */
export const appleCommandAskTools = (said: string): CommandAskTools => askToolsBy(decisionPrompt(said, null), (op, args, o) =>
  nativeInvoke<Record<string, unknown>>('senses', 'appleModel', op, args, { deadlineMs: o.deadlineMs, trace: false, ...(o.onChunk ? { onChunk: c => o.onChunk!(c) } : {}) }).then(r => r.result));
/** v6.8.8.8 s6 (G4): whether LocAI Senses finds an app by that name on this Mac (`apps` `find`); null when it could not say. */
export const appOnThisMac = (name: string): Promise<boolean | null> => nativeInvoke<{ matches?: unknown[] }>('senses', 'apps', 'find', { name }, { deadlineMs: 3000, trace: false })
  .then(r => (Array.isArray(r.result?.matches) ? r.result.matches.length > 0 : null), () => null);
export interface CommandReadDeps { commandRead?: () => CommandReadArrangement | null; ask?: (said: string) => CommandAsk; shortcutNames?: () => string[]; browserNames?: () => string[]; now?: () => number;
  /** G6 */ askTools?: (said: string) => CommandAskTools; /** G6: the kinds it may act on (default readKindsNow: his pills, a play only with his Music library read) */ kinds?: () => readonly import('./commandRead').ReadKind[]; /** G4 */ appFound?: (name: string) => Promise<boolean | null> | boolean | null; /** G4 */ timersRunning?: () => number;
  /** s7 (A1): his shortcuts' content words, by LocAI Senses' tagger (default shortcutWordsNow) */ shortcutWords?: (names: readonly string[]) => Readonly<Record<string, readonly string[]>>;
  /** s7B (F3): prewarm the read's yes or no (default prewarmCommandRead) */ prewarm?: () => void;
  /** s9 (Y3): whether a name is in his Music library (default mac/musicLibrary.ts musicLibraryHas) */ libraryHas?: (name: string) => Promise<boolean | null> | boolean | null;
  /** s9A (C2): the play's name found from his words (default mac/musicLibrary.ts musicLibraryFind, unless libraryHas is given) */ libraryFind?: (what: string, said: string) => Promise<{ has: boolean | null; canonical?: string }>;
  /** s8 (V2): the yes or no begun early on his partial words (default: floor/earlyStart.ts takeEarly; null: none) */ early?: Promise<EarlyGate | null> | null;
  /** v6.8.8.9 s8 (0.4): what LocAI last did on this Mac in this conversation (commandRead.ts lastDidOf) */ lastDid?: string | null }
/* v6.8.8.8 s7 (A1): a shortcut is held to his words by its content words, as LocAI Senses' tagger reads them (the
   language module's contentWords, as recall's shared-word check does). His shortcuts' names are tagged once per list, in
   the background, and kept; a read never waits on it (until the tagger has answered, a shortcut is held to the local rule:
   its words longer than three letters). */
let taggedNames = '', taggedWords: Readonly<Record<string, readonly string[]>> = {}, tagging: Promise<void> | null = null;
/** The tagger's content words of each of his shortcuts' names, by LocAI Senses (one call for the list). */
export async function tagShortcutNames(names: readonly string[]): Promise<Record<string, string[]>> {
  const list = names.slice(0, 64).map(n => n.slice(0, 2000));
  const { result } = await nativeInvoke<{ words?: unknown }>('senses', 'language', 'contentWords', { texts: list, language: 'en' }, { deadlineMs: 10000, trace: false });
  const words = Array.isArray(result?.words) ? result.words as unknown[] : [];
  return Object.fromEntries(list.map((n, i) => [n, Array.isArray(words[i]) ? (words[i] as unknown[]).filter((w): w is string => typeof w === 'string') : []]));
}
/** His shortcuts' content words as last tagged for exactly these names (empty until tagged; tagging starts here). */
export function shortcutWordsNow(names: readonly string[], tag: (names: readonly string[]) => Promise<Record<string, string[]>> = tagShortcutNames): Readonly<Record<string, readonly string[]>> {
  const key = names.join('\n');
  if (names.length && key !== taggedNames && !tagging) tagging = tag(names).then(w => { taggedWords = w; taggedNames = key; }, () => undefined).finally(() => { tagging = null; });
  return key === taggedNames ? taggedWords : {};
}
export function resetShortcutWordsForTests(): void { taggedNames = ''; taggedWords = {}; tagging = null; }
/* v6.8.8.8 s7B (F3; Gate L): the read's yes or no is prewarmed once in LocAI Senses, which then keeps one prewarmed session
   per instructions and puts a new one in place after every decision, so every ask after the first runs prewarmed. Asked in
   the background; a read never waits on it. (Until 7B the app never prewarmed it: only the probe did.) */
/* v6.8.8.8 s8 (Gate X6). Cause (Ty's first spoken run, 12-12: the yes or no took 500 to 1,531 ms live against 400 to 450 ms
   in the probe): a live conversation asked for the prewarm only inside its first read, in the background, so that read
   raced its own prewarm and ran cold; and once asked, the page never asked again, so a LocAI Senses started since (a
   rebuild, a restart) held no prewarmed session until a decision found the slot known. Now a conversation's start asks it
   afresh (brains/hybridBrain.ts prepare), before his first turn, and the route's `commandFirst.firstPrewarmed` says whether
   the yes or no ran warm. The yes or no's instructions do not name his shortcuts (only its schema does), and LocAI Senses
   keys the prewarmed session by instructions, so a change of his approved shortcuts needs no new prewarm. */
let prewarmedReads = new Set<string>();
/** Prewarm the read's yes or no (`prewarm`: LocAI Senses' `prewarm` op for a decision): once, or afresh with `fresh` (a
 *  conversation's start: LocAI Senses may have started again since). */
export function prewarmCommandRead(prewarm: (instructions: string) => Promise<unknown> = (instructions) => nativeInvoke('senses', 'appleModel', 'prewarm', { instructions, forDecide: true }, { deadlineMs: 10000, trace: false }), o: { fresh?: boolean } = {}): void {
  for (const instructions of [actQuestionLean().instructions]) {
    if (!o.fresh && prewarmedReads.has(instructions)) continue;
    prewarmedReads.add(instructions);
    void prewarm(instructions).catch(() => { prewarmedReads.delete(instructions); });
  }
}
export function resetCommandReadPrewarmForTests(): void { prewarmedReads = new Set(); }
/* v6.8.8.8 s8 (Gate V2, option b). While LocAI waits to be sure Ty has finished, a partial sentence that has stopped changing
   starts the turn's read-only work (floor/earlyStart.ts): the routing decision and the memory search, and now the command
   read's first question, the lean yes or no (actQuestionLean, LocAI Senses' `decide` on its prewarmed session). Only that
   gate runs on a partial: the reader with the command tools (Apple's tool session, the slower step that holds the Neural
   Engine) runs only on the turn's final words, so a stale tool session never queues behind the real turn. When the turn
   closes, the read adopts the early answer only when it was asked the same question (the same instructions and schema:
   his shortcuts are named in it) about the same words (earlyKey); otherwise the early work was dropped (a changed partial
   aborts its signal, floor/earlyStart.ts beginEarly) and the read asks afresh. Nothing is run, shown or said before the
   turn closes: the gate answers a yes or no and acts on nothing; no private-cloud or paid call is ever started early. */
export const EARLY_COMMAND_GATE = 'command-gate';
setLibraryReady(musicLibraryReady);   // s9 (Y3)
/** The yes or no asked on a partial: the question it was asked (instructions and schema), and its answer. */
export interface EarlyGate { question: string; answer: Awaited<ReturnType<CommandAsk>> }
const gateQuestion = (instructions: string, schema: unknown): string => `${instructions}\n${JSON.stringify(schema)}`;
/** The read's yes or no alone, asked of Apple on this Mac about a partial sentence; null when the read is off. */
export async function earlyCommandGate(text: string, signal: AbortSignal, deps: CommandReadDeps = {}): Promise<EarlyGate | null> {
  if (!(deps.commandRead ?? commandReadNow)()) return null;
  const q = actQuestionLean((deps.shortcutNames ?? (() => shortcutsForTools().map(x => x.name)))());
  const answer = await (deps.ask ?? appleCommandAsk)(text)(q.instructions, q.schema, signal);
  return { question: gateQuestion(q.instructions, q.schema), answer };
}
/** Register the early yes or no for a conversation; `when`: whether this turn would be read on this Mac first (the brain's
 *  own rule). Returns the unregister function. */
export function registerEarlyCommandGate(when: (text: string) => boolean, deps: CommandReadDeps = {}): () => void {
  return registerEarlyWork<EarlyGate | null>(EARLY_COMMAND_GATE, async (text, signal) => (when(text) ? earlyCommandGate(text, signal, deps) : null));
}
/** How the read's first question was answered (s9 Y6, for the turn record): `early`, by the yes or no begun on his partial
 *  words; `inHand`, it had finished before his turn closed; `waitMs`, what the turn waited for it after the close (0 in
 *  hand); `miss`, why it was not used: none begun, begun on other words, or asked another question. */
export interface EarlyUse { early: boolean; inHand?: boolean; waitMs?: number; miss?: 'none-begun' | 'other-words' | 'other-question' | 'failed';
  /** s9A (C4): for `failed`, the failure's own code: `not-asked` (the early work answered nothing: the brain did not ask it for
   *  this turn), else the early question's error code (`cancelled`, `deadline`, ...). */ missCode?: string }
/** The read's first question, answered by the early yes or no when that was asked the same question; otherwise asked now.
 *  `used` says which. Asked once: every later question goes to `ask`. */
export function withEarlyGate(ask: CommandAsk, early: Promise<EarlyGate | null> | EarlyTaken<EarlyGate | null> | null, used: EarlyUse = { early: false }, now: () => number = () => Date.now()): CommandAsk {
  if (!early) return ask;
  const taken: EarlyTaken<EarlyGate | null> = 'result' in early ? early : { result: early, inHand: false };
  let first = true;
  return async (instructions, schema, signal) => {
    const mine = first; first = false;
    if (mine) {
      const t0 = now();
      let code: string | null = null;
      const got = await taken.result.catch((e: unknown) => { code = String((e as { code?: unknown } | null)?.code ?? (e as Error | null)?.name ?? 'error').slice(0, 40); return null; });
      if (got && got.question === gateQuestion(instructions, schema)) { used.early = true; used.inHand = taken.inHand; used.waitMs = taken.inHand ? 0 : Math.round(now() - t0); return got.answer; }
      used.miss = got ? 'other-question' : 'failed';
      if (!got) used.missCode = code ?? 'not-asked';   // C4: the failure's own code beside the miss
    }
    return ask(instructions, schema, signal);
  };
}
const readNow = (text: string, way: CommandReadArrangement, signal: AbortSignal | undefined, deps: CommandReadDeps, used: EarlyUse = { early: false }): Promise<CommandRead> => {
  (deps.prewarm ?? prewarmCommandRead)();
  const shortcuts = (deps.shortcutNames ?? (() => shortcutsForTools().map(x => x.name)))();
  /* V2: the yes or no begun on his partial words. s9 (Y6): taken when they are the same turn's words (floor/earlyStart.ts
     sameTurnWords): the recognizer re-forms what it settles, and an early yes or no is safe on re-formed words (a yes runs
     the reader on the final words with every check; a no sends the turn to the deep brain, which has every tool). */
  const begun = deps.early === undefined && earlyBegun(EARLY_COMMAND_GATE);
  // s8 (0.4): a yes or no asked with what LocAI last did is not the one begun early (that was asked without it).
  const withLine = LAST_DID_LIVE && !!deps.lastDid;
  const early = withLine ? null : deps.early !== undefined ? deps.early : takeEarlyOf<EarlyGate | null>(EARLY_COMMAND_GATE, text, { sameTurn: true });
  if (!early) used.miss = deps.early === undefined && begun ? 'other-words' : 'none-begun';
  return readCommand(text, { candidate: way, ask: withEarlyGate((deps.ask ?? appleCommandAsk)(text), early, used, deps.now), askTools: (deps.askTools ?? appleCommandAskTools)(text), signal, choices: { shortcuts, browsers: (deps.browserNames ?? (() => browserNamesNow()))(),
    appFound: deps.appFound ?? appOnThisMac, timersRunning: deps.timersRunning ?? (() => timersNow().length), shortcutWords: (deps.shortcutWords ?? shortcutWordsNow)(shortcuts),
    libraryHas: deps.libraryHas ?? musicLibraryHas, ...((deps.libraryFind ?? (deps.libraryHas ? null : musicLibraryFind)) ? { libraryFind: deps.libraryFind ?? musicLibraryFind } : {}) }, ...(deps.now ? { now: deps.now } : {}), ...(deps.lastDid ? { lastDid: deps.lastDid } : {}) });
};
/** G6, s7 (A8), Gate L: the read, held to the kinds it may act on (LIVE_COMMAND_KINDS), in the one place both
 *  of the router's reads take it (deep brain first, and the typed decision's): a kind it may not act on is held back and
 *  the turn goes on as it was said. s8 (V2): `firstEarly`, its yes or no was the one begun on his partial words; s9 (Y6):
 *  `earlyInHand` (finished before the close), `earlyWaitMs` (what the turn waited for it after the close), `earlyMiss`. */
export async function readKinds(text: string, way: CommandReadArrangement, signal: AbortSignal | undefined, deps: CommandReadDeps): Promise<CommandRead & { named: string[]; heldBack: boolean; firstEarly?: true; earlyInHand?: boolean; earlyWaitMs?: number; earlyMiss?: EarlyUse['miss']; earlyMissCode?: string }> {
  const used: EarlyUse = { early: false };
  const r = await readNow(text, way, signal, deps, used);
  const named = r.commands.map(c => READ_KIND_OF[c.kind] ?? c.kind), ok = withinKinds(r.commands, (deps.kinds ?? readKindsNow)());
  return { ...r, commands: ok ? r.commands : [], tried: ok || !r.commands.length ? r.tried : null, named, heldBack: !ok && r.commands.length > 0,
    ...(used.early ? { firstEarly: true as const, earlyInHand: !!used.inHand, earlyWaitMs: used.waitMs ?? 0 } : {}), ...(used.miss && !used.early ? { earlyMiss: used.miss, ...(used.missCode ? { earlyMissCode: used.missCode } : {}) } : {}) };
}
/* v6.8.8 P1b (item 1): the decision runs under Ty's guardrails setting too (before, always Default). LocAI Senses opens
   the decision's session on the model that setting names; if that session cannot give a typed decision it falls back to
   Default once and says so (`parts.guardrails`). Apple documents permissive content transformations for text replies;
   whether a typed decision is still refused under it is shown by the record, not assumed. */
export const appleDecide: Decide = async (prompt, signal, deskFact, hub, exchange) => {
  let guardrails: string = 'default';
  try { guardrails = modelConfigValues().apple.guardrails; } catch { /* no stored settings: Default */ }
  const asked = Date.now();
  const { result } = await nativeInvoke<{ values: Record<string, unknown>; ms: number; schemaValid?: boolean } & Record<string, unknown>>('senses', 'appleModel', 'decide',
    { prompt: decisionPrompt(prompt, exchange), ...decisionRequest(deskFact, hub, learnedNow().lessons?.text ?? null, !!exchange), temperature: 0, ...(guardrails && guardrails !== 'default' ? { guardrails } : {}) }, { signal, deadlineMs: 8000, trace: false });
  const parts = decideParts(result), roundTripMs = Math.max(0, Date.now() - asked);
  return { values: result.values, ms: result.ms, ...(parts ? { parts } : {}), roundTripMs };
};

/** The keyword rules: the fallback tier, used only when Apple's typed decision is unavailable (Qwen answers either way;
 *  the intent decides which senses the turn gets and what the record says).
 *  v6.8.7.4 D1.6: they named 3 of the check-up's 12 (weather, calendar and model advice were the only words they knew).
 *  One ordered list now, most specific first; anything it does not recognise stays `unknown`, which goes to Qwen. */
const DAY = '(mon|tues|wednes|thurs|fri|satur|sun)day|today|tonight|tomorrow';
const KEYWORD_RULES: ReadonlyArray<readonly [Intent, RegExp]> = [
  ['weather', /\b(weather|temperature|forecast|rain(ing|y)?|snow(ing)?|how (cold|hot|warm|windy) is it)\b/],
  ['calendar', new RegExp(`\\b(on my calendar|my (calendar|schedule|diary)|anything booked|am i (free|busy))\\b|\\b(add|book|move|cancel|reschedule)\\b.*\\b(${DAY})\\b`)],
  ['news', /\b(news|headlines?|what happened (in|with|to|at))\b/],
  ['model-advice', /\b(which|best|recommend\w*)\b.*\bmodel\b|\bmodel advice\b|\b(qwen|grok|gemini|gpt|claude|luna)\b.*\b(or|vs|versus)\b.*\bbetter\b/],
  ['memory', /^(please )?(remember|forget|don't forget)\b|\bwhat did i (tell|say)\b|\bdo you remember\b/],
  ['locai-help', /\b(locai|decision lab|test lab|hub job|the hub|tai memory|tai activity|desk lab)\b/],
  ['summarize', /\b(summari[sz]e|summary of|sum up|key points|recap|tl;?dr)\b/],
  ['writing-help', /\b(make this (sentence|email|message|text|paragraph)?|rewrite|rephrase|reword|proofread|fix the (grammar|spelling)|(shorter|better|nicer|politer) way to say|turn this into|friendlier|more (polite|formal|casual))\b/],
  ['definition', /^define\b|\bwhat does [a-z0-9' -]{1,40} (mean|stand for)\b|\bmeaning of\b/],
  ['math', /\d\s*(percent|%)\s+of\s+\d|^(divide|multiply|add|subtract)\s+-?\d|\d\s*(\+|-|\*|x|×|\/|times|plus|minus|divided by|over)\s*-?\d|\bsquare root of\b/],
  ['unit-conversion', /^convert\b|\bhow many [a-z ]{2,24} (are |is )?(there )?in\b|\b(in|to) (celsius|fahrenheit|metres|meters|feet|inches|miles|kilometres|kilometers|pounds|kilos?|kilograms|ounces|grams|litres|liters|gallons)\b/],
  ['planning', /\b(plan|schedule|roadmap|timeline|steps to|itinerary)\b/],
  ['advice', /^(should i|is it worth|would you|do you think i should)\b|\bhow (do|should|can) i (deal|cope|handle)\b|\bwhat should i do\b/],
  ['technical', /\b(debug|typescript|javascript|python|swift|rust|build fail\w*|compil\w+|stack trace|socket|unix|linux|api|server|database|regex|git|terminal|command line|code|script|drop(ping|s)? out|driver|firmware)\b/],
  ['music-studio', /\b(mix(ing|es)?|master(ing)?|compress(ion|or)|side-?chain|plugins?|vocals?|buffer size|logic|ableton|pro tools|daw|drums?|reverb|eq|bus|chords?|tracking|microphones?|preamp|saturation|tempo|bpm)\b/],
  ['quick-fact', /^(who|whose|what year|what is the (capital|population|currency|largest|smallest|tallest|longest)|when (did|was|is)|where (is|was|are)|how (many|much|tall|long|old|far|big)|spell)\b/],
];
export function keywordIntent(text: string): Intent {
  if (calendarReadRequest(text)) return 'calendar';   // Gate S R1 (CAL-02)
  const t = text.trim().toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').replace(/^(hey |hi |ok |okay )?tai[,!.]?\s*/, '');
  for (const [intent, rule] of KEYWORD_RULES) if (rule.test(t)) return intent;
  return 'unknown';
}

/** v6.8.6.3 Gate A (§3.5): turns LocAI recognizes deterministically take the fast path without the router model (about
 *  1.5 s per turn on Ty's Mac). Only short, clearly light turns: greetings and thanks, arithmetic, unit
 *  conversions and definitions. Anything that needs fresh information (today, now, news, prices, weather…) or names a
 *  LocAI action never matches, and Ty's pins still decide. Returns the intent, or null to use the router. */
/* v6.8.8 P1b (item 3): this list decides nothing about fresh information any more (the follow-up rule in
   brains/hybridBrain.ts that read it is removed; needs_fresh_information comes from the typed decision). It is kept, no
   longer exported, for one thing: a message that names any of these is not claimed by the three shape rules below
   (arithmetic, a unit conversion, a definition), so it goes on to the typed decision instead of being answered as a
   sum or a definition with no tools. Removing it here would let "how many meetings are in my schedule" read as a unit
   conversion. Question for Ty in GATE_P1B. */
const NOT_A_SIMPLE_SHAPE = /\b(today|tonight|tomorrow|now|current(ly)?|latest|news|price|cost|weather|forecast|score|stock|calendar|schedule|meeting|remind|remember|open|save|notes?|minutes|look|screen|camera|file|project|shortcut)\b/i;
/** v6.8.6.3 Gate S round 2 (CORR-04): ordinary greetings and check-ins, as whole messages only ("Hi TAI, how is your day
 *  going?" missed the v6.8.6.3 list and went to the router model: 7.3 s on Ty's Mac). Each alternative is a complete
 *  pleasantry; anything that continues into a request ("…, can you check my calendar") does not match. Checked before the
 *  fresh-information words, which only make sense for requests ("how are you today" is not asking about today). */
// v6.8.8 Gate T (item 8, the one line of this file in that gate): her name comes from the persona record (TIA as well as TAI).
const HER = personaWrittenNamePattern();
const LEAD_NAME = new RegExp(`^(ok |okay )?(${HER})[,!.]?\\s*`);
const GREETING = "(hi|hello|hey|hiya|howdy|yo|morning|evening|good (morning|afternoon|evening|night|day)|hi there|hello there|hey there)";
const CHECK_IN = "(how are you( doing| feeling)?( today| this (morning|afternoon|evening))?|how('s| is| has) (it going|your (day|morning|afternoon|evening|week)( going| been)?|everything|life|things)|how have you been|how are things|how('s| is) (HER)|what's up|what's new|sup|how do you do|nice to (see|meet|talk to) you|good to (see|hear from|talk to) you|long time no see)";
const CLOSING = "(thanks?( you)?( so much| a lot| (HER))?|thank you( so much| very much)?|cheers|ok(ay)?|cool|great|nice|perfect|awesome|got it|sounds good|bye|goodbye|good ?night|see you( later| soon| tomorrow)?|night|talk (to you )?later|have a good (one|day|night|evening))";
const SMALL_TALK = new RegExp(`^(${GREETING}([,!.]?\\s+(${HER}|there|buddy|friend|mate))?[,!.]?\\s*)?(${CHECK_IN}|${CLOSING}|${GREETING})?([,!.]?\\s*(${HER}|buddy|friend|mate))?[.!?]*$`.split('(HER)').join(`(${HER})`));
/* v6.9 session 6 (B3). Cause (Ty's iPhone, 12-30): every part of the pattern may be left out, so "." alone was a greeting, went to Apple as small talk with no tools, and was
   answered "Done! Parking at the practice site is booked…" out of the conversation before it. Small talk has a word in it. */
export function smallTalk(text: string): boolean {
  const t = text.trim().toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').replace(LEAD_NAME, '');
  return hasWords(text) && !!t && t.length <= 80 && SMALL_TALK.test(t);
}
export function deterministicIntent(text: string): Intent | null {
  if (smallTalk(text)) return 'small-talk';
  const t = text.trim().toLowerCase().replace(/[’']/g, "'").replace(/^(hey |hi |ok |okay )?tai[,!.]?\s*/, '');
  if (!t || t.length > 120 || NOT_A_SIMPLE_SHAPE.test(t)) return null;
  if (/^(what('s| is)|calculate|compute)?\s*-?\d[\d.,]*\s*(\+|-|\*|x|×|times|plus|minus|divided by|over|\/)\s*-?\d[\d.,]*\s*\??$/.test(t)) return 'math';
  if (/^(convert\s+)?-?\d[\d.,]*\s*[a-z°]+\s+(to|in|into)\s+[a-z°]+\??$/.test(t) || /^how many [a-z ]{2,20} (are )?in (a |an |one |\d+ )?[a-z ]{2,20}\??$/.test(t)) return 'unit-conversion';
  if (/^(define|what does [a-z' -]{1,40} mean|what's the meaning of [a-z' -]{1,40})\b[^?]{0,50}\??$/.test(t)) return 'definition';
  return null;
}

/** v6.8.6.3 Gate S round 3 (TOOLS-01): a turn LocAI's own rule recognizes as simple (small talk, arithmetic, a unit
 *  conversion, a definition). It needs no memory recall and no tools. */
const SIMPLE: ReadonlySet<Intent> = new Set<Intent>(['small-talk', 'math', 'unit-conversion', 'definition'] as Intent[]);
export function simpleTurn(text: string): boolean { const i = deterministicIntent(text); return !!i && SIMPLE.has(i); }

/** Default set, minus adaptation demotions and Qwen pins, plus Apple pins. */
export function effectiveFastSet(r: RoutingRules | null): Set<Intent> {
  const set = new Set<Intent>(DEFAULT_FAST_SET);
  for (const rule of r?.rules ?? []) {
    if (rule.pin === 'apple') set.add(rule.intent as Intent);
    else if (rule.pin === 'qwen' || rule.pin === 'deep' || rule.demoted) set.delete(rule.intent as Intent);   // v6.8.8.2 D5: deep = the deep seat
  }
  return set;
}

/** v6.8.8.7 s5 (F7, Ty 12-08): under "deep brain first", with the command read on, an unrecognised turn is read on this
 *  Mac before any deep brain is asked: one after the other, never both at once (no paid or private-cloud call wasted on a
 *  command). v6.8.8.8 s7B (Gate L): the read is the live form `simple` (commandRead.ts readCommand). Null: the read is off or its
 *  first question failed (the turn goes on). */
export async function readCommandsFirst(text: string, signal: AbortSignal | undefined, deps: CommandReadDeps = {}): Promise<{ commands: MacCommand[]; ms: number; firstMs: number; way: CommandReadArrangement; first: string; /** s4 (R4) */ tried: string | null;
  /** s6 (G6): the kinds the read named; and whether it was held back (named a kind it may not act on: the turn goes on) */ named: string[]; heldBack: boolean;
  /** s7 (A1, O1): why it gave no command (a check that failed says which word was not his), and how two were ordered */ why: string | null; order: 'model' | 'words' | 'unknown' | null;
  /** s8 (X6): whether the yes or no ran on a prewarmed session (null: LocAI Senses did not say) */ firstPrewarmed: boolean | null;
  /** s8 (V2): the yes or no was the one begun on his partial words (absent otherwise) */ firstEarly?: true;
  /** s9 (Y6) */ earlyInHand?: boolean; earlyWaitMs?: number; earlyMiss?: EarlyUse['miss']; /** s9A (C4) */ earlyMissCode?: string;
  /** v6.8.8.9 s1 Gate E (E2): the read reached its bound */ readBound?: true;
  /** v6.8.8.9 s8 (0.1): the second tool the read called ('none' when one) */ then: string;
  /** v6.8.8.9 s9 (0.3): the app his in_app named, checked against his words (absent when he named none) */ inApp?: string } | null> {
  const way = (deps.commandRead ?? commandReadNow)();
  if (!way) return null;
  try {
    const r = await readKinds(text, way, signal, deps);
    const inApp = inAppOf(r.readings);   // 0.3
    return { commands: r.commands, ms: r.ms, firstMs: r.firstMs, way, first: r.first, then: r.then, ...(inApp ? { inApp } : {}), tried: r.tried, named: r.named, heldBack: r.heldBack, why: r.trace?.why ?? null, order: r.trace?.order ?? null, firstPrewarmed: r.firstPrewarmed ?? null, ...(r.trace?.bound ? { readBound: true as const } : {}), ...(r.firstEarly ? { firstEarly: true, earlyInHand: !!r.earlyInHand, earlyWaitMs: r.earlyWaitMs ?? 0 } : {}), ...(r.earlyMiss ? { earlyMiss: r.earlyMiss, ...(r.earlyMissCode ? { earlyMissCode: r.earlyMissCode } : {}) } : {}) };
  } catch (e) {
    if ((e as NativeCallError)?.code === 'cancelled' || signal?.aborted) throw e;
    return null;
  }
}

export function createTypedRouter(deps: { decide?: Decide; facts?: Facts; rules?: () => Promise<RoutingRules>; record?: (d: Record<string, unknown>) => void; now?: () => number;
  /** R5: the act arrangement (default LIVE_ACT_ARRANGEMENT) and the own call's asker (default appleActCall). */ actArrangement?: ActArrangement | null; act?: ActAsk;
  /** v6.8.8.7 s4 (H5, C5): the command read's form now (default commandReadNow: the live form while his
   *  switch is on), its asker, and what it may choose from (commandRead.ts readCommand). */ command?: CommandReadDeps } = {}): TurnRouter {
  const commandDeps = deps.command ?? {}, commandNow = commandDeps.commandRead ?? commandReadNow;
  const arrangement = deps.actArrangement === undefined ? LIVE_ACT_ARRANGEMENT : deps.actArrangement, actAsk = deps.act ?? appleActCall;
  const decide = deps.decide ?? appleDecide, facts = deps.facts ?? appleTurnFacts, getRules = deps.rules ?? routingRulesForRouter, record = deps.record ?? queueDecisionRecord, now = deps.now ?? (() => Date.now());
  let seq = 0;
  // v6.8.6.3 Gate A (§3.5): the fast path decides from the last routing rules read (pins, demotions) and refreshes them
  // in the background, so it never waits on the launcher either.
  // Freshness: a copy older than RULES_MAX_AGE_MS is re-read before deciding (bounded wait), and a pin or threshold change
  // made in LocAI drops the copy at once. Adaptation the launcher makes from recorded outcomes is picked up by the
  // background refresh that follows every fast-path decision.
  let cachedRules: RoutingRules | null = null, cachedAt = 0, refreshingRules: Promise<void> | null = null;
  const refreshRules = () => { refreshingRules ??= getRules().then(r => { cachedRules = r; cachedAt = now(); }, () => undefined).finally(() => { refreshingRules = null; }); return refreshingRules; };
  onRoutingRulesChanged(() => { cachedRules = null; cachedAt = 0; });
  return async (text: string, context: TaiResponderContext, state: { appleReady: boolean; /** v6.8.7.3 D11: the desk's fact while the Desk Lab is live */ deskFact?: string; /** v6.8.7.5 Gate 8: the Hub's fact line */ hub?: { fact: string; jobs: boolean }; /** v6.8.8 close (F2): a follow-up's exchange */ exchange?: DecisionExchange | null; /** v6.8.8.7 s5 (F4): the question an errand waits on */ errandQuestion?: string | null }): Promise<RouteDecision> => {
    const t0 = now(), decisionId = `route-${t0.toString(36)}-${++seq}`;
    const finish = (d: Omit<RouteDecision, 'decisionId' | 'routeMs'>, extra: Record<string, unknown> = {}): RouteDecision => {
      // v6.8.8.4 B7: the facts call's own time reaches the turn record (it was only in the decision record), so the
      // check-up and the turns export can show whether it lengthens a turn's routing wait.
      const out: RouteDecision = { decisionId, routeMs: now() - t0, ...d, ...(Number.isFinite(extra.decideMs) ? { decideMs: Math.round(Number(extra.decideMs)) } : {}), ...(Number.isFinite(extra.factsMs) ? { factsMs: Math.round(Number(extra.factsMs)) } : {}) };
      record({ id: decisionId, kind: 'route', at: t0, turnId: context.currentTurnId ?? null, routerVersion: ROUTER_VERSION, lessonsRev: learnedNow().lessons?.rev ?? 0,   // v6.8.8.2 D7
        inputs: { text, chars: text.length, appleReady: state.appleReady, ...(state.exchange ? { exchangeChars: state.exchange.said.length + state.exchange.reply.length } : {}) }, choice: out.answer, alternatives: ['apple', 'qwen'], tier: out.tier, reason: out.reason,
        typed: { intent: out.intent ?? null, fastLaneOk: out.fastLaneOk ?? null, needsFreshInformation: out.needsFreshInformation ?? null, reasoningDepth: out.reasoningDepth ?? null, needsFrontier: out.needsFrontier ?? null, aboutTy: out.aboutTy ?? null, request: out.request ?? null, ...(out.continuesTopic !== undefined ? { continuesTopic: out.continuesTopic } : {}), ...(out.actForMe ? { actForMe: true } : {}), ...(out.aboutHer ? { aboutHer: true } : {}), ...(out.intentFrom ? { intentFrom: out.intentFrom } : {}),
          ...(out.workSize ? { workSize: out.workSize, hubRequest: out.hubRequest ?? 'none' } : {}), ...(out.commandRead ? { command: out.command?.kind ?? 'none', commandRead: out.commandRead } : {}) },
        schemaValid: out.schemaValid ?? null, refusal: out.refusal ?? false, timings: { routeMs: out.routeMs, ...extra }, outcome: null });
      return out;
    };
    // (1) Deterministic rules: explicit owner commands, then readiness.
    if (/^\s*(ask|use)\s+qwen\b/i.test(text)) return finish({ answer: 'qwen', tier: 'rules', reason: 'Ty asked for the deep brain by name: Qwen answers.' });
    if (/^\s*(ask|use)\s+apple\b/i.test(text) && state.appleReady) return finish({ answer: 'apple', tier: 'rules', reason: 'Ty asked for Apple Intelligence.' });
    if (!state.appleReady) return finish({ answer: 'qwen', tier: 'keyword-fallback', intent: keywordIntent(text), reason: "Apple Intelligence is unavailable, so LocAI's keyword rules route this turn (fallback tier)." });
    // (1b) v6.8.6.3: recognized light turns skip the router model (Ty's pins and demotions still apply).
    const known = deterministicIntent(text);
    if (known && !state.deskFact) {
      if (!cachedRules || now() - cachedAt > RULES_MAX_AGE_MS) await Promise.race([refreshRules(), new Promise(r => setTimeout(r, 250))]);
      else void refreshRules();
      const rule = cachedRules?.rules.find(x => x.intent === known), fast = effectiveFastSet(cachedRules);
      const answer: 'apple' | 'qwen' = rule?.pin === 'qwen' || rule?.pin === 'deep' ? 'qwen' : rule?.pin === 'apple' || fast.has(known) ? 'apple' : 'qwen';
      return finish({ answer, tier: 'rules', intent: known, fastLaneOk: true, needsFreshInformation: false, reasoningDepth: 'light', needsFrontier: false,
        reason: rule?.pin ? `Recognized ${known} (LocAI rule, no router model); owner pinned it to ${rule.pin}.` : answer === 'apple' ? `Recognized ${known} (LocAI rule, no router model): fast lane.` : `Recognized ${known} (LocAI rule, no router model); not in the fast lane${rule?.demoted ? ' (demoted by recorded outcomes)' : ''}.` }, { fastPath: true });
    }
    // (2) One typed Apple decision, overlapped with reading the current rules.
    // v6.8.6.4 Gate 4 (TAI11): the rules read is bounded; a slow or stuck launcher read never holds the turn. The last
    // copy is used instead, and the read keeps refreshing that copy in the background.
    const bounded = Promise.race([refreshRules().then(() => cachedRules), new Promise<null>(res => { const t = setTimeout(() => res(null), RULES_READ_BOUND_MS) as unknown as { unref?: () => void }; t.unref?.(); })]);
    // v6.8.8.3 G4: the turn's facts (request, continues_topic) are asked beside the routing decision, not in it. A facts
    // call that fails leaves request none and continues_topic unasked (a follow-up then stays a new question).
    // K5: the decision reads the learned lessons when it starts; before the first rules read of this page has finished
    // that copy is empty (turn 1 decided with 186 instruction characters, not 375). The first read is awaited (bounded).
    if (!learnedRead()) await bounded;
    // H5/C5: the command read, beside the decision (commandRead.ts readCommand, the live form).
    /* v6.9.1 s1 (Gate C): a turn that comes here did not go straight to the brain with her tools (none can answer now, or the desk or the Hub is
       in play), so nothing but this read would do "Open Safari" when Apple's light seat answers it. It is asked beside the decision, for
       every kind it was live for; in front of her own brain it is asked only for a pill he lit (readCommandsFirst). */
    const alone = !commandDeps.commandRead, commandWay = alone ? LIVE_COMMAND_READ : commandNow();
    // F4: while an errand waits on his answer, the turn facts also say whether this turn answers its question.
    const factsExtra = state.errandQuestion ? [errandAnswerField(state.errandQuestion)] : [];
    const [d, r, f, a, cm] = await Promise.allSettled([decide(text, context.signal, state.deskFact, state.hub, state.exchange ?? null), bounded, facts(text, context.signal, state.exchange ?? null, factsExtra),
      arrangement === 'own-call' ? actAsk(text, context.signal) : Promise.resolve(null),
      commandWay ? readKinds(text, commandWay, context.signal, alone ? { kinds: readKindsAlone, ...commandDeps } : commandDeps) : Promise.resolve(null)]);
    // F6: up to two commands, in his order.
    const commands: MacCommand[] = cm.status === 'fulfilled' && cm.value ? cm.value.commands : [];
    const command = commands[0] ?? null, commandThen = commands[1] ?? null;
    // s4 (R4): a command the read named and could not make (the turn goes on, and its deep brain is told what was tried).
    const commandTried = !command && cm.status === 'fulfilled' && cm.value?.tried ? cm.value.tried : null;
    const answersErrand = !!state.errandQuestion && f.status === 'fulfilled' && f.value.values?.answers_errand === true;
    const commandMs = cm.status === 'fulfilled' && cm.value && Number.isFinite(cm.value.ms) ? Math.round(Number(cm.value.ms)) : undefined;
    const factValues = f.status === 'fulfilled' ? f.value.values : null, factsMs = f.status === 'fulfilled' && Number.isFinite(f.value.ms) ? Math.round(Number(f.value.ms)) : undefined;
    // R5: act for me, read from the arrangement in use (the facts' `act` request, the own call, or the decision's `errand`).
    const turnRequest = requestOf(factValues), turnContinues = state.exchange ? continuesTopicOf(factValues) : undefined,
      turnActs = actForMeOf(factValues, { arrangement, act: a.status === 'fulfilled' ? a.value?.values : null, route: d.status === 'fulfilled' ? d.value.values : null });
    const rules = (r.status === 'fulfilled' ? r.value : null) ?? cachedRules;
    if (d.status === 'rejected') {
      const e = d.reason as NativeCallError;
      if (e?.code === 'cancelled') throw e;
      if (e?.code === 'guardrail-refusal') return finish({ answer: 'qwen', tier: 'apple-model', intent: 'unknown', refusal: true, reason: "Apple's guardrails declined to classify this turn; Qwen answers." });
      return finish({ answer: 'qwen', tier: 'keyword-fallback', intent: keywordIntent(text), reason: `Apple's decision failed (${String(e?.message ?? e).slice(0, 120)}); keyword rules route this turn.` });
    }
    // R5 (arrangement `intent`): `errand` is read as act for me above; the routing itself treats it as unknown.
    /* C2 (session 6B, identity routing `about-her`): a question about her is routed as locai-help and marked; it always goes
       to the deep seat (below), since Apple's model in the light seat answers who it is as itself. */
    const aboutHer = d.value.values?.intent === ABOUT_HER_INTENT;
    const v = validateTypedRoute(d.value.values?.intent === ERRAND_INTENT ? { ...d.value.values, intent: 'unknown' } : aboutHer ? { ...d.value.values, intent: 'locai-help' } : d.value.values);
    if (!v.ok) return finish({ answer: 'qwen', tier: 'apple-model', intent: 'unknown', schemaValid: false, reason: `Apple's decision did not match the schema (${v.problems[0]}); Qwen answers.` }, { decideMs: d.value.ms });
    const typed: TypedRoute = v.value;
    /* v6.8.8.3 G4: when the model abstains (intent unknown), the keyword rules' intent stands in when they have one: LocAI's
       existing typed fallback (57 of 60), not a phrase trigger, used only when the model gave no intent. Recorded. */
    const fallbackIntent = typed.intent === 'unknown' ? keywordIntent(text) : null;
    const intentFrom: 'model' | 'fallback' = fallbackIntent && fallbackIntent !== 'unknown' ? 'fallback' : 'model';
    const t: TypedRoute = { ...typed, ...(intentFrom === 'fallback' ? { intent: fallbackIntent as TypedRoute['intent'] } : {}), request: turnRequest };
    const pin = rules?.rules.find(x => x.intent === t.intent)?.pin ?? null;
    const fast = effectiveFastSet(rules);
    const light = t.fast_lane_ok && !t.needs_fresh_information && !t.needs_frontier && t.reasoning_depth === 'light';
    // v6.8.8.2 (B9, B7): Ty asked her to think harder, or asked for Qwen: the deep seat answers this turn, whatever the
    // fast lane or a pin would say (a per-turn override read by the typed decision).
    const deep = t.request === 'deeper' || t.request === 'qwen' || aboutHer;
    const answer: 'apple' | 'qwen' = deep ? 'qwen' : pin === 'qwen' || pin === 'deep' ? 'qwen' : pin === 'apple' ? 'apple' : fast.has(t.intent) && light ? 'apple' : 'qwen';
    const reason = deep ? (aboutHer ? 'A question about her (the typed decision read it): the deep seat answers, not the light seat.' : t.request === 'qwen' ? 'Ty asked for the deep brain by name (the typed decision read it): Qwen answers.' : 'Ty asked her to think harder (the typed decision read it): the deep seat answers this turn.')
      : pin === 'deep' ? `${t.intent} is pinned to the deep seat${/^Sleep pass/.test(rules?.rules.find(x => x.intent === t.intent)?.reason ?? '') ? ' by the sleep pass (it learned this from your turns; Undo is at the orb)' : ''}.`
      : pin ? `Owner pinned ${t.intent} to ${pin}.`
      : answer === 'apple' ? `${t.intent} is in the fast lane and this turn is light.`
      : t.needs_fresh_information ? 'Needs fresh information: Qwen answers through its approved tools.'
      : !fast.has(t.intent) ? `${t.intent} is not in the fast lane${rules?.rules.find(x => x.intent === t.intent)?.demoted ? ' (demoted by recorded outcomes)' : ''}.`
      : 'The turn needs more than a short answer.';
    return finish({ answer, tier: 'apple-model', intent: t.intent, fastLaneOk: t.fast_lane_ok, needsFreshInformation: t.needs_fresh_information, reasoningDepth: t.reasoning_depth, needsFrontier: t.needs_frontier, aboutTy: t.about_ty === true, request: t.request ?? 'none', ...(turnContinues !== undefined ? { continuesTopic: turnContinues } : {}), ...(turnActs ? { actForMe: true } : {}), ...(aboutHer ? { aboutHer: true } : {}), intentFrom, schemaValid: true, reason, ...(state.deskFact ? { needsDeskLook: deskLookOf(d.value.values) } : {}), ...(state.hub ? hubFieldsOf(d.value.values) : {}), ...(d.value.parts ? { decisionParts: d.value.parts } : {}), ...(command ? { command } : {}), ...(commandThen ? { commandThen } : {}), ...(commandTried ? { commandTried } : {}), ...(commandWay ? { commandRead: commandWay } : {}), ...(answersErrand ? { answersErrand: true as const } : {}) },
      { decideMs: d.value.ms, ...(d.value.parts ? { decisionParts: d.value.parts } : {}), ...(d.value.roundTripMs != null ? { roundTripMs: d.value.roundTripMs } : {}), ...(factsMs != null ? { factsMs } : {}), ...(f.status === 'rejected' ? { factsFailed: true } : {}), ...(commandMs != null ? { commandMs } : {}) });   // Gate A item 7 (C): the decision record carries the parts too
  };
}

/** v6.8.8.2 F3: one typed decision per turn, shared. The pointing ask (senses/pointingAsk.ts) asks the routing decision
 *  before it asks Ty "What are you asking about?"; the hybrid then reuses that same decision for the same turn, words and
 *  facts instead of asking Apple twice. Keyed by turn id, text and the decision's inputs; the last few are kept. */
export function sharedTurnRouter(route: TurnRouter, keep = 4): TurnRouter {
  const memo = new Map<string, Promise<RouteDecision>>();
  return (text, context, state) => {
    if (!context.currentTurnId) return route(text, context, state);
    const key = JSON.stringify([context.currentTurnId, text, state.appleReady, state.deskFact ?? '', state.hub?.fact ?? '', state.hub?.jobs ?? false, state.exchange ?? null]);
    const hit = memo.get(key);
    if (hit) return hit;
    const p = route(text, context, state);
    memo.set(key, p); p.catch(() => memo.delete(key));
    while (memo.size > keep) memo.delete(memo.keys().next().value!);
    return p;
  };
}