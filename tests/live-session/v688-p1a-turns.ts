// v6.8.8 P1a — six bounded fixes to how a turn reaches Apple. The real hybrid brain, typed router, reply gate, web-lookup
// wrapper, Apple brain and working-mode code; the models, the lookup and LocAI Senses are stand-ins. $0, no model, no network.
//
//   item 2  the current-facts reason is set after the lookup ran, from what it did (answered, web pages off, nothing found,
//           no lookup of its own); never a cause that did not happen.
//   item 3  LocAI Senses is sent TypeScript's own working line on open and on respond (it has no wording of its own).
//   item 4  Auto picks the working state from LocAI's state (a look, web passages, the decision's intent, a Hands task),
//           never from the owner's words.
//   item 5  a turn the remark rule sends to Apple carries the last exchange and no recalled memory; the record says so.
//   item 6  a hand-up's lookup asks the owner's real question. Since session 5B R4 the query writer (browser/queryWriter.ts) reads
//           his turn and the exchange before it and writes it (handUpQuestion, the look-back rule, is retired).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import { createTypedRouter, type Decide } from '../../src/utils/tai/router/router';
import { CURRENT_FACTS_SENTINEL } from '../../src/utils/tai/router/conversation';
import { withWebLookup, askFirst } from '../../src/utils/tai/browser/webLookup';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { loadWorkingMode, saveWorkingMode, workingProfileFrom, workingStateOf, workingGuidance, WORKING_MODES } from '../../src/utils/tai/workingMode';
import { packMemory } from '../../src/utils/tai/memory/packer';
import type { TurnMemory } from '../../src/utils/tai/memory/withMemory';
import type { FreshLookupOutcome, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
// v6.8.8.8 s3 (A0): the private cloud is live on deep brain first with its tools, so this test (about the on-device decision and the
// split arrangement, with the deep brain's tools off) holds that arrangement, the replay's "On-device decision first".
setArrangementForRun({ arrangement: 'split', deepTools: false });

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const AUTO = () => ({ preference: 'automatic', windowBasis: 'runtime-reported' }) as never;
const base = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
/* v6.8.8 P1b (item 3): every unrecognised turn takes the typed decision (the pre-screen and the remark rule's word lists
   are gone), so a turn reaches Apple's light answer because the decision calls it light, as Apple's decision does for
   these sentences: a short fact question it reads as not fresh, and a remark such as "Yeah, sure, go ahead." */
const LIGHT_FACT = { ...base, intent: 'quick-fact', fast_lane_ok: true, reasoning_depth: 'light' };
const LIGHT_REMARK = { ...base, intent: 'small-talk', fast_lane_ok: true, reasoning_depth: 'light' };

// Ty's 11-21 sequence (tai-mwqt6quq-gckrmc), written here: the question, Qwen's reply ending in an offer, the yes.
const CHATGPT = 'What can you tell me about the latest ChatGPT models?';
const OFFER = 'There are a few recent ones, each with different strengths. Want me to search the web for current info?';   // 6B C1: her offer asks him (a yes searches only after a reply of hers that asked)
const YES = 'Yeah, sure, go ahead.';
const WEB = 'Looking that up. Here is what the pages say [W1].';

/** Seven synthetic memories, packed as the app packs them (none is the owner's). */
const memory = (): TurnMemory => {
  const hits = Array.from({ length: 7 }, (_, i) => ({ memory: { id: `p1a-m${i}`, text: `The owner keeps synthetic item ${i} on the shelf.`, tier: 'known', kind: 'fact' }, score: 0.3 + i * 0.04 })) as never;
  return { full: packMemory(hits, 'full', 'embedding'), compact: packMemory(hits, 'compact', 'embedding'), ms: 4 };
};

type Ctx = TaiResponderContext;
type Lookup = (d: Record<string, unknown>, report?: (o: FreshLookupOutcome) => void) => Promise<string | null>;
function rig(o: { apple?: (t: string) => string; qwen?: (t: string) => string; lookup?: Lookup; noLookup?: boolean; decide?: (t: string) => Record<string, unknown> } = {}) {
  const decided: string[] = [];
  const decide: Decide = async (t) => { decided.push(t); return { values: { ...(o.decide?.(t) ?? base) }, ms: 5 }; };
  const asked = { apple: [] as Array<{ text: string; ctx: Ctx }>, qwen: [] as Array<{ text: string; ctx: Ctx }> }, lookups: Array<Record<string, unknown>> = [];
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }),
    respond: async (t: string, c: Ctx) => { asked.apple.push({ text: t, ctx: c }); const a = o.apple ? o.apple(t) : `Apple: ${t}`; c.onText?.(a); return a; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (t: string, c: Ctx) => { asked.qwen.push({ text: t, ctx: c }); const a = o.qwen ? o.qwen(t) : `Qwen: ${t}`; c.onText?.(a); return a; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    hub: null, localBrain: AUTO, qwenHeadStart: () => false, assists: false });
  const history: TaiTurnV1[] = []; let n = 0;
  const ask = async (text: string, extra: Partial<Ctx> = {}) => {
    const id = `u${++n}`, at = n * 1000, routes: Array<Record<string, unknown>> = [];
    const freshLookup: Lookup = async (d, report) => { lookups.push(d); return o.lookup ? o.lookup(d, report) : null; };
    const out = await brain.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 's', onRoute: (r: never) => { routes.push(r); }, onText: () => {}, ...(o.noLookup ? {} : { freshLookup }), ...extra } as never);
    history.push({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 } as TaiTurnV1,
      { id: `a${n}`, role: 'assistant', generatedText: out, heardText: out, delivery: 'heard', route: Object.assign({}, ...routes) } as never);   // v6.8.8.7 s4 (P10): her turn's route is kept, as the real one is (the writer reads his yes after her offer only by route.webWanted)
    return { out, route: Object.assign({}, ...routes) as Record<string, unknown> };
  };
  return { ask, asked, lookups, decided, brain, history, ready: () => brain.prepare!(new AbortController().signal) };
}

