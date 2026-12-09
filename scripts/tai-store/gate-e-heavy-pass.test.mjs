// v6.8.8.6 session 4, Gate E and M: the heavier overnight step inside a whole sleep pass (sleep.mjs createSleepService), and
// the two routes it added (POST run-now with heavy, POST hub-lessons). Temp folders, a real memory store, a scripted typed
// decision and a stub private cloud that drafts the heavy step's two candidates and writes variations. The clock is a fixed,
// injected one (local 02:00 inside the sleep window, 14:00 outside it). No model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { createMemoryStore } from './memory.mjs';
import { createSleepService, inSleepWindow } from './sleep.mjs';
import { VARIATION_INSTRUCTIONS } from './sleepDream.mjs';
import { libraryStore } from './sleepHeavy.mjs';

const HOUR = 3_600_000;
const NIGHT = new Date(2026, 10, 27, 2).getTime();     // 02:00 local, inside the window
const NOON = new Date(2026, 10, 27, 14).getTime();     // 14:00 local, outside it
const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const rewordings = (t) => [`so, ${t}`, `${t}, quickly`, `tell me: ${t}`];
const isVariationsAsk = (m) => m[0]?.content?.startsWith(VARIATION_INSTRUCTIONS.slice(0, 30));
const isHeavyAsk = (m) => String(m[0]?.content).startsWith('You help improve the routing decision');
const HEAVY_DRAFT = { field: 'needs_fresh_information', value: true, general: ['any news on this for me'], kind: ['any news on thing 1 please'] };

const turn = (id, at, intent, { prompt = `${intent} question ${id}`, sessionId = `s-${id}`, route = {}, outcome = {} } = {}) =>
  ({ turnId: id, sessionId, at, mode: 'qwen-apple', answeredBy: 'apple', route: { intent, tier: 'apple-model', ...route }, outcome, text: { prompt, response: `reply to ${id}` } });
/** Her offer, then his yes that nothing ran on: a lesson signal no rule turns into a lesson, so it is draftable (and so heavy-worthy). */
const draftPair = (n, at, route = {}) => [
  turn(`o${n}`, at, 'chat', { sessionId: `s${n}`, prompt: `any news on thing ${n}`, route: { offer: { kind: 'lookup' } } }),
  turn(`d${n}`, at + 1000, 'chat', { sessionId: `s${n}`, prompt: `yes do that ${n}`, route: { offerAccepted: { ran: false }, ...route } }),
];
const calmTurn = (n, at) => turn(`c${n}`, at, 'chat', { prompt: `thanks ${n}` });
const FIELDS = [
  { name: 'intent', kind: 'enum', choices: ['chat', 'web', 'writing'], description: 'intent' },
  { name: 'needs_fresh_information', kind: 'boolean', description: 'fresh?' },
  { name: 'request', kind: 'string', description: 'text' },
];
const routingSet = () => ({ samples: [{ id: 'r1', input: 'hello', intent: 'chat' }, { id: 'r2', input: 'write a poem', intent: 'writing' }],
  router: { instructions: String('ROUTER'), schema: { name: 'Router', fields: FIELDS } }, exchangeField: { name: 'continues_topic', kind: 'boolean', description: 'continues?' } });

