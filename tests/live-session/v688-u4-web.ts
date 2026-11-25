// v6.8.8 U4 — current facts reach the web. The real hybrid brain, typed router, reply gate, turn note, memory packer and
// probe prompt builder; the models and the web lookup are stand-ins. What only Ty's Mac can show (which hand-up Apple's
// and Qwen's models actually choose) is probe stage `talk-1` (parts `talk` and `light-facts`). $0, no model, no network.
//
//   item 1  either model may reply with the typed hand-up; nothing of it is shown or spoken, LocAI runs the lookup it
//           already has, and that answer is the turn's. With web pages off (the lookup returns null) the turn goes on as
//           before. Qwen's line rides with the turn, never in the fixed layer. (v6.8.8 P1b: every unrecognised turn now
//           takes the typed decision, and one that says fresh is looked up at once; the hand-ups below are what reaches
//           the web when the decision did not say fresh.)
//   item 2  Apple's hand-up line gives reasoning and current facts each their own exit; the probe part asks under that
//           line and under the one on dc5be44f, which differ in that line alone.
//   item 3  the confirm note gives no phrase to copy and applies only when the answer rests on that note.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide } from '../../src/utils/tai/router/router';
import { APPLE_EXIT_LINE, APPLE_EXIT_LINE_BEFORE_U4, APPLE_EXIT_SENTINEL, CURRENT_FACTS_SENTINEL, QWEN_CURRENT_FACTS_LINE, createReplyGate, nonAnswer } from '../../src/utils/tai/router/conversation';
import { qwenTurnNote, qwenSystemLayers } from '../../src/utils/tai/qwenResponder';
import { appleLightPrompt } from '../../src/utils/tai/brains/appleBrain';
import { packMemory, CONFIRM_NOTE } from '../../src/utils/tai/memory/packer';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { prompts as lightFactPrompts, QUESTIONS, KINDS, SYNTHETIC_MEMORIES } from '../../scripts/probe/probes/light-facts.mjs';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const AUTO = () => ({ preference: 'automatic', windowBasis: 'runtime-reported' }) as never;
const base = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };

const CURRENT = 'Has Apple released a new MacBook this month?';   // Ty's sentence on dc5be44f
const EXPLAIN = 'What makes a minor chord progression sound sad to the listener';   // the decision says Qwen
/** What Apple's decision says of a short question it reads as light and not fresh (so Apple answers it). */
const LIGHT = { intent: 'quick-fact', fast_lane_ok: true, reasoning_depth: 'light' };
const PAGES = { hostRead: 'Answer from these web passages only.', hostData: { text: '[W1] A page.', items: [{ id: 'W1', kind: 'web-passage', revision: 'r', chars: 12, extent: 'partial' }] } };
const WEB = 'Looking that up. Yes, last week [W1].';

type Ctx = { onText?: (d: string) => void; currentFactsExit?: boolean; hostRead?: string };
/** The brain with scripted models and a scripted lookup. `web`: what the lookup returns (null: web pages are off). */
function rig(o: { apple?: (t: string) => string; qwen?: (t: string, c: Ctx, n: number) => string; web?: string | null; noLookup?: boolean; sizes?: Record<string, Record<string, unknown>>; stream?: (a: string) => string[] } = {}) {
  const decided: string[] = [], lookups: Array<Record<string, unknown>> = [];
  const decide: Decide = async (prompt) => { decided.push(prompt); return { values: { ...base, ...(o.sizes?.[prompt] ?? {}) }, ms: 5 }; };
  const asked = { apple: [] as string[], qwen: [] as Array<{ text: string; exit: boolean }> };
  const parts = o.stream ?? ((a: string) => [a]);
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }),
    respond: async (t: string, c: Ctx) => { asked.apple.push(t); const a = o.apple ? o.apple(t) : `Apple: ${t}`; for (const d of parts(a)) c.onText?.(d); return a; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (t: string, c: Ctx) => { asked.qwen.push({ text: t, exit: c.currentFactsExit === true }); const a = o.qwen ? o.qwen(t, c, asked.qwen.length) : `Qwen: ${t}`; for (const d of parts(a)) c.onText?.(d); return a; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    hub: null, localBrain: AUTO, qwenHeadStart: () => false, assists: false });
  const history: TaiTurnV1[] = []; let n = 0;
  const ask = async (text: string, extra: Record<string, unknown> = {}) => {
    const id = `u${++n}`, at = n * 1000, routes: Array<Record<string, unknown>> = [], shown: string[] = [];
    const onText = (d: string) => { shown.push(d); };
    const freshLookup = async (d: Record<string, unknown>) => { lookups.push(d); if (o.web == null) return null; onText(WEB === o.web ? WEB : o.web); return o.web; };
    const out = await brain.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 's', onRoute: (r: never) => { routes.push(r); }, onText, ...(o.noLookup ? {} : { freshLookup }), ...extra } as never);
    history.push({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 },
      { id: `a${n}`, role: 'assistant', generatedText: out, heardText: out, delivery: 'heard' } as never);
    return { out, route: Object.assign({}, ...routes) as Record<string, unknown>, routes, shown: shown.join('') };
  };
  return { ask, asked, decided, lookups, ready: () => brain.prepare!(new AbortController().signal) };
}
const never = (s: string) => assert.ok(!s.toUpperCase().includes(CURRENT_FACTS_SENTINEL) && !s.toUpperCase().includes(APPLE_EXIT_SENTINEL), `no hand-up word reaches the owner: ${s}`);