/* ── item 2: the current-facts reason says what happened ── */
await provesAsync({ ...C, id: 'v688.p1a.the_current_facts_reason_is_set_after_the_lookup_from_what_it_did', sourceRef: 'hybridBrain.respond lookUpForHandUp (no search, 6B C1) → currentFactsReason; webLookup.ts LookupResult.outcome, freshLookup(report)' }, async () => {
  const handsUp = () => CURRENT_FACTS_SENTINEL;
  // P1b: the decision calls the question light and not fresh (as it did under the old description), so Apple answers, and hands it up.
  const turn = async (lookup?: Lookup, extra: Partial<Ctx> = {}, noLookup = false) => { const r = rig({ apple: handsUp, lookup, noLookup, decide: () => LIGHT_FACT }); await r.ready(); return { ...(await r.ask('Has the capital of Australia changed this year?', extra)), r }; };
  // 6B C1: Apple's hand-up starts no search whatever the lookup could do: the deep seat answers, and the record says nothing was searched.
  for (const [label, lookup] of [['one that would answer', async (_d: Record<string, unknown>, report?: (o: FreshLookupOutcome) => void) => { report?.('answered'); return WEB; }], ['one that is off', async (_d: Record<string, unknown>, report?: (o: FreshLookupOutcome) => void) => { report?.('off'); return null; }], ['none', undefined]] as Array<[string, Lookup | undefined]>) {
    const a = await turn(lookup);
    assert.deepEqual(a.r.lookups, [], `${label}: a hand-up starts no lookup`); assert.equal(a.r.asked.qwen.length, 1, `${label}: the deep seat answered`); assert.equal(a.route.answeredBy, 'apple-then-qwen');
    assert.equal(a.route.escalationReason, "Apple handed this question up (it needs current or online facts); a hand-up starts no search (session 6B, C1), so the deep seat answered and offers to look it up if he wants.", label);
    assert.deepEqual(a.route.handUp, { by: 'apple', why: 'current-facts', web: 'none' }, `${label}: the hand-up is on the record, with no web answer`);
    assert.equal(a.r.asked.qwen[0]!.ctx.currentFactsExit, undefined, `${label}: the deep seat is not given the hand-up line`); assert.equal(a.r.asked.qwen[0]!.ctx.noLaterLine, true, `${label}: it is told nothing runs after its reply, and to offer`);
  }
  // A turn that answers from something LocAI read for it (a host read, no lookup of its own): the reason says that, not
  // "web pages are off". P1b: such a turn takes no second decision; a read that is not web page text is Apple's light turn by rule.
  const inner = await turn(undefined, { hostRead: 'Answer from this note only.' }, true);
  assert.equal(inner.route.escalationReason, 'Apple handed this question up (it needs current or online facts); this turn answers from what LocAI read for it and has no lookup of its own, so Qwen answered from the same.');
  assert.deepEqual(inner.r.decided, [], 'no typed decision for a turn that carries a read');
  // P1b (Ty's P1a answer 1): the inner turn that answers from WEB PAGES is Qwen's by rule, so Apple is never asked and
  // cannot hand a lookup's own answer up again.
  const pages = await turn(undefined, { hostRead: 'Answer from these web passages only.', hostData: { text: '[W1] Canberra.', items: [{ id: 'W1', kind: 'web-passage', revision: 'r', chars: 14, extent: 'partial' }] } as never }, true);
  assert.equal(pages.r.asked.apple.length, 0, 'Apple is not asked on the inner web turn'); assert.equal(pages.r.asked.qwen.length, 1); assert.equal(pages.route.answeredBy, 'qwen');
  assert.deepEqual([pages.route.escalationReason, pages.route.nonAnswer, pages.route.handUp], [undefined, undefined, undefined], 'so no hand-up and no escalation there');
  assert.deepEqual(pages.r.decided, []); assert.match(String(pages.route.reason), /LocAI read web pages for this turn/);
  // No answer and no report: no cause is claimed.
  const quiet = await turn(async () => null);
  assert.equal(quiet.route.escalationReason, "Apple handed this question up (it needs current or online facts); a hand-up starts no search (session 6B, C1), so the deep seat answered and offers to look it up if he wants.");
  for (const t of [quiet, inner]) assert.doesNotMatch(String(t.route.escalationReason), /web pages are off or there was nothing to look up/, 'the old guessed cause is gone');
});

