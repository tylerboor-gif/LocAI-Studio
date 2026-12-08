// v6.8.8.6 session 4, Gate E: the heavier overnight step (sleepHeavy.mjs). Pure functions first (draft check, messages,
// target and judging, the comparison and which parts it supports), then heavyFriction end to end with injected fakes for
// the drafter, variations, Apple's decision and the routing-set check, then the lesson library and the Hub lessons store
// in a temp folder. Made-up data only; no model, no network, no clock. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  HEAVY_MAX_PARTS, HEAVY_EXAMPLE_CHARS, HEAVY_LIBRARY_LOOKUP, EVIDENCE_SOURCES,
  checkHeavyDraft, heavyMessages, caseTarget, caseRight, partLessons, runArm, against, supportedParts, heavyFriction,
  libraryStore, hubLessonsStore, hubRelated, libraryEntry,
} from './sleepHeavy.mjs';

const FIELDS = [
  { name: 'needs_web', kind: 'boolean', description: 'Needs the web.' },
  { name: 'request', kind: 'enum', choices: ['none', 'hold', 'resume'], description: 'A request about a held job.' },
  { name: 'about', kind: 'string', description: 'free text' },
];
const CTX = { fields: FIELDS, decided: { needs_web: false, request: 'none' }, text: 'what is the weather forecast' };
const tmp = () => mkdtempSync(join(tmpdir(), 'heavy-'));
const withTmp = async (fn) => { const dir = tmp(); try { return await fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); } };

/* ── checkHeavyDraft ───────────────────────────────────────────────────────────────────────────────────────────── */
test('checkHeavyDraft: a valid JSON string gives the fix and both candidates', () => {
  const r = checkHeavyDraft(JSON.stringify({ field: 'needs_web', value: true, general: ['is it going to rain'], kind: ['weather tomorrow?'] }), CTX);
  assert.deepEqual(r, { fix: { needs_web: true }, A: ['is it going to rain'], B: ['weather tomorrow?'] });
  const e = checkHeavyDraft({ field: 'request', value: 'hold', general: ['wait on that job'], kind: ['hold the job'] }, CTX);
  assert.deepEqual(e.fix, { request: 'hold' }, 'an already-parsed object is accepted, and an enum value in its choices');
});

test('checkHeavyDraft: each way a draft is refused has its own reason', () => {
  const ex = { general: ['one example here'], kind: ['another example'] };
  assert.deepEqual(checkHeavyDraft(JSON.stringify({ field: 'nope', value: true, ...ex }), CTX), { why: 'no-field' });
  assert.deepEqual(checkHeavyDraft(JSON.stringify({ field: null }), CTX), { why: 'no-field' });
  assert.deepEqual(checkHeavyDraft('not json at all', CTX), { why: 'no-field' });
  assert.deepEqual(checkHeavyDraft('{ broken json', CTX), { why: 'no-field' });
  assert.deepEqual(checkHeavyDraft(null, CTX), { why: 'no-field' });
  assert.deepEqual(checkHeavyDraft(JSON.stringify({ field: 'request', value: 'cancel', ...ex }), CTX), { why: 'invalid-value' }, 'enum value not in choices');
  assert.deepEqual(checkHeavyDraft(JSON.stringify({ field: 'needs_web', value: 'yes', ...ex }), CTX), { why: 'invalid-value' }, 'a boolean field needs a boolean');
  assert.deepEqual(checkHeavyDraft(JSON.stringify({ field: 'about', value: 'x', ...ex }), CTX), { why: 'invalid-value' }, 'a free-text field cannot be taught');
  assert.deepEqual(checkHeavyDraft(JSON.stringify({ field: 'needs_web', value: false, ...ex }), CTX), { why: 'same-as-decided' });
  assert.deepEqual(checkHeavyDraft(JSON.stringify({ field: 'request', value: 'none', ...ex }), CTX), { why: 'same-as-decided' });
  assert.deepEqual(checkHeavyDraft(JSON.stringify({ field: 'needs_web', value: true }), CTX), { why: 'no-examples' });
  assert.deepEqual(checkHeavyDraft(JSON.stringify({ field: 'needs_web', value: true, general: ['ab', '  '], kind: [] }), CTX), { why: 'no-examples' }, 'under 4 characters is nothing');
});

