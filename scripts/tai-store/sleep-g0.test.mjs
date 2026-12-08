// v6.8.8.3 Gate 0 (G0.2): the sleep pass spends what it has to. Ty's night reproduced (five passes, three draftable turns, a
// private cloud whose drafts differ every call, 15 calls a night then), the stable candidate key, the quiet pass, the nightly
// draft cap, turns whose intent cannot be judged, the watchdog, Undo's dismissals and what the dry run reports.
// Journal-shaped fixtures, a stub private cloud and a stub typed decision. No model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from './memory.mjs';
import { createSleepService, PCC_CALLS_PER_NIGHT } from './sleep.mjs';
import { VARIATION_INSTRUCTIONS } from './sleepDream.mjs';
import { mineFriction, candidateKey, triedBefore, watchdog, replayCanJudge, intentKnown, lessonLine, LESSONS_PER_NIGHT } from './sleepLearn.mjs';

// A stand-in for the router's instructions (test input, never sent to a model).
const BASE_RULES = 'ROUTER';
const HOUR = 3_600_000;
/* v6.8.8.6 session 4 (Gate E, rule 19): a pass in the overnight window (01:00–06:00) gives its first draftable problem to the
   heavier step (sleepHeavy.mjs; gate-e-heavy-pass.test.mjs pins that). These tests pin the light draft path, so their clock
   moved from 02:00 to a quiet-time afternoon, outside the window. */
const START = new Date(2026, 10, 25, 14).getTime();
const reasked = { reaskedWithin30s: true };
// v6.8.8.3 Gate E5: a lesson the replay accepts is asked three other ways per source turn (the private cloud writes them, else Apple on
// device through VARIATION_SCHEMA). These fakes write three plain rewordings.
const rewordings = (t) => [`so, ${t}`, `${t}, quickly`, `tell me: ${t}`];
const isVariationsAsk = (messages) => messages[0]?.content?.startsWith(VARIATION_INSTRUCTIONS.slice(0, 30));
const variationsReply = (messages) => JSON.stringify({ variations: rewordings(String(messages[1].content).match(/^The message: (.*)\n/)?.[1] ?? '') });
const withVariations = (fn) => async (prompt, ins, schema, sig) => schema?.name === 'Variations'
  ? { values: Object.fromEntries(rewordings(prompt.replace(/^The message: /, '')).map((v, i) => [`v${i + 1}`, v])) }
  : fn(prompt, ins, schema, sig);
const tmp = (p) => mkdtempSync(join(tmpdir(), p));

/** One turn record. `intent` undefined = the record carries no intent. Every reply differs (no repeated-own-line). */
const turn = (id, at, intent, { answeredBy = 'apple', outcome = {}, route = {}, prompt = `${intent ?? 'none'} question ${id}`, sessionId = `s-${id}`, tier = 'apple-model' } = {}) =>
  ({ turnId: id, sessionId, at, mode: 'qwen-apple', answeredBy, route: { ...(intent === undefined ? {} : { intent }), tier, ...route }, outcome, text: { prompt, response: `reply to ${id}` } });
/** Her offer, then his yes that nothing ran on: a lesson signal (offer-accepted-not-done) no rule turns into a lesson, so it is draftable. */
const draftPair = (n, at, extra = {}) => [
  turn(`o${n}`, at, 'chat', { sessionId: `s${n}`, prompt: `any news on thing ${n}`, route: { offer: { kind: 'lookup' } } }),
  turn(`d${n}`, at + 1000, 'chat', { sessionId: `s${n}`, prompt: `yes do that ${n}`, route: { offerAccepted: { ran: false } }, ...extra }),
];
/** A turn that makes a rule lesson (answered fresh with no lookup, then re-asked). */
const lessonTurn = (n, at, prompt) => turn(`l${n}`, at, 'chat', { prompt, outcome: reasked, route: { needsFreshInformation: true, webLookup: { sources: [] } } });
const calm = (n, at) => turn(`c${n}`, at, 'chat', { prompt: `thanks ${n}` });