/* ── item 3: one source for the working line ── */
await provesAsync({ ...C, id: 'v688.p1a.locai_senses_is_sent_typescripts_own_working_line', sourceRef: 'appleBrain open/respond { workingLine: workingGuidance(mode) }; AppleWorkingProfiles.swift places it as sent' }, async () => {
  const before = loadWorkingMode();
  const calls: Array<{ op: string; args: Record<string, unknown> }> = [];
  const brain = createAppleBrain({ invoke: (async (_a: string, _m: string, op: string, args: Record<string, unknown>) => {
    calls.push({ op, args });
    const result = op === 'availability' ? { state: 'available' } : op === 'respond' ? { text: 'ok', ttftMs: 1, totalMs: 2, chars: 2, estTokens: 1, prewarmed: false, turn: 1, compacted: false, overflowEvents: 0 } : {};
    return { result, receipt: { resultClass: 'ok', osBuild: 'x', ms: 1 } };
  }) as never });
  try {
    saveWorkingMode('auto');
    await brain.respond('How does a compressor work?', { turnIndex: 1, toolScope: 'none' });
    await brain.respond('And the next part?', { turnIndex: 2, toolScope: 'none', routeIntent: 'planning' });
    const open = calls.find(c => c.op === 'open')!, sent = calls.filter(c => c.op === 'respond');
    assert.equal(open.args.workingLine, workingGuidance('conversation'), 'the session opens with the app’s own conversation line');
    assert.deepEqual(sent.map(c => [c.args.workingMode, c.args.workingLine]), [['conversation', workingGuidance('conversation')], ['planning', workingGuidance('planning')]]);
    for (const c of sent) assert.doesNotMatch(String(c.args.workingLine), /Permissions, tools, egress and communication style are unchanged|General web research/, 'the drifted Swift sentences are not in the line');
  } finally { await brain.close!(); saveWorkingMode(before); }
});