test('checkHeavyDraft: examples are clipped, deduped and capped; a missing arm falls back to the source text', () => {
  const long = 'w'.repeat(HEAVY_EXAMPLE_CHARS + 60);
  const r = checkHeavyDraft(JSON.stringify({ field: 'needs_web', value: true, general: [long, 'Same line here', 'same   line here', 'a "quoted" third line', 'a fourth line'], kind: ['one', 'two lines ok', 'three lines ok'] }), CTX);
  assert.equal(r.A.length, HEAVY_MAX_PARTS, 'at most HEAVY_MAX_PARTS');
  assert.equal(r.A[0].length, HEAVY_EXAMPLE_CHARS, 'clipped to HEAVY_EXAMPLE_CHARS');
  assert.equal(r.A[1], 'Same line here', 'whitespace folded, the duplicate gone');
  assert.deepEqual(r.B, ['two lines ok', 'three lines ok'], 'a too-short line is dropped');
  const q = checkHeavyDraft(JSON.stringify({ field: 'needs_web', value: true, general: ['a "quoted" line'] }), CTX);
  assert.equal(q.A[0], 'a quoted line', 'quotes are removed');
  assert.deepEqual(q.B, [CTX.text], 'no B examples: B is the source text');
  const k = checkHeavyDraft(JSON.stringify({ field: 'needs_web', value: true, kind: ['only this kind'] }), CTX);
  assert.deepEqual(k.A, [CTX.text], 'no A examples: A is the source text');
  assert.ok(checkHeavyDraft(JSON.stringify({ field: 'needs_web', value: true, general: ['x'.repeat(10)] }), { ...CTX, text: 'y'.repeat(500) }).B[0].length <= HEAVY_EXAMPLE_CHARS, 'the fallback text is clipped too');
});

test('checkHeavyDraft: JSON embedded in prose is found', () => {
  const body = JSON.stringify({ field: 'needs_web', value: true, general: ['is it going to rain'], kind: ['weather tomorrow?'] });
  const r = checkHeavyDraft(`Sure, here is my answer.\n${body}\nHope that helps!`, CTX);
  assert.deepEqual(r.fix, { needs_web: true }); assert.deepEqual(r.A, ['is it going to rain']);
  assert.equal(checkHeavyDraft('```json\n' + body + '\n```', CTX).fix.needs_web, true, 'inside a code fence');
});

/* ── heavyMessages ─────────────────────────────────────────────────────────────────────────────────────────────── */
test('heavyMessages: one system and one user message; library and Hub lessons only when given; signals may be missing', () => {
  const base = { text: 'what is the weather forecast', decided: { needs_web: false }, fields: FIELDS, label: 'chat' };
  const m = heavyMessages({ ...base, signals: ['answer-wrong', 'reasked'] });
  assert.deepEqual(m.map((x) => x.role), ['system', 'user']);
  const u = m[1].content;
  assert.ok(u.includes('what is the weather forecast')); assert.ok(u.includes('answer-wrong, reasked')); assert.ok(u.includes('"chat" turn'));
  assert.ok(u.includes('request (none | hold | resume)'), 'an enum field lists its choices'); assert.ok(u.includes('needs_web (boolean)'));
  assert.ok(!u.includes('Earlier nights'), 'no library entries, no section'); assert.ok(!u.includes('Hub jobs'), 'no Hub lessons, no section');
  assert.ok(!u.includes('Ty said:'), 'no exchange, no line');
  const lib = [{ field: 'needs_web', value: true, lessons: ['is it going to rain', 'weather tomorrow?', 'a third not shown'] }];
  const hub = [{ applies: 'jobs that need a budget', lessons: ['ask about the budget first', 'then the date'] }];
  const full = heavyMessages({ ...base, signals: ['answer-wrong'], library: lib, hub, exchange: { said: 'earlier words', reply: 'earlier reply' } })[1].content;
  assert.ok(full.includes('Earlier nights'));   assert.ok(full.includes('needs_web: true — is it going to rain / weather tomorrow?')); assert.ok(!full.includes('a third not shown'), 'at most two lessons per entry');
  assert.ok(full.includes('Hub jobs')); assert.ok(full.includes('jobs that need a budget: ask about the budget first / then the date'));
  assert.ok(full.includes('Ty said: earlier words') && full.includes('Tia replied: earlier reply'));
  assert.doesNotThrow(() => heavyMessages({ ...base }), 'signals missing');
  assert.doesNotThrow(() => heavyMessages({ ...base, signals: 'not-a-list' }));
});

