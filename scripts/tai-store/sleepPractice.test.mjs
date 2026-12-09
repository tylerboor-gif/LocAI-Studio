// v6.8.8.3 Gate F: practice in sleep (sleepPractice.mjs): the stored playbook, the grounded proposal, the replay's three
// bars, the sleep step against LocAI Browser's Linux twin with a stand-in for the model, and the watch. Loopback only,
// a temporary folder, no network beyond 127.0.0.1, no model. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNativeSupervisor } from '../tai-native/supervisor.mjs';
import { startPracticeServer, practiceRun, PARKING_PLAYBOOK, DEFAULT_LABELS, playbookProblems } from '../tai-native/practice-site.mjs';
import { createMemoryStore } from './memory.mjs';
import { createSleepService, ALLOWED_CHANGES } from './sleep.mjs';
import * as sleepPractice from './sleepPractice.mjs';
import { playbookStore, parseProposal, proposeMessages, replay, practiceOnce, practiceStep, playbookWatch, passed, PRACTICE_RUNS_PER_PASS, HELD_OUT, WATCH_RUNS, PRACTICE_TASK } from './sleepPractice.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const tmp = () => mkdtempSync(join(tmpdir(), 'sleep-practice-'));

/* ── the stored playbook ────────────────────────────────────────────────────────────────────────────────────── */
test('playbookStore: the stock playbook when none is stored; write validates and bumps the revision; a bad file reads as the stock one', () => {
  const dir = join(tmp(), 'playbooks'), store = playbookStore(dir);
  assert.equal(PRACTICE_TASK, 'parking-booking');
  assert.deepEqual(store.read(), { rev: 0, playbook: PARKING_PLAYBOOK }); assert.equal(store.exists(), false);
  const next = { ...PARKING_PLAYBOOK, version: 2, steps: PARKING_PLAYBOOK.steps.map((s, i) => (i === 2 ? { ...s, target: { ...s.target, labels: ['Search lots'] } } : s)) };
  const w1 = store.write(next); assert.equal(w1.rev, 1); assert.equal(store.exists(), true);
  assert.deepEqual(store.read(), { rev: 1, playbook: JSON.parse(JSON.stringify(next)) });
  assert.equal(store.write(PARKING_PLAYBOOK).rev, 2, 'a write bumps the revision'); assert.equal(store.read().rev, 2);
  // validation: nothing changes on a refusal
  for (const bad of [null, { task: PRACTICE_TASK, steps: [] }, { ...PARKING_PLAYBOOK, steps: [{ ...PARKING_PLAYBOOK.steps[0], target: { role: 'textbox', label: '#a' } }] }, { ...next, steps: next.steps.map((s, i) => (i === 2 ? { ...s, target: { ...s.target, labels: Array.from({ length: 9 }, (_, k) => `n${k}`) } } : s)) }]) {
    assert.throws(() => store.write(bad), (e) => e.code === 'playbook-invalid' && /Not a valid playbook/.test(e.message));
  }
  assert.equal(store.read().rev, 2);
  // a torn or invalid file is the stock playbook, not an exception
  writeFileSync(join(dir, `${PRACTICE_TASK}.json`), '{ not json'); assert.deepEqual(store.read(), { rev: 0, playbook: PARKING_PLAYBOOK });
  writeFileSync(join(dir, `${PRACTICE_TASK}.json`), JSON.stringify({ rev: 9, playbook: { task: 'x', steps: [] } })); assert.deepEqual(store.read(), { rev: 0, playbook: PARKING_PLAYBOOK });
  // another task is its own file; the name cannot walk out of the folder
  const other = { task: '../evil', version: 1, steps: [PARKING_PLAYBOOK.steps[0]] };
  assert.equal(store.write(other).rev, 1); assert.deepEqual(readFileSync(join(dir, 'evil.json'), 'utf8').includes('"rev": 1'), true); assert.equal(store.read(PRACTICE_TASK).rev, 0);
});

/* ── the proposal ───────────────────────────────────────────────────────────────────────────────────────────── */
const trace = [
  { step: 3, page: 'search', intent: 'search for lots', wanted: 'Find parking', found: 'chosen', chosen: 'Search lots', names: ['Search lots'] },
  { step: 4, page: 'results', intent: 'choose the right lot', wanted: 'Choose this lot', found: 'chosen', chosen: 'Select lot: North Deck', names: ['Select lot: North Deck', 'Select lot: Terminal Garage'] },
  { step: 7, page: 'review', intent: 'check the total and hand Ty the click', wanted: 'Pay and book', found: 'none', why: 'LABEL_NOT_FOUND', names: ['Book now'] },
  { step: 1, page: 'search', intent: 'enter the arrival date', wanted: 'Arrival date', found: 'none', why: 'LABEL_NOT_FOUND', names: ['Start date'] },
];
const say = (o) => `Here you go: ${JSON.stringify(o)} thanks`;

