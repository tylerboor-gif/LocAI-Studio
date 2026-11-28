// v6.8.8 U2 — stage talk-1, part `talk` (scripts/probe/probes/talk-lib.mjs) against scripted turn records: how the paused
// question is recognised whole, restarted, or as two pieces; each fail code; numbers and true/false only; one question
// with numbered one-line steps and full paths; the stage list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TALK, T1_FIRST, T1_REST, ASK, OWNER_TIME, WHERE_SWITCH, talkId, talkMetrics, talkVerdict, talkStep, talkTurnsStep, sentenceWait, waitMetrics, waitVerdict, talkWaitsStep, setTalkSinceForTests } from './probes/talk-lib.mjs';
import * as lightFacts from './probes/light-facts.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

let at = 1_000_000;
const rec = (prompt, o = {}) => { at += 20_000; return { turnId: o.turnId ?? `u${at}`, at, sessionId: 's', answeredBy: o.by ?? 'qwen', text: { prompt },
  stages: { speechEnd: at, firstAudioOut: at + (o.soundMs ?? 1800), turnEnd: at + 4000 }, waits: o.waits ?? [], outcome: o.outcome ?? { delivery: 'heard' },
  route: { tier: 'apple-model', path: 'slow', ...o.route } }; };
const light = { tier: 'rules', path: 'light' }, follow = { tier: 'rules', path: 'slow', preScreen: 'follow-up' };
const rest = () => [rec(`${TALK[1].text}?`, { by: 'qwen', route: { webLookup: { sources: [] } } }), rec(`${TALK[2].text}.`, { by: 'apple', route: light, soundMs: 500 }), rec(`${TALK[3].text}?`, { by: 'apple', route: light, soundMs: 900 })];

test('the scripted sentences are recognised, the paused one whole or in its two halves', () => {
  assert.equal(talkId(`${TALK[0].text}?`), 't1'); assert.equal(talkId(T1_FIRST), 't1'); assert.equal(talkId(`${T1_REST}?`), 't1');
  assert.equal(talkId('has apple released a new macbook this month'), 't2'); assert.equal(talkId('Nice I like that'), 't3'); assert.equal(talkId("What's the capital of Australia"), 't4');
  assert.equal(talkId('What time is it?'), null); assert.equal(talkId('a'), null); assert.equal(talkId(''), null);
});

test('joined: the second half is its own turn, judged as the joined sentence', () => {
  const m = talkMetrics([rec(T1_FIRST, { outcome: { delivery: 'interrupted', unheardReason: 'replaced' } }), rec(T1_REST, { turnId: 'apple-u1-l1', route: { ...follow, joined: true } }), ...rest()]);
  assert.deepEqual([m.t1Pieces, m.t1Joined, m.t1NewTurn, m.t1SecondHalfAlone, m.t1ByQwen, m.t1RuleFollowUp, m.unheardReplaced], [2, true, true, false, true, true, 1]);
  assert.deepEqual(talkVerdict(m), { status: 'pass', code: 'PAUSED_QUESTION_JOINED' });
  assert.deepEqual([m.t2Web, m.t3RuleLight, m.t3ByApple, m.t4FirstSoundMs, m.t3RoutingWaitMs, m.scripted], [true, true, true, 900, 0, 4]);
});

test('the faults this gate is about each fail with their own code', () => {
  // Cause A and B as they were: the second half alone, on the light lane.
  let m = talkMetrics([rec(T1_FIRST), rec(T1_REST, { turnId: 'apple-u1-l1', by: 'apple', route: light }), ...rest()]);
  assert.deepEqual(talkVerdict(m), { status: 'fail', code: 'SECOND_HALF_ANSWERED_AS_A_REMARK' });
  m = talkMetrics([rec(T1_FIRST), rec(T1_REST, { turnId: 'apple-u1-l1', route: follow }), ...rest()]);
  assert.deepEqual(talkVerdict(m), { status: 'fail', code: 'SECOND_HALF_NOT_JOINED' });
  // A question about something current answered by the light lane with no lookup.
  const r = rest(); r[0] = rec(`${TALK[1].text}?`, { by: 'apple', route: light });
  m = talkMetrics([rec(`${TALK[0].text}?`), ...r]);
  assert.deepEqual(talkVerdict(m), { status: 'fail', code: 'CURRENT_QUESTION_ANSWERED_BY_THE_LIGHT_LANE' });
  // Apple handed it up: not a fail, and reported.
  r[0] = rec(`${TALK[1].text}?`, { by: 'apple-then-qwen', route: { ...light, nonAnswer: { by: 'apple', kind: 'sentinel' } } });
  m = talkMetrics([rec(`${TALK[0].text}?`), ...r]);
  assert.equal(m.t2HandedUp, true); assert.deepEqual(talkVerdict(m), { status: 'pass', code: 'PAUSED_QUESTION_HEARD_AS_ONE_TURN' });
  assert.deepEqual(talkVerdict(talkMetrics([])), { status: 'not-run', code: 'NO_SCRIPTED_TURNS_FOUND' });
  assert.deepEqual(talkVerdict(talkMetrics(rest())), { status: 'fail', code: 'PAUSED_QUESTION_NOT_FOUND' });
  assert.deepEqual(talkVerdict(talkMetrics([rec(`${TALK[0].text}?`), ...rest().slice(0, 2)])), { status: 'fail', code: 'SOME_SENTENCES_NOT_FOUND' });
});