/* ── the target a case is judged against ───────────────────────────────────────────────────────────────────────── */
test('caseTarget / caseRight: a reference answer is the target when the case has one, else the fix', () => {
  const fix = { needs_web: true };
  assert.deepEqual(caseTarget({ text: 'a' }, fix), fix, 'own replay: the fix');
  assert.deepEqual(caseTarget({ text: 'a', reference: { brain: 'qwen' } }, fix), fix, 'a reference with no values is no reference');
  assert.deepEqual(caseTarget({ text: 'a', reference: { brain: 'qwen', values: { needs_web: false, request: 'hold' } } }, fix), { needs_web: false, request: 'hold' }, 'the typed reference slot');
  assert.equal(caseRight({ needs_web: true, request: 'none' }, fix), true);
  assert.equal(caseRight({ needs_web: false }, fix), false);
  assert.equal(caseRight(null, fix), false, 'no values is never right');
  assert.equal(caseRight({ needs_web: false, request: 'hold' }, { needs_web: false, request: 'hold' }), true, 'every field of the target must match');
  assert.equal(caseRight({ needs_web: false, request: 'none' }, { needs_web: false, request: 'hold' }), false);
  assert.deepEqual(EVIDENCE_SOURCES, ['own-replay', 'reference']);
});

test('runArm judges a reference case against its reference values, and an own case against the fix', async () => {
  const cases = [{ text: 'own case' }, { text: 'reference case', reference: { brain: 'qwen', values: { needs_web: false } } }];
  const ask = async () => ({ needs_web: true });
  assert.deepEqual(await runArm({ lines: [], cases, fix: { needs_web: true }, ask }), ['right', 'wrong'], 'the reference case wants false, the answer is true');
  assert.deepEqual(await runArm({ lines: [], cases, fix: { needs_web: true }, ask: async (t) => (t === 'own case' ? null : { needs_web: false }) }), ['unrun', 'right']);
  const seen = [];
  await runArm({ lines: ['one example line'], cases: [cases[0]], fix: { needs_web: true }, intent: 'chat', ask: async (t, l) => { seen.push(l); return {}; } });
  assert.deepEqual(seen[0].map((l) => [l.text, l.fields, l.intent, l.proven]), [['one example line', { needs_web: true }, 'chat', false]], 'the lessons the arm adds');
  const ac = new AbortController(); ac.abort();
  await assert.rejects(runArm({ lines: [], cases, fix: {}, ask, signal: ac.signal }), (e) => e.code === 'aborted');
  assert.equal(partLessons(['abcd'], {}, null)[0].intent, null);
});

/* ── the comparison ────────────────────────────────────────────────────────────────────────────────────────────── */
test('against: counts fixed, broke and unrun against "now"', () => {
  const now = ['wrong', 'right', 'wrong', 'unrun', 'right', 'wrong'];
  const arm = ['right', 'wrong', 'wrong', 'right', 'right', 'unrun'];
  assert.deepEqual(against(now, arm), { fixed: 1, broke: 1, unrun: 2, right: 3 });
  assert.deepEqual(against([], []), { fixed: 0, broke: 0, unrun: 0, right: 0 });
  assert.deepEqual(against(['wrong', 'wrong'], ['right', 'right']), { fixed: 2, broke: 0, unrun: 0, right: 2 });
});