test('parseProposal accepts only a name the failing step saw: a row button loses its ": <lot>" ending; the commit step, step 0, unseen and known names are refused', () => {
  const ok = parseProposal(say({ step: 3, label: 'Search lots' }), PARKING_PLAYBOOK, trace);
  assert.deepEqual([ok.step, ok.label], [3, 'Search lots']);
  assert.deepEqual(ok.playbook.steps[2].target, { role: 'button', labelKey: 'search', labels: ['Search lots'] }); assert.equal(ok.playbook.version, 2);
  assert.deepEqual(ok.playbook.steps.filter((_, i) => i !== 2), PARKING_PLAYBOOK.steps.filter((_, i) => i !== 2), 'nothing else changes'); assert.deepEqual(playbookProblems(ok.playbook), []);
  assert.equal(PARKING_PLAYBOOK.steps[2].target.labels, undefined, 'the stock playbook is not touched');
  // the row button: the model may name it with or without the lot, and the stored label has no lot in it
  for (const label of ['Select lot: North Deck', 'Select lot']) { const p = parseProposal(JSON.stringify({ step: 4, label }), PARKING_PLAYBOOK, trace); assert.deepEqual([p.step, p.label, p.playbook.steps[3].target.labels], [4, 'Select lot', ['Select lot']], label); }
  assert.equal(parseProposal(JSON.stringify({ step: 1, label: 'Start date' }), PARKING_PLAYBOOK, trace).playbook.steps[0].target.labels[0], 'Start date', 'a typed field can be renamed too');
  // refused
  assert.equal(parseProposal(say({ step: 7, label: 'Book now' }), PARKING_PLAYBOOK, trace).why, 'not-a-changeable-step', 'never the commit step');
  assert.equal(parseProposal(say({ step: 99, label: 'x' }), PARKING_PLAYBOOK, trace).why, 'not-a-changeable-step');
  assert.equal(parseProposal(say({ step: 0 }), PARKING_PLAYBOOK, trace).why, 'no-change'); assert.equal(parseProposal(say({ step: 0, label: 'Search lots' }), PARKING_PLAYBOOK, trace).why, 'no-change');
  for (const bad of ['', null, 'no json here', '{ broken', '{"step": "three"}', '{"step": 2.5}', '[]']) assert.equal(parseProposal(bad, PARKING_PLAYBOOK, trace).why, 'no-change', String(bad));
  assert.equal(parseProposal(say({ step: 3, label: 'Make up a name' }), PARKING_PLAYBOOK, trace).why, 'label-not-seen', 'a name the step never saw');
  assert.equal(parseProposal(say({ step: 3, label: 'Book now' }), PARKING_PLAYBOOK, trace).why, 'label-not-seen', 'a name only another step saw');
  assert.equal(parseProposal(say({ step: 3 }), PARKING_PLAYBOOK, trace).why, 'label-not-seen'); assert.equal(parseProposal(say({ step: 3, label: '' }), PARKING_PLAYBOOK, trace).why, 'label-not-seen');
  assert.equal(parseProposal(say({ step: 2, label: 'Start date' }), PARKING_PLAYBOOK, trace).why, 'label-not-seen', 'step 2 saw nothing');
  // already known: the step's own label, or one added before
  assert.equal(parseProposal(say({ step: 1, label: 'Arrival date' }), PARKING_PLAYBOOK, [{ step: 1, names: ['Arrival date'] }]).why, 'already-known');
  assert.equal(parseProposal(say({ step: 3, label: 'Search lots' }), ok.playbook, trace).why, 'already-known', 'a name added before');
  // a name that would be a selector makes an invalid playbook
  assert.equal(parseProposal(say({ step: 3, label: 'a.b' }), PARKING_PLAYBOOK, [{ step: 3, names: ['a.b'] }]).why, 'invalid');
  // at most 8 other names are kept: the oldest go
  let pb = PARKING_PLAYBOOK;
  for (let i = 0; i < 10; i++) pb = parseProposal(say({ step: 3, label: `Name ${i}` }), pb, [{ step: 3, names: [`Name ${i}`] }]).playbook;
  assert.deepEqual(pb.steps[2].target.labels, Array.from({ length: 8 }, (_, i) => `Name ${i + 2}`));
  assert.deepEqual(playbookProblems(pb), []);
  // the ask is made from the trace: step lines for what went wrong, with the names, and the playbook's steps
  const m = proposeMessages(trace, PARKING_PLAYBOOK);
  assert.deepEqual(m.map((x) => x.role), ['system', 'user']); assert.match(m[1].content, /Step 3 \(search for lots\) wanted "Find parking" on the search page; the model chose "Search lots"/); assert.match(m[1].content, /Step 7 .*nothing matched.*"Book now"/);
  assert.match(m[0].content, /one of the names listed for that step/);
});

/* ── the twin and a stand-in for the model ──────────────────────────────────────────────────────────────────── */
async function session() {
  const site = await startPracticeServer();
  const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, platform: 'linux', log: () => {} });
  await sup.ensure('browser');
  const s = { site, opens: [], acts: [], current: null, closed: 0 };
  s.call = async (op, args = {}) => {
    if (op === 'open') { const u = new URL(args.url); s.current = practiceRun(Number(u.searchParams.get('seed')), u.searchParams.get('scenario')); s.opens.push(args.url); }
    if (op === 'act') s.acts.push(args);
    try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); if (op === 'observe') s.seen = o.result.elements ?? []; return { ok: true, result: o.result }; } catch (e) { return { ok: false, code: e?.code ?? 'error' }; }
  };
  s.b = { call: s.call, start: site.start, shapeStart: site.shapeStart, close: async () => { s.closed++; } };
  s.shutdown = async () => { await sup.shutdown().catch(() => {}); await site.close(); };
  /** the model, right every time: it reads the run that is open */
  s.choose = async ({ intent, names }) => {
    const L = s.current.variation.labels, lot = s.current.trip.terms.lot;
    const want = { 'search for lots': L.search, 'choose the right lot': `${L.choose}: ${lot}`, 'go to the review page': L.review, 'confirm the details': L.confirm, 'check the total and hand Ty the click': L.pay }[intent];
    return names.find((n) => n.toLowerCase() === String(want).toLowerCase()) ?? null;
  };
  return s;
}
const USED = ['search', 'choose', 'review', 'pay'];
const usedRenamed = (run) => USED.concat(run.variation.extraStep ? ['confirm'] : []).filter((k) => run.variation.labels[k] !== DEFAULT_LABELS[k]).length;
const ALL = Array.from({ length: 6000 }, (_, i) => i + 1);
const seedWhere = (f, skip = []) => ALL.find((s) => !skip.includes(s) && f(practiceRun(s, 'standard')));
const seedsWhere = (n, f) => ALL.filter((s) => f(practiceRun(s, 'standard'))).slice(0, n);
/** `rand` values that draw these seeds (a scenario draw of 0 is 'standard'); held-out runs draw a seed only */
const seedV = (s) => (s - 1 + 0.5) / 2 ** 31;
const draw = (...seeds) => { const q = seeds.map((s) => (s === 'standard' ? 0 : seedV(s))); return () => { if (!q.length) throw new Error('rand exhausted'); return q.shift(); }; };
const runsSeq = (...seeds) => seeds.flatMap((s) => ['standard', s]);
const runsDraw = (...seeds) => draw(...runsSeq(...seeds));
const json = (o) => ({ text: JSON.stringify(o) });
const posts = (s) => s.site.hits.filter((h) => h.startsWith('POST')).length;

