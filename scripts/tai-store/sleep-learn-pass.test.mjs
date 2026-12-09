// v6.8.8.2 Gate D (D4–D7): a whole sleep pass through createSleepService — mine, replay, apply, announce, undo, watchdog.
// Temp folders, a real memory store, a scripted typed decide, stubbed rules/setPin/routingSet. No model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { createMemoryStore } from './memory.mjs';
import { createSleepService, assertAllowed, FORBIDDEN_CHANGES, ALLOWED_CHANGES, PCC_CALLS_PER_NIGHT } from './sleep.mjs';
import { lessonLine, FIT } from './sleepLearn.mjs';
import { VARIATION_INSTRUCTIONS } from './sleepDream.mjs';
// A stand-in for the router's instructions (test input, never sent to a model).
const BASE_RULES = 'ROUTER';

// v6.8.8.3 Gate E5: a lesson the replay accepts is also asked three other ways per source turn. The private cloud answers {"variations":[...]};
// Apple on device answers VARIATION_SCHEMA (v1..v3). These fakes write three plain rewordings of the message, and answer the lesson on them.
const rewordings = (t) => [`so, ${t}`, `${t}, quickly`, `tell me: ${t}`];
const withVariations = (fn) => async (prompt, ins, schema, sig) => schema?.name === 'Variations'
  ? { values: Object.fromEntries(rewordings(prompt.replace(/^The message: /, '')).map((v, i) => [`v${i + 1}`, v])) }
  : fn(prompt, ins, schema, sig);
const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const HOUR = 3_600_000;
/* v6.8.8.6 session 4 (Gate E, rule 19): a pass in the overnight window (01:00–06:00) gives its first draftable problem to the
   heavier step (sleepHeavy.mjs; gate-e-heavy-pass.test.mjs pins that). These tests pin the light draft path, so their clock
   moved from 02:00 to a quiet-time afternoon, outside the window. */
const START = new Date(2026, 10, 25, 14).getTime();
const LESSON_PROMPT = 'who won the match last night';
const reasked = { reaskedWithin30s: true };
const turn = (n, at, intent, { answeredBy = 'apple', outcome = {}, route = {}, prompt = `${intent} question ${n}` } = {}) =>
  ({ turnId: `t-${intent}-${n}`, at, mode: 'qwen-apple', answeredBy, route: { intent, tier: 'apple-model', ...route }, outcome, text: { prompt, response: 'ok' } });
/** A day that mines to one deep pin (writing: 2 of 6 Apple turns re-asked, the deep seat clean) and one lesson (fresh, no lookup, re-asked). */
const day = (at, tag = 0) => [
  ...Array.from({ length: 6 }, (_, i) => turn(`${tag}a${i}`, at + i, 'writing', i < 2 ? { outcome: reasked } : {})),
  ...Array.from({ length: 4 }, (_, i) => turn(`${tag}d${i}`, at + 10 + i, 'writing', { answeredBy: 'qwen' })),
  turn(`${tag}f`, at + 20, 'chat', { prompt: LESSON_PROMPT, outcome: reasked, route: { needsFreshInformation: true, webLookup: { sources: [] } } }),
];
const lessonOf = { id: 'x', text: LESSON_PROMPT, fields: { needs_fresh_information: true } };
// The stub typed decision: the lesson line in the instructions makes the lesson's own prompt fresh; everything else keeps its answer.
const decide = withVariations(async (prompt, instructions) => ({ values: { intent: 'chat', needs_fresh_information: prompt.includes(LESSON_PROMPT) && instructions.includes(lessonLine(lessonOf)) } }));
const routingSet = () => ({ samples: [{ id: 'r1', input: 'hello', intent: 'chat' }, { id: 'r2', input: 'draft a poem', intent: 'writing' }], router: { instructions: BASE_RULES, schema: {} } });