test('supportedParts: an arm that broke any case contributes nothing; a two-part arm keeps only parts that fixed one and broke none alone; deduped', () => {
  const ok = (fixed) => ({ fixed, broke: 0, unrun: 0, right: fixed });
  // a one-part arm that fixed and broke none is supported as it is
  assert.deepEqual(supportedParts({ A: ['a1 general'], B: ['b1 kind'], vsA: ok(1), vsB: ok(2) }), [{ arm: 'A', text: 'a1 general' }, { arm: 'B', text: 'b1 kind' }]);
  // an arm that broke any case contributes nothing, however much it fixed
  assert.deepEqual(supportedParts({ A: ['a1 general'], B: ['b1 kind'], vsA: { fixed: 3, broke: 1, unrun: 0 }, vsB: ok(1) }), [{ arm: 'B', text: 'b1 kind' }]);
  assert.deepEqual(supportedParts({ A: ['a1'], B: ['b1'], vsA: { fixed: 3, broke: 1 }, vsB: { fixed: 0, broke: 0 } }), [], 'an arm that fixed none contributes nothing either');
  // a two-part arm: only the parts whose run alone fixed one and broke none
  const alone = new Map([['b1 first', ok(1)], ['b2 second', { fixed: 0, broke: 0 }], ['b3 third', { fixed: 1, broke: 1 }]]);
  assert.deepEqual(supportedParts({ A: [], B: ['b1 first', 'b2 second'], vsA: ok(0), vsB: ok(2), alone }), [{ arm: 'B', text: 'b1 first' }]);
  assert.deepEqual(supportedParts({ A: [], B: ['b1 first', 'b3 third'], vsA: ok(0), vsB: ok(2), alone }), [{ arm: 'B', text: 'b1 first' }], 'broke one alone: out');
  assert.deepEqual(supportedParts({ A: [], B: ['b1 first', 'never run'], vsA: ok(0), vsB: ok(2), alone }), [{ arm: 'B', text: 'b1 first' }], 'no run alone: out');
  assert.deepEqual(supportedParts({ A: ['x one', 'y two'], B: [], vsA: ok(2), vsB: ok(0) }), [], 'a two-part arm with no runs alone keeps nothing');
  // the same line in both arms (case-insensitive) is kept once
  assert.deepEqual(supportedParts({ A: ['Same line here'], B: ['same line here'], vsA: ok(1), vsB: ok(1) }), [{ arm: 'A', text: 'Same line here' }]);
});

/* ── heavyFriction end to end ──────────────────────────────────────────────────────────────────────────────────── */
const PROBLEM = { text: 'what is the weather forecast', decided: { needs_web: false, request: 'none' }, signals: ['answer-wrong'], turnId: 't1', intent: 'chat' };
const FIX_FIELDS = [{ name: 'needs_web', kind: 'boolean', description: 'x' }, { name: 'request', kind: 'enum', choices: ['none', 'hold', 'resume'], description: 'y' }];
const DRAFT = JSON.stringify({ field: 'needs_web', value: true, general: ['is it going to rain'], kind: ['weather tomorrow?', 'what is the weather like'] });
/** Everything works: the drafter answers, variations are two, "now" says false, any lesson says true, the routing set loses nothing. */
const rig = (o = {}) => {
  const calls = { draft: 0, ask: [], set: [] };
  return { calls, args: {
    problem: PROBLEM, fields: FIX_FIELDS, label: 'chat',
    draft: async () => { calls.draft++; return o.draft ?? { text: DRAFT }; },
    variations: async () => o.variations ?? ['the forecast for today', 'will the weather be nice'],
    ask: async (t, l) => { calls.ask.push([t, l.length]); return o.ask ? o.ask(t, l) : { needs_web: l.length > 0, request: 'none' }; },
    setCheck: async (l) => { calls.set.push(l.map((x) => x.text)); return o.setCheck ? o.setCheck(l) : { lost: [], unrun: 0, n: 10 }; },
    ...(o.draftOnDevice !== undefined ? { draftOnDevice: o.draftOnDevice } : {}), ...(o.signal ? { signal: o.signal } : {}), ...(o.extra ?? {}),
  } };
};