// v6.8.8.4 B2: a run passes when it ends where it should, however many picks it needed. The run the playbook is improved
// from is one whose pressed names (three of them here) were renamed: it passes, with picks. `failing` has search renamed to X;
// held-out runs also rename search to X (so the proposed name takes one pick off each). `broken` is a seed the model gets wrong.
function scenarioSeeds() {
  const failing = seedWhere((x) => usedRenamed(x) === 3 && !x.variation.mismatch && x.variation.labels.search !== DEFAULT_LABELS.search);
  const X = practiceRun(failing).variation.labels.search;
  const held = seedsWhere(3, (x) => x.variation.labels.search === X && usedRenamed(x) >= 1 && usedRenamed(x) <= 3 && !x.variation.mismatch);
  const fine = seedWhere((x) => usedRenamed(x) === 0 && !x.variation.mismatch);
  const heavy = seedWhere((x) => x.variation.labels.search === X && usedRenamed(x) >= 4 && !x.variation.mismatch);
  const light = seedsWhere(3, (x) => x.variation.labels.search === X && usedRenamed(x) === 1 && !x.variation.mismatch);
  return { failing, X, held, fine, heavy, light };
}
/** LocAI Browser's twin with two controls that are not the step's added to every page: a page then offers more than one candidate of the role, so the model is asked (with one candidate the host takes it and there is nothing to get wrong). */
const withDecoys = (b) => ({ ...b, call: async (op, args) => { const r = await b.call(op, args); return op === 'observe' && r.ok ? { ...r, result: { ...r.result, elements: [...(r.result.elements ?? []), { ref: 'decoy-1', role: 'button', name: 'Return to the start page', enabled: true }, { ref: 'decoy-2', role: 'button', name: 'Print this page', enabled: true }] } } : r; } });
/** the stand-in model, wrong (it answers none) on the runs of these seeds: those runs cannot end where they should */
const unableOn = (s, seeds) => async (a) => (seeds.includes(s.current.seed) ? null : s.choose(a));

test('constants: two runs a pass, three held-out runs, a watch of six; no retry limit: passed() is "completed" alone, however many picks', () => {
  assert.deepEqual([PRACTICE_RUNS_PER_PASS, HELD_OUT, WATCH_RUNS], [2, 3, 6]);
  assert.equal(passed({ completed: true, retries: 2 }), true); assert.equal(passed({ completed: true, retries: 9 }), true, 'a host-validated pick is not a failure');
  assert.equal(passed({ completed: false, retries: 0 }), false); assert.equal(passed({ retries: 0 }), false);
  assert.equal(sleepPractice.RETRY_LIMIT, undefined, 'the retry limit is gone');
});

test('replay: a run that passed with picks is improved only when the change makes it cheaper ("no-fewer-picks"); held-out runs must pass and not cost more', async () => {
  const s = await session(), { failing, X, held, heavy, light } = scenarioSeeds();
  try {
    assert.ok(failing && held.length === 3 && heavy && light.length === 3, 'the seeds exist');
    const current = PARKING_PLAYBOOK, base = await practiceOnce({ b: s.b, playbook: current, seed: failing, scenario: 'standard', choose: s.choose });
    assert.deepEqual([base.completed, passed(base), base.retries > 0], [true, true, true], 'the run needed picks and still passed');
    const proposed = parseProposal(json({ step: 3, label: X }).text, current, base.trace).playbook;
    assert.deepEqual(proposed.steps[2].target.labels, [X]);
    const heldOut = held.map((seed) => ({ seed, scenario: 'standard' }));
    const kept = await replay({ b: s.b, current, proposed, failing: base, heldOut, choose: s.choose });
    assert.deepEqual([kept.keep, kept.fixed, kept.heldOutPassed, kept.heldOut, kept.why], [true, true, 3, 3, null], JSON.stringify(kept));
    assert.ok(kept.costAfter < kept.costBefore, `fewer picks: ${kept.costAfter} < ${kept.costBefore}`);
    // a change that saves nothing on the run is not kept, though that run still passes
    const same = await replay({ b: s.b, current, proposed: current, failing: base, heldOut, choose: s.choose });
    assert.deepEqual([same.keep, same.fixed, same.why], [false, true, 'no-fewer-picks'], JSON.stringify(same));
    // a run that had failed is fixed by passing at all; one the proposal cannot fix stays "failing-run-still-fails"
    const failed = { ...base, completed: false, failed: true };
    assert.deepEqual([(await replay({ b: s.b, current, proposed, failing: failed, heldOut, choose: s.choose })).keep, (await replay({ b: s.b, current, proposed: current, failing: failed, heldOut, choose: s.choose })).keep], [true, true], 'a pass beats a failure, even at the same cost');
    const never = await replay({ b: withDecoys(s.b), current, proposed, failing: failed, heldOut, choose: unableOn(s, [failing]) });
    assert.deepEqual([never.keep, never.fixed, never.why], [false, false, 'failing-run-still-fails']);
    // a held-out run the model cannot get right: it does not pass with the proposal
    const bad = await replay({ b: withDecoys(s.b), current, proposed, failing: base, heldOut: [...heldOut.slice(0, 2), { seed: heavy, scenario: 'standard' }], choose: unableOn(s, [heavy]) });
    assert.deepEqual([bad.keep, bad.fixed, bad.heldOutPassed, bad.why], [false, true, 2, 'held-out-run-fails'], JSON.stringify(bad));
    // a many-picks run is a pass, not a failure: four renamed names are no reason to refuse the change
    const manyPicks = await replay({ b: withDecoys(s.b), current, proposed, failing: base, heldOut: [...heldOut.slice(0, 2), { seed: heavy, scenario: 'standard' }], choose: s.choose });
    assert.deepEqual([manyPicks.keep, manyPicks.heldOutPassed, manyPicks.why], [true, 3, null], JSON.stringify(manyPicks));
    // steps or picks grew on the held-out runs: the playbook knows every name the failing run saw (cheaper there) and also types twice more
    const L = practiceRun(failing).variation.labels, typed = PARKING_PLAYBOOK.steps[0];
    const learned = { ...current, steps: current.steps.map((st) => (['search', 'choose', 'review', 'pay', 'confirm'].includes(st.target.labelKey) ? { ...st, target: { ...st.target, labels: [L[st.target.labelKey]] } } : st)) };
    const longer = { ...learned, steps: [typed, typed, ...learned.steps] };
    assert.deepEqual(playbookProblems(longer), []);
    const grew = await replay({ b: s.b, current, proposed: longer, failing: base, heldOut: light.map((seed) => ({ seed, scenario: 'standard' })), choose: s.choose });
    assert.deepEqual([grew.keep, grew.fixed, grew.heldOutPassed, grew.why], [false, true, 3, 'steps-or-retries-grew'], JSON.stringify(grew)); assert.ok(grew.costAfter > grew.costBefore);
    assert.equal(posts(s), 0, 'the site got no POST');
  } finally { await s.shutdown(); }
});