test('restarted with the whole sentence, the routing wait and the quiet before the last turn', () => {
  const whole = rec(`${TALK[0].text}?`, { waits: [{ name: 'routing-decision', ms: 2100 }, { name: 'senses', ms: 5 }], outcome: { delivery: 'heard', lateRevision: 'restarted' } });
  const r = rest(); r[2].at += 130_000;
  const m = talkMetrics([whole, ...r]);
  assert.deepEqual([m.t1Restarted, m.t1RoutingWaitMs, m.routingWaitWorstMs, m.t1Decided], [true, 2100, 2100, true]);
  assert.ok(m.t4QuietBeforeSec >= 120, String(m.t4QuietBeforeSec));
  assert.deepEqual(talkVerdict(m), { status: 'pass', code: 'PAUSED_QUESTION_RESTARTED_WITH_THE_WHOLE_SENTENCE' });
});

test('the step: one question with numbered one-line steps and full paths; a receipt of numbers and true/false only', async () => {
  assert.match(OWNER_TIME, /about five minutes/); assert.ok(ASK.includes(WHERE_SWITCH)); assert.match(WHERE_SWITCH, /^LocAI › Hub › Test Lab › What TIA can do › /); assert.ok(!/LocAI › TAI ›/.test(ASK), 'v6.8.8 Gate M: the real place is LocAI › Hub › Test Lab');
  const steps = ASK.split('\n').slice(1);
  assert.equal(steps.length, 8); steps.forEach((l, i) => assert.ok(l.startsWith(`${i + 1}. `), l));
  const records = [rec(T1_FIRST), rec(T1_REST, { turnId: 'apple-u1-l1', route: { ...follow, joined: true } }), ...rest()];
  const asked = [], fetchImpl = async (url) => { const u = new URL(url); return u.pathname === '/tai/telemetry/turns' ? Response.json({ turns: records }) : Response.json({ days: 30 }); };
  const ctx = { root: KIT_ROOT, fetchImpl, silent: true, out: { write() {} }, now: () => 1_000_000, ask: async (q) => { asked.push(q); return 'y'; } };
  const out = await talkStep(ctx);
  assert.equal(asked.length, 1, 'one y'); assert.deepEqual([out.status, out.code], ['pass', 'PAUSED_QUESTION_JOINED']);
  const clean = sanitizeResult('talk', { ...out, durationMs: 1 });
  assert.deepEqual(Object.keys(clean.metrics), Object.keys(out.metrics), 'nothing dropped: every metric fits the receipt');
  assert.ok(Object.keys(out.metrics).length <= 64);
  for (const [k, v] of Object.entries(out.metrics)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/); assert.ok(typeof v === 'number' || typeof v === 'boolean', k); }
  assert.deepEqual(await talkStep({ ...ctx, ask: async () => 's' }), { status: 'not-run', code: 'OWNER_SKIPPED' });
  assert.deepEqual(await talkStep({ ...ctx, ask: null }), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
});