function world({ ownerPinAfterPlan = false, rulesInit = [], pcc = null, decideFn = decide, routing = routingSet } = {}) {
  let t = START;
  const now = () => t;
  const turns = [];
  const state = { rules: [...rulesInit], pinCalls: [], rulesCalls: 0 };
  const store = createMemoryStore({ dir: tmp('learn-mem-'), now });
  const dir = tmp('learn-dir-');
  const svc = createSleepService({ dir, memory: () => store, turns: () => turns, decide: decideFn, now, autoTick: false, pcc,
    conversationLive: () => false, critical: () => false, idleWork: () => true, routingSet: routing,
    rules: () => { state.rulesCalls++; return { rules: ownerPinAfterPlan && state.rulesCalls > 1 ? [{ intent: 'writing', pin: 'apple' }] : state.rules }; },
    setPin: (intent, pin, reason) => { state.pinCalls.push([intent, pin, reason]); state.rules = state.rules.filter((r) => r.intent !== intent); if (pin !== 'auto') state.rules.push({ intent, pin }); } });
  return { svc, turns, state, dir, store, advance: (ms) => { t += ms; }, now: () => t };
}

test('a pass mines one pin and one lesson, replays both, applies them and announces them with their replay scores', async () => {
  const w = world();
  w.turns.push(...day(START - 2 * HOUR));
  const r = await w.svc.run({ scheduled: false });
  assert.equal(r.finished, true);
  assert.deepEqual(w.state.pinCalls.map((c) => c.slice(0, 2)), [['writing', 'deep']]);
  assert.ok(w.svc.routerExtras().lessons.text.includes(lessonLine(lessonOf)), 'the lesson is in the slice the router reads');
  assert.ok(w.svc.routerExtras().lessons.rev >= 1);
  assert.equal(w.svc.status().lessons.count, 1);
  assert.equal(w.svc.status().lastMined.candidates, 2);
  const un = w.svc.unseen();
  const pin = un.find((c) => c.kind === 'routing-pin'), lsn = un.find((c) => c.kind === 'decision-lesson');
  assert.equal(pin.intent, 'writing');
  assert.equal(pin.pin, 'deep');
  assert.equal(pin.evidence.rates.light.turns, 6);   // S2b: evidence, not a replay
  assert.equal(pin.evidence.rates.windowDays, 7);
  assert.deepEqual(lsn.replay.sources, { n: 1, before: 0, after: 1 });
  assert.deepEqual(lsn.replay.set.lost, []);
  assert.equal(lsn.replay.set.n, 2);
});

test('Undo of the pin sets it back to auto, dismisses the candidate, and a later pass never proposes it again', async () => {
  const w = world();
  w.turns.push(...day(START - 2 * HOUR));
  await w.svc.run({ scheduled: false });
  const pin = w.svc.changeList().find((c) => c.kind === 'routing-pin');
  assert.deepEqual(w.svc.undo(pin.id), { ok: true });
  assert.deepEqual(w.state.pinCalls.at(-1).slice(0, 2), ['writing', 'auto']);
  assert.ok(!w.svc.unseen().some((c) => c.id === pin.id), 'an owner-undone change is not announced');
  const calls = w.state.pinCalls.length;
  w.advance(HOUR);
  w.turns.push(...day(w.now() - 1000, 'again'));
  await w.svc.run({ scheduled: false });
  assert.equal(w.state.pinCalls.length, calls, 'dismissed: no second pin');
});

test('Undo of the lesson takes it out of the slice; a pin Ty set since is changed-since and left alone', async () => {
  const w = world();
  w.turns.push(...day(START - 2 * HOUR));
  await w.svc.run({ scheduled: false });
  const lsn = w.svc.changeList().find((c) => c.kind === 'decision-lesson'), pin = w.svc.changeList().find((c) => c.kind === 'routing-pin');
  assert.deepEqual(w.svc.undo(lsn.id), { ok: true });
  assert.equal(w.svc.routerExtras().lessons.text, '');
  w.state.rules = [{ intent: 'writing', pin: 'qwen' }];
  const calls = w.state.pinCalls.length;
  assert.deepEqual(w.svc.undo(pin.id), { ok: false, code: 'changed-since' });
  assert.equal(w.state.pinCalls.length, calls);
});

test('a pin is not applied over an owner pin: not proposed, and refused if the owner pins after the plan', async () => {
  const owner = world({ rulesInit: [{ intent: 'writing', pin: 'apple' }] });
  owner.turns.push(...day(START - 2 * HOUR));
  await owner.svc.run({ scheduled: false });
  assert.equal(owner.state.pinCalls.length, 0);
  assert.ok(owner.svc.routerExtras().lessons.text.includes(LESSON_PROMPT), 'the lesson is still learned');
  const late = world({ ownerPinAfterPlan: true });
  late.turns.push(...day(START - 2 * HOUR));
  await late.svc.run({ scheduled: false });
  assert.equal(late.state.pinCalls.length, 0, 'the owner pin that appeared after planning wins');
  assert.ok(!late.svc.changeList().some((c) => c.kind === 'routing-pin'));
});