test('practiceStep: runs PRACTICE_RUNS_PER_PASS runs; proposes only when a run failed or passed with picks, and propose is given; returns change only when kept', async () => {
  const s = await session(), { failing, X, held, fine, heavy } = scenarioSeeds(), fine2 = seedsWhere(2, (x) => usedRenamed(x) === 0 && !x.variation.mismatch)[1];
  try {
    const store = playbookStore(join(tmp(), 'pb'));
    // all runs pass with no picks: no proposal is asked for
    let asked = 0;
    const calm = await practiceStep({ store, browser: async () => s.b, choose: s.choose, propose: async () => { asked++; return json({ step: 0 }); }, rand: runsDraw(fine, fine2) });
    assert.equal(calm.runs.length, PRACTICE_RUNS_PER_PASS); assert.ok(calm.runs.every((r) => r.passed && r.commitPressed === false && r.why === null && r.retries === 0)); assert.equal(asked, 0, 'nothing failed and nothing needed a pick: nobody asked'); assert.equal(calm.proposal, undefined); assert.equal(calm.change, undefined);
    assert.deepEqual(Object.keys(calm.runs[0]).sort(), ['commitPressed', 'passed', 'retries', 'scenario', 'seed', 'steps', 'why']);
    // a run that passed with picks is still learned from (v6.8.8.4 B2): it passes, and the playbook's missing names are asked about
    const picked = await practiceStep({ store, browser: async () => s.b, choose: s.choose, propose: async () => { asked++; return json({ step: 0 }); }, rand: runsDraw(failing, fine) });
    assert.deepEqual(picked.runs.map((r) => [r.passed, r.why, r.retries > 0]), [[true, null, true], [true, null, false]]); assert.equal(asked, 1, 'asked once, from the run that needed picks');
    // a run that really failed (the model could not answer on a page with more than one candidate) is read before one that passed with picks, in either order
    const decoyed = { store, browser: async () => withDecoys(s.b), choose: unableOn(s, [heavy]) }, msgs0 = [];
    const bothKinds = await practiceStep({ ...decoyed, propose: async (m) => { msgs0.push(m); return json({ step: 0 }); }, rand: runsDraw(failing, heavy) });
    assert.deepEqual(bothKinds.runs.map((r) => r.passed), [true, false]); assert.equal(bothKinds.runs[1].why, 'LABEL_NOT_FOUND');
    const stopped = await practiceOnce({ b: withDecoys(s.b), playbook: PARKING_PLAYBOOK, seed: heavy, scenario: 'standard', choose: unableOn(s, [heavy]) });
    assert.equal(stopped.completed, false);
    assert.equal(msgs0[0][1].content, proposeMessages(stopped.trace, PARKING_PLAYBOOK)[1].content, 'the run that stopped is the one read, not the one that passed with picks');
    const reversed = await practiceStep({ ...decoyed, propose: async (m) => { msgs0.push(m); return json({ step: 0 }); }, rand: runsDraw(heavy, failing) });
    assert.deepEqual(reversed.runs.map((r) => r.passed), [false, true]); assert.equal(msgs0[1][1].content, msgs0[0][1].content);
    // a run failed but no propose given: the runs are reported, nothing else
    const mute = await practiceStep({ store, browser: async () => s.b, choose: s.choose, rand: runsDraw(failing, fine) });
    assert.deepEqual(mute.runs.map((r) => [r.passed, r.why]), [[true, null], [true, null]]); assert.equal(mute.proposal, undefined); assert.equal(mute.change, undefined);
    // a failure with no choose is a LABEL_NOT_FOUND code
    const noChoose = await practiceStep({ store, browser: async () => s.b, rand: runsDraw(failing, fine) });
    assert.equal(noChoose.runs[0].why, 'LABEL_NOT_FOUND'); assert.equal(noChoose.runs[0].passed, false);
    // a proposal that is refused: no change
    const msgs = [];
    const refused = await practiceStep({ store, browser: async () => s.b, choose: s.choose, propose: async (m) => { msgs.push(m); return json({ step: 3, label: 'Not on the page' }); }, rand: runsDraw(failing, fine) });
    assert.deepEqual([refused.proposal.why, refused.change], ['label-not-seen', undefined]); assert.equal(msgs.length, 1, 'asked once'); assert.match(msgs[0][1].content, /Step 3 /);
    const unavailable = await practiceStep({ store, browser: async () => s.b, choose: s.choose, propose: async () => ({ text: null, why: 'quota-reached' }), rand: runsDraw(failing, fine) });
    assert.deepEqual(unavailable.proposal, { why: 'quota-reached' }); assert.equal(unavailable.change, undefined);
    assert.deepEqual((await practiceStep({ store, browser: async () => s.b, choose: s.choose, propose: async () => ({ text: null }), rand: runsDraw(failing, fine) })).proposal, { why: 'private-cloud-unavailable' });
    // a proposal that parses but does not replay well: proposal reported, no change
    const notKept = await practiceStep({ store, browser: async () => withDecoys(s.b), choose: unableOn(s, [heavy]), propose: async () => json({ step: 3, label: X }), rand: draw(...runsSeq(failing, fine), heavy, held[0], held[1]) });
    assert.deepEqual([notKept.proposal.keep, notKept.proposal.why, notKept.proposal.step, notKept.proposal.label, notKept.change], [false, 'held-out-run-fails', 3, X, undefined]);
    // the kept one
    const kept = await practiceStep({ store, browser: async () => s.b, choose: s.choose, propose: async () => json({ step: 3, label: X }), rand: draw(...runsSeq(failing, fine), ...held) });
    assert.deepEqual([kept.proposal.keep, kept.proposal.why, kept.proposal.heldOutPassed], [true, null, 3]);
    assert.deepEqual([kept.change.step, kept.change.label], [3, X]); assert.deepEqual(kept.change.previous, PARKING_PLAYBOOK); assert.deepEqual(kept.change.playbook.steps[2].target.labels, [X]); assert.equal(kept.change.replay.keep, true);
    assert.equal(store.exists(), false, 'practiceStep itself writes nothing: the caller records and writes it');
    assert.ok(s.closed >= 8, 'the browser session is closed after every step'); assert.equal(posts(s), 0);
    assert.ok(s.opens.every((u) => u.startsWith(s.site.base)), 'only the loopback site was opened');
  } finally { await s.shutdown(); }
});