const FIELDS = [
  { name: 'intent', kind: 'enum', choices: ['chat', 'web', 'writing'], description: 'intent' },
  { name: 'needs_fresh_information', kind: 'boolean', description: 'fresh?' },
  { name: 'request', kind: 'string', description: 'text' },
];
const routingFields = () => ({ samples: [{ id: 'r1', input: 'hello', intent: 'chat' }], router: { instructions: BASE_RULES, schema: { name: 'Router', fields: FIELDS } }, exchangeField: { name: 'continues_topic', kind: 'boolean', description: 'continues?' } });
/** The replay rejects every lesson: the decision never changes with one. */
const rejecting = async () => ({ values: { intent: 'chat', needs_fresh_information: false, continues_topic: false } });
/** A private cloud whose draft names another field each call (so a draft's own id never repeats). */
function pccCycling({ reply = null, appleState = 'below-limit' } = {}) {
  const calls = [], drafts = [{ field: 'needs_fresh_information', value: true }, { field: 'intent', value: 'web' }, { field: 'continues_topic', value: true }, { field: 'intent', value: 'writing' }];
  return { calls, ready: () => true, quota: async () => ({ appleState }), plan: async () => ({ allowed: appleState === 'below-limit', why: 'limited', line: 'Sleep may use up to 15 more calls.' }),
    chat: async ({ messages }) => { calls.push(messages); return { text: isVariationsAsk(messages) ? variationsReply(messages) : reply ? reply(calls.length) : JSON.stringify(drafts[(calls.length - 1) % drafts.length]), receipt: { ok: true, totalMs: 3 } }; } };
}

function world({ pcc = pccCycling(), decideFn = rejecting, rules = [] } = {}) {
  let t = START;
  const now = () => t;
  const turns = [];
  const state = { rules: [...rules], pinCalls: [] };
  const store = createMemoryStore({ dir: tmp('g0-mem-'), now });
  const dir = tmp('g0-dir-');
  const svc = createSleepService({ dir, memory: () => store, turns: () => turns, decide: decideFn, now, autoTick: false, pcc,
    conversationLive: () => false, critical: () => false, idleWork: () => true, routingSet: routingFields,
    rules: () => ({ rules: state.rules }), setPin: (intent, pin) => { state.pinCalls.push([intent, pin]); state.rules = state.rules.filter((r) => r.intent !== intent); if (pin !== 'auto') state.rules.push({ intent, pin }); } });
  return { svc, turns, state, dir, store, pcc, advance: (ms) => { t += ms; }, now };
}
const journalOf = (w) => readFileSync(join(w.dir, 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const stateOf = (w) => JSON.parse(readFileSync(join(w.dir, 'state.json'), 'utf8'));
const planOf = (w, i = -1) => journalOf(w).filter((r) => r.type === 'plan').at(i);
const finishedOf = (w) => journalOf(w).filter((r) => r.type === 'finished');
const kinds = (plan) => plan.steps.map((s) => s.kind);

/* ─────────────── Ty's night ─────────────── */
test('Ty\'s night: three draftable turns, drafts that differ every call and a replay that rejects them: at most 3 calls over five passes, none for the same turns after the first', async () => {
  const pcc = pccCycling();
  const w = world({ pcc });
  w.turns.push(...draftPair(1, START - 6 * HOUR), ...draftPair(2, START - 5 * HOUR), ...draftPair(3, START - 4 * HOUR));
  const after = [];
  for (let i = 1; i <= 5; i++) {
    if (i === 3) w.turns.push(calm(1, w.now() - 100));   // one new turn of Ty's, no friction, between pass 2 and 3
    await w.svc.run({ scheduled: false });
    after.push(pcc.calls.length);
    w.advance(4 * HOUR);
  }
  assert.deepEqual(after, [3, 3, 3, 3, 3], 'calls after each pass: all three in the first, none for the same turns afterwards');
  assert.ok(pcc.calls.length <= 3);
  assert.deepEqual(finishedOf(w).map((f) => f.pccCalls), [3, 0, 0, 0, 0]);
  const rows = journalOf(w).filter((r) => r.type === 'pcc');
  assert.equal(rows.length, 3);
  for (const r of rows) { assert.equal(r.step, 'draft'); assert.match(r.stepId, /^draft-\d+$/); assert.equal(r.what, 'lesson'); }
  assert.equal(w.svc.status().lessons.count, 0, 'the replay rejected every draft');
  // the third pass mined (a new turn arrived) and planned no draft
  assert.ok(stateOf(w).lastMined.at >= planOf(w, 2).at);
  assert.equal(planOf(w, 2).steps.filter((s) => s.kind === 'draft').length, 0);
  // each draft's stable key is on its done row, whatever the drafter chose
  const doneKeys = journalOf(w).filter((r) => r.type === 'done' && /^draft-/.test(r.stepId)).map((r) => r.candidateKey);
  assert.equal(doneKeys.length, 3); assert.ok(doneKeys.every((k) => /^draft\|/.test(k)));
});

test('the tried draft stays tried after the nightly window passes: no call 25 hours later either', async () => {
  const pcc = pccCycling();
  const w = world({ pcc });
  w.turns.push(...draftPair(1, START - 3 * HOUR));
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 1);
  w.advance(25 * HOUR);
  w.turns.push(calm(1, w.now() - 100));
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 1, 'the cap window is clear, but the turn was already drafted');
});

