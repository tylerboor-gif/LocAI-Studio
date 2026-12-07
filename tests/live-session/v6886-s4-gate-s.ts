// v6.8.8.6 session 4, Gate S — a hold is never silence (S2), the Hands projection follows a live task (S3), one proposal per
// subject with newer evidence merged (S4), a heard-word line in the persona (S5). Real modules: holdLineText, sayHold with a
// scripted writer, the hybrid brain with a scripted decision, the Apple speech adapter against a scripted LocAI Voice, the
// analyst store with an in-memory backing, renderPersona. Every time is a scripted offset; nothing reads today's date. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { holdLineText, sayHold, HOLD_LINE_WRITE_MS } from '../../src/utils/tai/floor/holdLine';
import { REQUEST_FIELD, REQUEST_WORDINGS, LIVE_REQUEST_WORDING } from '../../src/utils/tai/router/intents';
import { createHybridBrain, type RouteDecision } from '../../src/utils/tai/brains/hybridBrain';
import type { TurnRouter } from '../../src/utils/tai/router/router';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiSessionEvent, TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { createAppleSpeechAdapter, LATE_JOIN_MS, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { resetVoiceReadinessForTests } from '../../src/utils/tai/voiceReadiness';
import { DUMMY_PARKING, HandsPilot } from '../../src/utils/tai/hands/pilot';
import { withHandsTaskContext, handsTaskOpen } from '../../src/utils/tai/hands/taskContext';
import { aboutOf, mergeEvidence, openProposals, type Finding } from '../../src/utils/tai/analyst/finding';
import { findingsNow, foldSameSubject, loadAnalyst, setAnalystBackingForTests, writeFinding, isKnown, type AnalystState } from '../../src/utils/tai/analyst/store';
import { renderPersona, HEARD_WORD_LINE } from '../../src/utils/tai/persona';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realSetTimeout = globalThis.setTimeout;
const sleep = (ms: number) => new Promise<void>(r => realSetTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 4000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };

/* ── S2: holdLineText ── */
proves({ ...C, id: 'v6886.s4s.s2_hold_line_text_cleans_one_short_line', sourceRef: 'floor/holdLine.ts holdLineText' }, () => {
  assert.equal(holdLineText('Waiting for you.'), 'Waiting for you.');
  assert.equal(holdLineText('"Take your time"'), 'Take your time.', 'quotes off, a stop added');
  assert.equal(holdLineText('I am here. And then some more words after it.'), 'I am here.', 'the first sentence only');
  assert.equal(holdLineText('**Go ahead** `now`!'), 'Go ahead now!', 'markup off');
  assert.equal(holdLineText('  Still   here \n please  '), 'Still here please.', 'spaces folded');
  const long = holdLineText('w'.repeat(300))!; assert.ok(long.length <= 61, `bounded: ${long.length}`);
  assert.equal(holdLineText(''), null); assert.equal(holdLineText('   '), null); assert.equal(holdLineText('x'), null, 'one character is not a line');
});

/* ── S2: sayHold, each outcome ── */
const mkCtx = (extra: Record<string, unknown> = {}) => {
  const said: string[] = [], routes: Array<Record<string, any>> = [];
  const context = { turnIndex: 1, onText: (t: string) => said.push(t), onRoute: (r: Record<string, any>) => routes.push(r), ...extra } as unknown as TaiResponderContext;
  return { context, said, routes };
};
await provesAsync({ ...C, id: 'v6886.s4s.s2_say_hold_each_outcome', sourceRef: 'floor/holdLine.ts sayHold' }, async () => {
  assert.equal(HOLD_LINE_WRITE_MS, 1500);
  // said: the writer gets his words, the line goes to onRoute (host status) and then onText, once.
  const a = mkCtx(); let wrote = '';
  const r = await sayHold(a.context, 'hang on, let me think', { write: async (said) => { wrote = said; return 'Take your time.'; } });
  assert.deepEqual(r, { line: 'Take your time.', outcome: 'said' }); assert.equal(wrote, 'hang on, let me think');
  assert.deepEqual(a.said, ['Take your time.']);
  assert.deepEqual(a.routes, [{ host: { kind: 'status', leadChars: 'Take your time.'.length }, holdLine: 'said' }], 'marked as LocAI host text, and the outcome');
  // not-written: the writer returns nothing, or throws.
  const b = mkCtx(); assert.deepEqual(await sayHold(b.context, 'wait', { write: async () => null }), { line: '', outcome: 'not-written' }); assert.deepEqual(b.said, []); assert.deepEqual(b.routes, []);
  const b2 = mkCtx(); assert.deepEqual(await sayHold(b2.context, 'wait', { write: async () => { throw new Error('model down'); } }), { line: '', outcome: 'not-written' });
  // not-written: a writer that never resolves, with a small writeMs; its signal is aborted.
  const c = mkCtx(); let sig: AbortSignal | null = null;
  const t0 = Date.now();
  assert.deepEqual(await sayHold(c.context, 'wait', { write: (_s, signal) => { sig = signal; return new Promise<string | null>(() => {}); }, writeMs: 30 }), { line: '', outcome: 'not-written' });
  assert.ok(Date.now() - t0 < 1000, 'it did not wait for the writer'); assert.equal(sig!.aborted, true, 'the writer is stopped'); assert.deepEqual(c.said, []);
  // already-said: a turn that resumed a hold; the writer is not asked.
  let asked = 0; const w = async () => { asked++; return 'Again.'; };
  const d = mkCtx({ resumedHold: true }); assert.deepEqual(await sayHold(d.context, 'wait', { write: w }), { line: '', outcome: 'already-said' });
  // unsettled: LocAI Voice has not settled the turn.
  const e = mkCtx({ turnSettled: false }); assert.deepEqual(await sayHold(e.context, 'wait', { write: w }), { line: '', outcome: 'unsettled' });
  // no-voice: nothing to say it to.
  const f = mkCtx({ onText: undefined }); assert.deepEqual(await sayHold(f.context, 'wait', { write: w }), { line: '', outcome: 'no-voice' });
  assert.equal(asked, 0, 'none of those three asked the writer');
  // a settled turn (true) is written.
  const g = mkCtx({ turnSettled: true }); assert.equal((await sayHold(g.context, 'wait', { write: async () => 'Here.' })).outcome, 'said');
  // The turn is aborted while the line is being written: not said.
  const ac = new AbortController(); const h = mkCtx({ signal: ac.signal });
  const hp = sayHold(h.context, 'wait', { write: () => new Promise<string | null>(res => realSetTimeout(() => res('Late.'), 20)), writeMs: 500 }); ac.abort();
  assert.equal((await hp).outcome, 'not-written'); assert.deepEqual(h.said, []);
});

/* ── S2: the hybrid brain's hold path ── */
const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [] as string[], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {},
  respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Apple answered.'); return 'Apple answered.'; } };
const deepModel = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Deep answer.'); return 'Deep answer.'; } };
const hybridWith = (route: TurnRouter, holdLine?: ((said: string, signal: AbortSignal) => Promise<string | null>) | null) =>
  createHybridBrain({ qwen: deepModel as never, apple: apple as never, route, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, ...(holdLine !== undefined ? { holdLine } : {}) });
const hold = (extra: Partial<RouteDecision> = {}): RouteDecision => ({ decisionId: 'd1', answer: 'apple', tier: 'apple-model', reason: 'test', intent: 'small-talk', request: 'hold', ...extra } as RouteDecision);
async function ask(brain: TaiResponder, text: string, extra: Record<string, unknown> = {}) {
  await brain.prepare!(new AbortController().signal);
  const routes: TaiTurnRoute[] = [], texts: string[] = [];
  const out = await brain.respond(text, { turnIndex: 2, history: [], currentTurnId: 'u2', sessionId: 's', onRoute: (r: TaiTurnRoute) => routes.push(r), onText: (t: string) => texts.push(t), ...extra } as never);
  return { out, texts, route: Object.assign({}, ...routes) as Record<string, any> };
}
await provesAsync({ ...C, id: 'v6886.s4s.s2_a_hold_says_the_written_line_once', sourceRef: 'hybridBrain.ts hold branch → sayHold; settle(line)' }, async () => {
  let writes = 0;
  const r = await ask(hybridWith(async () => hold(), async () => { writes++; return 'Take your time.'; }), 'Hold on, let me finish.');
  assert.equal(r.out, 'Take your time.', 'the turn settles with her line, not an empty reply'); assert.deepEqual(r.texts, ['Take your time.'], 'said once'); assert.equal(writes, 1);
  assert.equal(r.route.request, 'hold'); assert.equal(r.route.answeredBy, 'none'); assert.equal(r.route.holdLine, 'said');
  assert.deepEqual(r.route.host, { kind: 'status', leadChars: 'Take your time.'.length });
  assert.doesNotMatch(String(r.route.reason), /had not finished/, 'the reason no longer says a hold is "had not finished"');
  assert.ok(!r.texts.includes('Apple answered.') && !r.texts.includes('Deep answer.'), 'no answer was spoken');
  // A turn that already resumed a hold: silent, and the route says why.
  let again = 0;
  const s = await ask(hybridWith(async () => hold(), async () => { again++; return 'Again.'; }), 'Hold on.', { resumedHold: true });
  assert.equal(s.out, ''); assert.deepEqual(s.texts, []); assert.equal(again, 0); assert.equal(s.route.holdLine, 'already-said');
  // An unsettled turn.
  const u = await ask(hybridWith(async () => hold(), async () => 'Nope.'), 'Hold on.', { turnSettled: false });
  assert.equal(u.out, ''); assert.deepEqual(u.texts, []); assert.equal(u.route.holdLine, 'unsettled');
  // A writer that returns nothing.
  const n = await ask(hybridWith(async () => hold(), async () => null), 'Hold on.');
  assert.equal(n.out, ''); assert.deepEqual(n.texts, []); assert.equal(n.route.holdLine, 'not-written');
});
await provesAsync({ ...C, id: 'v6886.s4s.s2_a_silent_hold_brain_records_no_voice', sourceRef: 'hybridBrain.ts opts.holdLine null → silent, route holdLine' }, async () => {
  const r = await ask(hybridWith(async () => hold(), null), 'Hold on, let me finish.');
  assert.equal(r.out, ''); assert.deepEqual(r.texts, []); assert.equal(r.route.holdLine, 'no-voice'); assert.equal(r.route.request, 'hold'); assert.equal(r.route.answeredBy, 'none');
});

/* ── S2 / 4B Gate Q: the decision field's text is the live wording; rewritten in 5B Gate R (R7: n1a live; n1 and n1b retired; n1c and n1d candidates) ── */
proves({ ...C, id: 'v6886.s4s.s2_the_request_field_is_the_live_wording', sourceRef: 'router/intents.ts REQUEST_FIELD, REQUEST_WORDINGS, LIVE_REQUEST_WORDING (the model\'s own input); rewritten in 5B Gate R (n1 and n1b retired)' }, () => {
  assert.equal(LIVE_REQUEST_WORDING, 'n1a', 'n1a won Ty\'s route-1 on ee3c34dc (22 of 24) and is live');
  assert.equal(REQUEST_FIELD.description, REQUEST_WORDINGS[LIVE_REQUEST_WORDING]);
  assert.deepEqual(Object.keys(REQUEST_WORDINGS), ['n1a', 'n1c', 'n1d', 'n1k', 'n1s'], 'n1 and n1b are retired; n1c, n1d, n1k and n1s are the candidates');
  // n1a is character for character the description it was when route-1 measured it (no git history is read, so a shallow clone passes).
  const N1A_AT_ROUTE1 = `What Ty asks of Tia besides an answer. none: he asks a question, asks for something, tells her something or thanks her, and wants her reply; almost every message is none. hold: the message asks her for a moment before she answers, because he wants to think or will say more, and asks nothing else. resume: the whole message only asks her to go on with what she was saying or had offered to say. deeper: he asks her to think harder about it. qwen: he asks for Qwen, the local model. waiting: he asks to see or hear what she is keeping for him: ideas, changes and finished work. His own waiting, someone else's, or a question about something she said is none. save: he asks her to save this conversation, notes, a plan or a write-up.`;
  assert.equal(REQUEST_WORDINGS.n1a, N1A_AT_ROUTE1, 'n1a equals the description route-1 measured');
  // The candidates change only how hold and waiting are described: n1a's none, resume, deeper, qwen and save sentences are in each, word for word.
  const n1a = REQUEST_WORDINGS.n1a;
  const none = n1a.slice(n1a.indexOf('none:'), n1a.indexOf(' hold:')), resume = n1a.slice(n1a.indexOf('resume:'), n1a.indexOf(' deeper:'));
  assert.ok(none.startsWith('none: he asks a question') && resume.startsWith('resume: the whole message'), 'the premise: those are n1a\'s sentences');
  for (const w of ['n1c', 'n1d'] as const) {
    const t = REQUEST_WORDINGS[w];
    assert.notEqual(t, n1a, `${w} must differ from n1a`);
    assert.ok(t.includes(none), `${w} keeps n1a's none sentence`); assert.ok(t.includes(resume), `${w} keeps n1a's resume sentence`);
    assert.ok(t.includes('deeper: he asks her to think harder about it. qwen: he asks for Qwen, the local model.'), `${w} keeps deeper and qwen`);
    assert.ok(t.includes('save: he asks her to save this conversation, notes, a plan or a write-up.'), `${w} keeps save`);
    assert.doesNotMatch(t, /hold: the message asks her for a moment before she answers, because he wants to think or will say more, and asks nothing else\. resume/, `${w} describes hold in its own words`);
  }
  assert.notEqual(REQUEST_WORDINGS.n1c, REQUEST_WORDINGS.n1d, 'the two candidates differ from each other');
  // 6B C3: n1k and n1s keep n1a's sentences outside the keep or save sentence (the whole of n1a around it is checked in 5B's route test).
  for (const w of ['n1k', 'n1s'] as const) { const t = REQUEST_WORDINGS[w]; assert.notEqual(t, n1a, `${w} differs from n1a`); assert.ok(t.includes(none), `${w} keeps n1a's none sentence`); assert.ok(t.includes(resume), `${w} keeps n1a's resume sentence`); }
  for (const w of Object.values(REQUEST_WORDINGS)) { assert.match(w, /hold: /); assert.match(w, /resume: /); assert.match(w, /none: /); assert.match(w, /waiting: /); }
});

/* ── S2: the adapter joins his next words to a held turn whose line is audible ── */
let push: (e: HelperEvent) => void = () => {};
const commands: Array<Record<string, unknown>> = [];
const playing = new Set<string>();
let skew = 0;
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      commands.push({ ...b });
      if (b.cmd === 'hello') realSetTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true, turnBoundary: 1 }), 1);
      if (b.cmd === 'start') realSetTimeout(() => push({ type: 'micStarted' }), 1);
      if (b.cmd === 'speak' || b.cmd === 'ackSpeak') {
        const id = String(b.utteranceId), isAck = id.endsWith('-ack');
        playing.add(id); realSetTimeout(() => push({ type: 'ttsStarted', utteranceId: id }), 1);
        realSetTimeout(() => { if (playing.delete(id)) push({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: String(b.text), heardMs: 5 }); }, isAck ? 120 : 60);
      }
      if (b.cmd === 'interrupt') for (const id of [...playing]) { playing.delete(id); push({ type: 'ttsEnded', utteranceId: id, completed: false, heardText: '', heardMs: 0 }); }
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
const asked: string[] = [], ctxs: TaiResponderContext[] = [];
const HOLD_LINE = 'Take your time.', FULL = 'Sure, I can look into that for you and tell you what I find.';
const responder: TaiResponder = { source: 'fixture', label: 'scripted', streaming: true, async respond(text, ctx) {
  asked.push(text); ctxs.push(ctx);
  if (asked.length === 1) { ctx.onRoute?.({ request: 'hold', answeredBy: 'none', tier: 'apple-model', reason: 'scripted' } as TaiTurnRoute); ctx.onText?.(HOLD_LINE); return HOLD_LINE; }
  ctx.onText?.(FULL); return FULL; } };