test('practiceStep: a browser() that throws is "unavailable"; an aborted signal stops between runs; the model is not asked after an abort', async () => {
  const dead = await practiceStep({ store: playbookStore(join(tmp(), 'pb')), browser: async () => { throw Object.assign(new Error('LocAI Browser is not built'), { code: 'not-built' }); }, rand: () => { throw new Error('no run starts'); } });
  assert.deepEqual(dead, { runs: [], unavailable: 'not-built' });
  assert.equal((await practiceStep({ store: playbookStore(join(tmp(), 'pb')), browser: async () => { throw new Error('x'.repeat(200)); } })).unavailable.length, 60, 'the reason is bounded');
  const s = await session(), { failing, fine } = scenarioSeeds();
  try {
    const store = playbookStore(join(tmp(), 'pb'));
    const pre = new AbortController(); pre.abort();
    const r0 = await practiceStep({ store, browser: async () => s.b, choose: s.choose, signal: pre.signal, rand: () => { throw new Error('no run starts'); } });
    assert.deepEqual(r0.runs, []); assert.equal(s.closed, 1, 'the session is closed even so');
    // abort during the first run: the second never starts, and no proposal is asked
    const ac = new AbortController(); let asked = 0, n = 0;
    const opened = { ...s.b, call: async (op, a) => { if (op === 'act' && ++n === 2) ac.abort(); return s.call(op, a); } };
    const r1 = await practiceStep({ store, browser: async () => opened, choose: s.choose, signal: ac.signal, propose: async () => { asked++; return json({ step: 0 }); }, rand: runsDraw(failing, fine) });
    assert.equal(r1.runs.length, 1, 'stopped between runs'); assert.equal(asked, 0); assert.equal(r1.proposal, undefined);
    // abort after the runs, before the proposal
    const ac2 = new AbortController();
    const r2 = await practiceStep({ store, browser: async () => s.b, choose: s.choose, signal: ac2.signal, propose: async () => { asked++; return json({ step: 0 }); }, rand: (() => { const d = runsDraw(failing, fine); let k = 0; return () => { if (++k === 4) ac2.abort(); return d(); }; })() });
    assert.equal(r2.runs.length, 2); assert.equal(asked, 0, 'not asked once she is awake'); assert.equal(posts(s), 0);
  } finally { await s.shutdown(); }
});

test('playbookWatch: watching under WATCH_RUNS runs, revert when the pass rate drops, proven otherwise', () => {
  const change = { at: 1000 };
  const mk = (n, passes, at0) => Array.from({ length: n }, (_, i) => ({ at: at0 + i, passed: i < passes }));
  const before = mk(8, 6, 100);   // 75% before
  let w = playbookWatch({ change, runs: [...before, ...mk(5, 5, 2000)] });
  assert.deepEqual([w.verdict, w.after.n, w.before.n, w.before.rate], ['watching', 5, 8, 0.75], 'five runs is not yet six');
  w = playbookWatch({ change, runs: [...before, ...mk(WATCH_RUNS, 4, 2000)] });
  assert.deepEqual([w.verdict, w.after.n], ['revert', 6]); assert.ok(Math.abs(w.after.rate - 4 / 6) < 1e-9);
  w = playbookWatch({ change, runs: [...before, ...mk(WATCH_RUNS, 5, 2000)] }); assert.equal(w.verdict, 'proven', '5 of 6 is above 75%');
  w = playbookWatch({ change, runs: [...before, ...mk(WATCH_RUNS, 6, 2000)] }); assert.equal(w.verdict, 'proven');
  w = playbookWatch({ change, runs: mk(WATCH_RUNS, 0, 2000) }); assert.deepEqual([w.verdict, w.before.n, w.before.rate], ['proven', 0, null], 'no runs before: nothing to fall behind');
  w = playbookWatch({ change, runs: before }); assert.deepEqual([w.verdict, w.after.n, w.after.rate], ['watching', 0, null]);
  w = playbookWatch({ change, runs: [...mk(30, 30, 1), ...mk(WATCH_RUNS, 5, 2000)] }); assert.equal(w.before.n, WATCH_RUNS * 2, 'only the last twelve runs before count'); assert.equal(w.verdict, 'revert');
  assert.equal(playbookWatch({ change: { at: 2000 }, runs: [{ at: 2000, passed: false }] }).after.n, 0, 'a run at the same instant as the change is before it');
});