/* ── item 1: Apple's typed hand-up ── */
await provesAsync({ ...C, id: 'v688.u4.apples_typed_hand_up_is_looked_up_and_that_answer_is_the_turns', sourceRef: 'hybridBrain.appleAnswer (createReplyGate currentFacts) → lookUpForHandUp → context.freshLookup({ needsFreshInformation: true }); route.handUp' }, async () => {
  // P1b: the decision is taken and does not say fresh here (as the old description did not); Apple's own hand-up reaches the web.
  const r = rig({ apple: () => ` ${CURRENT_FACTS_SENTINEL}.`, web: WEB, stream: a => a.match(/.{1,3}/gs)!, sizes: { [CURRENT]: LIGHT } }); await r.ready();
  const t = await r.ask(CURRENT);
  assert.equal(t.out, WEB, 'the lookup’s answer is the turn’s answer'); assert.equal(t.shown, WEB); never(t.shown);
  assert.deepEqual(r.lookups, [{ needsFreshInformation: true, handUp: 'apple' }], 'the lookup LocAI already has, asked once (P1a item 6: as a hand-up)');
  assert.equal(r.asked.qwen.length, 0, 'no second model'); assert.deepEqual(r.decided, [CURRENT], 'the turn’s one typed decision, which did not say fresh');
  assert.equal(r.asked.apple.length, 1, 'the answer Apple began alongside the decision is the one that handed up'); assert.equal(t.route.path, 'light');
  assert.deepEqual(t.route.handUp, { by: 'apple', why: 'current-facts', web: 'answered' }, 'who handed up and why, as a code');
  assert.deepEqual(t.route.nonAnswer, { by: 'apple', kind: 'current-facts' });
  // v6.8.8 P1a (item 2): the reason now says what happened (the web answered), never that Qwen answered.
  assert.match(String(t.route.escalationReason), /looked it up on the web and answered from the pages/); assert.doesNotMatch(String(t.route.escalationReason), /Qwen answered|web pages are off/);
  // Web pages off: the lookup returns null and the turn goes on as a hand-up always did: Qwen answers.
  const off = rig({ apple: () => CURRENT_FACTS_SENTINEL, web: null, sizes: { [CURRENT]: LIGHT } }); await off.ready();
  const u = await off.ask(CURRENT);
  assert.equal(u.out, `Qwen: ${CURRENT}`); assert.equal(u.route.answeredBy, 'apple-then-qwen'); never(u.shown);
  assert.deepEqual(u.route.handUp, { by: 'apple', why: 'current-facts', web: 'none' });
  assert.equal(off.lookups.length, 1); assert.deepEqual(off.asked.qwen, [{ text: CURRENT, exit: false }], 'Qwen is not offered a lookup that just came back empty');
  assert.match(String(u.route.escalationReason), /current or online facts/);
  // A turn with no lookup at all (another host, a host read): the typed hand-up is a hand-up to Qwen.
  const none = rig({ apple: () => CURRENT_FACTS_SENTINEL, noLookup: true, sizes: { [CURRENT]: LIGHT } }); await none.ready();
  const v = await none.ask(CURRENT);
  assert.equal(v.route.answeredBy, 'apple-then-qwen'); assert.deepEqual(v.route.handUp, { by: 'apple', why: 'current-facts', web: 'not-offered' }); never(v.shown);
  // The plain hand-up is what it was: Qwen answers, no lookup.
  const plain = rig({ apple: () => APPLE_EXIT_SENTINEL, web: WEB, sizes: { 'Tell me a bit about that.': LIGHT } }); await plain.ready();
  const p = await plain.ask('Tell me a bit about that.');
  assert.equal(p.route.answeredBy, 'apple-then-qwen'); assert.deepEqual(p.route.nonAnswer, { by: 'apple', kind: 'sentinel' }); assert.equal(plain.lookups.length, 0); assert.equal(p.route.handUp, undefined);
  // And an answer is an answer.
  const fine = rig({ web: WEB, sizes: { 'Nice day today, huh.': LIGHT } }); await fine.ready();
  const f = await fine.ask('Nice day today, huh.');
  assert.equal(f.route.answeredBy, 'apple'); assert.equal(fine.lookups.length, 0); assert.equal(f.route.handUp, undefined);
});

