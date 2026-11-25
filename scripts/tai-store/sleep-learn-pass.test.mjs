// v6.8.8.2 Gate D (D4–D7): a whole sleep pass through createSleepService — mine, replay, apply, announce, undo, watchdog.
// Temp folders, a real memory store, a scripted typed decide, stubbed rules/setPin/routingSet. No model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from './memory.mjs';
import { createSleepService, assertAllowed, FORBIDDEN_CHANGES } from './sleep.mjs';
import { lessonLine } from './sleepLearn.mjs';
// A stand-in for the router's instructions (test input, never sent to a model).
const BASE_RULES = 'ROUTER';

const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const HOUR = 3_600_000;
const START = new Date(2026, 10, 25, 2).getTime();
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
const decide = async (prompt, instructions) => ({ values: { intent: 'chat', needs_fresh_information: prompt === LESSON_PROMPT && instructions.includes(lessonLine(lessonOf)) } });
const routingSet = () => ({ samples: [{ id: 'r1', input: 'hello', intent: 'chat' }, { id: 'r2', input: 'draft a poem', intent: 'writing' }], router: { instructions: BASE_RULES, schema: {} } });

function world({ ownerPinAfterPlan = false, rulesInit = [] } = {}) {
  let t = START;
  const now = () => t;
  const turns = [];
  const state = { rules: [...rulesInit], pinCalls: [], rulesCalls: 0 };
  const store = createMemoryStore({ dir: tmp('learn-mem-'), now });
  const svc = createSleepService({ dir: tmp('learn-dir-'), memory: () => store, turns: () => turns, decide, now, autoTick: false,
    conversationLive: () => false, critical: () => false, idleWork: () => true, routingSet,
    rules: () => { state.rulesCalls++; return { rules: ownerPinAfterPlan && state.rulesCalls > 1 ? [{ intent: 'writing', pin: 'apple' }] : state.rules }; },
    setPin: (intent, pin, reason) => { state.pinCalls.push([intent, pin, reason]); state.rules = state.rules.filter((r) => r.intent !== intent); if (pin !== 'auto') state.rules.push({ intent, pin }); } });
  return { svc, turns, state, advance: (ms) => { t += ms; }, now: () => t };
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
  assert.equal(pin.replay.keep, true);
  assert.equal(pin.replay.sources.after, 2);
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
  // the next 10 writing turns after the pin: half re-asked, against 20% before
  w.turns.push(...Array.from({ length: 10 }, (_, i) => turn(`w${i}`, w.now() + i, 'writing', { answeredBy: 'qwen', outcome: i < 5 ? reasked : {} })));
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