/* ── item 4: the working state from LocAI's state ── */
proves({ ...C, id: 'v688.p1a.auto_picks_the_working_state_from_state_never_words', sourceRef: 'workingMode.ts workingProfileFrom, workingStateOf; hands/taskContext.ts handsTaskState' }, () => {
  const auto = (s: Parameters<typeof workingProfileFrom>[0]) => workingProfileFrom(s, 'auto');
  assert.equal(auto({ look: true }), 'inspection'); assert.equal(auto({ webPassages: true }), 'research'); assert.equal(auto({ intent: 'planning' }), 'planning');
  assert.equal(auto({ hands: 'running' }), 'execution'); assert.equal(auto({ hands: 'finished' }), 'verification'); assert.equal(auto({}), 'conversation');
  assert.equal(auto({ intent: 'advice' }), 'conversation', 'another intent is conversation');
  assert.equal(auto({ look: true, webPassages: true, intent: 'planning', hands: 'running' }), 'inspection', 'a look comes first');
  // Ty's pinned choice wins over every state.
  for (const m of WORKING_MODES) if (m.value !== 'auto') assert.equal(workingProfileFrom({ look: true, hands: 'running' }, m.value), m.value);
  // From the turn's context: a desk-look turn, web passages supplied, the decision's intent. Words carry nothing.
  assert.equal(auto(workingStateOf({ lookFirst: true })), 'inspection');
  assert.equal(auto(workingStateOf({ hostData: { items: [{ kind: 'web-passage' }] } })), 'research');
  assert.equal(auto(workingStateOf({ hostData: { items: [{ kind: 'shelf-passage' }, { kind: 'hands-task' }] } })), 'conversation', 'not web passages');
  assert.equal(auto(workingStateOf({ routeIntent: 'planning' })), 'planning');
  assert.equal(auto(workingStateOf({}, { look: true })), 'inspection'); assert.equal(auto(workingStateOf({}, { hands: 'finished' })), 'verification');
});
await provesAsync({ ...C, id: 'v688.p1a.the_apple_brain_reads_state_for_the_working_mode', sourceRef: 'appleBrain.reply workingProfileFrom(workingStateOf(context, { hands }))' }, async () => {
  const before = loadWorkingMode();
  const modes: unknown[] = [];
  const brain = createAppleBrain({ invoke: (async (_a: string, _m: string, op: string, args: Record<string, unknown>) => {
    if (op === 'respond') modes.push(args.workingMode);
    const result = op === 'availability' ? { state: 'available' } : op === 'respond' ? { text: 'ok', ttftMs: 1, totalMs: 2, chars: 2, estTokens: 1, prewarmed: false, turn: 1, compacted: false, overflowEvents: 0 } : {};
    return { result, receipt: { resultClass: 'ok', osBuild: 'x', ms: 1 } };
  }) as never });
  try {
    saveWorkingMode('auto');
    // The old keyword list's own words, with no state: conversation every time.
    for (const words of ['Plan a trip and find parking', 'Check the result of the booking', 'Did it work? Verify the result']) await brain.respond(words, { turnIndex: 1, toolScope: 'none' });
    await brain.respond('Tell me more', { turnIndex: 2, toolScope: 'none', routeIntent: 'planning' });
    await brain.respond('What does this say?', { turnIndex: 3, toolScope: 'none', hostRead: 'Answer from these passages.', hostData: { text: 'x', items: [{ id: 'W1', kind: 'web-passage', revision: 'r', chars: 1, extent: 'partial' }] } });
    assert.deepEqual(modes, ['conversation', 'conversation', 'conversation', 'planning', 'research']);
    saveWorkingMode('verification');
    await brain.respond('Plan a trip', { turnIndex: 4, toolScope: 'none', routeIntent: 'planning' });
    assert.equal(modes.at(-1), 'verification', 'Ty’s pinned choice');
  } finally { await brain.close!(); saveWorkingMode(before); }
});
await provesAsync({ ...C, id: 'v688.p1a.the_hybrid_passes_the_decisions_intent_to_the_answering_model', sourceRef: 'hybridBrain.respond: context.routeIntent = decision.intent' }, async () => {
  const decide: Decide = async () => ({ values: { ...base, intent: 'planning' }, ms: 5 });
  const asked: Ctx[] = [];
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (t: string, c: Ctx) => { asked.push(c); return `Qwen: ${t}`; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), respond: async () => 'Apple' } as never,
    route: createTypedRouter({ decide, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null, localBrain: AUTO, qwenHeadStart: () => false, assists: false });
  await brain.prepare!(new AbortController().signal);
  await brain.respond('What makes a minor chord progression sound sad to the listener', { turnIndex: 1, currentTurnId: 'u1', sessionId: 's', onRoute: () => {} } as never);
  assert.equal(asked.at(-1)?.routeIntent, 'planning');
});