test('a failed draft (malformed reply, no field) is not drafted again; a later turn with the same signal is', async () => {
  for (const reply of ['this is not json', '{"field":"nope","value":true}']) {
    const pcc = pccCycling({ reply: () => reply });
    const w = world({ pcc });
    w.turns.push(...draftPair(1, START - 3 * HOUR));
    await w.svc.run({ scheduled: false });
    assert.equal(pcc.calls.length, 1);
    const dream = journalOf(w).find((r) => r.type === 'dream' && r.what === 'lesson');
    assert.equal(dream.verdict, 'none');
    assert.equal(Object.keys(stateOf(w).tried).filter((k) => k.startsWith('draft|')).length, 1, 'remembered under the draft key');
    w.advance(4 * HOUR);
    w.turns.push(calm(1, w.now() - 100));
    await w.svc.run({ scheduled: false });
    assert.equal(pcc.calls.length, 1, `${reply}: not drafted again`);
    w.advance(4 * HOUR);
    w.turns.push(...draftPair(2, w.now() - 100));   // newer evidence: the same signal on a later turn
    await w.svc.run({ scheduled: false });
    assert.equal(pcc.calls.length, 2, `${reply}: the later turn is drafted`);
  }
});

test('a draft a replay kept and one it rejected are both remembered: neither turn is drafted again', async () => {
  const helpfulFor = withVariations(async (prompt, ins) => ({ values: { intent: 'chat', needs_fresh_information: /yes do that 1/.test(prompt) && ins.includes('Example: "yes do that 1"') } }));
  const pcc = pccCycling({ reply: () => '{"field":"needs_fresh_information","value":true}' });
  const w = world({ pcc, decideFn: helpfulFor });
  w.turns.push(...draftPair(1, START - 3 * HOUR), ...draftPair(2, START - 2 * HOUR));
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 3, 'two drafts, and the variations of the one lesson the replay kept (the rejected one is never asked for them)');
  assert.equal(w.svc.status().lessons.count, 1, 'one kept (its own prompt changed), one rejected');
  w.advance(4 * HOUR); w.turns.push(calm(1, w.now() - 100));
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 3);
  assert.ok(journalOf(w).filter((r) => r.type === 'done' && /^draft-/.test(r.stepId)).every((r) => /^draft\|/.test(r.candidateKey)));
  const lc = w.svc.changeList().find((c) => c.kind === 'decision-lesson');
  assert.match(lc.candidateKey, /^lesson\|/);
});

/* ─────────────── what a rule lesson claims ─────────────── */
test('a rule lesson skipped as tried (or taught, or dismissed) leaves its turn non-draftable; the same lesson from an older turn too', () => {
  const r = lessonTurn(1, START, 'who won the match');
  const first = mineFriction([r], { since: 0 });
  assert.equal(first.candidates.length, 1); assert.deepEqual(first.draftable, [], 'claimed by its own candidate');
  const c = first.candidates[0];
  const tried = mineFriction([r], { since: 0, tried: { [c.key]: { at: START + 1, keep: false } } });
  assert.equal(tried.candidates.length, 0); assert.equal(tried.skipped.tried, 1); assert.deepEqual(tried.draftable, [], 'skipped as tried: still not draftable');
  const taught = mineFriction([r], { since: 0, known: { pins: {}, lessons: [{ text: c.text }] } });
  assert.equal(taught.skipped.taught, 1); assert.deepEqual(taught.draftable, []);
  const dismissed = mineFriction([r], { since: 0, dismissed: [c.key] });
  assert.equal(dismissed.skipped.dismissed, 1); assert.deepEqual(dismissed.draftable, []);
  const older = { ...r, turnId: 'l0', at: START - HOUR };
  const both = mineFriction([older, r], { since: 0 });
  assert.equal(both.candidates.length, 1, 'counted once'); assert.deepEqual(both.candidates[0].sources, ['l1']); assert.deepEqual(both.draftable, [], 'the older turn is not drafted either');
});