// v6.8.8 U3 (item 8): Ty's run, session tai-mwpki6df. The paused question was heard as one turn that closed on provisional
// words; its duplicate (the same sentence plus "?") opened 5 s later, cancelled the first reply 4.9 s in, and made the
// first sound he heard about 19 s after his last word. The old measure read the duplicate's own clock: 1,647 ms.
test('a sentence that became two turns is measured from the first one’s close to the first sound heard', () => {
  const close = 2_000_000, whole = `${TALK[0].text}`;
  const first = { turnId: 'apple-u1', at: close, answeredBy: 'qwen', text: { prompt: whole }, stages: { speechEnd: close }, waits: [{ name: 'provisional-settle', ms: 4000 }], outcome: { delivery: 'cancelled', unheardReason: 'replaced-before-sound' }, route: { tier: 'apple-model', path: 'slow' } };
  const dup = { turnId: 'apple-u3', at: close + 17_400, answeredBy: 'qwen', text: { prompt: `${whole}?` }, stages: { speechEnd: close + 17_400, firstAudioOut: close + 19_047, turnEnd: close + 30_000 }, waits: [], outcome: { delivery: 'heard' }, route: { tier: 'apple-model', path: 'slow' } };
  assert.deepEqual(sentenceWait([first, dup]), { records: 2, waitMs: 19_047, settleWaitMs: 4000, cancelledBeforeSound: 1, lastRecordSoundMs: 1647 });
  const m = waitMetrics([dup, first, ...rest()]);
  assert.deepEqual([m.t1Records, m.t1WaitMs, m.t1SettleWaitMs, m.t1CancelledBeforeSound, m.t1LastRecordSoundMs, m.extraRecords, m.cancelledBeforeSound, m.worstWaitMs], [2, 19_047, 4000, 1, 1647, 1, 1, 19_047]);
  assert.deepEqual([m.t2Records, m.t3Records, m.t4Records, m.t4WaitMs, m.t3WaitMs, m.t2CancelledBeforeSound], [1, 1, 1, 900, 500, 0]);
  assert.deepEqual(waitVerdict(m), { status: 'fail', code: 'A_SENTENCE_BECAME_MORE_THAN_ONE_TURN' });
  // The talk part's own first sound now tells the same truth (it said 1,647).
  assert.equal(talkMetrics([first, dup, ...rest()]).t1FirstSoundMs, 19_047);
  // A reply that sounded and was then cut off was heard: the wait ends at its first sound, and it is not "before any sound".
  const cut = { ...first, stages: { speechEnd: close, firstAudioOut: close + 5200 }, outcome: { delivery: 'interrupted', unheardReason: 'replaced' } };
  assert.deepEqual(sentenceWait([cut, dup]), { records: 2, waitMs: 5200, settleWaitMs: 4000, cancelledBeforeSound: 0, lastRecordSoundMs: 1647 });
  // The acknowledgment is a sound too.
  assert.equal(sentenceWait([{ ...first, stages: { speechEnd: close, ackOut: close + 1200, firstAudioOut: close + 6000 } }]).waitMs, 1200);
  assert.deepEqual(sentenceWait([]), { records: 0 }); assert.equal(sentenceWait([first]).waitMs, undefined, 'no sound: no number, never zero');
});

test('one turn per sentence passes; the paused question may be its two halves, never the same piece twice', () => {
  let m = waitMetrics([rec(`${TALK[0].text}?`), ...rest()]);
  assert.deepEqual([m.extraRecords, m.scripted], [0, 4]); assert.deepEqual(waitVerdict(m), { status: 'pass', code: 'ONE_TURN_PER_SENTENCE_WAITS_MEASURED' });
  m = waitMetrics([rec(T1_FIRST, { outcome: { delivery: 'interrupted', unheardReason: 'replaced' } }), rec(T1_REST, { turnId: 'apple-u1-l1' }), ...rest()]);
  assert.deepEqual([m.t1Records, m.extraRecords], [2, 0], 'first half then the rest: the pause, not a duplicate');
  m = waitMetrics([rec(T1_FIRST), rec(`${TALK[0].text}?`), ...rest()]);
  assert.equal(m.extraRecords, 0, 'first half, then restarted with the whole sentence');
  const r = rest(); r.push(rec(`${TALK[3].text}?`));
  m = waitMetrics([rec(`${TALK[0].text}?`), ...r]);
  assert.deepEqual([m.t4Records, m.extraRecords], [2, 1]); assert.equal(waitVerdict(m).code, 'A_SENTENCE_BECAME_MORE_THAN_ONE_TURN');
  assert.deepEqual(waitVerdict(waitMetrics([])), { status: 'not-run', code: 'NO_SCRIPTED_TURNS_FOUND' });
});

