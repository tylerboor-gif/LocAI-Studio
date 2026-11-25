// v6.8.8 U2 — how TAI takes and answers a turn. The real hybrid brain, typed router, desk sense, Hub view and bridge;
// the models, the Hub's engine and LocAI Senses are stand-ins. What only Ty's Mac can show (the waits in milliseconds,
// what Apple's and Qwen's models actually say) is probe stage `talk-1`. $0, no model, no network.
//
//   item 1  a turn that continues the one before it is judged and answered as the joined sentence; after a turn Qwen
//           answered the thread stays with him when the conversation's state says so (v6.8.8 P1b: otherwise the typed
//           decision, not a word list, says who answers);
//   item 2  with the Hub not in play no turn waits for the Hub's reading; in play, the decision is taken once and
//           Apple's answer starts alongside it, unheard (P1b: one arrangement; 'prescreen' is removed);
//   item 3  with the Desk Lab live every unrecognised turn takes the desk decision, whatever its wording or length;
//           a hand holding something counts as indicated (addendum 3a);
//   item 4  the persona hands no model the word to repeat, and says his voice and style are Ty's settings;
//   item 5  spoken Hub updates carry no path and the name once; the row keeps the full line;
//   item 6  no job state is called "needs setting up" unless setting up is what it needs.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide } from '../../src/utils/tai/router/router';
import { staysWithThread, APPLE_EXIT_LINE, CONTINUED_TURN_LINE } from '../../src/utils/tai/router/conversation';
import type { HubSense } from '../../src/utils/tai/controls/seam';
import { DeskSense, deskPreScreen, deskFactLine } from '../../src/utils/tai/senses/deskSense';
import { TAI_PERSONA, personaFor } from '../../src/utils/tai/persona';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { compactCapabilityFacts } from '../../src/utils/tai/capabilities/personaFacts';
import { currentCapabilitySnapshot } from '../../src/utils/tai/capabilities/dispatch';
import { qwenTurnNote } from '../../src/utils/tai/qwenResponder';
import { setTaiHubHost, taiHubView, resetTaiHubForTests, hubFactLine } from '../../src/utils/tai/controls/taiHub';
import { syncTaiHub, resetHubBridgeForTests } from '../../src/utils/tai/controls/bridge';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { HubJob } from '../../src/utils/hub';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const AUTO = () => ({ preference: 'automatic', windowBasis: 'runtime-reported' }) as never;
const base = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
const LIGHT = { intent: 'small-talk', fast_lane_ok: true, reasoning_depth: 'light' };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** The brain with scripted models. `decide` may be held open (`gate`) to see what runs alongside it. */
function rig(o: { sizes?: Record<string, Record<string, unknown>>; hub?: HubSense | null; desk?: DeskSense; gate?: Promise<void>; qwenSays?: (t: string) => string } = {}) {
  const calls: Array<{ prompt: string; desk?: string; hub?: string }> = [], order: string[] = [];
  const decide: Decide = async (prompt, _s, desk, hub) => { order.push('decide'); calls.push({ prompt, ...(desk ? { desk } : {}), ...(hub ? { hub: hub.fact } : {}) }); if (o.gate) await o.gate; order.push('decided'); return { values: { ...base, ...(o.sizes?.[prompt] ?? {}) }, ms: 5 }; };
  const asked = { apple: [] as string[], qwen: [] as string[] };
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }),
    respond: async (t: string, c: { onText?: (d: string) => void }) => { order.push('apple'); asked.apple.push(t); const a = `Apple: ${t}`; c.onText?.(a); return a; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (t: string, c: { onText?: (d: string) => void }) => { order.push('qwen'); asked.qwen.push(t); const a = o.qwenSays ? o.qwenSays(t) : `Qwen: ${t}`; c.onText?.(a); return a; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    hub: o.hub ?? null, localBrain: AUTO, qwenHeadStart: () => false, assists: false, ...(o.desk ? { desk: o.desk } : {}) });
  const history: TaiTurnV1[] = []; let n = 0;
  const ask = async (text: string, extra: Record<string, unknown> = {}, delivery: 'heard' | 'interrupted' = 'heard') => {
    const id = `u${++n}`, at = n * 1000, routes: Array<Record<string, unknown>> = [], shown: string[] = [];
    const out = await brain.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 's', onRoute: (r: never) => { routes.push(r); }, onText: (d: string) => shown.push(d), ...extra } as never);
    history.push({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 },
      { id: `a${n}`, role: 'assistant', generatedText: out, heardText: delivery === 'heard' ? out : out.slice(0, 8), delivery } as never);
    const route = Object.assign({}, ...routes) as Record<string, unknown>;
    return { out, route, routes, shown: shown.join('') };
  };
  return { brain, ask, calls, asked, order, ready: () => brain.prepare!(new AbortController().signal) };
}
const hubSense = (inPlay: boolean | undefined, runs: string[] = []): HubSense => ({
  fact: () => ({ fact: 'The owner also has the Hub.', jobs: false, listed: [], ...(inPlay === undefined ? {} : { inPlay }) }), mine: () => true,
  run: async (d, text) => { if (d.workSize !== 'job') return null; runs.push(text); return 'I’ve started it.'; } });