/* ─────────────── the stable key ─────────────── */
test('candidateKey: the same for the same signal, intent, field names and sources, whatever the wording or the field values; different when what it is about differs', () => {
  const base = { kind: 'decision-lesson', signal: 'hand-up', intent: 'chat', fields: { needs_fresh_information: true }, sources: ['b', 'a'], text: 'who won the match' };
  const k = candidateKey(base);
  assert.equal(candidateKey({ ...base, text: 'totally other words', fields: { needs_fresh_information: false }, sources: ['a', 'b', 'a'], id: 'other-id' }), k);
  assert.notEqual(candidateKey({ ...base, signal: 'corrected' }), k);
  assert.notEqual(candidateKey({ ...base, intent: 'web' }), k);
  assert.notEqual(candidateKey({ ...base, fields: { continues_topic: true } }), k);
  assert.notEqual(candidateKey({ ...base, sources: ['a'] }), k);
  const d = { kind: 'draft', signals: ['x', 'y'], intent: 'chat', sources: ['t2', 't1'] };
  assert.equal(candidateKey({ ...d, signals: ['y', 'x'], sources: ['t1', 't2'], text: 'z' }), candidateKey(d));
  assert.notEqual(candidateKey({ ...d, sources: ['t3'] }), candidateKey(d));
  assert.notEqual(candidateKey(d), k, 'a draft and a lesson never share a key');
  assert.equal(candidateKey({ kind: 'routing-pin', intent: 'writing', pin: 'deep', sources: ['a'] }), candidateKey({ kind: 'routing-pin', intent: 'writing', sources: ['b', 'c'] }));
  assert.notEqual(candidateKey({ kind: 'routing-pin', intent: 'writing' }), candidateKey({ kind: 'routing-pin', intent: 'code' }));
  assert.equal(candidateKey({ kind: 'routing-pin', intent: 'writing', pin: 'deep' }), 'pin:writing:deep', 'the mined pin\'s own key');
});

test('the key a mined candidate carries is the one tried and dismissed are checked by; an old entry keyed by the old id is still honoured', () => {
  const r = lessonTurn(1, START, 'who won the match');
  const c = mineFriction([r], { since: 0 }).candidates[0];
  assert.ok(c.key && c.key !== c.id, 'the key names what it is about, the id the drafter\'s wording');
  assert.equal(c.key, candidateKey(c));
  assert.equal(triedBefore(c, { [c.key]: { at: START + 1 } }), true);
  assert.equal(triedBefore(c, { [c.id]: { at: START + 1 } }), true, 'written before G0.2 under the old id');
  assert.equal(triedBefore(c, { [c.id]: { at: START - 1 } }), false, 'newer evidence than the old entry');
  assert.equal(mineFriction([r], { since: 0, tried: { [c.id]: { at: START + 1, keep: false } } }).skipped.tried, 1);
  // the pin: its old id and its key both still skip it
  const day = [...Array.from({ length: 6 }, (_, i) => turn(`w${i}`, START + i, 'writing', i < 2 ? { outcome: reasked } : {})), ...Array.from({ length: 4 }, (_, i) => turn(`wd${i}`, START + 10 + i, 'writing', { answeredBy: 'qwen' }))];
  const pin = mineFriction(day, { since: 0 }).candidates[0];
  assert.equal(pin.kind, 'routing-pin');
  assert.equal(mineFriction(day, { since: 0, tried: { 'pin:writing:deep': { at: START + 1e6, keep: true } } }).skipped.tried, 1);
  assert.equal(mineFriction(day, { since: 0, dismissed: [pin.key] }).skipped.dismissed, 1);
});