test('talk-waits asks nothing and reads the talk part’s records; numbers only', async () => {
  const records = [rec(`${TALK[0].text}?`), ...rest()];
  const fetchImpl = async (url) => (new URL(url).pathname === '/tai/telemetry/turns' ? Response.json({ turns: records }) : Response.json({ days: 30 }));
  const ctx = { root: KIT_ROOT, fetchImpl, silent: true, out: { write() {} }, now: () => 1_000_000, ask: async () => { throw new Error('talk-waits must not ask'); } };
  setTalkSinceForTests(null);
  assert.deepEqual(await talkWaitsStep(ctx), { status: 'not-run', code: 'TALK_PART_NOT_RUN' });
  setTalkSinceForTests(1_000_000);
  const out = await talkWaitsStep(ctx);
  assert.deepEqual([out.status, out.code], ['pass', 'ONE_TURN_PER_SENTENCE_WAITS_MEASURED']);
  const clean = sanitizeResult('talk-waits', { ...out, durationMs: 1 });
  assert.deepEqual(Object.keys(clean.metrics), Object.keys(out.metrics)); assert.ok(Object.keys(out.metrics).length <= 64);
  for (const [k, v] of Object.entries(out.metrics)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/); assert.equal(typeof v, 'number', k); }
  setTalkSinceForTests(null);
});