/* ── item 5: a remark answers the last reply, not long-term memory ── */
await provesAsync({ ...C, id: 'v688.p1a.a_remark_carries_the_last_exchange_and_no_recalled_memory', sourceRef: 'hybridBrain.respond: after a turn Qwen answered, a turn the typed decision gives to Apple → remarkRule; context.memory discarded, route.memory { recalled: 0, withheld }' }, async () => {
  const NICE = 'Nice, I like that.';
  const r = rig({ qwen: t => (t === CHATGPT ? OFFER : `Qwen: ${t}`), decide: t => (t === NICE ? LIGHT_REMARK : base) }); await r.ready();
  const first = await r.ask(CHATGPT, { memory: memory() });
  assert.equal(first.out, OFFER);
  const appleBefore = r.asked.apple.length;   // P1b: Apple's light answer begun alongside the first turn's decision, dropped unheard
  const t = await r.ask(NICE, { memory: memory() });
  assert.equal(r.asked.apple.length, appleBefore + 1, 'the decision called it a remark after Qwen’s answer, so Apple answered it');
  assert.deepEqual(r.decided, [CHATGPT, NICE], 'by the typed decision, not a word list'); assert.equal(t.route.answeredBy, 'apple'); assert.equal(t.route.preScreen, 'follow-up');
  const ctx = r.asked.apple.at(-1)!.ctx;
  assert.equal(ctx.memory, undefined, 'no recalled memory list');
  const last = [...(ctx.history ?? [])].slice(-2).map(x => x.role === 'user' ? x.text : (x as { generatedText?: string }).generatedText);
  assert.deepEqual(last, [CHATGPT, OFFER], 'the conversation’s last exchange is carried');
  assert.deepEqual(t.route.memory, { recalled: 0, basis: 'embedding', ms: 4, ids: [], scores: [], withheld: { count: 7, reason: 'remark' } }, 'the record says 0 and why');
  // Every other turn keeps its memory: the first turn (Qwen) had it.
  assert.ok(r.asked.qwen[0].ctx.memory, 'a non-remark turn keeps its recalled memory');
  const s = rig(); await s.ready();
  await s.ask('Thanks.', { memory: memory() });   // a light turn LocAI's own rule sent to Apple, not a remark after Qwen's answer
  assert.ok(s.asked.apple[0].ctx.memory, 'not a remark: memory unchanged');
  // Nor is a turn the decision gives to Apple when nothing of Qwen's came before it: it keeps its recalled memory.
  const l = rig({ decide: () => LIGHT_REMARK }); await l.ready();
  const lone = await l.ask('I painted the fence blue.', { memory: memory() });
  assert.equal(lone.route.answeredBy, 'apple'); assert.ok(l.asked.apple.at(-1)!.ctx.memory, 'a light turn that is not a follow-up keeps its memory');
  assert.equal((lone.route.memory as { withheld?: unknown } | undefined)?.withheld, undefined);
});