/* ─────────────── the quiet pass ─────────────── */
test('a quiet pass (no new turn since the last pass that mined): fit and watch only, no learn or draft steps, no private-cloud call, lastMined kept; a new turn makes the next pass mine', async () => {
  const pcc = pccCycling();
  const w = world({ pcc });
  w.turns.push(...draftPair(1, START - 3 * HOUR), lessonTurn(1, START - 2 * HOUR, 'who won the match'));
  await w.svc.run({ scheduled: false });
  const firstPlan = planOf(w);
  assert.ok(kinds(firstPlan).includes('learn') && kinds(firstPlan).includes('draft'), 'the first pass mines');
  assert.notEqual(firstPlan.summary.quiet, true);
  const calls = pcc.calls.length, mined = stateOf(w).lastMined;
  assert.ok(calls >= 1);
  w.advance(4 * HOUR);
  await w.svc.run({ scheduled: false });
  const plan = planOf(w);
  assert.ok(kinds(plan).includes('fit') && kinds(plan).includes('watch'));
  assert.deepEqual(plan.steps.filter((s) => /^(learn|draft)-/.test(s.id)), []);
  assert.equal(plan.summary.quiet, true); assert.equal(plan.summary.candidates, 0); assert.equal(plan.summary.drafts, 0);
  assert.equal(plan.summary.privateCloud.available, false); assert.equal(plan.summary.privateCloud.why, 'no-new-turns');
  const brains = journalOf(w).filter((r) => r.type === 'brains').at(-1);
  assert.equal(brains.privateCloud, false); assert.equal(brains.why, 'no-new-turns'); assert.match(brains.line, /no-new-turns/);
  assert.equal(pcc.calls.length, calls, 'no private-cloud call');
  assert.deepEqual(stateOf(w).lastMined, mined, 'lastMined is not advanced');
  assert.equal(finishedOf(w).at(-1).quiet, true); assert.equal(finishedOf(w).at(-1).pccCalls, 0);
  // still quiet an hour later; then a turn arrives and the next pass mines
  w.advance(HOUR);
  await w.svc.run({ scheduled: false });
  assert.deepEqual(stateOf(w).lastMined, mined);
  w.advance(HOUR); w.turns.push(calm(1, w.now() - 100));
  await w.svc.run({ scheduled: false });
  assert.notEqual(planOf(w).summary.quiet, true);
  assert.ok(stateOf(w).lastMined.at > mined.at, 'mined again');
  assert.equal(stateOf(w).lastMined.turns, w.turns.length);
});

test('a quiet pass makes no private-cloud call for a merge either: the duplicate is retired plainly', async () => {
  const pcc = pccCycling({ reply: () => JSON.stringify({ merged: 'Ty prefers Logic over Ableton for his mixing.' }) });
  const w = world({ pcc });
  w.turns.push(calm(1, START - 2 * HOUR));
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 0, 'nothing to merge or draft yet');
  w.advance(4 * HOUR);
  const keep = w.store.put({ text: 'Ty prefers Logic over Ableton for mixing.', kind: 'fact', source: 'owner' }, { by: 'owner' }).memory;
  w.advance(1000);
  const drop = w.store.put({ text: 'Ty prefers Logic to Ableton for mixing.', kind: 'fact', source: 'imported' }, { by: 'import' }).memory;
  await w.svc.run({ scheduled: false });
  assert.equal(planOf(w).summary.quiet, true);
  assert.ok(planOf(w).steps.some((s) => s.kind === 'merge-duplicate'), 'the merge is still planned (memory work is not quiet)');
  assert.ok(w.store.get(drop.id).deletedAt, 'the duplicate retired plainly');
  assert.equal(w.store.get(keep.id).text, 'Ty prefers Logic over Ableton for mixing.', 'the stronger memory keeps its own words');
  assert.equal(pcc.calls.length, 0);
});