/* ── item 1: Qwen's typed hand-up, on a follow-up (Ty's turn on dc5be44f) ──
   v6.8.8 P1b (item 3): a follow-up to a turn Qwen answered is read from state and takes the typed decision (before, a
   word-list rule sent it to Qwen with no decision). When the decision says fresh, LocAI looks it up at once; when it does
   not, Qwen's typed hand-up still reaches the web. */
await provesAsync({ ...C, id: 'v688.u4.a_follow_up_qwen_hands_up_is_looked_up', sourceRef: 'hybridBrain.respond: follow-up (typed decision, not fresh) → Qwen with context.currentFactsExit → createReplyGate({ only: hand-ups }) → qwenHandedUp → context.freshLookup; fresh → context.freshLookup at once' }, async () => {
  const says = (t: string, c: Ctx) => (t === CURRENT && c.currentFactsExit ? `${CURRENT_FACTS_SENTINEL}\n` : `Qwen: ${t}`);
  // v6.8.8.2 F4 (Ty, 11-25: the typed decision's fresh-information call decides): the hand-up is the deep seat's way to the
  // web only when the decision made no fresh call (here its answer lacks the field); a decision that said not fresh is below.
  const r = rig({ qwen: says, web: WEB, stream: a => a.match(/.{1,2}/gs)!, sizes: { [CURRENT]: { needs_fresh_information: undefined } } }); await r.ready();
  await r.ask(EXPLAIN);
  const decisions = r.decided.length, appleBefore = r.asked.apple.length;
  assert.equal(decisions, 1, 'the first turn was decided');
  const t = await r.ask(CURRENT);
  assert.equal(t.route.preScreen, 'follow-up'); assert.deepEqual(r.decided.slice(decisions), [CURRENT], 'the follow-up took its one typed decision, which did not say fresh');
  assert.equal(t.out, WEB); assert.equal(t.shown, WEB, 'nothing of the hand-up was shown or spoken'); never(t.shown);
  assert.deepEqual(r.lookups, [{ needsFreshInformation: true, handUp: 'qwen' }]);
  assert.deepEqual(t.route.handUp, { by: 'qwen', why: 'current-facts', web: 'answered' }); assert.deepEqual(t.route.nonAnswer, { by: 'qwen', kind: 'current-facts' });
  assert.equal(r.asked.apple.length, appleBefore, 'Apple was not asked on the follow-up'); assert.deepEqual(r.asked.qwen.at(-1), { text: CURRENT, exit: true }, 'one Qwen call: no extra model call');
  // v6.8.8.2 F4: the decision said not fresh: the deep seat is not offered the hand-up and nothing is looked up.
  const nf = rig({ qwen: says, web: WEB }); await nf.ready();
  await nf.ask(EXPLAIN);
  const nt = await nf.ask(CURRENT);
  assert.deepEqual(nf.lookups, [], 'no lookup'); assert.equal(nf.asked.qwen.at(-1)!.exit, false, 'no hand-up offered'); assert.equal(nt.out, `Qwen: ${CURRENT}`);
  // P1b: the decision says the follow-up needs fresh information (the new description): LocAI looks it up, no model is asked first.
  const fresh = rig({ qwen: says, web: WEB, sizes: { [CURRENT]: { needs_fresh_information: true } } }); await fresh.ready();
  await fresh.ask(EXPLAIN);
  const models = fresh.asked.qwen.length + fresh.asked.apple.length;
  const fr = await fresh.ask(CURRENT);
  assert.equal(fr.out, WEB); assert.equal(fr.shown, WEB); assert.equal(fr.route.needsFreshInformation, true); assert.equal(fr.route.preScreen, 'follow-up');
  assert.equal(fresh.asked.qwen.length + fresh.asked.apple.length, models, 'no model was asked'); assert.equal(fr.route.handUp, undefined, 'no model handed anything up');
  assert.deepEqual(fresh.lookups.map(l => [l.needsFreshInformation, l.handUp]), [[true, undefined]], 'looked up once, from the decision');
  // Web pages off: Qwen is asked once more without the line and that answer stands, as before U4.
  const off = rig({ qwen: says, web: null, sizes: { [CURRENT]: { needs_fresh_information: undefined } } }); await off.ready();   // v6.8.8.2 F4: a decision with no fresh call
  await off.ask(EXPLAIN);
  const u = await off.ask(CURRENT);
  assert.equal(u.out, `Qwen: ${CURRENT}`); assert.equal(u.shown, `Qwen: ${CURRENT}`); assert.equal(u.route.answeredBy, 'qwen');
  assert.deepEqual(u.route.handUp, { by: 'qwen', why: 'current-facts', web: 'none' }); assert.equal(off.lookups.length, 1);
  assert.deepEqual(off.asked.qwen.slice(-2), [{ text: CURRENT, exit: true }, { text: CURRENT, exit: false }]);
  // The decision still does what it did: it says fresh, LocAI looks it up, no model is asked first.
  const d = rig({ web: WEB, sizes: { [EXPLAIN]: { needs_fresh_information: true } } }); await d.ready();
  const w = await d.ask(EXPLAIN);
  assert.equal(w.out, WEB); assert.equal(d.asked.qwen.length, 0, 'Qwen was not asked'); assert.equal(w.route.handUp, undefined, 'no model handed anything up');
  assert.equal(w.shown, WEB, 'P1b: nothing of the answer Apple began alongside the decision was shown');
  // …and when that lookup comes back empty, Qwen answers and is not offered it again.
  const e = rig({ web: null, sizes: { [EXPLAIN]: { needs_fresh_information: true } } }); await e.ready();
  await e.ask(EXPLAIN);
  assert.deepEqual(e.asked.qwen, [{ text: EXPLAIN, exit: false }]); assert.equal(e.lookups.length, 1);
});