/* ── item 6: a hand-up's lookup asks the owner's real question ── */
await provesAsync({ ...C, id: 'v688.p1a.tys_go_ahead_looks_up_the_chatgpt_question', sourceRef: 'withWebLookup(hybridBrain) → his yes after her asking offer → freshLookup({ fromExchange, herAsked }) → writeQuery (Apple: restricted, exchange; kind yes) → askFirst (restricted)' }, async () => {
  // Ty's 11-21 sequence. The conversation holds a private-source fact (a Mail turn), so LocAI asks first and shows the query:
  // the restricted path is unchanged, and it is where the query can be read without a network.
  // P1b: the decision reads "Yeah, sure, go ahead." as a light remark (so Apple answers it after Qwen's offer, and hands it up).
  const r = rig({ apple: () => CURRENT_FACTS_SENTINEL, qwen: t => (t === CHATGPT ? OFFER : `Qwen: ${t}`), decide: t => (t === YES ? LIGHT_REMARK : t === CHATGPT ? { ...base, intent: 'news', needs_fresh_information: true } : base) }); await r.ready();
  // v6.8.8.7 s4 (P10): her offer is her reply on a turn that wanted the web and got none (route.webWanted): the question is decided fresh and no page answered it.
  // R4: the query writer is Apple's typed call; scripted here, it reads his yes with the exchange before it and writes the subject.
  const writerPrompts: string[] = [];
  setNativeTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input), json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (path.endsWith('/tai/native/consent')) return json({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
    if (path.endsWith('/tai/native/invoke')) {
      const b = JSON.parse(String(init?.body)); if (b.module !== 'appleModel' || b.op !== 'decide' || b.args?.schema?.name !== 'TaiSearchQuery') return json({ code: 'not-scripted' });
      writerPrompts.push(String(b.args.prompt));
      return new Response(JSON.stringify({ t: 'result', result: { values: { search: true, asks: 'yes', query: 'latest ChatGPT models' } }, receipt: {} }) + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    }
    return json({});
  }) as typeof fetch);
  try {
  await r.ask(CHATGPT);
  r.history[0] = { ...r.history[0], restrictedSources: ['mail'] } as TaiTurnV1;
  const wrapped = withWebLookup(r.brain);
  const routes: Array<Record<string, unknown>> = [], shown: string[] = [];
  const out = await wrapped.respond(YES, { turnIndex: 2, history: [...r.history], currentTurnId: 'u2', sessionId: 's-p1a', onRoute: (x: never) => { routes.push(x); }, onText: d => { shown.push(d); } } as never);
  assert.equal(out, askFirst('latest ChatGPT models'), 'the query is the one the writer wrote from the ChatGPT question, not "Yeah, sure, go ahead"');
  assert.ok(!out.includes(YES.replace(/\.$/, '')));
  const route = Object.assign({}, ...routes) as { query?: { by?: string; outcome?: string; used?: string } };
  assert.deepEqual([route.query?.by, route.query?.outcome], ['apple', 'search'], '6B C1: a conversation that holds private-source facts is written on the Mac, not by the private cloud');
  assert.ok(writerPrompts.length >= 1 && writerPrompts.every(p => p.includes(CHATGPT) && p.includes(OFFER) && p.includes(YES)), 'the writer read his yes with his question and her offer before it');
  } finally { setNativeTransportForTests(null); }
});

finishEvidenceSuite('v6.8.8 P1a: how a turn reaches Apple');