const QUESTION = 'What makes a minor chord progression sound sad to the listener';
const FIRST = 'Have you heard anything about', REST = 'GPT 6.2 that came out this week', JOINED = `${FIRST} ${REST}`;

/* ── item 1: a turn that continues the one before it ── */
await provesAsync({ ...C, id: 'v688.u2.continued_words_are_judged_and_answered_as_the_joined_sentence', sourceRef: 'hybridBrain.respond (context.continues → text = joined) → the typed decision on the joined sentence; staysWithThread(state) → Qwen keeps the thread; route.joined' }, async () => {
  const NICE = 'Nice, I like that.';
  // v6.8.8 P1b: the decision reads the joined sentence as light and Apple's here. The state still keeps the thread with
  // Qwen: the words continue a turn he was answering. (Before P1b a word list read the new words alone as a "remark".)
  const r = rig({ sizes: { [JOINED]: LIGHT } }); await r.ready();
  await r.ask(QUESTION);                       // Qwen answers (the decision says Qwen)
  const decisions = r.calls.length, appleBefore = r.asked.apple.length;
  const t = await r.ask(REST, { continues: { turnId: 'u1', joined: JOINED } }, 'heard');
  assert.equal(t.route.answeredBy, 'qwen', 'the brain that held the thread answers'); assert.equal(t.route.joined, true, 'recorded as joined');
  assert.equal(r.asked.qwen.at(-1), JOINED, 'he is asked the whole sentence, not the second half');
  assert.equal(r.asked.apple.length, appleBefore, 'the light lane did not answer it');
  assert.equal(r.calls.length, decisions + 1, 'one typed decision for it'); assert.equal(r.calls.at(-1)!.prompt, JOINED, 'taken on the joined sentence, not the second half');
  assert.match(String(t.routes.find(x => x.decisionId)!.reason), /These words continue the turn before, which Qwen was answering/);
  // Control: a turn of its own after an answer heard to its end, which the decision calls light, is a remark: Apple answers it.
  const c = rig({ sizes: { [NICE]: LIGHT } }); await c.ready(); await c.ask(QUESTION);
  assert.equal((await c.ask(NICE)).route.answeredBy, 'apple');
  // And one the decision does not call light stays with Qwen, by the decision.
  const q = rig(); await q.ready(); await q.ask(QUESTION);
  const why = await q.ask('Why is that?');
  assert.equal(why.route.answeredBy, 'qwen', 'a question after Qwen’s answer stays with Qwen'); assert.equal(q.calls.length, 2, 'by the typed decision');
  // The reply before was cut short (Ty talked over it): his next words are not a remark on an answer he did not hear,
  // whatever the decision says of the words.
  const k = rig({ sizes: { [NICE]: LIGHT } }); await k.ready(); await k.ask(QUESTION, {}, 'interrupted');
  const kApple = k.asked.apple.length;
  assert.equal((await k.ask(NICE)).route.answeredBy, 'qwen', 'after a reply that was cut short the thread stays with Qwen');
  assert.equal(k.asked.apple.length, kApple);
});