/* ── item 1: when Qwen is offered the hand-up, and what the gate holds ── */
await provesAsync({ ...C, id: 'v688.u4.qwens_line_rides_the_turn_only_where_locai_could_look_it_up', sourceRef: 'hybridBrain.respond qwenExit; qwenResponder.ts qwenTurnNote({ currentFacts }); conversation.ts createReplyGate({ only: hand-ups })' }, async () => {
  // Offered on an ordinary Qwen turn with a lookup; never with a host read, and never without a lookup.
  // v6.8.8.2 F4: offered only when the typed decision did not say not fresh (here its answer lacks the field).
  const r = rig({ web: WEB, sizes: { [EXPLAIN]: { needs_fresh_information: undefined } } }); await r.ready();
  await r.ask(EXPLAIN); assert.deepEqual(r.asked.qwen, [{ text: EXPLAIN, exit: true }]);
  const nf = rig({ web: WEB }); await nf.ready();
  await nf.ask(EXPLAIN); assert.deepEqual(nf.asked.qwen, [{ text: EXPLAIN, exit: false }], 'the decision said not fresh: no hand-up line');
  // P1b: a turn that answers from web pages LocAI read is Qwen's by rule (no second decision); he is not offered the hand-up there.
  const before = r.decided.length;
  await r.ask(EXPLAIN, PAGES); assert.equal(r.asked.qwen.length, 2); assert.equal(r.asked.qwen.at(-1)!.exit, false, 'a host read: no hand-up'); assert.equal(r.decided.length, before, 'and no second decision');
  const n = rig({ noLookup: true }); await n.ready();
  await n.ask(EXPLAIN); assert.deepEqual(n.asked.qwen, [{ text: EXPLAIN, exit: false }]);
  // The line is in the turn note when asked for, nowhere else; the fixed and slow layers never hold it.
  const withLine = qwenTurnNote({ now: 'NOW', currentFacts: true }), without = qwenTurnNote({ now: 'NOW' });
  assert.ok(withLine.endsWith(QWEN_CURRENT_FACTS_LINE)); assert.ok(!without.includes(CURRENT_FACTS_SENTINEL));
  assert.ok(QWEN_CURRENT_FACTS_LINE.includes(`exactly ${CURRENT_FACTS_SENTINEL} and nothing else`));
  assert.ok(!qwenSystemLayers({ brain: BRAIN_MANIFESTS.qwen }).text.includes(CURRENT_FACTS_SENTINEL), 'never in the fixed layer');
  // Qwen's ordinary reply is not held: every character arrives, in order, and only a hand-up is caught.
  const reply = 'Never mind the weather. Could you clarify what you mean? It rains.';
  const s = rig({ qwen: () => reply, web: WEB, stream: a => [...a] }); await s.ready();
  const t = await s.ask(EXPLAIN);
  assert.equal(t.shown, reply); assert.equal(t.out, reply); assert.equal(s.lookups.length, 0);
  const out: string[] = [], g = createReplyGate({ question: EXPLAIN, currentFacts: true, only: 'hand-ups', emit: d => out.push(d) });
  g.push('N'); g.push('e'); assert.deepEqual(out, [], 'held only while it could still be the hand-up word');
  g.push('v'); assert.deepEqual(out, ['Nev'], 'released the moment it cannot'); g.push('er.'); assert.deepEqual(out, ['Nev', 'er.']); assert.equal(g.end('Never.'), null);
  const q: string[] = [], h = createReplyGate({ question: EXPLAIN, currentFacts: true, only: 'hand-ups', emit: d => q.push(d) });
  h.push('Could you clarify what you mean?'); assert.equal(h.end(), null, 'this gate judges nothing but a hand-up'); assert.equal(q.join(''), 'Could you clarify what you mean?');
  const w: string[] = [], k = createReplyGate({ question: EXPLAIN, currentFacts: true, only: 'hand-ups', emit: d => w.push(d) });
  for (const d of ['NEEDS', '_WE', 'B', '.']) k.push(d);
  assert.equal(k.caught?.kind, 'current-facts'); assert.deepEqual(w, []);
  // The typed hand-up is caught only where it is offered.
  assert.equal(nonAnswer(EXPLAIN, CURRENT_FACTS_SENTINEL), null); assert.equal(nonAnswer(EXPLAIN, CURRENT_FACTS_SENTINEL, { sentinel: true }), null);
  assert.equal(nonAnswer(EXPLAIN, ` ${CURRENT_FACTS_SENTINEL}. `, { currentFacts: true })?.kind, 'current-facts');
  assert.equal(nonAnswer(EXPLAIN, APPLE_EXIT_SENTINEL, { sentinel: true, currentFacts: true })?.kind, 'sentinel');
});