test('the watchdog reverts a change when the intent got worse afterwards, and unseen() says so', async () => {
  const w = world();
  w.turns.push(...day(START - 2 * HOUR));
  await w.svc.run({ scheduled: false });
  const pin = w.svc.changeList().find((c) => c.kind === 'routing-pin');
  w.advance(HOUR);
  // the next 15 writing turns after the pin: over half re-asked, against 20% before
  w.turns.push(...Array.from({ length: 15 }, (_, i) => turn(`w${i}`, w.now() + i, 'writing', { answeredBy: 'qwen', outcome: i < 8 ? reasked : {} })));
  w.advance(HOUR);
  await w.svc.run({ scheduled: false });
  const after = w.svc.changeList().find((c) => c.id === pin.id);
  assert.equal(after.undoneBy, 'watchdog');
  assert.match(after.undoneWhy, /writing/);
  assert.deepEqual(w.state.pinCalls.at(-1).slice(0, 2), ['writing', 'auto']);
  const listed = w.svc.unseen().find((c) => c.id === pin.id);
  assert.ok(listed, 'a watchdog revert is announced');
  assert.equal(listed.undoneBy, 'watchdog');
  assert.ok(!w.svc.changeList().find((c) => c.kind === 'decision-lesson').undoneAt, 'the lesson (chat) had no later turns and stays');
});

test('assertAllowed still refuses every forbidden kind and allows the learned ones', () => {
  assert.deepEqual([...FORBIDDEN_CHANGES], ['capability', 'approval', 'permission', 'spend', 'consent', 'persona', 'house-rule', 'source-permission']);
  for (const k of FORBIDDEN_CHANGES) assert.throws(() => assertAllowed(k), undefined, k);
  for (const k of ['routing-pin', 'decision-lesson']) assert.doesNotThrow(() => assertAllowed(k), k);
});