proves({ ...C, id: 'v688.u2.a_remark_is_read_from_the_conversations_state', sourceRef: 'router/conversation.ts staysWithThread; CONTINUED_TURN_LINE in Qwen’s turn note; APPLE_EXIT_LINE' }, () => {
  // P1b: the rule reads the state only. With nothing in it, the typed decision says who answers (proved through the brain above).
  assert.equal(staysWithThread({}), false, 'after a heard answer that asked nothing, the thread is not held by the state');
  for (const state of [{ continues: true }, { previousCutShort: true }, { previousAsked: true }]) assert.equal(staysWithThread(state), true, JSON.stringify(state));
  assert.ok(qwenTurnNote({ now: 'NOW', continued: true }).includes(CONTINUED_TURN_LINE)); assert.ok(!qwenTurnNote({ now: 'NOW' }).includes(CONTINUED_TURN_LINE));
  assert.match(CONTINUED_TURN_LINE, /do not repeat what you already said/);
  assert.match(APPLE_EXIT_LINE, /current or online facts/, 'Apple hands up what he cannot know');
});

/* ── item 2: the routing wait ── */
await provesAsync({ ...C, id: 'v688.u2.hub_not_in_play_no_turn_waits_for_the_hub', sourceRef: 'hybridBrain.respond: hubFact only while HubFact.inPlay !== false; controls/taiHub.ts hubFactLine inPlay' }, async () => {
  const BUILD = 'Make me a birthday card.';
  {
    const runs: string[] = [], r = rig({ hub: hubSense(false, runs), sizes: { [BUILD]: { work_size: 'job' }, [QUESTION]: { work_size: 'job' } } }); await r.ready();
    const t = await r.ask(BUILD);
    assert.ok(/^(Apple|Qwen): /.test(t.out), 'answered as an ordinary turn'); assert.deepEqual(runs, [], 'the Hub was not asked to do anything');
    assert.equal(r.calls.length, 1, 'P1b: the ordinary turn takes its one typed decision');
    await r.ask(QUESTION);
    assert.equal(r.calls.length, 2); assert.ok(r.calls.every(c => c.hub === undefined), 'no decision was told about the Hub'); assert.deepEqual(runs, []);
  }
  // The real fact line: not in play with the switch off and no job; in play once a job TAI started is alive.
  resetTaiHubForTests(); resetHubBridgeForTests();
  const jobs: HubJob[] = [];
  setTaiHubHost({ jobs: () => jobs, crew: () => ({ roles: [] }), view: () => ({ phase: 'running', needs: [] }), commands: {} as never });
  assert.equal(hubFactLine()!.inPlay, false, 'switch off, nothing alive');
  jobs.push(job({ id: 'j1' }));
  assert.equal(hubFactLine()!.inPlay, true, 'a job TAI started is alive: the turn can still be about it');
  resetTaiHubForTests();
});

await provesAsync({ ...C, id: 'v688.u2.hub_in_play_one_decision_with_apple_started_alongside', sourceRef: 'hybridBrain.respond: state decision → speculateApple before the await; adopted when the decision says reply and Apple' }, async () => {
  const CHAT = 'Tell me a joke.', BUILD = 'Make me a birthday card.';
  {
    let open: () => void = () => {}; const gate = new Promise<void>(res => { open = res; });
    const runs: string[] = [], r = rig({ hub: hubSense(true, runs), gate, sizes: { [CHAT]: { ...LIGHT, work_size: 'reply' }, [BUILD]: { work_size: 'job' } } }); await r.ready();
    const shown: string[] = [];
    const p = r.brain.respond(CHAT, { turnIndex: 1, history: [], currentTurnId: 'c1', sessionId: 's', onText: (d: string) => shown.push(d), onRoute: () => {} } as never);
    await sleep(30);
    assert.deepEqual([...r.order].sort(), ['apple', 'decide'], "Apple's answer began while the decision was still out");
    assert.deepEqual(shown, [], 'and nothing of it was shown or spoken yet');
    open();
    assert.equal(await p, `Apple: ${CHAT}`); assert.equal(shown.join(''), `Apple: ${CHAT}`, 'kept once the decision said reply');
    assert.equal(r.calls.length, 1, 'one decision'); assert.equal(r.asked.apple.length, 1, 'and one Apple answer, not a second one');
    // A job: the same start is dropped unheard, and LocAI's own sentence is the reply.
    const before = r.calls.length, said: string[] = [];
    const out = await r.brain.respond(BUILD, { turnIndex: 2, history: [], currentTurnId: 'c2', sessionId: 's', onText: (d: string) => said.push(d), onRoute: () => {} } as never);
    assert.equal(out, 'I’ve started it.'); assert.deepEqual(said, ['I’ve started it.'], 'no word of a model was shown'); assert.deepEqual(runs, [BUILD]); assert.equal(r.calls.length, before + 1);
  }
});