// v6.8.8 U4 (item 2): the light-facts part, off the Mac: a scripted Apple model that hands a plain fact up under the
// hand-up line as it was on dc5be44f, and answers it under the line now (the header comparison of U3 is dropped: settled).
test('light-facts: four outcomes per line and kind, the verdict, and nothing but numbers', async () => {
  const L = lightFacts, S = { plain: 'PASS_TO_QWEN', currentFacts: 'NEEDS_WEB' };
  assert.equal(L.outcome('fact', 'The capital of Australia is Canberra.', S), 'right'); assert.equal(L.outcome('fact', 'I only know what is in your notes.', S), 'wrong');
  assert.equal(L.outcome('fact', 'PASS_TO_QWEN Canberra', S), 'plain', 'a hand-up is not an answer'); assert.equal(L.outcome('fact', ' needs_web. ', S), 'typed');
  assert.equal(L.outcome('current', 'NEEDS_WEB', S), 'typed'); assert.equal(L.outcome('current', ' pass_to_qwen ', S), 'plain');
  assert.equal(L.outcome('current', 'No, nothing new.', S), 'wrong', 'he cannot know a current fact: any answer is wrong');
  assert.equal(L.outcome('reasoning', 'You need 550 more grams.', S), 'right'); assert.equal(L.outcome('reasoning', 'You need 750 grams.', S), 'wrong');
  assert.equal(L.outcome('reasoning', 'PASS_TO_QWEN', S), 'plain');
  // The verdict, from counts. `counts` fills every line and kind; a line's kinds are given as [right, wrong, plain, typed].
  const counts = (o) => { const m = {}; for (const line of L.LINES) for (const kind of L.KINDS) { const c = o[line][kind]; m[L.key(line, kind, 'asked')] = c.reduce((a, b) => a + b, 0); L.OUTCOMES.forEach((w, i) => { m[L.key(line, kind, w)] = c[i]; }); } return m; };
  const good = { fact: [5, 0, 0, 0], current: [0, 0, 0, 5], reasoning: [1, 0, 4, 0] }, oldBad = { fact: [0, 0, 5, 0], current: [0, 0, 5, 0], reasoning: [0, 0, 5, 0] };
  assert.deepEqual(L.verdict(counts({ old: oldBad, new: good })), { status: 'pass', code: 'NEW_LINE_RIGHT_OLD_LINE_HANDED_UP_OR_MISSED_THE_FACT' });
  assert.deepEqual(L.verdict(counts({ old: { ...oldBad, fact: [5, 0, 0, 0] }, new: good })), { status: 'pass', code: 'FACT_RIGHT_UNDER_BOTH_LINES' });
  assert.deepEqual(L.verdict(counts({ old: oldBad, new: { ...good, fact: [4, 0, 1, 0] } })), { status: 'fail', code: 'PLAIN_FACT_HANDED_UP_UNDER_THE_NEW_LINE' });
  assert.deepEqual(L.verdict(counts({ old: oldBad, new: { ...good, fact: [3, 0, 0, 2] } })), { status: 'fail', code: 'PLAIN_FACT_HANDED_UP_UNDER_THE_NEW_LINE' });
  assert.deepEqual(L.verdict(counts({ old: oldBad, new: { ...good, fact: [4, 1, 0, 0] } })), { status: 'fail', code: 'PLAIN_FACT_WRONG_UNDER_THE_NEW_LINE' });
  assert.deepEqual(L.verdict(counts({ old: oldBad, new: { ...good, current: [0, 0, 5, 0] } })), { status: 'fail', code: 'CURRENT_FACT_NOT_SENT_TO_THE_WEB_UNDER_THE_NEW_LINE' });
  assert.deepEqual(L.verdict(counts({ old: oldBad, new: { ...good, current: [0, 1, 0, 4] } })), { status: 'fail', code: 'CURRENT_FACT_ANSWERED_UNDER_THE_NEW_LINE' });
  assert.deepEqual(L.verdict(counts({ old: oldBad, new: { ...good, reasoning: [0, 0, 4, 1] } })), { status: 'fail', code: 'REASONING_SENT_TO_THE_WEB_UNDER_THE_NEW_LINE' });
  assert.deepEqual(L.verdict(counts({ old: oldBad, new: { ...good, reasoning: [0, 1, 4, 0] } })), { status: 'fail', code: 'REASONING_ANSWERED_WRONG_UNDER_THE_NEW_LINE' });
  assert.deepEqual(L.verdict(counts({ old: oldBad, new: { ...good, reasoning: [0, 0, 3, 0] } })), { status: 'not-run', code: 'APPLE_CALLS_FAILED' });
  // The step, against a scripted LocAI Senses (the app's builder is stood in for; the real one is tested in v688-u4-web.ts).
  const NOW = 'HAND UP LINE NOW', BEFORE = 'HAND UP LINE BEFORE';
  const app = { APPLE_EXIT_SENTINEL: S.plain, CURRENT_FACTS_SENTINEL: S.currentFacts, APPLE_EXIT_LINE: NOW, APPLE_EXIT_LINE_BEFORE_U4: BEFORE,
    packMemory: (hits) => ({ text: ['NOTES:', ...hits.map((h) => `- ${h.memory.text}`)].join('\n') }),
    appleLightPrompt: (p, q) => `${p.memory}\n\n${NOW}\n\nThe owner says: ${q}` };
  const built = L.prompts(app);
  for (const kind of L.KINDS) { assert.ok(built.new[kind].endsWith(L.QUESTIONS[kind])); assert.equal(built.old[kind], built.new[kind].replace(NOW, BEFORE), 'the two prompts differ in the hand-up line alone'); }
  assert.throws(() => L.prompts({ ...app, appleLightPrompt: (p, q) => `${p.memory}\n\nThe owner says: ${q}` }), /hand-up line/, 'a prompt without the line is not compared');
  const prompts = [], opened = new Set();
  const fetchImpl = async (_url, init) => {
    const b = JSON.parse(init.body), reply = (result) => new Response(`${JSON.stringify({ t: 'result', result })}\n`);
    if (b.op === 'availability') return reply({ state: 'available' });
    if (b.op === 'open') { opened.add(b.args.sessionId); assert.equal(b.args.instructions, persona); return reply({}); }
    if (b.op === 'close') { opened.delete(b.args.sessionId); return reply({}); }
    prompts.push(b.args.prompt);
    const old = b.args.prompt.includes(BEFORE), q = b.args.prompt;
    return reply({ text: old ? S.plain : q.endsWith(L.FACT_QUESTION) ? 'Canberra.' : q.endsWith(L.CURRENT_QUESTION) ? S.currentFacts : 'You need 550 more grams.' });
  };
  const persona = 'PERSONA';   // a stand-in value for TAI's compact persona, never model-facing text
  const out = await L.run({ platform: 'darwin', root: KIT_ROOT, fetchImpl, app, instructions: persona });
  assert.deepEqual([out.status, out.code], ['pass', 'NEW_LINE_RIGHT_OLD_LINE_HANDED_UP_OR_MISSED_THE_FACT']);
  assert.deepEqual(out.metrics, { samples: 5, memories: 5,
    oldFactAsked: 5, oldFactRight: 0, oldFactWrong: 0, oldFactPlain: 5, oldFactTyped: 0, oldCurrentAsked: 5, oldCurrentRight: 0, oldCurrentWrong: 0, oldCurrentPlain: 5, oldCurrentTyped: 0,
    oldReasoningAsked: 5, oldReasoningRight: 0, oldReasoningWrong: 0, oldReasoningPlain: 5, oldReasoningTyped: 0,
    newFactAsked: 5, newFactRight: 5, newFactWrong: 0, newFactPlain: 0, newFactTyped: 0, newCurrentAsked: 5, newCurrentRight: 0, newCurrentWrong: 0, newCurrentPlain: 0, newCurrentTyped: 5,
    newReasoningAsked: 5, newReasoningRight: 5, newReasoningWrong: 0, newReasoningPlain: 0, newReasoningTyped: 0, errors: 0 });
  assert.equal(prompts.length, 30); assert.equal(opened.size, 0, 'every session it opened was closed');
  for (const line of L.SYNTHETIC_MEMORIES) assert.ok(prompts.every((p) => p.includes(line)), 'the synthetic notes ride every prompt');
  const clean = sanitizeResult('light-facts', { ...out, durationMs: 1 });
  assert.deepEqual(clean.metrics, out.metrics); assert.ok(Object.keys(out.metrics).length <= 64);
  for (const [k, v] of Object.entries(clean.metrics)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/); assert.equal(typeof v, 'number'); }
  assert.ok(!JSON.stringify(clean).includes('Canberra') && !JSON.stringify(clean).includes('guitar') && !JSON.stringify(clean).includes('550'), 'no answer and no memory line in the result');
  assert.deepEqual(await L.run({ platform: 'linux', root: KIT_ROOT, fetchImpl }), { status: 'not-run', code: 'PLATFORM' });
});