function world({ start = NIGHT, heavyDraft = HEAVY_DRAFT } = {}) {
  let t = start;
  const now = () => t, turns = [], flags = { modelDown: false };
  const pccCalls = [];
  const pcc = { ready: () => true, quota: async () => ({ appleState: 'below-limit' }), plan: async () => ({ allowed: true, line: 'Sleep may use up to 15 more calls.' }),
    chat: async ({ messages }) => {
      pccCalls.push(messages);
      const text = isVariationsAsk(messages) ? JSON.stringify({ variations: rewordings(String(messages[1].content).match(/^The message: (.*)\n/)?.[1] ?? '') })
        : isHeavyAsk(messages) ? JSON.stringify(heavyDraft) : '{"field":null}';
      return { text, receipt: { ok: true, totalMs: 3 } }; } };
  /** The routing decision: fresh only when a lesson example is in its instructions (so a good lesson fixes the case and costs the set nothing). */
  const decide = async (prompt, ins, schema) => {
    if (flags.modelDown) throw new Error('model down');
    if (schema?.name === 'Variations') return { values: Object.fromEntries(rewordings(prompt.replace(/^The message: /, '')).map((v, i) => [`v${i + 1}`, v])) };
    return { values: { intent: prompt.includes('poem') ? 'writing' : 'chat', needs_fresh_information: ins.includes('Example: "') } };
  };
  const store = createMemoryStore({ dir: tmp('hp-mem-'), now }), dir = tmp('hp-dir-');
  const svc = createSleepService({ dir, memory: () => store, turns: () => turns, decide, now, autoTick: false, pcc,
    conversationLive: () => false, critical: () => false, idleWork: () => true, routingSet, rules: () => ({ rules: [] }), setPin: () => {} });
  return { svc, turns, dir, store, flags, pccCalls, advance: (ms) => { t += ms; }, now };
}
const rowsOf = (w) => readFileSync(join(w.dir, 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const planOf = (w, i = -1) => rowsOf(w).filter((r) => r.type === 'plan').at(i);
const jsonOf = (w, f) => JSON.parse(readFileSync(join(w.dir, f), 'utf8'));
const heavyChange = (w) => w.svc.changeList().find((c) => c.kind === 'decision-lesson' && c.heavy === true);
const call = async (w, method, path, body = {}) => {
  let out = null;
  const r = Object.assign(new EventEmitter(), { method, headers: { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' } });
  const done = w.svc.handle(new URL(`http://127.0.0.1${path}`), r, (code, b) => { out = { code, b }; });
  r.emit('data', Buffer.from(JSON.stringify(body))); r.emit('end'); const handled = await done; return { handled, ...out };
};

test('the fixed clock is where the tests say: 02:00 is in the sleep window and 14:00 is not', () => {
  assert.equal(inSleepWindow(NIGHT), true); assert.equal(inSleepWindow(NOON), false);
});

test('a quiet-time pass (scheduled, outside the overnight window) plans no heavy step and its summary has no heavy', async () => {
  const w = world({ start: NOON });
  w.turns.push(...draftPair(1, NOON - 6 * HOUR));
  const r = await w.svc.run({ scheduled: true });
  assert.equal(r.finished, true, 'the pass ran (a quiet stretch with no conversation)');
  const plan = planOf(w);
  assert.ok(!plan.steps.some((s) => s.kind === 'heavy'), 'no heavy step');
  assert.ok(plan.steps.some((s) => s.kind === 'draft'), 'the turn is drafted the light way instead');
  assert.equal('heavy' in plan.summary, false, 'no heavy in the plan summary');
  assert.equal(w.svc.history().passes[0].heavy, null);
  assert.ok(!rowsOf(w).some((x) => x.type === 'heavy'), 'no heavy row'); assert.ok(!rowsOf(w).some((x) => x.type === 'dream' && x.heavy));
  assert.ok(!w.pccCalls.some(isHeavyAsk), 'the heavy prompt was never sent');
});

test('a pass inside the window plans a heavy step in place of that turn\'s light draft, and journals a dream row and a heavy row', async () => {
  const w = world();
  w.turns.push(...draftPair(1, NIGHT - 3 * HOUR));
  const r = await w.svc.run({ scheduled: true });
  assert.equal(r.finished, true);
  const plan = planOf(w);
  assert.deepEqual(plan.steps.map((s) => s.kind).filter((k) => k === 'heavy' || k === 'draft'), ['heavy'], 'the first drafted problem is the heavy step\'s, not also drafted the light way');
  assert.deepEqual(plan.summary.heavy, { asked: false, window: true }, 'planned by the window, not asked for');
  const dream = rowsOf(w).find((x) => x.type === 'dream' && x.heavy === true);
  assert.ok(dream, 'a dream row, marked heavy'); assert.equal(dream.what, 'lesson'); assert.equal(dream.proposed, 'pcc'); assert.equal(dream.verdict, 'drafted');
  const heavy = rowsOf(w).find((x) => x.type === 'heavy');
  assert.ok(heavy, 'a heavy row'); assert.equal(heavy.stop, 'kept'); assert.equal(heavy.stepId, 'heavy'); assert.equal(heavy.label, 'chat');
  assert.deepEqual([heavy.candidates, heavy.cases, heavy.kept, heavy.libraryWritten, heavy.proposed], [2, 4, 2, 1, 'pcc']);
  assert.ok(heavy.arms >= 4 && heavy.decisions > 0);
  assert.ok(w.pccCalls.filter(isHeavyAsk).length === 1, 'one heavy draft call');
  assert.ok(rowsOf(w).filter((x) => x.type === 'pcc').some((x) => x.what === 'heavy' && x.step === 'heavy'), 'journalled as spent on the heavy step');
});

test('on keep: a decision-lesson change with heavy:true, lessons[], replay.heavy and evidence.sources; lessons.json and library.json get them', async () => {
  const w = world();
  w.turns.push(...draftPair(1, NIGHT - 3 * HOUR));
  await w.svc.run({ scheduled: true });
  const c = heavyChange(w);
  assert.ok(c, 'a heavy decision-lesson change');
  assert.equal(c.kind, 'decision-lesson'); assert.equal(c.heavy, true);
  assert.deepEqual(c.lessons.map((l) => l.text), ['any news on this for me', 'any news on thing 1 please']);
  assert.deepEqual(c.lesson, c.lessons[0], 'lesson stays the first, for readers that know one');
  assert.ok(c.lessons.every((l) => l.fields.needs_fresh_information === true && l.proven === false));
  const h = c.replay.heavy;
  assert.equal(h.cases, 4, 'the source turn and its three variations'); assert.equal(h.now, 0);
  assert.deepEqual([h.A.fixed, h.A.broke, h.B.fixed, h.B.broke, h.composed.fixed, h.composed.broke], [4, 0, 4, 0, 4, 0]);
  assert.deepEqual([h.set.lost, h.set.n, h.set.unrun], [0, 2, 0], 'the routing set lost none');
  assert.equal(h.proposed, 'pcc'); assert.equal(h.supported, 2);
  assert.deepEqual(c.evidence.turnIds, ['d1']);
  assert.deepEqual(c.evidence.sources, [{ source: 'own-replay', turnIds: ['d1'], cases: 4, fixed: 4, broke: 0 }]);
  assert.deepEqual(c.brains && Object.keys(c.brains).sort(), ['judged', 'proposed']);
  // the lessons the routing decision reads, and the library
  const lessons = jsonOf(w, 'lessons.json').lessons;
  assert.deepEqual(lessons.map((l) => l.id).sort(), c.lessons.map((l) => l.id).sort(), 'every lesson of the change is in the slice');
  assert.ok(w.svc.routerExtras().lessons.text.includes('any news on this for me'));
  const lib = jsonOf(w, 'library.json').entries;
  assert.equal(lib.length, 1); assert.deepEqual([lib[0].kind, lib[0].label, lib[0].field, lib[0].value, lib[0].changeId], ['friction', 'chat', 'needs_fresh_information', true, c.id]);
  assert.deepEqual(lib[0].lessons, ['any news on this for me', 'any news on thing 1 please']); assert.equal(lib[0].undone, undefined);
  assert.ok(w.svc.unseen().some((u) => u.id === c.id), 'announced');
});

test('undo of the change removes all its lessons and marks the library entry undone; an owner\'s Undo is also "not this one again"', async () => {
  const w = world();
  w.turns.push(...draftPair(1, NIGHT - 3 * HOUR));
  await w.svc.run({ scheduled: true });
  const c = heavyChange(w);
  assert.equal(jsonOf(w, 'lessons.json').lessons.length, 2);
  assert.deepEqual(w.svc.undo(c.id), { ok: true });
  assert.deepEqual(jsonOf(w, 'lessons.json').lessons, [], 'both lessons left whole');
  assert.equal(w.svc.routerExtras().lessons.text.includes('any news'), false);
  const lib = jsonOf(w, 'library.json').entries;
  assert.equal(lib.length, 1, 'the entry stays, marked'); assert.equal(lib[0].undone, w.now());
  assert.deepEqual(libraryStore(w.dir).lookup('friction', 'chat'), [], 'and is no longer shown to the drafter');
  assert.equal(heavyChange(w).undoneAt, w.now());
  assert.deepEqual(w.svc.undo(c.id), { ok: true, already: true });
  // a later night: the same problem is not proposed again
  w.advance(5 * HOUR); w.turns.push(calmTurn(1, w.now() - 100));
  await w.svc.run({ scheduled: true });
  assert.equal(w.pccCalls.filter(isHeavyAsk).length, 1, 'no second heavy draft for it');
  assert.equal(jsonOf(w, 'lessons.json').lessons.length, 0);
});

test('history() exposes pass.heavy with its stop code; the change carries heavy:true and its lessons', async () => {
  const w = world();
  w.turns.push(...draftPair(1, NIGHT - 3 * HOUR));
  await w.svc.run({ scheduled: true });
  const [p] = w.svc.history({ days: 1 }).passes;
  assert.equal(p.heavy.stop, 'kept'); assert.equal(p.heavy.window, true); assert.equal(p.heavy.asked, false);
  assert.deepEqual([p.heavy.label, p.heavy.candidates, p.heavy.cases, p.heavy.supported, p.heavy.kept, p.heavy.libraryWritten, p.heavy.proposed], ['chat', 2, 4, 2, 2, 1, 'pcc']);
  const c = p.changes.find((x) => x.kind === 'decision-lesson');
  assert.equal(c.heavy, true); assert.equal(c.lessons.length, 2); assert.equal(c.replay.heavy.cases, 4); assert.equal(c.evidence.sources[0].source, 'own-replay');
  assert.equal(p.privateCloud.calls, w.pccCalls.length, 'the pass counts its private-cloud calls');
  assert.ok(p.verdicts.some((v) => v.kind === 'heavy' && v.kept === true));
});

test('run({heavy:true}) outside the window plans the heavy step as asked', async () => {
  const w = world({ start: NOON });
  w.turns.push(...draftPair(1, NOON - 6 * HOUR));
  const r = await w.svc.run({ scheduled: false, heavy: true });
  assert.equal(r.finished, true);
  assert.deepEqual(planOf(w).summary.heavy, { asked: true, window: false });
  assert.equal(w.svc.history().passes[0].heavy.stop, 'kept'); assert.equal(w.svc.history().passes[0].heavy.asked, true);
  assert.ok(heavyChange(w));
});

test('run({heavy:true}) mines even when the pass would be quiet (no new turn since the last pass that mined)', async () => {
  const w = world({ start: NOON });
  w.turns.push(...draftPair(1, NOON - 6 * HOUR));
  w.flags.modelDown = true;   // the first pass cannot run its replays: a check that could not run is pending, not tried
  await w.svc.run({ scheduled: false, heavy: true });
  assert.equal(w.svc.history().passes[0].heavy.stop, 'check-unavailable');
  assert.equal(w.svc.lessons().lessons.length, 0);
  w.flags.modelDown = false; w.advance(HOUR);
  // no new turn: an ordinary pass is quiet, plans no heavy step and makes no call
  const calls = w.pccCalls.length;
  await w.svc.run({ scheduled: false });
  const quiet = planOf(w);
  assert.equal(quiet.summary.quiet, true); assert.ok(!quiet.steps.some((s) => s.kind === 'heavy' || s.kind === 'draft' || s.kind === 'learn'));
  assert.equal(w.pccCalls.length, calls, 'a quiet pass makes no private-cloud call');
  // the same moment, asked for: not quiet, mines, and does the heavy step
  w.advance(HOUR);
  await w.svc.run({ scheduled: false, heavy: true });
  const asked = planOf(w);
  assert.equal(asked.summary.quiet, false); assert.deepEqual(asked.summary.heavy, { asked: true, window: false });
  assert.ok(asked.steps.some((s) => s.kind === 'heavy'), 'the heavy step is planned');
  assert.equal(w.svc.history().passes[0].heavy.stop, 'kept');
  assert.ok(heavyChange(w));
});

test('a heavy request with no friction to work on plans no step and says nothing-to-try', async () => {
  const w = world({ start: NOON });
  w.turns.push(calmTurn(1, NOON - 6 * HOUR));
  await w.svc.run({ scheduled: false, heavy: true });
  const plan = planOf(w);
  assert.ok(!plan.steps.some((s) => s.kind === 'heavy')); assert.deepEqual(plan.summary.heavy, { asked: true, window: false, stop: 'nothing-to-try' });
  assert.equal(w.svc.history().passes[0].heavy.stop, 'nothing-to-try');
  assert.equal(w.pccCalls.length, 0);
});

test('the Hub\'s job lessons and the library reach the drafter for a Hub-related turn', async () => {
  const w = world();
  const posted = await call(w, 'POST', '/tai/sleep/hub-lessons', { lessons: [{ jobId: 'job-1', jobName: 'Budget job', at: 5, ended: 'done', applies: 'jobs that need a budget', lessons: ['ask about the budget first'], evidence: [] }] });
  assert.deepEqual(posted.b, { kept: 1 });
  libraryStore(w.dir).add({ at: NIGHT - 5 * HOUR, kind: 'friction', label: 'chat', field: 'needs_fresh_information', value: true, lessons: ['an older night line'], changeId: 'chg-old' });
  w.turns.push(...draftPair(1, NIGHT - 3 * HOUR, { hubRequest: 'draft' }));
  await w.svc.run({ scheduled: true });
  const ask = w.pccCalls.find(isHeavyAsk)[1].content;
  assert.ok(ask.includes('ask about the budget first'), 'the Hub lesson is practice material'); assert.ok(ask.includes('an older night line'), 'and the library entry is reference');
  const heavy = rowsOf(w).find((x) => x.type === 'heavy');
  assert.deepEqual([heavy.libraryLookedUp, heavy.hubLessonsRead], [1, 1]);
  assert.equal(w.svc.history().passes[0].heavy.hubLessonsRead, 1);
  // a turn that is not about the Hub reads none, whatever is stored
  const x = world(); await call(x, 'POST', '/tai/sleep/hub-lessons', { lessons: [{ jobId: 'job-1', applies: 'a', lessons: ['hub only line'] }] });
  x.turns.push(...draftPair(1, NIGHT - 3 * HOUR)); await x.svc.run({ scheduled: true });
  assert.equal(rowsOf(x).find((r) => r.type === 'heavy').hubLessonsRead, 0); assert.ok(!x.pccCalls.find(isHeavyAsk)[1].content.includes('hub only line'));
});

test('a heavy step whose draft only repeats what was decided stops no-draft and writes nothing', async () => {
  const w = world({ heavyDraft: { field: 'needs_fresh_information', value: false, general: ['x'], kind: ['y'] } });
  w.turns.push(...draftPair(1, NIGHT - 3 * HOUR, { needsFreshInformation: false }));
  await w.svc.run({ scheduled: true });
  const heavy = rowsOf(w).find((x) => x.type === 'heavy');
  assert.equal(heavy.stop, 'no-draft', 'the draft says what was already decided'); assert.equal(heavyChange(w), undefined);
  assert.deepEqual(w.svc.lessons().lessons, []); assert.equal(libraryStore(w.dir).read().entries.length, 0);
  assert.equal(rowsOf(w).find((x) => x.type === 'dream' && x.heavy).verdict, 'none');
});

/* ── the routes ─────────────────────────────────────────────────────────────────────────────────────────────── */
test('POST run-now with {heavy:true} answers with tookMs and pccCalls; without it, neither', async () => {
  const w = world({ start: NOON });
  w.turns.push(...draftPair(1, NOON - 6 * HOUR));
  const r = await call(w, 'POST', '/tai/sleep/run-now', { heavy: true });
  assert.equal(r.handled, true); assert.equal(r.code, 200);
  assert.equal(r.b.ran, true); assert.equal(r.b.finished, true);
  assert.equal(typeof r.b.tookMs, 'number'); assert.ok(r.b.tookMs >= 0);
  assert.equal(r.b.pccCalls, rowsOf(w).filter((x) => x.type === 'pcc' && x.passId === r.b.passId).length);
  assert.equal(r.b.pccCalls, w.pccCalls.length); assert.ok(r.b.pccCalls >= 2, 'the heavy draft and the variations');
  assert.equal(w.svc.history().passes[0].heavy.asked, true);
  const plain = world({ start: NOON }); plain.turns.push(...draftPair(1, NOON - 6 * HOUR));
  const p = await call(plain, 'POST', '/tai/sleep/run-now', {});
  assert.equal(p.code, 200); assert.equal('tookMs' in p.b, false); assert.equal('pccCalls' in p.b, false);
  assert.equal(plain.svc.history().passes[0].heavy, null, 'an ordinary run-now outside the window is the light pass');
  const no = await call(plain, 'POST', '/tai/sleep/run-now', { heavy: 'yes' }); assert.equal('tookMs' in no.b, false, 'only a literal true asks for it');
});

test('POST run-now with {heavy:true} that cannot run says why and has no private-cloud call', async () => {
  const w = world({ start: NOON });
  await call(w, 'POST', '/tai/sleep/pause', { paused: true });
  const r = await call(w, 'POST', '/tai/sleep/run-now', { heavy: true });
  assert.equal(r.code, 200); assert.equal(r.b.ran, false); assert.equal(r.b.why, 'paused'); assert.equal(r.b.tookMs, 0); assert.equal(r.b.pccCalls, 0);
});

test('POST hub-lessons stores the lessons (bounded, no spend) and answers how many are kept', async () => {
  const w = world();
  const r = await call(w, 'POST', '/tai/sleep/hub-lessons', { lessons: [
    { jobId: 'j1', jobName: 'One', at: 1, ended: 'done', applies: 'a', lessons: ['l1'], evidence: ['e1'], spend: 9.99 },
    { jobName: 'no id' }, { jobId: 'j2', applies: 'b', lessons: ['l2'] }] });
  assert.equal(r.code, 200); assert.deepEqual(r.b, { kept: 2 });
  const stored = jsonOf(w, 'hub-lessons.json').lessons;
  assert.deepEqual(stored.map((l) => l.jobId), ['j1', 'j2']); assert.ok(!JSON.stringify(stored).includes('9.99'));
  assert.deepEqual((await call(w, 'POST', '/tai/sleep/hub-lessons', {})).b, { kept: 0 });
  assert.deepEqual(jsonOf(w, 'hub-lessons.json').lessons, [], 'the page\'s list replaces the old one');
  assert.equal((await call(w, 'GET', '/tai/sleep/hub-lessons')).code, 404, 'GET is not a route');
});