/* ─────────────── the nightly draft cap ─────────────── */
test('nightly cap: three drafts in 24 hours across passes; a fourth waits until the window passes', async () => {
  assert.equal(LESSONS_PER_NIGHT, 3);
  const pcc = pccCycling();
  const w = world({ pcc });
  w.turns.push(...draftPair(1, START - 4 * HOUR), ...draftPair(2, START - 3 * HOUR));
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 2);
  assert.equal(planOf(w).summary.draftsLeft, 3);
  w.advance(4 * HOUR);
  w.turns.push(...draftPair(3, w.now() - 3000), ...draftPair(4, w.now() - 2000));
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 3, 'one more: the cap is three a night, not three a pass');
  assert.equal(planOf(w).summary.draftsLeft, 1); assert.equal(planOf(w).summary.drafts, 1);
  w.advance(4 * HOUR); w.turns.push(calm(1, w.now() - 100));
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 3, 'the fourth waits');
  assert.equal(planOf(w).summary.draftsLeft, 0);
  assert.equal(journalOf(w).filter((r) => r.type === 'dream' && r.what === 'lesson').length, 3);
  w.advance(18 * HOUR); w.turns.push(calm(2, w.now() - 100));   // 26 h after the first pass
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 4, 'the first drafts left the 24 h window, the fourth turn is drafted');
});

test('nightly cap: the pass\'s own rule lessons count against the three', async () => {
  const pcc = pccCycling();
  const w = world({ pcc });
  w.turns.push(lessonTurn(1, START - 5 * HOUR, 'who won the match'), lessonTurn(2, START - 4 * HOUR, 'what is the latest on the vote'), ...draftPair(1, START - 3 * HOUR), ...draftPair(2, START - 2 * HOUR), ...draftPair(3, START - 1 * HOUR));
  await w.svc.run({ scheduled: false });
  assert.equal(planOf(w).summary.candidates, 2);
  assert.equal(planOf(w).summary.draftsLeft, 1);
  assert.equal(pcc.calls.length, 1, 'two rule lessons leave one draft');
});

/* ─────────────── intent unknown ─────────────── */
test('replayCanJudge / intentKnown: a known intent can be judged; none or unknown only when a valid apple-model decision made it', () => {
  const r = (route) => ({ route });
  assert.equal(intentKnown(r({ intent: 'chat' })), true); assert.equal(intentKnown(r({ intent: 'unknown' })), false); assert.equal(intentKnown(r({})), false);
  assert.equal(replayCanJudge(r({ intent: 'chat', refusal: true })), true, 'a known intent is judged whatever else');
  assert.equal(replayCanJudge(r({ tier: 'apple-model' })), true);
  assert.equal(replayCanJudge(r({ intent: 'unknown', tier: 'apple-model' })), true, 'a typed unknown from a valid decision');
  assert.equal(replayCanJudge(r({ tier: 'apple-model', refusal: true })), false);
  assert.equal(replayCanJudge(r({ intent: 'unknown', tier: 'apple-model', schemaValid: false })), false);
  assert.equal(replayCanJudge(r({ tier: 'qwen' })), false);
});