// ───────── v6.8.8.2 Gate S (S1–S4): the pass's counts, the baseline, PCC-drafted lessons, the cap ─────────
const journalOf = (w) => readFileSync(join(w.dir, 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const stateOf = (w) => JSON.parse(readFileSync(join(w.dir, 'state.json'), 'utf8'));

test('S4: the finished row and status().lastPass carry looked, candidates, kept, dropped, brains, pccCalls and seen', async () => {
  const w = world();
  w.turns.push(...day(START - 2 * HOUR), turn('rep', START - HOUR, 'chat', { route: { repeatedOwnLine: true } }));
  await w.svc.run({ scheduled: false });
  const fin = journalOf(w).find((r) => r.type === 'finished');
  assert.deepEqual(fin.looked, { turns: 12, memories: 0 });
  assert.equal(fin.candidates, 2); assert.equal(fin.kept, 2); assert.equal(fin.dropped, 0);
  assert.equal(fin.brains, 'on-device only'); assert.equal(fin.pccCalls, 0);
  assert.ok(fin.seen['repeated-own-line'] >= 1, 'a signal with no remedy in reach is counted, not dropped');
  const plan = journalOf(w).find((r) => r.type === 'plan');
  assert.equal(plan.summary.looked.turns, 12); assert.equal(plan.summary.candidates, 2);
  const lp = w.svc.status().lastPass;
  assert.equal(lp.candidates, 2); assert.equal(lp.kept, 2); assert.equal(lp.dropped, 0); assert.equal(lp.brains, 'on-device only'); assert.deepEqual(lp.looked, fin.looked); assert.deepEqual(lp.seen, fin.seen);
  assert.equal(stateOf(w).lastMined.windowDays, 7);
  // a dropped lesson (the typed decision never changes with it) counts as dropped, the pin is still kept
  const d = world({ decideFn: async () => ({ values: { intent: 'chat', needs_fresh_information: false } }) });
  d.turns.push(...day(START - 2 * HOUR));
  await d.svc.run({ scheduled: false });
  const f2 = journalOf(d).find((r) => r.type === 'finished');
  assert.equal(f2.candidates, 2); assert.equal(f2.kept, 1); assert.equal(f2.dropped, 1);
  assert.equal(d.svc.status().lastPass.dropped, 1);
});

test('S1: mining is a rolling 7 days: a pass reads yesterday\'s friction, not only what came since the last pass; old records are ignored', async () => {
  const w = world();
  w.turns.push(...day(START - 3 * 24 * HOUR));
  await w.svc.run({ scheduled: false });
  assert.equal(w.state.pinCalls.length, 1, 'three-day-old friction is mined');
  const old = world();
  old.turns.push(...day(START - 9 * 24 * HOUR));
  await old.svc.run({ scheduled: false });
  assert.equal(old.state.pinCalls.length, 0); assert.equal(old.svc.status().lastMined.turns, 0);
});

test('S1: a dropped candidate is remembered (tried) and not replayed on the next pass; new evidence brings it back', async () => {
  let asked = 0;
  const w = world({ decideFn: async () => { asked++; return { values: { intent: 'chat', needs_fresh_information: false } }; } });
  w.turns.push(...day(START - 2 * HOUR));
  await w.svc.run({ scheduled: false });
  const first = asked;
  assert.ok(first > 0); assert.ok(Object.keys(stateOf(w).tried).some((k) => k.startsWith('lesson|')));
  w.advance(5 * HOUR);
  // G0.2: a turn of his with no friction arrives (so the pass mines, and is not a quiet one); the dropped candidate is skipped as tried
  w.turns.push(turn('calm', w.now() - 10, 'chat', { prompt: 'thanks' }));
  await w.svc.run({ scheduled: false });
  assert.equal(asked, first, 'nothing new: not replayed');
  assert.equal(w.svc.status().lastMined.skipped.tried >= 1, true);
  w.advance(HOUR);
  w.turns.push(turn('fresh', w.now() - 10, 'chat', { prompt: LESSON_PROMPT, outcome: reasked, route: { needsFreshInformation: true, webLookup: { sources: [] } } }));
  w.advance(5 * HOUR);
  await w.svc.run({ scheduled: false });
  assert.ok(asked > first, 'a newer source turn: replayed again');
});

test('S2b: the routing set\'s "before" side is asked once per pass for two lessons, and again after a kept lesson changes the live slice', async () => {
  let setBefore = 0, setWith = 0;
  const L2 = 'what is the latest on the election';
  const l1 = { text: LESSON_PROMPT, fields: { needs_fresh_information: true } }, l2 = { text: L2, fields: { needs_fresh_information: true } };
  const decideC = withVariations(async (prompt, ins) => {
    if (prompt === 'hello') { if (ins.includes('Example:')) setWith++; else setBefore++; }
    return { values: { intent: 'chat', needs_fresh_information: (prompt.includes(LESSON_PROMPT) && ins.includes(lessonLine(l1))) || (prompt.includes(L2) && ins.includes(lessonLine(l2))) } };
  });
  const w = world({ decideFn: decideC });
  w.turns.push(
    turn('l1', START - HOUR, 'chat', { prompt: LESSON_PROMPT, outcome: reasked, route: { needsFreshInformation: true, webLookup: { sources: [] } } }),
    turn('l2', START - 2 * HOUR, 'chat', { prompt: L2, outcome: reasked, route: { needsFreshInformation: true, webLookup: { sources: [] } } }));
  await w.svc.run({ scheduled: false });
  assert.equal(w.svc.status().lessons.count, 2, 'both lessons kept');
  // the first lesson (newest turn) is replayed with no live lessons (computed); once kept, the live slice differs, so the
  // second computes a new baseline: 'hello' was asked without lessons exactly once (the first lesson's before side)
  assert.equal(setBefore, 1);
  assert.equal(setWith, 3, 'after-side of lesson 1, and (recomputed for the changed live slice) before and after of lesson 2');
  // two lessons replayed where the first is NOT kept: the live slice is unchanged and the baseline is reused
  setBefore = 0;
  const w2 = world({ decideFn: async (prompt, ins) => { if (prompt === 'hello') setBefore++; return { values: { intent: 'chat', needs_fresh_information: false } }; } });
  w2.turns.push(
    turn('l1', START - HOUR, 'chat', { prompt: LESSON_PROMPT, outcome: reasked, route: { needsFreshInformation: true, webLookup: { sources: [] } } }),
    turn('l2', START - 2 * HOUR, 'chat', { prompt: L2, outcome: reasked, route: { needsFreshInformation: true, webLookup: { sources: [] } } }));
  await w2.svc.run({ scheduled: false });
  assert.equal(w2.svc.status().lessons.count, 0);
  assert.equal(setBefore, 3, 'one before side (shared) + one after side per lesson (2); not four');
});

// A routing set with real fields, as the draft step reads them.
const FIELDS = [
  { name: 'intent', kind: 'enum', choices: ['chat', 'web', 'writing'], description: 'intent' },
  { name: 'needs_fresh_information', kind: 'boolean', description: 'fresh?' },
  { name: 'request', kind: 'string', description: 'text' },
];
const routingFields = () => ({ samples: [{ id: 'r1', input: 'hello', intent: 'chat' }], router: { instructions: BASE_RULES, schema: { name: 'Router', fields: FIELDS } }, exchangeField: { name: 'continues_topic', kind: 'boolean', description: 'continues?' } });
const DRAFT_PROMPT = 'yes please do that';
const draftTurns = () => [
  turn('o', START - 3 * HOUR, 'chat', { prompt: 'any news on the match', route: { offer: { kind: 'lookup' } } }),
  turn('draft', START - 2 * HOUR, 'chat', { prompt: DRAFT_PROMPT, route: { offerAccepted: { ran: false } } }),   // a lesson signal no rule turns into a lesson
];
// The private cloud's default reply: a variations request (E5) gets three rewordings of the message, anything else the lesson draft.
const pccReply = (messages) => messages[0]?.content?.startsWith(VARIATION_INSTRUCTIONS.slice(0, 30))
  ? JSON.stringify({ variations: rewordings(String(messages[1].content).match(/^The message: (.*)\n/)?.[1] ?? '') })
  : '{"field":"needs_fresh_information","value":true}';
const PLAN_YES = { allowed: true, line: 'Sleep may use up to 15 more calls.' }, PLAN_NO = { allowed: false, why: 'limited', line: 'The private cloud is at its limit.' };
const pccStub = ({ ready = true, appleState = 'below-limit', plan = PLAN_YES, reply = pccReply, ok = true } = {}) => {
  const calls = [];
  return { calls, ready: () => ready, quota: async () => ({ appleState }), plan: async () => plan, chat: async ({ messages }) => { calls.push(messages); return { text: reply(messages), receipt: { ok, totalMs: 5 } }; } };
};
const helpful = withVariations(async (prompt, ins) => ({ values: { intent: 'chat', needs_fresh_information: prompt.includes(DRAFT_PROMPT) && ins.includes(lessonLine({ text: DRAFT_PROMPT, fields: { needs_fresh_information: true } })) } }));

test('S3: a lesson drafted by the private cloud that AFM\'s replay accepts is kept, journalled with both brains', async () => {
  const pcc = pccStub();
  const w = world({ pcc, routing: routingFields, decideFn: helpful });
  w.turns.push(...draftTurns());
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 2, 'the draft, then (E5) the variations of its one source turn, asked only after the replay accepted it');
  const c = w.svc.changeList().find((x) => x.kind === 'decision-lesson');
  assert.ok(c, 'kept'); assert.deepEqual(c.lesson.fields, { needs_fresh_information: true }); assert.deepEqual(c.brains, { proposed: 'pcc', judged: 'afm' });
  const rows = journalOf(w);
  assert.equal(rows.filter((r) => r.type === 'pcc').length, 2);
  assert.equal(rows.find((r) => r.type === 'dream' && r.what === 'lesson').verdict, 'drafted');
  assert.deepEqual(rows.filter((r) => r.type === 'dream' && r.what === 'variations').map((r) => [r.proposed, r.variations.length]), [['pcc', 3]]);
  const fin = rows.find((r) => r.type === 'finished');
  assert.equal(fin.brains, 'on-device + private cloud'); assert.equal(fin.pccCalls, 2); assert.equal(fin.kept, 1);
});

test('S3: a lesson the private cloud drafted that AFM\'s replay rejects is dropped, journalled, and remembered as tried', async () => {
  const pcc = pccStub();
  const w = world({ pcc, routing: routingFields, decideFn: async () => ({ values: { intent: 'chat', needs_fresh_information: false } }) });
  w.turns.push(...draftTurns());
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 1);
  assert.equal(w.svc.changeList().filter((c) => c.kind === 'decision-lesson').length, 0); assert.equal(w.svc.status().lessons.count, 0);
  const done = journalOf(w).find((r) => r.type === 'done' && r.stepId === 'draft-0');
  assert.equal(done.verdict.keep, false); assert.deepEqual(done.changes, []);
  const tried = Object.entries(stateOf(w).tried ?? {});
  // G0.2: remembered under the lesson's stable key and under the draft's own key (the turn is not drafted again)
  assert.equal(tried.length, 2); assert.ok(tried.every(([, v]) => v.keep === false));
  assert.deepEqual(tried.map(([k]) => k.split('|')[0]).sort(), ['draft', 'lesson']);
  const fin = journalOf(w).find((r) => r.type === 'finished');
  assert.equal(fin.dropped, 1); assert.equal(fin.kept, 0);
});