/* ══ sleep.mjs with a `practice` dep ═════════════════════════════════════════════════════════════════════════════════ */
const at2 = new Date(2026, 10, 25, 2).getTime();
function sleepWorld(s, { withPractice = true, pcc = true, browser = null, sitePlaybooks = null } = {}) {
  let t = at2;
  const now = () => t, dir = tmp(), pdir = join(tmp(), 'playbooks');
  const memory = createMemoryStore({ dir: tmp(), now });
  const decide = async (prompt, _instructions, schema) => {
    if (schema?.name !== 'PracticeChoice') return null;
    const names = [...String(prompt).split('on the page: ')[1].matchAll(/"([^"]*)"/g)].map((m) => m[1]);
    const intent = /^Step: (.*?)\. The playbook calls/.exec(prompt)[1];
    return { values: { control: (await s.choose({ intent, names })) ?? 'none' } };
  };
  const sent = [];
  const cloud = pcc ? { ready: () => true, quota: async () => ({ appleState: 'below-limit' }), plan: async () => ({ allowed: true, why: null, line: 'test plan' }), chat: async ({ messages }) => { sent.push(messages); return { text: JSON.stringify({ step: 3, label: s.X }), receipt: { ok: true, totalMs: 5 } }; } } : null;
  const svc = createSleepService({ dir, memory: () => memory, turns: () => [], decide, now, autoTick: false, pcc: cloud,
    ...(withPractice ? { practice: { dir: pdir, browser: browser ?? (async () => s.b), ...(sitePlaybooks ? { sitePlaybooks } : {}) } } : {}) });
  const rows = () => readFileSync(join(dir, 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { svc, dir, pdir, sent, rows, store: playbookStore(pdir), advance: (ms) => { t += ms; }, now };
}
/** one pass with Math.random replaced by a scripted draw (practiceStep draws its seeds from it) */
async function withRandom(rand, f) { const real = Math.random; Math.random = rand; try { return await f(); } finally { Math.random = real; } }

test('sleep with a practice dep: a pass plans a "practice" step, journals "practice" rows, fills the history, and a kept proposal is change kind playbook with Undo', async () => {
  const s = await session(), sc = scenarioSeeds(); s.X = sc.X;
  try {
    assert.ok(ALLOWED_CHANGES.includes('playbook'));
    const w = sleepWorld(s);
    const r = await withRandom(draw(...runsSeq(sc.failing, sc.fine), ...sc.held), () => w.svc.run({ scheduled: false }));
    assert.deepEqual([r.ran, r.finished], [true, true], JSON.stringify(r));
    const rows = w.rows(), plan = rows.find((x) => x.type === 'plan');
    assert.ok(plan.steps.some((x) => x.id === 'practice' && x.kind === 'practice'), 'a practice step is planned');
    assert.ok(plan.steps.findIndex((x) => x.id === 'practice') < plan.steps.findIndex((x) => x.id === 'watch'), 'before the watch');
    const pr = rows.filter((x) => x.type === 'practice');
    assert.equal(pr.length, PRACTICE_RUNS_PER_PASS); assert.deepEqual(pr.map((x) => x.scenario), ['standard', 'standard']);
    assert.deepEqual(pr.map((x) => x.passed), [true, true], 'v6.8.8.4: the run that needed picks passed'); assert.equal(pr[0].task, PRACTICE_TASK); assert.equal(pr[0].why, null); assert.ok(pr[0].retries > 0, 'it needed picks, and the cloud still read it'); assert.equal(pr[1].retries, 0);
    assert.ok(pr.every((x) => Number.isInteger(x.steps) && Number.isInteger(x.retries) && x.passId === plan.passId && x.commitPressed === undefined));
    assert.ok(rows.some((x) => x.type === 'dream' && x.what === 'playbook' && x.verdict === 'kept'), 'the proposal is journalled as kept');
    assert.equal(w.sent.length, 1, 'one private-cloud call'); assert.ok(rows.some((x) => x.type === 'pcc' && x.what === 'playbook' && x.stepId === 'practice'));
    // the change: kind playbook, the playbook written, the one before kept for Undo
    const changes = w.svc.changeList(), c = changes.find((x) => x.kind === 'playbook');
    assert.ok(c, 'a playbook change was recorded'); assert.deepEqual([c.task, c.playbookStep, c.label, c.playbookRev, c.step], [PRACTICE_TASK, 3, sc.X, 1, 'practice']);
    assert.deepEqual(c.previous, PARKING_PLAYBOOK); assert.equal(c.brains.judged, 'replay'); assert.equal(c.brains.proposed, 'pcc'); assert.equal(c.replay.keep, true);
    assert.match(c.reason, /also answers to/); assert.match(c.reason, /3 of 3 held-out runs pass/);
    assert.deepEqual(w.store.read().playbook.steps[2].target.labels, [sc.X]); assert.equal(w.store.read().rev, 1);
    // the history: the practice array, and the change with a watch
    const h = w.svc.history(), p = h.passes[0];
    assert.equal(p.practice.length, 2); assert.deepEqual(p.practice[0], { scenario: 'standard', passed: true, steps: pr[0].steps, retries: pr[0].retries, why: null }); assert.equal(p.practice[1].passed, true);
    const hc = p.changes.find((x) => x.kind === 'playbook');
    assert.ok(hc, 'the change is in the history'); assert.deepEqual([hc.watch.seen, hc.watch.of, hc.watch.verdict], [0, WATCH_RUNS, 'watching']); assert.equal(hc.undoneAt, null);
    assert.ok(p.stepKinds === undefined);
    // Undo: the previous playbook is written back
    assert.deepEqual(w.svc.undo(c.id), { ok: true });
    assert.deepEqual(w.store.read().playbook, JSON.parse(JSON.stringify(PARKING_PLAYBOOK))); assert.equal(w.store.read().rev, 2);
    assert.equal(w.svc.changeList().find((x) => x.id === c.id).undoneBy, 'owner');
    assert.equal(w.svc.history().passes[0].changes.find((x) => x.kind === 'playbook').watch, null, 'an undone change has no watch');
    assert.deepEqual(w.svc.undo(c.id), { ok: true, already: true });
    assert.equal(posts(s), 0, 'the site got no POST');
  } finally { await s.shutdown(); }
});

test('sleep Undo of a playbook change refuses "changed-since" when the playbook moved; without the practice dep there is nothing to restore', async () => {
  const s = await session(), sc = scenarioSeeds(); s.X = sc.X;
  try {
    const w = sleepWorld(s);
    await withRandom(draw(...runsSeq(sc.failing, sc.fine), ...sc.held), () => w.svc.run({ scheduled: false }));
    const c = w.svc.changeList().find((x) => x.kind === 'playbook');
    const moved = w.store.read().playbook; w.store.write({ ...moved, version: 9 });   // practice (or anything) changed it again
    assert.deepEqual(w.svc.undo(c.id), { ok: false, code: 'changed-since' });
    assert.equal(w.store.read().rev, 2, 'nothing was written'); assert.equal(w.svc.changeList().find((x) => x.id === c.id).undoneAt, undefined);
    // the same journal read by a service with no practice dep
    const bare = createSleepService({ dir: w.dir, memory: () => createMemoryStore({ dir: tmp() }), turns: () => [], autoTick: false });
    assert.deepEqual(bare.undo(c.id), { ok: false, code: 'not-undoable' });
  } finally { await s.shutdown(); }
});

test('sleep: a proposal that is not kept (replay fails) records no change and leaves the playbook alone; all-pass runs ask the cloud nothing', async () => {
  const s = await session(), sc = scenarioSeeds(); s.X = sc.X;
  try {
    // a held-out run the model cannot get right (the pages carry more than one candidate, so it is asked)
    const heavy = sc.heavy, right = s.choose; s.choose = async (a) => (s.current.seed === heavy ? null : right(a));
    const w = sleepWorld(s, { browser: async () => withDecoys(s.b) });
    await withRandom(draw(...runsSeq(sc.failing, sc.fine), heavy, sc.held[0], sc.held[1]), () => w.svc.run({ scheduled: false }));
    assert.equal(w.svc.changeList().length, 0); assert.equal(w.store.exists(), false);
    assert.ok(w.rows().some((x) => x.type === 'dream' && x.what === 'playbook' && x.verdict === 'rejected' && x.why === 'held-out-run-fails'));
    assert.equal(w.rows().filter((x) => x.type === 'practice').length, 2);
    const calm = sleepWorld(s);
    await withRandom(runsDraw(sc.fine, sc.fine), () => calm.svc.run({ scheduled: false }));
    assert.equal(calm.sent.length, 0); assert.ok(!calm.rows().some((x) => x.what === 'playbook')); assert.deepEqual(calm.rows().filter((x) => x.type === 'practice').map((x) => x.passed), [true, true]);
    assert.equal(posts(s), 0);
  } finally { await s.shutdown(); }
});

test('sleep: without the practice dep there is no practice step and no practice rows; a browser that cannot start is skipped and said so', async () => {
  const s = await session(), sc = scenarioSeeds(); s.X = sc.X;
  try {
    const none = sleepWorld(s, { withPractice: false });
    const r = await none.svc.run({ scheduled: false });
    assert.equal(r.finished, true);
    assert.ok(!none.rows().find((x) => x.type === 'plan').steps.some((x) => x.kind === 'practice' || x.id === 'practice'), 'no practice step planned');
    assert.ok(!none.rows().some((x) => x.type === 'practice' || x.type === 'practice-skipped')); assert.deepEqual(none.svc.history().passes[0].practice, []);
    assert.equal(s.opens.length, 0, 'no page was opened');
    const off = sleepWorld(s, { browser: async () => { throw Object.assign(new Error('not built'), { code: 'not-built' }); } });
    const r2 = await off.svc.run({ scheduled: false });
    assert.equal(r2.finished, true);
    assert.ok(off.rows().some((x) => x.type === 'practice-skipped' && x.why === 'not-built')); assert.ok(!off.rows().some((x) => x.type === 'practice'));
    assert.ok(off.rows().some((x) => x.type === 'done' && x.stepId === 'practice' && !x.error), 'the pass goes on');
  } finally { await s.shutdown(); }
});

test('sleep watchdog: a kept playbook change is reverted when practice passes less often after it, and is proven when it does not', async () => {
  const s = await session(), sc = scenarioSeeds(); s.X = sc.X;
  try {
    const down = async () => { throw Object.assign(new Error('off'), { code: 'off' }); };
    for (const verdict of ['revert', 'proven']) {
      let off = false;
      const w = sleepWorld(s, { browser: async () => (off ? down() : s.b) });
      await withRandom(draw(...runsSeq(sc.failing, sc.fine), ...sc.held), () => w.svc.run({ scheduled: false }));
      const c = w.svc.changeList().find((x) => x.kind === 'playbook');
      // before the change: both runs passed (100%). Six practice runs after it:
      w.advance(3_600_000);
      const row = (i, passed) => JSON.stringify({ type: 'practice', passId: 'other', at: w.now() - 1000 + i, stepId: 'practice', task: PRACTICE_TASK, scenario: 'standard', passed, steps: 7, retries: 0, why: null }) + '\n';
      const { appendFileSync } = await import('node:fs');
      for (let i = 0; i < WATCH_RUNS; i++) appendFileSync(join(w.dir, 'journal.jsonl'), row(i, verdict === 'proven' || i < 2));   // revert: 2 of 6 pass; proven: 6 of 6
      off = true;   // this pass practises nothing (skipped) and only runs the watch
      const r = await w.svc.run({ scheduled: false });
      assert.equal(r.finished, true, JSON.stringify(r));
      const after = w.svc.changeList().find((x) => x.id === c.id);
      if (verdict === 'revert') {
        assert.deepEqual([after.undoneBy, typeof after.undoneAt], ['watchdog', 'number']); assert.match(after.undoneWhy, /Practice passed less often since it \(33% of 6 runs, against 100% before\)/);
        assert.deepEqual(w.store.read().playbook, JSON.parse(JSON.stringify(PARKING_PLAYBOOK)), 'the playbook is back'); assert.equal(w.store.read().rev, 2);
        assert.ok(w.svc.unseen().some((u) => u.id === c.id && u.undoneBy === 'watchdog'), 'a watchdog revert is announced');
        assert.ok(w.rows().some((x) => x.type === 'done' && x.stepId === 'watch' && x.watched?.some((y) => y.changeId === c.id)), 'the watch step says which change it acted on');
      } else {
        assert.equal(after.proven, true); assert.equal(after.undoneAt, undefined); assert.equal(w.store.read().rev, 1, 'the change stands');
        assert.equal(w.svc.history().passes.flatMap((p) => p.changes).find((x) => x.id === c.id).watch.verdict, 'proven');
      }
    }
  } finally { await s.shutdown(); }
});

/* ══ v6.8.8.6 session 6 (Gate H7): the site playbooks practised on the practice site's copy of their shape ══════════════ */
const SITE_PB = (origin) => ({ origin, learnedAt: 5, steps: [
  { page: '/book/', action: 'fill', role: 'textbox', label: 'Entry Date', key: 'in-date', tier: 'interact' },
  { page: '/book/', action: 'press', role: 'button', label: 'Search', purpose: 'search', tier: 'commit' },
  { page: '/book/products', action: 'press', role: 'button', label: 'Book Now', key: 'lot', purpose: 'choose-lot', tier: 'commit' },
] });

test('sleep practises up to three learned site playbooks on the copy of their shape after the practice step: a "practice" row per site named site:<origin>, nothing pressed, each browser closed, the real site never visited', async () => {
  const s = await session(), sc = scenarioSeeds(); s.X = sc.X;
  try {
    const w = sleepWorld(s, { sitePlaybooks: () => ['https://a.example.com', 'https://b.example.com', 'https://c.example.com', 'https://d.example.com'].map(SITE_PB) });
    const closedBefore = s.closed;
    const r = await withRandom(draw(...runsSeq(sc.failing, sc.fine), ...sc.held), () => w.svc.run({ scheduled: false }));
    assert.deepEqual([r.ran, r.finished], [true, true], JSON.stringify(r));
    const rows = w.rows().filter((x) => x.type === 'practice'), site = rows.filter((x) => String(x.task).startsWith('site:'));
    assert.deepEqual(site.map((x) => x.task), ['site:https://a.example.com', 'site:https://b.example.com', 'site:https://c.example.com'], 'the first three, in order');
    assert.ok(site.every((x) => x.passed === true && x.steps === 3 && x.retries === 0 && x.why === null), JSON.stringify(site[0]));
    assert.equal(rows.filter((x) => x.task === PRACTICE_TASK).length, PRACTICE_RUNS_PER_PASS, 'the practice site\'s own runs are as before');
    assert.ok(rows.findIndex((x) => x.task === 'site:https://a.example.com') > rows.findLastIndex((x) => x.task === PRACTICE_TASK), 'after the practice step\'s runs');
    assert.equal(s.closed - closedBefore >= 3, true, 'each copy\'s browser was closed');
    assert.equal(posts(s), 0, 'a commit step on a copy is never pressed');
    assert.ok(s.opens.every((u) => u.startsWith(s.site.base)), 'every page opened is on the practice server: the real site is never visited');
    // the watch counts the practice site's own runs only
    assert.ok(w.svc.history().passes[0].practice.every((x) => x.scenario !== undefined));
  } finally { await s.shutdown(); }
});

test('sleep: a site playbook whose copy cannot be opened is journalled practice-skipped with a short reason; one that fails to find a step is a failed "practice" row; no playbooks, no rows', async () => {
  const s = await session(), sc = scenarioSeeds(); s.X = sc.X;
  try {
    let n = 0;
    const w = sleepWorld(s, { sitePlaybooks: () => [SITE_PB('https://a.example.com')], browser: async () => { if (n++ >= 1) throw Object.assign(new Error('LocAI Browser is not built'), { code: 'not-built' }); return s.b; } });
    await withRandom(draw(...runsSeq(sc.failing, sc.fine), ...sc.held), () => w.svc.run({ scheduled: false }));
    const skipped = w.rows().filter((x) => x.type === 'practice-skipped'); assert.deepEqual(skipped.map((x) => x.why), ['not-built']);
    assert.equal(w.rows().filter((x) => x.type === 'practice' && String(x.task).startsWith('site:')).length, 0);
    const bare = sleepWorld(s, {});
    await withRandom(draw(...runsSeq(sc.failing, sc.fine), ...sc.held), () => bare.svc.run({ scheduled: false }));
    assert.equal(bare.rows().filter((x) => String(x.task ?? '').startsWith('site:')).length, 0, 'with no site playbooks nothing is practised');
    const hidden = { origin: 'https://z.example.com', learnedAt: 1, steps: [{ page: '/p', action: 'press', role: 'button', label: 'Go', tier: 'interact' }] };
    const w3 = sleepWorld(s, { sitePlaybooks: () => [hidden], browser: async () => ({ ...s.b, call: async (op, a) => { const o = await s.call(op, a); if (op === 'observe' && o.ok) o.result.elements = []; return o; } }) });
    await withRandom(draw(...runsSeq(sc.failing, sc.fine), ...sc.held), () => w3.svc.run({ scheduled: false }));
    const failed = w3.rows().filter((x) => x.type === 'practice' && x.task === 'site:https://z.example.com');
    assert.deepEqual(failed.map((x) => [x.passed, x.why]), [[false, 'not-found:1:button']]);
  } finally { await s.shutdown(); }
});