test('unknown intent: refused or schema-invalid turns with no intent (or unknown) are no candidate and not draftable, and are counted in unjudgeable; a valid typed unknown can still teach', () => {
  const fresh = { needsFreshInformation: true, webLookup: { sources: [] } };
  const mk = (id, at, intent, route, extra = {}) => turn(id, at, intent, { prompt: `short question ${id}`, outcome: reasked, route: { ...fresh, ...route }, ...extra });
  const refusedNone = mk('a', START, undefined, { refusal: true }), invalidUnknown = mk('b', START + 1, 'unknown', { schemaValid: false }), invalidNone = mk('c', START + 2, undefined, { schemaValid: false });
  const m = mineFriction([refusedNone, invalidUnknown, invalidNone], { since: 0 });
  assert.deepEqual(m.candidates, []); assert.deepEqual(m.draftable, []); assert.equal(m.unjudgeable, 3);
  // draft-only turns (an offer accepted with nothing run): the same, counted once each
  const pair = (n, intent, route) => [turn(`o${n}`, START + n * 10, 'chat', { sessionId: `p${n}`, route: { offer: { kind: 'x' } } }), turn(`d${n}`, START + n * 10 + 1, intent, { sessionId: `p${n}`, prompt: `yes ${n}`, route: { offerAccepted: { ran: false }, ...route } })];
  const dm = mineFriction([...pair(1, undefined, { refusal: true }), ...pair(2, 'unknown', { schemaValid: false })], { since: 0 });
  assert.deepEqual(dm.draftable, []); assert.equal(dm.unjudgeable, 2);
  // valid: a typed unknown from a decision that held to its schema is still draftable, and a missing intent likewise
  const vm = mineFriction(pair(3, 'unknown', {}), { since: 0 });
  assert.deepEqual(vm.draftable.map((d) => d.turnId), ['d3']); assert.equal(vm.unjudgeable, 0); assert.equal(vm.draftable[0].intent, 'unknown');
  const vn = mineFriction(pair(4, undefined, {}), { since: 0 });
  assert.deepEqual(vn.draftable.map((d) => d.turnId), ['d4']); assert.equal(vn.unjudgeable, 0);
  // a rule lesson from a valid typed unknown still teaches
  const rule = mineFriction([mk('v', START, 'unknown', {})], { since: 0 });
  assert.equal(rule.candidates.length, 1); assert.equal(rule.candidates[0].intent, 'unknown'); assert.equal(rule.unjudgeable, 0);
  // a refused turn with a known intent is judged as ever
  assert.equal(mineFriction([mk('k', START, 'chat', { refusal: true })], { since: 0 }).candidates.length, 1);
});

test('unknown intent in a pass: an unjudgeable turn costs no private-cloud call and no replay', async () => {
  let asked = 0;
  const pcc = pccCycling();
  const w = world({ pcc, decideFn: async () => { asked++; return { values: {} }; } });
  w.turns.push(turn('o', START - 3 * HOUR, 'chat', { sessionId: 'sx', route: { offer: { kind: 'x' } } }), turn('d', START - 2 * HOUR, undefined, { sessionId: 'sx', prompt: 'yes do that', route: { offerAccepted: { ran: false }, refusal: true } }));
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 0); assert.equal(asked, 0);
  assert.equal(planOf(w).summary.unjudgeable, 1);
});

/* ─────────────── the watchdog ─────────────── */
test('watchdog: a turn with no recorded intent does not count toward a change whose intent is unknown; a typed unknown does', () => {
  const change = { intent: 'unknown', at: START };
  const noIntent = Array.from({ length: 30 }, (_, i) => turn(`n${i}`, START + (i + 1) * 1000, undefined, { outcome: reasked }));
  const w = watchdog({ change, records: noIntent });
  assert.equal(w.after.n, 0); assert.equal(w.verdict, 'watching');
  const typed = Array.from({ length: 30 }, (_, i) => turn(`u${i}`, START + (i + 1) * 1000, 'unknown', { outcome: reasked }));
  const w2 = watchdog({ change, records: [...noIntent, ...typed] });
  assert.equal(w2.after.n, 25); assert.equal(w2.verdict, 'revert', 'typed unknown turns still count');
});

/* ─────────────── Undo ─────────────── */
test('owner Undo of a learned lesson dismisses both its id and its key; a pin\'s too', async () => {
  const helpful = withVariations(async (prompt, ins) => ({ values: { intent: 'chat', needs_fresh_information: prompt.includes('who won the match') && ins.includes(lessonLine({ text: 'who won the match', fields: { needs_fresh_information: true } })) } }));
  const w = world({ pcc: null, decideFn: helpful });
  w.turns.push(lessonTurn(1, START - 2 * HOUR, 'who won the match'));
  await w.svc.run({ scheduled: false });
  const lsn = w.svc.changeList().find((c) => c.kind === 'decision-lesson');
  assert.ok(lsn); assert.match(lsn.candidateId, /^lesson:/); assert.match(lsn.candidateKey, /^lesson\|/);
  assert.deepEqual(w.svc.undo(lsn.id), { ok: true });
  const dismissed = stateOf(w).dismissed;
  assert.ok(dismissed.includes(lsn.candidateId)); assert.ok(dismissed.includes(lsn.candidateKey));
  // the same turn is skipped as dismissed (not as tried: the key is checked first)
  w.advance(HOUR); w.turns.push(calm(1, w.now() - 100));
  await w.svc.run({ scheduled: false });
  assert.equal(w.svc.status().lessons.count, 0);
  assert.ok(stateOf(w).lastMined.skipped.dismissed >= 1);
  // a pin
  const p = world({ pcc: null });
  p.turns.push(...Array.from({ length: 6 }, (_, i) => turn(`w${i}`, START - 3 * HOUR + i, 'writing', i < 2 ? { outcome: reasked } : {})), ...Array.from({ length: 4 }, (_, i) => turn(`wd${i}`, START - 3 * HOUR + 10 + i, 'writing', { answeredBy: 'qwen' })));
  await p.svc.run({ scheduled: false });
  const pin = p.svc.changeList().find((c) => c.kind === 'routing-pin');
  assert.ok(pin.candidateKey);
  assert.deepEqual(p.svc.undo(pin.id), { ok: true });
  assert.equal(pin.candidateKey, pin.candidateId); assert.equal(pin.candidateKey, 'pin:writing:deep');
  assert.equal(stateOf(p).dismissed.filter((k) => k === pin.candidateKey).length, 1, 'id and key are the same string: dismissed once');
});