test('S3: a draft the private cloud writes badly (same value as decided, unknown field) is no lesson and costs no replay', async () => {
  let asked = 0;
  const pcc = pccStub({ reply: () => '{"field":"nope","value":true}' });
  const w = world({ pcc, routing: routingFields, decideFn: async () => { asked++; return { values: {} }; } });
  w.turns.push(...draftTurns());
  await w.svc.run({ scheduled: false });
  assert.equal(asked, 0);
  const d = journalOf(w).find((r) => r.type === 'dream' && r.what === 'lesson');
  assert.equal(d.verdict, 'none'); assert.equal(d.why, 'no-field');
});

test('S3: with no private cloud, Apple on device drafts the lesson (and decides it)', async () => {
  const draftDecide = async (prompt, ins, schema) => {
    if (schema?.name === 'LessonDraft') return { values: { field: 'needs_fresh_information', boolean_value: true } };
    return helpful(prompt, ins, schema);
  };
  const w = world({ pcc: null, routing: routingFields, decideFn: draftDecide });
  w.turns.push(...draftTurns());
  await w.svc.run({ scheduled: false });
  const c = w.svc.changeList().find((x) => x.kind === 'decision-lesson');
  assert.ok(c); assert.deepEqual(c.brains, { proposed: 'afm', judged: 'afm' });
  assert.equal(journalOf(w).find((r) => r.type === 'dream' && r.what === 'lesson').proposed, 'afm');
});