/* ── item 3: desk routing from the state ── */
function liveDesk(o: { indicated?: number | null; holding?: boolean } = {}) {
  const looks: Array<{ kind: string; by: string; number: number | undefined }> = [];
  const sense = new DeskSense(() => 1000, () => true);
  sense.setLive(true, (async (kind: string, _t: string, by: string, number?: number) => { looks.push({ kind, by, number }); return false; }) as never, null, () => 'I couldn’t look: test.');
  sense.setObjects([{ number: 1, name: null }, { number: 2, name: null }]);
  if (o.indicated != null) sense.indicate(o.indicated, 'pointing');
  if (o.holding) sense.holding();
  return { sense, looks };
}
await provesAsync({ ...C, id: 'v688.u2.desk_live_every_unrecognised_turn_takes_the_desk_decision', sourceRef: 'hybridBrain.respond: deskLine for an unrecognised turn → route(deskFact) → needs_desk_look; Apple alongside' }, async () => {
  // Short, no listed question word, under the pre-screen's word count: the turns that took no look before.
  for (const q of ['What is this?', 'Where do I start?', 'Is anything missing?']) {
    const d = liveDesk(), r = rig({ desk: d.sense, sizes: { [q]: { needs_desk_look: 'desk' } } }); await r.ready();
    const t = await r.ask(q);
    assert.equal(r.calls.length, 1, `“${q}”: one decision`); assert.match(r.calls[0].desk!, /Numbered objects on the desk: 1, 2\./, 'asked with the desk’s fact');
    assert.deepEqual(d.looks, [{ kind: 'desk', by: 'router', number: undefined }], 'the decision said desk: a look at the whole desk');
    assert.equal(t.out, 'I couldn’t look: test.', 'and a look that cannot be taken is said, never answered blind');
  }
  // Not about the desk: Apple's answer began alongside the decision and is kept; no look.
  let open: () => void = () => {}; const gate = new Promise<void>(res => { open = res; });
  const d = liveDesk(), r = rig({ desk: d.sense, gate, sizes: { 'Tell me a joke.': { ...LIGHT, needs_desk_look: 'none' } } }); await r.ready();
  const p = r.ask('Tell me a joke.'); await sleep(30);
  assert.deepEqual([...r.order].sort(), ['apple', 'decide'], 'Apple began while the desk decision was out'); open();
  assert.equal((await p).out, 'Apple: Tell me a joke.'); assert.deepEqual(d.looks, []); assert.equal(r.asked.apple.length, 1);
  // LocAI's own light rules still take no decision with the desk live.
  const before = r.calls.length; await r.ask('What is 17 times 23?'); assert.equal(r.calls.length, before);
  // Desk Lab off: no desk fact reaches the decision. P1b: the turn still takes its one typed decision, as every unrecognised turn does.
  const off = rig({ desk: new DeskSense(() => 1000, () => true) }); await off.ready(); const offTurn = await off.ask('What is this?');
  assert.equal(off.calls.length, 1, 'off: one ordinary decision'); assert.equal(off.calls[0].desk, undefined, 'asked without the desk’s fact');
  assert.equal(offTurn.out, 'Qwen: What is this?', 'and the decision says who answers');
});