test('heavyFriction kept: facts, own-replay evidence with turn ids, compared now/A/B, composed and the routing set', async () => {
  const { args, calls } = rig();
  const r = await heavyFriction(args);
  assert.equal(r.stop, 'kept');
  assert.equal(calls.draft, 1);
  const f = r.facts;
  assert.equal(f.proposed, 'pcc'); assert.equal(f.candidates, 2); assert.equal(f.cases, 3, 'the source turn and its two variations');
  assert.deepEqual(f.compared, { now: 0, A: { fixed: 3, broke: 0, unrun: 0, right: 3 }, B: { fixed: 3, broke: 0, unrun: 0, right: 3 } });
  assert.equal(f.supported, 3, 'A\'s one line and B\'s two lines, each of which fixed a case alone');
  assert.deepEqual(f.composed, { fixed: 3, broke: 0, unrun: 0, right: 3 });
  assert.deepEqual(f.set, { lost: 0, unrun: 0, n: 10 });
  assert.equal(f.kept, 3); assert.equal(f.libraryLookedUp, 0); assert.equal(f.hubLessonsRead, 0);
  assert.equal(f.decisions, calls.ask.length, 'every decision asked is counted');
  assert.ok(f.arms >= 5, 'now, A, B, two parts alone, composed');
  assert.deepEqual(f.evidence, [{ source: 'own-replay', turnIds: ['t1'], cases: 3, fixed: 3, broke: 0 }]);
  assert.deepEqual(r.keep.fix, { needs_web: true });
  assert.deepEqual(r.keep.lines, ['is it going to rain', 'weather tomorrow?', 'what is the weather like']);
  assert.deepEqual(calls.set, [r.keep.lines], 'the routing set is checked with the composed lessons once');
});

test('heavyFriction kept: library entries and Hub lessons are counted and reach the drafter', async () => {
  const seen = [];
  const { args } = rig({ extra: { library: [{ field: 'needs_web', value: true, lessons: ['old night line'] }], hub: [{ applies: 'jobs', lessons: ['hub line'] }], draft: async (m) => { seen.push(m); return { text: DRAFT }; } } });
  const r = await heavyFriction(args);
  assert.equal(r.stop, 'kept'); assert.equal(r.facts.libraryLookedUp, 1); assert.equal(r.facts.hubLessonsRead, 1);
  assert.ok(seen[0][1].content.includes('old night line') && seen[0][1].content.includes('hub line'));
});

test('heavyFriction: a case with a reference answer yields a reference evidence row naming the brain', async () => {
  // Cases are built inside heavyFriction from the source turn and the variations writer; the only way to hand it a case that
  // carries a reference is a variations list whose .map yields case objects. That is what this fake does.
  const refs = Object.assign(['v1 forecast', 'v2 weather'], { map: () => [
    { text: 'the forecast for today', turnId: 't1', variation: true, reference: { brain: 'qwen', values: { needs_web: true } } },
    { text: 'will the weather be nice', turnId: 't1', variation: true, reference: { brain: 'qwen', values: { needs_web: true } } }] });
  const { args } = rig({ variations: refs });
  const r = await heavyFriction(args);
  assert.equal(r.stop, 'kept');
  assert.deepEqual(r.facts.evidence, [
    { source: 'own-replay', turnIds: ['t1'], cases: 1, fixed: 3, broke: 0 },
    { source: 'reference', brain: 'qwen', turnIds: ['t1'], cases: 2 }]);
  assert.ok(r.facts.evidence.every((e) => EVIDENCE_SOURCES.includes(e.source)));
  // a reference that disagrees with the fix is what the case is judged against
  const against2 = Object.assign(['x'], { map: () => [{ text: 'the forecast for today', turnId: 't1', reference: { brain: 'qwen', values: { needs_web: false } } }] });
  const { args: a2 } = rig({ variations: against2 });
  const r2 = await heavyFriction(a2);
  assert.equal(r2.facts.cases, 2); assert.equal(r2.facts.compared.A.broke, 1, 'the reference wanted false: the lesson that says true broke it');
  assert.equal(r2.stop, 'unsupported', 'an arm that broke a case is not supported');
});