const events: TaiSessionEvent[] = [];
const timing = { closedOn: 'final' as const, partialTurnDelayMs: 2200, finalTurnDelayMs: 1400, appliedRevision: 1, pending: false };
const finalEv = (id: string, text: string): HelperEvent => ({ type: 'final', turnId: id, text, provisional: false, timing });
async function session() {
  commands.length = 0; events.length = 0; playing.clear(); asked.length = 0; ctxs.length = 0; skew = 0; resetVoiceReadinessForTests();
  const c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder, now: () => Date.now() + skew, speechTimeoutMs: 3000 }) }, observe: e => events.push(e) } as never);
  await c.start('apple-local'); await sleep(10);
  return c;
}
const bodySpeaks = () => commands.filter(x => (x.cmd === 'speak' || x.cmd === 'ackSpeak') && !String(x.utteranceId).endsWith('-ack'));
const users = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'user') as unknown as Array<{ text: string }>;
const PART1 = 'could you add milk to the', PART2 = 'shopping list for tomorrow';
await provesAsync({ ...C, id: 'v6886.s4s.s2_a_held_turn_with_a_spoken_line_still_joins_his_next_words', sourceRef: 'appleSpeechAdapter.ts continuesTurn (heldAt + audibleAt: while the line plays and within LATE_JOIN_MS of its end)' }, async () => {
  assert.equal(LATE_JOIN_MS, 4000);
  // While the line has just ended (within LATE_JOIN_MS): joined, asked once more with both parts, resumedHold.
  let c = await session();
  push({ type: 'partial', turnId: 'apple-u1', text: PART1 }); push(finalEv('apple-u1', PART1));
  await until(() => bodySpeaks().length === 1, 'her hold line was spoken'); assert.equal(bodySpeaks()[0]!.text, HOLD_LINE);
  await sleep(120);   // the line has ended (60 ms scripted)
  push({ type: 'partial', turnId: 'apple-u2', text: PART2 }); push(finalEv('apple-u2', PART2));
  await until(() => asked.length === 2, 'asked once more', 4000);
  assert.deepEqual(asked, [PART1, `${PART1} ${PART2}`]); assert.equal((ctxs[1] as { resumedHold?: boolean }).resumedHold, true);
  assert.equal(users(c).length, 1, 'one user turn'); await c.stop();
  // Past LATE_JOIN_MS after the line ended: his words are a turn of their own, not joined.
  c = await session();
  push({ type: 'partial', turnId: 'apple-u1', text: PART1 }); push(finalEv('apple-u1', PART1));
  await until(() => bodySpeaks().length === 1, 'her hold line was spoken'); await sleep(120);
  skew += LATE_JOIN_MS + 2000;
  push({ type: 'partial', turnId: 'apple-u2', text: PART2 }); push(finalEv('apple-u2', PART2));
  await until(() => asked.length === 2, 'asked', 4000);
  assert.equal(asked[1], PART2, 'his later words stand alone'); assert.notEqual((ctxs[1] as { resumedHold?: boolean }).resumedHold, true);
  assert.equal(users(c).length, 2); await c.stop();
});