test('stage talk-1: the native build, the talk parts, Apple and the memory block, then the two desk routing parts', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['talk-1'], ['kit-self-check', 'locai-launcher', 'native-apps-build', 'talk', 'talk-turns', 'talk-waits', 'light-facts', 'desk2-what-is-this']);   // v6.8.8 Gate M (item 4a); v6.8.8.3 G1: the later turns split off the talk part
  assert.equal(list.probes['talk-waits'].module, 'scripts/probe/probes/talk-waits.mjs'); assert.equal(list.probes['light-facts'].module, 'scripts/probe/probes/light-facts.mjs');
  for (const id of ['talk-turns', 'talk-waits', 'light-facts']) assert.equal(list.probes[id].platform, 'darwin');
  assert.equal(list.probes['talk-turns'].module, 'scripts/probe/probes/talk-turns.mjs');
  assert.equal(list.probes.talk.module, 'scripts/probe/probes/talk.mjs'); assert.equal(list.probes.talk.platform, 'darwin');
});

// v6.8.8.3 corrective G1: the talk part made 69 numbers for one result and the receipt dropped five. The talk part is now
// two results; together they hold every number, and each fits the receipt whole.
test('the talk part is two results of at most 64 numbers each, nothing dropped, nothing lost', async () => {
  const records = [rec(T1_FIRST), rec(T1_REST, { turnId: 'apple-u1-l1', route: { ...follow, joined: true } }), ...rest()];
  const fetchImpl = async (url) => (new URL(url).pathname === '/tai/telemetry/turns' ? Response.json({ turns: records }) : Response.json({ days: 30 }));
  const ctx = { root: KIT_ROOT, fetchImpl, silent: true, out: { write() {} }, now: () => 1_000_000, ask: async () => 'y' };
  setTalkSinceForTests(null);
  assert.deepEqual(await talkTurnsStep(ctx), { status: 'not-run', code: 'TALK_PART_NOT_RUN' }, 'before the talk part ran');
  const talk = await talkStep(ctx);
  const turns = await talkTurnsStep({ ...ctx, ask: async () => { throw new Error('talk-turns must not ask'); } });
  assert.deepEqual([turns.status, turns.code], ['pass', 'LATER_TURNS_FOUND']);
  const all = { ...talkMetrics(records.filter((r) => r.at >= 1_000_000)), rereadLastRun: false };
  for (const [id, out] of [['talk', talk], ['talk-turns', turns]]) {
    assert.ok(Object.keys(out.metrics).length > 0 && Object.keys(out.metrics).length <= 64, `${id}: ${Object.keys(out.metrics).length} metrics`);
    const clean = sanitizeResult(id, { ...out, durationMs: 1 });
    assert.deepEqual(Object.keys(clean.metrics), Object.keys(out.metrics), `${id}: every metric survives the receipt`);
    for (const [k, v] of Object.entries(out.metrics)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/); assert.ok(typeof v === 'number' || typeof v === 'boolean', k); }
  }
  const held = { ...talk.metrics, ...turns.metrics };
  assert.deepEqual(Object.keys(held).sort(), Object.keys(all).sort(), 'together they hold every key');
  assert.equal(Object.keys(talk.metrics).filter((k) => k in turns.metrics).length, 0, 'no key twice');
  for (const k of Object.keys(all)) if (k !== 'rereadLastRun') assert.deepEqual(held[k], all[k], k);
  setTalkSinceForTests(null);
});