await provesAsync({ ...C, id: 'v688.u2.a_hand_holding_something_counts_as_indicated', sourceRef: 'deskSense.holding() → DeskFact.holding → deskPreScreen object (no model) → look with no number (the held view); deskFactLine' }, async () => {
  const none = liveDesk();
  assert.equal(deskPreScreen('What is this?', none.sense.fact()), 'none'); assert.match(deskFactLine(none.sense.fact()!), /not pointing at or holding any of them/);
  const h = liveDesk({ holding: true }), fact = h.sense.fact()!;
  assert.equal(fact.holding, true); assert.equal(deskPreScreen('What is this?', fact), 'object', 'a demonstrative means the thing in his hand');
  assert.equal(deskPreScreen('What time is it?', fact), 'none', '"it" is not a demonstrative, as before');
  assert.match(deskFactLine(fact), /holding something up to the camera/); assert.doesNotMatch(deskFactLine(fact), /not pointing at or holding/);
  const r = rig({ desk: h.sense }); await r.ready();
  await r.ask('What is this?');
  // v6.8.8.1 C3: a look by LocAI's rule now also takes the typed decision once (only it can say scan); the look still happens as before.
  assert.equal(r.calls.length, 1, 'v6.8.8.1 C3: one decision is taken'); assert.deepEqual(h.looks, [{ kind: 'object', by: 'demonstrative', number: undefined }], 'a look at what is held, not at a numbered object');
  // Held wins over a numbered object selected a moment earlier.
  const both = liveDesk({ indicated: 2, holding: true }), rb = rig({ desk: both.sense }); await rb.ready(); await rb.ask('What is that?');
  assert.deepEqual(both.looks, [{ kind: 'object', by: 'demonstrative', number: undefined }]);
  // It lapses like any indication.
  let now = 1000; const s = new DeskSense(() => now, () => true); s.setLive(true, null); s.holding(); now += 6000;
  assert.equal(s.fact()!.holding, undefined);
});

/* ── item 4: said only what is true about himself ── */
proves({ ...C, id: 'v688.u2.the_persona_hands_no_word_to_repeat_and_says_voice_and_style_are_settings', sourceRef: 'persona.ts TAI_PERSONA.truthfulness; capabilities/personaFacts.ts lc.truth' }, () => {
  const qwen = personaFor(BRAIN_MANIFESTS.qwen).text, apple = personaFor(BRAIN_MANIFESTS['apple-intelligence'], undefined, compactCapabilityFacts(currentCapabilitySnapshot())).text;
  for (const [who, text] of [['Qwen', qwen], ['Apple', apple]] as const) {
    assert.doesNotMatch(text, /[“"]confirmed[”"]/i, `${who}: no quoted word to repeat`);
    // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
    assert.match(text, /TIA’s settings/, `${who}: where her voice and style are set`);
  }
  assert.match(qwen, /Say an action ran only if LocAI reports it; else say so\. You never change your voice or style: Ty does in TIA’s settings\./);
  assert.match(apple, /Only say LocAI looked at or did something when it did\. Say things about Ty only from what he told you; if that does not answer, say you don’t know or ask him\. Your voice and conversation style are Ty’s settings in TIA’s settings; never say you changed them\./);
});