/* ── S3: the Hands projection follows a live task, never his words ── */
await provesAsync({ ...C, id: 'v6886.s4s.s3_no_live_task_adds_nothing_a_started_task_still_does', sourceRef: 'hands/taskContext.ts handsTaskOpen / withHandsTaskContext' }, async () => {
  const question = 'What are 3 items I should pack first for the trip? Any parking or booking I should know about?';
  const plainCtx = () => ({ turnIndex: 1, onRoute: () => {} }) as unknown as TaiResponderContext;
  assert.equal(handsTaskOpen(), false, 'nothing started');
  const none = plainCtx();
  assert.equal(await withHandsTaskContext(question, none, 'qwen'), none, 'OLD: "trip", "parking" and "booking" added the projection; now the very same context');
  assert.equal(none.hostData, undefined);
  const NOW = Date.UTC(2027, 0, 11, 12, 0, 0);
  let saved: string | undefined;
  const p = new HandsPilot({ read: async () => saved, write: async v => { saved = v; }, now: () => NOW, execute: async () => ({ id: 'FAKE', terms: {} }) as never, observeOutcome: async () => null });
  try {
    await p.open(); await p.startSimulation('standard', true); await p.inspect('payment', DUMMY_PARKING);
    assert.equal(handsTaskOpen(), true, 'a started pilot is a live task');
    const routes: Array<Record<string, any>> = [];
    const live = await withHandsTaskContext('Tell me a joke about cats.', { turnIndex: 1, onRoute: r => routes.push(r as Record<string, any>) } as TaiResponderContext, 'qwen');
    assert.ok(live.hostData!.items.some(i => i.kind === 'hands-task'), 'live task: the projection is added whatever he said');
    live.onRoute?.({ answeredBy: 'qwen', reason: 'fixture' } as never); assert.ok(routes[0]!.restrictedSources.includes('hands'), 'and the reply is marked Hands');
    const trip = await withHandsTaskContext(question, plainCtx(), 'qwen');
    assert.ok(trip.hostData!.items.some(i => i.kind === 'hands-task'), 'live task and a trip sentence: still added');
  } finally { p.dispose(); }
  // The task is no longer live (the pilot is gone) but its record is still in storage: not projected into ordinary turns.
  assert.equal(handsTaskOpen(), false, 'a task only in storage is not open');
  const after = plainCtx();
  assert.equal(await withHandsTaskContext(question, after, 'qwen'), after, 'a task kept only in storage is not projected');
});