test('heavyFriction no-draft: the cloud may not write and there is no Apple fallback', async () => {
  const { args, calls } = rig({ draft: { text: null, why: 'cap' } });
  const r = await heavyFriction(args);
  assert.equal(r.stop, 'no-draft'); assert.equal(r.why, 'cap'); assert.equal(r.facts.proposed, 'none'); assert.equal(r.facts.candidates, 0);
  assert.equal(calls.ask.length, 0, 'nothing was replayed'); assert.equal(calls.set.length, 0);
  // a draft the check refuses is no-draft with its own reason, and Apple is not asked (the cloud did answer)
  let afm = 0;
  const bad = await heavyFriction(rig({ draft: { text: JSON.stringify({ field: 'nope' }) }, draftOnDevice: async () => { afm++; return null; } }).args);
  assert.deepEqual([bad.stop, bad.why, afm], ['no-draft', 'no-field', 0]);
  // no model at all
  const none = await heavyFriction(rig({ draft: {} }).args);
  assert.deepEqual([none.stop, none.why], ['no-draft', 'no-model']);
});

test('heavyFriction: Apple on device drafts when the cloud may not, and the proposal is marked afm', async () => {
  const { args } = rig({ draft: { text: null, why: 'not-ready' }, draftOnDevice: async () => ({ fix: { needs_web: true }, A: [PROBLEM.text], B: [PROBLEM.text] }) });
  const r = await heavyFriction(args);
  assert.equal(r.stop, 'kept'); assert.equal(r.facts.proposed, 'afm');
  assert.deepEqual(r.keep.lines, [PROBLEM.text], 'both candidates are his own words: one deduped part');
  // Apple that has nothing either
  const nothing = await heavyFriction(rig({ draft: { text: null, why: 'not-ready' }, draftOnDevice: async () => null }).args);
  assert.deepEqual([nothing.stop, nothing.why], ['no-draft', 'not-ready']);
});

test('heavyFriction unsupported: no candidate fixed a case', async () => {
  const r = await heavyFriction(rig({ ask: () => ({ needs_web: false, request: 'none' }) }).args);
  assert.equal(r.stop, 'unsupported'); assert.equal(r.facts.supported, 0); assert.equal(r.facts.kept, 0); assert.deepEqual(r.facts.compared.A, { fixed: 0, broke: 0, unrun: 0, right: 0 });
  assert.equal(r.draft.fix.needs_web, true, 'the draft is returned for the journal');
});

test('heavyFriction unsupported: an arm that broke a case is dropped even when it fixed others', async () => {
  // "now" is right on the variations and wrong on the source; any lesson flips every answer, so each arm fixes one and breaks two
  const r = await heavyFriction(rig({ ask: (t, l) => ({ needs_web: l.length ? t === PROBLEM.text : t !== PROBLEM.text, request: 'none' }) }).args);
  assert.equal(r.stop, 'unsupported');
  assert.deepEqual([r.facts.compared.A.fixed, r.facts.compared.A.broke, r.facts.compared.B.fixed, r.facts.compared.B.broke], [1, 2, 1, 2]);
});

test('heavyFriction composed-failed: both candidates fixed cases alone, the composed change does not hold', async () => {
  // one line at a time says true; two or more lines together say false
  const r = await heavyFriction(rig({ draft: { text: JSON.stringify({ field: 'needs_web', value: true, general: ['is it going to rain'], kind: ['weather tomorrow?'] }) }, ask: (t, l) => ({ needs_web: l.length === 1, request: 'none' }) }).args);
  assert.equal(r.stop, 'composed-failed'); assert.equal(r.facts.supported, 2);
  assert.equal(r.facts.composed.fixed, 0); assert.ok(r.facts.compared.A.fixed > 0);
  assert.equal(r.facts.set, undefined, 'the routing set is not run for a composed change that failed');
});

test('heavyFriction set-lost: the composed lessons cost the routing set a case', async () => {
  const { args, calls } = rig({ setCheck: () => ({ lost: ['x'], unrun: 0, n: 5 }) });
  const r = await heavyFriction(args);
  assert.equal(r.stop, 'set-lost'); assert.deepEqual(r.facts.set, { lost: 1, unrun: 0, n: 5 }); assert.equal(r.facts.kept, 0); assert.equal(calls.set.length, 1);
});