test('S3: PCC unavailable (not ready, or no client) runs on-device only: a brains row says so, no pcc rows, finished.brains on-device only', async () => {
  for (const pcc of [null, pccStub({ ready: false })]) {
    const w = world({ pcc, routing: routingFields, decideFn: helpful });
    w.turns.push(...draftTurns());
    await w.svc.run({ scheduled: false });
    const rows = journalOf(w), b = rows.find((r) => r.type === 'brains');
    assert.equal(b.privateCloud, false); assert.match(b.line, /unavailable/); assert.match(b.line, /on-device only/);
    assert.equal(rows.filter((r) => r.type === 'pcc').length, 0);
    assert.equal(rows.find((r) => r.type === 'finished').brains, 'on-device only');
    if (pcc) assert.equal(pcc.calls.length, 0);
  }
});

test('S3 (v6.8.8.7 s2): the launcher\'s plan says no (limited): the private cloud is never called and the journal says why', async () => {
  const pcc = pccStub({ plan: PLAN_NO });
  const w = world({ pcc, routing: routingFields, decideFn: helpful });
  w.turns.push(...draftTurns());
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 0);
  const b = journalOf(w).find((r) => r.type === 'brains'); assert.equal(b.privateCloud, false); assert.equal(b.why, 'limited'); assert.equal(b.plan, PLAN_NO.line);
  assert.equal(w.svc.status().lastPass.brains, 'on-device only');
});