/* ── S4: one proposal per subject, newer evidence merged ── */
const T0 = Date.parse('2027-02-03T10:00:00Z');
const SHA_A = 'a1'.repeat(20), SHA_B = 'b2'.repeat(20), SHA_C = 'c3'.repeat(20);
const commitEv = (sha: string, ms: number) => ({ kind: 'commit' as const, ref: sha, title: `Commit ${sha.slice(0, 7)}`, date: new Date(ms).toISOString() });
const issueEv = { kind: 'issue' as const, ref: '102', title: 'Issue 102', date: new Date(T0).toISOString() };
const prop = (id: string, o: Partial<Finding> = {}): Finding => ({ id, subject: 'cleanup', kind: 'issue-addressed', code: 'addressed', createdAt: T0, state: 'open', title: `Issue #102 may already be done (${id})`, summary: `Made up: ${id}`, evidence: [issueEv, commitEv(SHA_A, T0)] as never, actions: ['dismiss'], ...o } as Finding);
let mem: string | null = null;
const freshStore = async (seed?: AnalystState) => { mem = seed ? JSON.stringify(seed) : null; setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } }); await loadAnalyst(); };

proves({ ...C, id: 'v6886.s4s.s4_a_legacy_addressed_id_names_its_issue', sourceRef: 'analyst/finding.ts aboutOf' }, () => {
  assert.equal(aboutOf({ id: `addressed:#102@${SHA_A}` }), 'issue:#102', 'a legacy id with no `about`');
  assert.equal(aboutOf({ id: `addressed:#102@${SHA_B}` }), 'issue:#102');
  assert.equal(aboutOf({ id: `addressed:#102@${SHA_A}`, about: 'issue:#7' }), 'issue:#7', 'a written `about` wins');
  assert.equal(aboutOf({ id: 'dup:x' }), 'dup:x', 'any other id is its own subject'); assert.equal(aboutOf({ id: 'addressed:#x@sha' }), 'addressed:#x@sha');
});
proves({ ...C, id: 'v6886.s4s.s4_merge_evidence_adds_newer_evidence_once', sourceRef: 'analyst/finding.ts mergeEvidence' }, () => {
  const into = prop(`addressed:#102@${SHA_A}`, { createdAt: T0 });
  const newer = prop(`addressed:#102@${SHA_B}`, { createdAt: T0 + 5000, summary: 'Newer summary', evidence: [issueEv, commitEv(SHA_B, T0 + 5000)] as never });
  const m = mergeEvidence(into, newer)!;
  assert.deepEqual(m.evidence.map(e => `${e.kind}:${e.ref}`), ['issue:102', `commit:${SHA_B}`, `commit:${SHA_A}`], 'newer first, each piece once');
  assert.equal(m.id, into.id); assert.equal(m.state, 'open'); assert.equal(m.createdAt, T0); assert.equal(m.summary, 'Newer summary'); assert.equal(m.updatedAt, T0 + 5000); assert.equal(m.about, 'issue:#102');
  assert.equal(mergeEvidence(m, newer), null, 'nothing new: null'); assert.equal(mergeEvidence(into, into), null);
  assert.equal(into.evidence.length, 2, 'the input is not changed');
});
await provesAsync({ ...C, id: 'v6886.s4s.s4_write_finding_merges_newer_evidence_into_the_open_proposal', sourceRef: 'analyst/store.ts writeFinding' }, async () => {
  await freshStore();
  const first = prop(`addressed:#102@${SHA_A}`, { createdAt: T0 }), second = prop(`addressed:#102@${SHA_B}`, { createdAt: T0 + 1000, evidence: [issueEv, commitEv(SHA_B, T0 + 1000)] as never });
  assert.equal(await writeFinding(first), true);
  assert.equal(await writeFinding(second), false, 'not a second proposal');
  const mine = findingsNow().filter(f => f.subject === 'cleanup'); assert.equal(mine.length, 1);
  assert.equal(mine[0]!.id, first.id); assert.ok(mine[0]!.evidence.some(e => e.ref === SHA_B) && mine[0]!.evidence.some(e => e.ref === SHA_A), 'both commits are evidence');
  assert.equal(mine[0]!.updatedAt, T0 + 1000);
  assert.equal(isKnown(JSON.parse(mem!) as AnalystState, second.id), true, 'the new id is remembered, so it is not proposed again');
  assert.equal(await writeFinding(second), false); assert.equal(findingsNow().filter(f => f.subject === 'cleanup').length, 1);
  // The same evidence again changes nothing; a snoozed one merges too.
  const before = mem; assert.equal(await writeFinding(prop('addressed:#102@z', { evidence: first.evidence })), false); assert.equal(mem, before, 'nothing to add: nothing saved');
});
await provesAsync({ ...C, id: 'v6886.s4s.s4_load_folds_two_stored_proposals_for_one_issue_into_one', sourceRef: 'analyst/store.ts foldSameSubject (on load) + finding.openProposals (Today)' }, async () => {
  const old = prop(`addressed:#102@${SHA_A}`, { createdAt: T0, evidence: [issueEv, commitEv(SHA_A, T0)] as never });
  const newest = prop(`addressed:#102@${SHA_B}`, { createdAt: T0 + 9000, evidence: [issueEv, commitEv(SHA_B, T0 + 9000)] as never });
  const other = prop('addressed:#103@' + SHA_C, { createdAt: T0 + 100, evidence: [{ ...issueEv, ref: '103' }, commitEv(SHA_C, T0)] as never });
  // Neither stored proposal has an `about`: the legacy shape that Today showed twice.
  assert.equal([old, newest].filter(f => f.about === undefined).length, 2, 'the stored pair has no `about`');
  await freshStore({ findings: [old, newest, other], dismissed: [], judged: {}, lastCleanupAt: null });
  const s = await loadAnalyst();
  const mine = s.findings.filter(f => f.id.startsWith('addressed:#102'));
  assert.equal(mine.length, 1, 'OLD: two proposals for issue #102'); assert.equal(mine[0]!.id, newest.id, 'the newest keeps its place');
  assert.ok(mine[0]!.evidence.some(e => e.ref === SHA_A) && mine[0]!.evidence.some(e => e.ref === SHA_B), 'both commits are evidence'); assert.equal(mine[0]!.evidence.filter(e => e.ref === '102').length, 1, 'the issue once');
  assert.ok(s.dismissed.includes(old.id), 'the folded id is remembered'); assert.ok(!s.dismissed.includes(newest.id));
  assert.equal(s.findings.some(f => f.id === other.id), true, 'another issue is untouched');
  assert.deepEqual(openProposals(findingsNow()).filter(f => f.id.startsWith('addressed:#102')).map(f => f.id), [newest.id], "Today's list shows one");
  // Pure: nothing to fold returns the same state; dismissed, acted and model packets are never folded.
  const clean: AnalystState = { findings: [other], dismissed: [], judged: {}, lastCleanupAt: null }; assert.equal(foldSameSubject(clean), clean);
  const mixed = foldSameSubject({ findings: [prop('a@1', { about: 'issue:#5', createdAt: 1 }), prop('a@2', { about: 'issue:#5', createdAt: 2, state: 'dismissed' })], dismissed: [], judged: {}, lastCleanupAt: null });
  assert.equal(mixed.findings.length, 2, 'a dismissed one is not folded'); assert.deepEqual(mixed.dismissed, []);
});

/* ── S5: the heard-word line ── */
proves({ ...C, id: 'v6886.s4s.s5_the_heard_word_line_is_for_brains_that_hear_by_speech_recognition', sourceRef: 'persona.ts brainFacts / HEARD_WORD_LINE' }, () => {
  assert.ok(HEARD_WORD_LINE.length > 20);
  for (const k of ['apple-intelligence', 'qwen'] as const) {
    const p = renderPersona('full', { brain: BRAIN_MANIFESTS[k] });
    assert.ok(p.fixed.includes(HEARD_WORD_LINE), `${k}: in the fixed layer`); assert.ok(!p.slow.includes(HEARD_WORD_LINE), `${k}: not in the slow layer`);
  }
  assert.ok(!renderPersona('realtime-voice', { brain: BRAIN_MANIFESTS['grok-realtime'] }).text.includes(HEARD_WORD_LINE), 'grok-realtime hears him natively');
  assert.ok(!renderPersona('full', { brain: BRAIN_MANIFESTS['grok-realtime'] }).fixed.includes(HEARD_WORD_LINE));
});

finishEvidenceSuite('v6.8.8.6 session 4 Gate S — a hold is a line, the Hands projection follows a live task, one proposal per subject, the heard-word line');