/* ─────────────── the dry run ─────────────── */
test('dryRun reports the intent counts, quiet, unjudgeable, draftsLeft and draftsUsed, the private cloud\'s calls in the last day, and each pass\'s private-cloud calls', async () => {
  const pcc = pccCycling();
  const w = world({ pcc });
  const SECRET = 'PLANTED-SECRET-WORDS';
  w.turns.push(...draftPair(1, START - 6 * HOUR),
    turn('late', START - 5 * HOUR, undefined, { route: { decisionLate: true }, prompt: SECRET }),
    turn('late2', START - 5 * HOUR + 1, undefined, { route: { decisionLate: true, tier: 'qwen' } }),
    turn('gone', START - 5 * HOUR + 2, undefined, { route: { refusal: true } }),
    turn('unk', START - 5 * HOUR + 3, 'unknown', {}),
    // unjudgeable: a lesson signal on a refused turn with no intent
    turn('unj', START - 4 * HOUR, undefined, { prompt: 'what is the news', outcome: reasked, route: { refusal: true, needsFreshInformation: true } }));
  const before = await w.svc.dryRun();
  assert.deepEqual(before.turns.week.intent, { missing: 4, unknown: 1, missingLate: 2, missingByTier: { 'apple-model': 3, qwen: 1 }, unknownByTier: { 'apple-model': 1 }, unknownBySignal: {} });
  assert.equal(before.candidates.quiet, false); assert.equal(before.candidates.unjudgeable, 1);
  assert.equal(before.candidates.draftsUsed, 0); assert.equal(before.candidates.draftsLeft, 3);
  assert.equal(before.privateCloud.used, 0);
  assert.equal(pcc.calls.length, 0, 'a dry run spends nothing');
  await w.svc.run({ scheduled: false });
  assert.equal(pcc.calls.length, 1);
  w.advance(HOUR);
  const b = await w.svc.dryRun();
  assert.equal(b.candidates.quiet, true, 'no turn since the pass that mined');
  assert.equal(b.candidates.draftsUsed, 1); assert.equal(b.candidates.draftsLeft, 2);
  assert.equal(b.privateCloud.used, 1); assert.equal(b.privateCloud.callsLeft, PCC_CALLS_PER_NIGHT - 1);
  assert.equal(b.passes.length, 1); assert.equal(b.passes[0].pccCalls, 1);
  assert.equal(pcc.calls.length, 1);
  assert.ok(!JSON.stringify(b).includes(SECRET));
  w.turns.push(calm(1, w.now() - 10));
  assert.equal((await w.svc.dryRun()).candidates.quiet, false, 'a new turn ends the quiet');
  // an older journal without pccCalls on its finished row: the dry run counts the pass's pcc rows
  appendFileSync(join(w.dir, 'journal.jsonl'), [JSON.stringify({ type: 'pcc', passId: 'old', at: w.now() - HOUR, what: 'merge', ok: true }), JSON.stringify({ type: 'finished', passId: 'old', at: w.now() - HOUR + 1, steps: 3, changes: 0 })].join('\n') + '\n');
  assert.equal((await w.svc.dryRun()).passes.at(-1).pccCalls, 1);
});