test('heavyFriction check-unavailable: a case that could not be run, or a set check that could not run, waits', async () => {
  const a = await heavyFriction(rig({ ask: (t, l) => (l.length && t === 'the forecast for today' ? null : { needs_web: l.length > 0, request: 'none' }) }).args);
  assert.equal(a.stop, 'check-unavailable'); assert.ok(a.facts.compared.A.unrun > 0); assert.equal(a.facts.kept, 0);
  const b = await heavyFriction(rig({ setCheck: () => ({ lost: [], unrun: 2, n: 10 }) }).args);
  assert.equal(b.stop, 'check-unavailable'); assert.equal(b.facts.set.unrun, 2);
  const c = await heavyFriction(rig({ ask: () => null }).args);
  assert.equal(c.stop, 'check-unavailable', 'now could not be judged at all');
});

test('heavyFriction: an aborted signal throws, never a stop code', async () => {
  const ac = new AbortController(); ac.abort();
  await assert.rejects(heavyFriction(rig({ signal: ac.signal }).args), (e) => e.code === 'aborted');
  // aborted mid-run (a conversation starts after the first decision)
  const ac2 = new AbortController(); let n = 0;
  await assert.rejects(heavyFriction(rig({ signal: ac2.signal, ask: () => { if (++n === 2) ac2.abort(); return { needs_web: false, request: 'none' }; } }).args), (e) => e.code === 'aborted');
});

/* ── the library ───────────────────────────────────────────────────────────────────────────────────────────────── */
test('libraryStore: add and look up by kind and label, newest first, at most HEAVY_LIBRARY_LOOKUP, undone entries skipped', async () => {
  await withTmp((dir) => {
    const lib = libraryStore(dir);
    assert.deepEqual(lib.read(), { rev: 0, entries: [] }, 'a missing file is empty');
    const e = (at, over = {}) => ({ at, kind: 'friction', label: 'chat', field: 'needs_web', value: true, applies: 'x', lessons: [`line ${at}`], evidence: [], changeId: `chg-${at}`, ...over });
    for (const at of [10, 40, 20, 30, 50]) lib.add(e(at));
    lib.add(e(60, { label: 'web' })); lib.add(e(70, { kind: 'other' }));
    const got = lib.lookup('friction', 'chat');
    assert.equal(HEAVY_LIBRARY_LOOKUP, 3);
    assert.deepEqual(got.map((x) => x.at), [50, 40, 30], 'newest first, three at most');
    assert.deepEqual(lib.lookup('friction', 'web').map((x) => x.at), [60]);
    assert.deepEqual(lib.lookup('friction', 'chat', 1).map((x) => x.at), [50], 'a smaller n');
    assert.deepEqual(lib.lookup('friction', 'writing'), []); assert.deepEqual(lib.lookup('other', 'chat').map((x) => x.at), [70]);
    assert.ok(got.every((x) => /^lib-[0-9a-f]{8}$/.test(x.id)), 'each entry gets an id');
    assert.equal(lib.read().rev, 7, 'the revision rises with every write');
    assert.equal(lib.markUndone('chg-50', 99), true);
    assert.deepEqual(lib.lookup('friction', 'chat').map((x) => x.at), [40, 30, 20], 'the undone one is skipped and the next fills in');
    assert.equal(lib.read().entries.find((x) => x.changeId === 'chg-50').undone, 99, 'it is marked, not deleted');
    assert.equal(lib.markUndone('chg-unknown', 1), false);
    assert.ok(readFileSync(join(dir, 'library.json'), 'utf8').includes('"entries"'));
    assert.equal(libraryStore(dir).lookup('friction', 'chat').length, 3, 'a second handle reads the same file');
  });
});

test('libraryStore keeps at most the newest 200 entries', async () => {
  await withTmp((dir) => {
    const lib = libraryStore(dir);
    for (let i = 0; i < 205; i++) lib.add({ at: i, kind: 'friction', label: 'chat', changeId: `c${i}` });
    const all = lib.read().entries;
    assert.equal(all.length, 200); assert.equal(all[0].at, 5); assert.equal(all.at(-1).at, 204);
  });
});