/* ── item 2: Apple's hand-up line ── */
proves({ ...C, id: 'v688.u4.the_hand_up_line_gives_each_kind_its_own_exit', sourceRef: 'router/conversation.ts APPLE_EXIT_LINE, APPLE_EXIT_LINE_BEFORE_U4; scripts/probe/probes/light-facts.mjs prompts' }, () => {
  assert.equal(APPLE_EXIT_LINE_BEFORE_U4, "If a good answer needs more than a sentence or two of reasoning, or current or online facts, reply with exactly PASS_TO_QWEN and nothing else. If the owner's message is a complete question, answer it; do not ask what they mean.", 'the line on dc5be44f, word for word');
  assert.equal(APPLE_EXIT_LINE, `If a good answer needs more than a sentence or two of reasoning, reply with only ${APPLE_EXIT_SENTINEL}; if it needs current or online facts, with only ${CURRENT_FACTS_SENTINEL}. If Ty's message is a complete question, answer it; do not ask what they mean.`);
  assert.doesNotMatch(APPLE_EXIT_LINE, /reasoning, or current/, 'no longer one exit for both: the plain hand-up is for reasoning only, the typed one for current facts');
  assert.ok(APPLE_EXIT_LINE.endsWith(APPLE_EXIT_LINE_BEFORE_U4.slice(APPLE_EXIT_LINE_BEFORE_U4.indexOf("If the owner's message")).replace("the owner's", "Ty's")), 'the rest of the line is unchanged (Gate T corrective, item 1: he is named Ty in it, nothing else)');
  assert.ok(APPLE_EXIT_LINE.length - APPLE_EXIT_LINE_BEFORE_U4.length <= 12, 'a light turn’s prompt stays shorter than a full one');
  assert.notEqual(CURRENT_FACTS_SENTINEL, APPLE_EXIT_SENTINEL); assert.ok(!APPLE_EXIT_SENTINEL.includes(CURRENT_FACTS_SENTINEL) && !CURRENT_FACTS_SENTINEL.includes(APPLE_EXIT_SENTINEL));
  // The probe asks with the app's own builder; its two prompts differ in the hand-up line alone.
  const q = lightFactPrompts({ appleLightPrompt, packMemory, APPLE_EXIT_SENTINEL, CURRENT_FACTS_SENTINEL, APPLE_EXIT_LINE, APPLE_EXIT_LINE_BEFORE_U4 });
  const memory = packMemory(SYNTHETIC_MEMORIES.map((text, i) => ({ memory: { id: `probe-light-facts-${i}`, text, tier: 'noticed', kind: 'fact' } })) as never, 'compact').text;
  for (const kind of KINDS) {
    assert.equal(q.new[kind], appleLightPrompt({ memory, appleExit: true }, QUESTIONS[kind]), 'exactly the prompt a light turn sends');
    assert.equal(q.old[kind], q.new[kind].replace(APPLE_EXIT_LINE, APPLE_EXIT_LINE_BEFORE_U4)); assert.notEqual(q.old[kind], q.new[kind]);
    assert.ok(q.old[kind].includes(APPLE_EXIT_LINE_BEFORE_U4) && !q.old[kind].includes(CURRENT_FACTS_SENTINEL), 'the old line offers no typed hand-up');
    for (const line of SYNTHETIC_MEMORIES) assert.ok(q.new[kind].includes(line) && q.old[kind].includes(line));
  }
});