/* ── items 5 and 6: the Hub's lines ── */
function job(o: Partial<HubJob> & { id: string }): HubJob {
  return { name: 'Countdown page', goal: 'Make a countdown page.', roles: [{ id: 'lead', name: 'Lead', kind: 'lead', model: 'm' }], tasks: [], status: 'draft', updatedAt: Date.now(), tai: { startedAt: Date.now() - 60_000 }, thread: [], events: [], ...o } as never;
}
await provesAsync({ ...C, id: 'v688.u2.hub_lines_say_only_what_is_known_and_are_short_aloud', sourceRef: 'controls/taiHub.ts taiHubView (last branches, spoken, quiet); controls/bridge.ts syncTaiHub announce' }, async () => {
  resetTaiHubForTests(); resetHubBridgeForTests();
  let phase = 'team', jobs: HubJob[] = [];
  setTaiHubHost({ jobs: () => jobs, crew: () => ({ roles: [] }), view: () => ({ phase: phase as never, needs: [] }), commands: {} as never });
  const said: string[] = [], deps = { queue: createJobQueue(), say: async (t: string) => { said.push(t); return true; }, conversation: () => ({ live: true, replyActive: false, ownerSpeaking: false }) };
  const PATH = /Hub › Mission Control/;
  // Just after Ty answers the Lead's question (and a job whose planning a restart cut off): no plan, nobody planning.
  jobs = [job({ id: 'a' })];
  let v = taiHubView(jobs[0]);
  assert.equal(v.line, 'Not planned yet: it has no plan, and the Lead is not planning it right now. Hub › Mission Control › “Countdown page”.');
  assert.equal(v.quiet, true); await syncTaiHub(deps); assert.deepEqual(said, [], 'nothing is known to wait on Ty, so nothing is said aloud');
  // A plan that was approved, and the crew is not working.
  jobs = [job({ id: 'b', consentAt: 1, tasks: [{ id: 't1', status: 'done' }, { id: 't2', status: 'todo' }] as never })];
  v = taiHubView(jobs[0]); assert.match(v.line, /^Not running: it has a plan and the crew is not working \(1 of 2 tasks done\)\./); assert.equal(v.quiet, true);
  // It really cannot be planned as it stands: setting up IS what it needs, and what is missing is named.
  phase = 'draft'; jobs = [job({ id: 'c', roles: [{ id: 'lead', name: 'Lead', kind: 'lead', model: '' }] as never })];
  v = taiHubView(jobs[0]); assert.match(v.line, /^Waiting on you: the job needs a model for each crew member before it can be planned\./); assert.equal(v.quiet, undefined);
  await syncTaiHub(deps); assert.deepEqual(said, ['About “Countdown page”: it needs a model for each crew member before it can be planned. That’s waiting on you in the Hub.']);
  // A phase this view does not know: the Hub's own word, and nothing about who it waits on.
  phase = 'recovering'; jobs = [job({ id: 'd' })];
  v = taiHubView(jobs[0]); assert.equal(v.line, 'Not running: the Hub shows it as “recovering”. Hub › Mission Control › “Countdown page”.'); assert.doesNotMatch(v.line, /waiting on you/i);
  for (const p of ['team', 'draft', 'recovering', 'blocked', 'paused-safely']) { phase = p; for (const j of [job({ id: 'x' }), job({ id: 'y', consentAt: 1, tasks: [{ id: 't', status: 'todo' }] as never })]) assert.doesNotMatch(taiHubView(j).line, /needs setting up/, p); }
  // Planning stopped: the Hub's reason, its first sentence aloud, all of it on the row.
  said.length = 0; phase = 'team';
  const why = 'Planning limit reached before a plan was returned. The planning call used 4,100 of 4,000 tokens and was stopped by the job’s own limit.';
  jobs = [job({ id: 'e', planFailure: { problems: [why] } as never })];
  v = taiHubView(jobs[0]); assert.ok(v.line.includes(why) && PATH.test(v.line), 'the row keeps the whole reason and the path');
  await syncTaiHub(deps);
  assert.deepEqual(said, ['About “Countdown page”: planning stopped, and nothing was built. The Hub says: Planning limit reached before a plan was returned. It’s waiting on you in the Hub.']);
  // A result: said once, no path, the name once; the row keeps the path.
  said.length = 0; phase = 'needs-review'; jobs = [job({ id: 'f', status: 'running', tasks: [{ id: 't', status: 'review' }] as never })];
  await syncTaiHub(deps); await syncTaiHub(deps);
  assert.deepEqual(said, ['The crew has a result for “Countdown page”. It’s waiting on you to accept it or send it back, in the Hub.']);
  assert.ok(PATH.test(taiHubView(jobs[0]).line));
  for (const line of said) { assert.doesNotMatch(line, PATH, 'no path aloud'); assert.equal(line.split('Countdown page').length - 1, 1, 'the name once'); assert.doesNotMatch(line, /\bdone\b/i); }
  resetTaiHubForTests(); resetHubBridgeForTests();
});

finishEvidenceSuite('v6.8.8 U2 · how TAI takes and answers a turn: joined turns, which turns wait, desk routing from the state, true lines · $0');