test('libraryEntry: what a kept change writes to the library', () => {
  const facts = { evidence: [{ source: 'own-replay', turnIds: ['t1'], cases: 3, fixed: 3, broke: 0 }, { source: 'reference', brain: 'qwen', cases: 2 }] };
  const e = libraryEntry({ kept: { lines: ['one line', 'two line'], fix: { needs_web: true } }, problem: { turnId: 't1' }, label: 'chat', changeId: 'chg-1', facts, at: 5 });
  assert.deepEqual([e.at, e.kind, e.label, e.field, e.value, e.changeId], [5, 'friction', 'chat', 'needs_web', true, 'chg-1']);
  assert.deepEqual(e.lessons, ['one line', 'two line']);
  assert.deepEqual(e.evidence[1].turnIds, ['t1'], 'a row with no turn ids gets the problem\'s');
  assert.match(e.applies, /"chat" turns whose routing decision got needs_web wrong/);
});

/* ── the Hub's job lessons ─────────────────────────────────────────────────────────────────────────────────────── */
test('hubLessonsStore.put: bounded to 40, fields clipped, entries without a jobId dropped, no spend kept', async () => {
  await withTmp((dir) => {
    const hub = hubLessonsStore(dir);
    assert.deepEqual(hub.read(), []);
    const mk = (i, o = {}) => ({ jobId: `job-${i}`, jobName: `Job ${i}`, at: 1000 + i, ended: 'done', applies: `applies ${i}`, lessons: [`lesson ${i}`], evidence: [`evidence ${i}`], ...o });
    const many = Array.from({ length: 55 }, (_, i) => mk(i));
    assert.deepEqual(hub.put(many), { kept: 40 });
    const got = hub.read();
    assert.equal(got.length, 40); assert.equal(got[0].jobId, 'job-15', 'the newest 40 are kept'); assert.equal(got.at(-1).jobId, 'job-54');
    // dropped: no jobId, a non-string jobId, null, junk, and a non-array
    assert.deepEqual(hub.put([mk(1, { jobId: undefined }), mk(2, { jobId: 7 }), null, 'x', mk(3)]), { kept: 1 });
    assert.deepEqual(hub.read().map((x) => x.jobId), ['job-3']);
    assert.deepEqual(hub.put('nope'), { kept: 0 }); assert.deepEqual(hub.read(), []);
    // clipped and cleaned
    const big = 'q'.repeat(500);
    hub.put([mk(1, { jobId: big, jobName: big, applies: big, lessons: [big, '  spaced   out  "quoted" ', 'c', 'd'], evidence: [big, big, big, big], ended: 'weird' })]);
    const [x] = hub.read();
    assert.equal(x.jobId.length, 80); assert.equal(x.jobName.length, 80); assert.equal(x.applies.length, 200);
    assert.equal(x.lessons.length, 3, 'at most three lessons'); assert.equal(x.lessons[0].length, 200); assert.equal(x.lessons[1], 'spaced out quoted', 'whitespace folded, quotes off');
    assert.deepEqual(x.lessons.slice(2), ['c'], 'the fourth is cut'); assert.equal(x.evidence.length, 3); assert.equal(x.ended, 'done', 'an unknown ending becomes done');
    // never its spend (or anything else it was sent)
    hub.put([mk(9, { spend: 12.5, cost: { usd: 3 }, tokens: 4000, ended: 'stopped' })]);
    const [s] = hub.read();
    assert.deepEqual(Object.keys(s).sort(), ['applies', 'at', 'ended', 'evidence', 'jobId', 'jobName', 'lessons']);
    assert.equal(s.ended, 'stopped'); assert.ok(!/spend|cost|token|12\.5/.test(readFileSync(join(dir, 'hub-lessons.json'), 'utf8')), 'not on disk either');
  });
});

test('hubRelated reads only the typed route fields, never the words', () => {
  assert.equal(hubRelated({ route: { hubRequest: 'draft' } }), true);
  assert.equal(hubRelated({ route: { workSize: 'job' } }), true);
  assert.equal(hubRelated({ route: { hubRequest: 'none', workSize: 'small' } }), false);
  assert.equal(hubRelated({ route: { hubRequest: 'none' } }), false);
  assert.equal(hubRelated({ route: {}, text: { prompt: 'open the Hub and start a job', response: 'the hub job is running' } }), false, 'words about the Hub are not the field');
  assert.equal(hubRelated({ route: { intent: 'hub' } }), false);
  assert.equal(!!hubRelated(null), false); assert.equal(!!hubRelated({}), false);
});