/* ── item 3: the confirm note ── */
proves({ ...C, id: 'v688.u4.the_confirm_note_gives_no_phrase_to_copy_and_applies_only_to_its_own_note', sourceRef: 'memory/packer.ts CONFIRM_NOTE, packMemory({ confirmId })' }, () => {
  assert.doesNotMatch(CONFIRM_NOTE, /["“”]|right\?|\blike\b/, 'no quoted phrase, no example to paste');
  assert.match(CONFIRM_NOTE, /Only when your answer rests on this note/); assert.match(CONFIRM_NOTE, /in your own words/);
  assert.match(CONFIRM_NOTE, /When your answer is about anything else, leave this note out/);
  assert.match(CONFIRM_NOTE, /have not checked it/, 'still not claimed as certain (house rule 4)'); assert.match(CONFIRM_NOTE, /\bonce\b/);
  const hits = [{ memory: { id: 'a', text: 'The owner plays the violin.', tier: 'noticed', kind: 'fact' } }, { memory: { id: 'b', text: 'The owner likes tea.', tier: 'noticed', kind: 'fact' } }] as never;
  for (const rendering of ['full', 'compact'] as const) {
    const lines = packMemory(hits, rendering, 'keyword', [], { confirmId: 'a' }).text.split('\n');
    assert.ok(lines.find(l => l.includes('violin'))!.endsWith(CONFIRM_NOTE), 'it rides the one note it is about'); assert.ok(!lines.find(l => l.includes('tea'))!.includes(CONFIRM_NOTE));
    assert.ok(!packMemory(hits, rendering).text.includes(CONFIRM_NOTE), 'and no other turn');
  }
});

finishEvidenceSuite('v6.8.8 U4 current facts reach the web');