test('S3: the per-night private-cloud cap: PCC_CALLS_PER_NIGHT (15) journalled calls within 24 h stop it; older ones do not count', async () => {
  const { appendFileSync } = await import('node:fs');
  const seed = (w, at) => appendFileSync(join(w.dir, 'journal.jsonl'), Array.from({ length: PCC_CALLS_PER_NIGHT }, () => JSON.stringify({ type: 'pcc', passId: 'old', at, what: 'merge', ok: true })).join('\n') + '\n');
  const capped = pccStub(), a = world({ pcc: capped, routing: routingFields, decideFn: helpful });
  seed(a, START - 2 * HOUR);
  a.turns.push(...draftTurns());
  await a.svc.run({ scheduled: false });
  assert.equal(capped.calls.length, 0);
  assert.equal(journalOf(a).find((r) => r.type === 'brains').why, 'nightly-cap');
  const open = pccStub(), b = world({ pcc: open, routing: routingFields, decideFn: helpful });
  seed(b, START - 25 * HOUR);
  b.turns.push(...draftTurns());
  await b.svc.run({ scheduled: false });
  assert.equal(open.calls.length, 2, 'rows older than 24 h are not counted (the draft and its variations)');
  // within one pass the cap also holds: one call left is used by the draft, so the variations fall to Apple on device
  const one = pccStub(), c = world({ pcc: one, routing: routingFields, decideFn: helpful });
  appendFileSync(join(c.dir, 'journal.jsonl'), Array.from({ length: PCC_CALLS_PER_NIGHT - 1 }, () => JSON.stringify({ type: 'pcc', passId: 'old', at: START - HOUR, what: 'x', ok: true })).join('\n') + '\n');
  c.turns.push(...draftTurns(), ...draftTurns().map((r) => ({ ...r, turnId: `${r.turnId}-b`, sessionId: 's2', at: r.at + 1 })));
  await c.svc.run({ scheduled: false });
  assert.equal(one.calls.length, 1);
});

test('D7/S3: assertAllowed refuses every forbidden kind and allows memory-rewrite', () => {
  assert.ok(ALLOWED_CHANGES.includes('memory-rewrite'));
  assert.equal(assertAllowed('memory-rewrite'), 'memory-rewrite');
  for (const k of ['capability', 'approval', 'permission', 'spend', 'consent', 'persona', 'house-rule', 'source-permission']) assert.throws(() => assertAllowed(k), (e) => e.code === 'forbidden-change', k);
});

test('S2b: SCREEN_SCHEMA passes the same check as Swift\'s decide (a name and a kind of enum, boolean or string on every field)', async () => {
  const { SCREEN_SCHEMA } = await import('./sleep.mjs');
  assert.ok(SCREEN_SCHEMA.fields.length >= 1 && SCREEN_SCHEMA.fields.length <= 16);
  for (const f of SCREEN_SCHEMA.fields) { assert.equal(typeof f.name, 'string'); assert.ok(['enum', 'boolean', 'string'].includes(f.kind), `${f.name}: kind ${f.kind}`); assert.equal(f.type, undefined); if (f.kind === 'enum') assert.ok(f.choices?.length); }
});

test('S0: dryRun plans like a pass, carries counts only (no memory or turn text), and changes nothing', async () => {
  const w = world({ pcc: pccStub({ appleState: 'approaching-limit', plan: PLAN_NO }) });
  const SECRET = 'PLANTED-SECRET-WORDS';
  w.store.put({ text: `Ty likes ${SECRET} a lot`, kind: 'fact', source: 'owner' }, { by: 'owner' });
  w.turns.push(...day(START - 2 * HOUR), turn('s', START - HOUR, 'chat', { prompt: SECRET }));
  const files = () => { try { return readFileSync(join(w.dir, 'journal.jsonl'), 'utf8'); } catch { return ''; } };
  const before = files();
  const b = await w.svc.dryRun();
  assert.equal(files(), before, 'no journal row written'); assert.equal(w.state.pinCalls.length, 0); assert.equal(w.svc.status().lessons.count, 0);
  assert.ok(!JSON.stringify(b).includes(SECRET));
  assert.equal(b.windowDays, 7); assert.equal(b.memories.live, 1); assert.equal(b.candidates.byKind['routing-pin'], 1);
  assert.equal(b.privateCloud.mayWrite, false); assert.equal(b.privateCloud.why, 'limited'); assert.equal(b.privateCloud.appleState, 'approaching-limit'); assert.equal(b.privateCloud.perNight, PCC_CALLS_PER_NIGHT);
  assert.ok(b.friction.signals['re-asked'] >= 2);
  assert.equal(b.fit.needed, FIT.minUsed, 'the dry run reports the same sample minimum the fit uses');
});
