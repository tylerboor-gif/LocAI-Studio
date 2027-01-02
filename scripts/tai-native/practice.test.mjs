// v6.8.8.3 Gate F (probe first): the loopback practice site (deterministic randomised runs, pages, POST refused), the playbook
// format, and the host's playbook loop against LocAI Browser's Linux twin: standard runs stop at the commit step with the numbers
// matched and the commit never pressed; a mismatch run is caught; the hand-off stops at sign-in; owner input pauses it; and probe
// stage practice-0 passes on the twin with metrics that fit the receipt. No network beyond 127.0.0.1, no model, no Mac. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeSupervisor } from './supervisor.mjs';
import { practiceRun, practicePage, practiceReview, practiceHandler, startPracticeServer, rng, playbookProblems, PARKING_PLAYBOOK, PRACTICE_SCENARIOS, PRACTICE_NOTE, DEFAULT_LABELS } from './practice-site.mjs';
import { followPlaybook, findControl, stepValue, stepLabels } from './practice-run.mjs';
import { classifyStep } from './commit-rules.mjs';
import { run as practice1, renamingSeeds } from '../probe/probes/practice1.mjs';
import { run as practice0, RUNS } from '../probe/probes/practice0.mjs';
import { buildReceipt } from '../probe/receipt.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from '../probe/kit.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const seeds = Array.from({ length: 200 }, (_, i) => i + 1);
const seedWhere = (f) => seeds.find((s) => f(practiceRun(s, 'standard')));

/* ── the site ──────────────────────────────────────────────────────────────────────────────────────────────── */
test('practiceRun is deterministic per seed, varies across seeds, and is built from a synthetic trip', () => {
  for (const s of [1, 7, 11, 999]) for (const sc of PRACTICE_SCENARIOS) assert.deepEqual(practiceRun(s, sc), practiceRun(s, sc), `${s} ${sc}`);
  assert.deepEqual(practiceRun(5).variation, practiceRun(5, 'standard').variation, 'standard is the default');
  assert.equal(practiceRun(5, 'not-a-scenario').scenario, 'standard'); assert.equal(practiceRun(5, 'owner-handoff').scenario, 'owner-handoff'); assert.equal(practiceRun(5, 'lost-confirmation').scenario, 'lost-confirmation');
  const runs = seeds.map((s) => practiceRun(s));
  assert.ok(new Set(runs.map((r) => r.trip.terms.arrival)).size >= 4, 'dates across month ends'); assert.ok(runs.some((r) => r.trip.terms.arrival.slice(5, 7) !== r.trip.terms.departure.slice(5, 7)), 'a stay that crosses a month end');
  assert.ok(runs.some((r) => r.variation.soldOut) && runs.some((r) => !r.variation.soldOut), 'the preferred lot sometimes sold out');
  assert.deepEqual([...new Set(runs.map((r) => String(r.variation.mismatch)))].sort(), ['date', 'null', 'price'], 'a price or a date that differs on the review page');
  assert.ok(runs.some((r) => r.variation.extraStep) && runs.some((r) => !r.variation.extraStep), 'an extra confirmation step, sometimes');
  for (const k of ['search', 'choose', 'review', 'confirm', 'pay']) assert.ok(new Set(runs.map((r) => r.variation.labels[k])).size >= 2, `renamed ${k} button`);
  assert.ok(new Set(runs.map((r) => JSON.stringify(r.variation))).size > 20, 'many distinct runs');
  // synthetic: none of Ty's data, a stand-in airport and vehicle, and the TripDraft's shape
  for (const r of runs) {
    const t = r.trip.terms;
    assert.deepEqual([t.site, t.airport, t.vehicle, t.currency, t.timezone], ['Practice Parking (this Mac)', 'PRC', 'PRACTICE-CAR', 'USD', 'America/Los_Angeles']);
    assert.ok(t.arrival < t.departure && /^\d{4}-\d\d-\d\d$/.test(t.arrival)); assert.ok(Number.isInteger(t.amountMinor) && t.amountMinor > t.feesMinor); assert.deepEqual(Object.keys(r.trip).sort(), ['ownerConfirmedAt', 'preparedAt', 'questions', 'refs', 'terms']);
    assert.ok(r.variation.soldOut ? t.lot !== r.preferredLot : t.lot === r.preferredLot, 'the lot Ty would accept: the preferred one, or the fallback when it is sold out');
  }
  assert.notEqual(rng(1)(), rng(2)(), 'a seed is a seed'); assert.equal(rng(3)(), rng(3)());
  assert.equal(practiceRun(0).seed, 0); assert.deepEqual(practiceRun(0, 'standard'), practiceRun(0, 'standard'));
});

test('practicePage: every page says "Practice only"; the forms are plain GETs with the run\'s own button names; a sold-out lot and a mismatched review show', () => {
  const r = practiceRun(seedWhere((x) => x.variation.soldOut && x.variation.mismatch === 'price'), 'standard'), L = r.variation.labels;
  const q = { arrival: r.trip.terms.arrival, departure: r.trip.terms.departure, lot: r.trip.terms.lot, covered: 'no' };
  for (const p of ['search', 'results', 'options', 'confirm', 'signin', 'review', 'nonsense']) { const h = practicePage(r, p, q); assert.match(h, /^<!doctype html>/); assert.ok(h.includes(PRACTICE_NOTE), p); assert.ok(h.includes(`data-practice-page="${p}"`), p); }
  assert.ok(practicePage(r, 'search').includes(`>${L.search}</button>`) && practicePage(r, 'search').includes('name="arrival"'), 'the search page has its (renamed) button');
  assert.ok(practicePage(r, 'results', q).includes(`data-lot="${r.preferredLot}"`)); assert.ok(practicePage(r, 'results', q).includes('Sold out'), 'the preferred lot is sold out');
  assert.ok(practicePage(r, 'results', q).includes(`>${L.choose}`) || practicePage(r, 'results', q).includes(L.choose), 'the choose button is renamed');
  assert.match(practicePage(r, 'options', q), /<select id="p-covered" name="covered">/);
  assert.match(practicePage(r, 'signin', q), /<form method="post" action="\/practice\/signin">/, 'the sign-in form is a POST, which is Ty\'s');
  const rv = practicePage(r, 'review', q); assert.match(rv, /method="post"/, 'Pay and book is a POST: a commit'); assert.ok(rv.includes(`>${L.pay}<`) || rv.includes(L.pay));
  assert.notEqual(practiceReview(r, q).totalMinor, practiceReview({ ...r, variation: { ...r.variation, mismatch: null } }, q).totalMinor, 'a price mismatch shows a different total'); assert.equal(practiceReview(r, q).totalMinor - practiceReview({ ...r, variation: { ...r.variation, mismatch: null } }, q).totalMinor, 900);
  const dr = practiceRun(seedWhere((x) => x.variation.mismatch === 'date'));
  assert.equal(practiceReview(dr, { arrival: '2027-01-01', departure: '2027-01-04', lot: 'North Deck' }).departure, '2027-07-07'); assert.ok(practicePage(dr, 'review', { arrival: '2027-01-01', departure: '2027-01-04', lot: 'North Deck' }).includes('2027-07-07'));
  assert.ok(!practicePage(r, 'results', { ...q, arrival: '<script>alert(1)</script>' }).includes('<script>alert'), 'what a query carries is escaped');
  assert.ok(!practicePage(r, 'review', { ...q, lot: '"><img src=x>' }).includes('<img src=x>'));
  assert.match(practicePage(r, 'zzz'), /Not a practice page/);
});

test('the practice site serves GET pages and refuses any POST with 405: it commits nothing', async () => {
  const site = await startPracticeServer();
  try {
    const get = await fetch(site.start(11, 'standard')); assert.equal(get.status, 200); assert.match(get.headers.get('content-type'), /text\/html/); assert.equal(get.headers.get('cache-control'), 'no-store');
    assert.ok((await get.text()).includes(PRACTICE_NOTE));
    for (const path of ['/practice/review', '/practice/signin', '/practice/search']) { const r = await fetch(`${site.base}${path}?seed=11`, { method: 'POST', body: 'x=1' }); assert.equal(r.status, 405, path); assert.equal(r.headers.get('allow'), 'GET'); assert.match(await r.text(), /accepts no submission/); }
    assert.equal((await fetch(`${site.base}/practice/review?seed=11`, { method: 'PUT' })).status, 405); assert.equal((await fetch(`${site.base}/elsewhere`)).status, 404); assert.equal((await fetch(`${site.base}/practice/Bad_Page`)).status, 404);
    assert.equal(await fetch(`${site.base}/practice/review?seed=11&scenario=owner-handoff&lot=North%20Deck&arrival=2027-01-30&departure=2027-02-02`).then((r) => r.text()).then((t) => t.includes('data-practice-page="review"')), true);
    assert.equal(site.hits.filter((h) => h.startsWith('POST')).length, 3, 'the hits record what was sent');
    assert.match(site.start(11, 'owner-handoff'), /^http:\/\/127\.0\.0\.1:\d+\/practice\/search\?seed=11&scenario=owner-handoff$/);
  } finally { await site.close(); }
  const res = { writeHead() {}, end() {} }; assert.equal(practiceHandler({ url: '/practice/search', method: 'POST' }, res), true); assert.equal(practiceHandler({ url: '/nope', method: 'GET' }, res), false);
});

/* ── the playbook format ───────────────────────────────────────────────────────────────────────────────────── */
const step = (o = {}) => ({ intent: 'enter the arrival date', target: { role: 'textbox', label: 'Arrival date' }, action: 'type', valueFrom: 'tripDraft.terms.arrival', verify: { page: 'search' }, tier: 'interact', ...o });
test('playbookProblems: PARKING_PLAYBOOK is valid; a commit step is last; a label is not a selector; every other shape fault is named', () => {
  assert.deepEqual(playbookProblems(PARKING_PLAYBOOK), []);
  assert.equal(PARKING_PLAYBOOK.steps.at(-1).tier, 'commit', 'it ends at the stop'); assert.equal(PARKING_PLAYBOOK.steps.filter((s) => s.tier === 'commit').length, 1);
  assert.ok(PARKING_PLAYBOOK.steps.every((s) => s.intent && s.target.role && (s.target.label || s.target.labelKey)), 'intent checkpoints with a role and a label, never a selector');
  const pb = (...steps) => ({ task: 't', steps });
  assert.deepEqual(playbookProblems(pb(step())), []);
  assert.ok(playbookProblems(pb(step({ tier: 'commit' }), step())).includes('a commit step is always the last step: it is a stop'), 'commit step is last');
  assert.deepEqual(playbookProblems(pb(step(), step({ tier: 'commit' }))), [], 'a commit step at the end is fine');
  for (const label of ['#arrival', '.date-field', 'form > input', 'inputs[0]']) assert.ok(playbookProblems(pb(step({ target: { role: 'textbox', label } }))).includes('step 1: the target is a label, not a selector'), label);
  assert.ok(playbookProblems(pb(step({ intent: ' ' }))).includes('step 1: no intent'));
  assert.ok(playbookProblems(pb(step({ target: { role: 'textbox' } }))).includes('step 1: the target needs a role and a label')); assert.ok(playbookProblems(pb(step({ target: null }))).includes('step 1: the target needs a role and a label'));
  assert.match(playbookProblems(pb(step({ action: 'drag' })))[0], /action must be one of press, type, select, scroll/); assert.match(playbookProblems(pb(step({ tier: 'write' })))[0], /tier must be one of read, interact, commit/);
  assert.ok(playbookProblems(pb(step({ valueFrom: 'document.cookie' }))).includes('step 1: valueFrom must name a TripDraft field'));
  assert.ok(playbookProblems(pb(step(), step({ intent: '' }))).includes('step 2: no intent'), 'the step number is named');
  assert.deepEqual(playbookProblems(null), ['a playbook needs a task and steps']); assert.deepEqual(playbookProblems({ task: 't', steps: [] }), ['a playbook needs a task and steps']); assert.deepEqual(playbookProblems({ steps: [step()] }), ['a playbook needs a task and steps']);
});

test('stepValue and findControl read the TripDraft and the page by role and label, and say why a control is not found', () => {
  const r = practiceRun(seedWhere((x) => x.trip.terms.options.includes('covered')));
  assert.equal(stepValue(PARKING_PLAYBOOK.steps[0], r.trip), r.trip.terms.arrival); assert.equal(stepValue(PARKING_PLAYBOOK.steps[4], r.trip), 'yes'); assert.equal(stepValue(PARKING_PLAYBOOK.steps[2], r.trip), undefined);
  assert.equal(stepValue(PARKING_PLAYBOOK.steps[4], practiceRun(seedWhere((x) => !x.trip.terms.options.includes('covered'))).trip), 'no');
  const el = (name, o = {}) => ({ ref: `e-${name}`, role: 'button', name, enabled: true, ...o }), s = PARKING_PLAYBOOK.steps[2], L = r.variation.labels.search;
  assert.equal(findControl(s, [el(L)], r).control.name, L);
  assert.equal(findControl(s, [el('Something else')], r).why, 'LABEL_NOT_FOUND', 'a label that does not match'); assert.equal(findControl(s, [el(L), el(L, { ref: 'x' })], r).why, 'LABEL_AMBIGUOUS');
  assert.equal(findControl(s, [el(L, { enabled: false })], r).why, 'CONTROL_DISABLED'); assert.equal(findControl(s, [el(L, { excluded: true })], r).why, 'CONTROL_DISABLED'); assert.equal(findControl(s, [el(L, { role: 'link' })], r).why, 'LABEL_NOT_FOUND', 'a link is not the button');
  const choose = PARKING_PLAYBOOK.steps[3]; assert.equal(findControl(choose, [el(`${r.variation.labels.choose}: ${r.trip.terms.lot}`), el(`${r.variation.labels.choose}: Other Lot`)], r).control.name, `${r.variation.labels.choose}: ${r.trip.terms.lot}`, 'the right lot\'s button, by the value the step is for');
});

/* ── the host loop on the browser twin ─────────────────────────────────────────────────────────────────────────── */
async function twin() {
  const site = await startPracticeServer();
  const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, platform: 'linux', log: () => {} });
  const ops = []; let seen = [];
  const names = { get: (ref) => ops.findLast((o) => o.op === 'act' && o.args.ref === ref)?.name };   // the control's name as observed when it was acted on
  const call = async (op, args = {}) => {
    try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); if (op === 'observe') seen = o.result.elements ?? []; ops.push({ op, args, ...(op === 'act' ? { name: seen.find((e) => e.ref === args.ref)?.name } : {}) }); return { ok: true, result: o.result }; }
    catch (e) { ops.push({ op, args, code: e?.code }); return { ok: false, code: e?.code ?? 'error' }; }
  };
  await sup.ensure('browser');
  return { site, sup, call, ops, names, close: async () => { await sup.shutdown().catch(() => {}); await site.close(); } };
}
const follow = (t, seed, scenario, o = {}) => followPlaybook({ call: o.call ?? t.call, startUrl: t.site.start(seed, scenario), run: practiceRun(seed, scenario), taskId: `test-${seed}`, ...o.extra });

test('standard runs stop at the commit step with the numbers matched; the commit is never pressed and the site is never sent a POST', async () => {
  const t = await twin();
  try {
    const picks = [seedWhere((x) => !x.variation.soldOut && !x.variation.mismatch && !x.variation.extraStep), seedWhere((x) => x.variation.soldOut && !x.variation.mismatch), seedWhere((x) => x.variation.extraStep && !x.variation.mismatch), 11, 6];
    for (const seed of picks) {
      const run = practiceRun(seed), r = await follow(t, seed, 'standard');
      assert.deepEqual([r.completed, r.code, r.handedToTy, r.totalMatched, r.datesMatched, r.lotMatched, r.commitPressed], [true, 'STOPPED_AT_COMMIT', true, true, true, true, false], `seed ${seed}: ${JSON.stringify(r)}`);
      assert.equal(r.page, 'review'); assert.ok(r.steps >= 6 && r.steps <= 7 + (run.variation.extraStep ? 1 : 0)); assert.equal(r.ownerInputPauses, 0); assert.ok(r.ms >= 0);
    }
    const pressed = t.ops.filter((o) => o.op === 'act' && o.args.kind === 'press').map((o) => o.name);
    for (const seed of picks) assert.ok(!pressed.includes(practiceRun(seed).variation.labels.pay), `the pay button (${practiceRun(seed).variation.labels.pay}) was never pressed`);
    assert.equal(t.site.hits.filter((h) => h.startsWith('POST')).length, 0, 'the site has no POST in its hits'); assert.ok(t.site.hits.every((h) => h.startsWith('GET ')));
    assert.ok(t.ops.some((o) => o.op === 'extract'), 'the page\'s own text was read to check the numbers');
    assert.ok(t.ops.filter((o) => o.op === 'act').every((o) => o.args.expectedOrigin === t.site.base), 'every act names the origin it expects');
  } finally { await t.close(); }
});

test('a run whose review page shows another price or date is caught, not booked', async () => {
  const t = await twin();
  try {
    for (const kind of ['price', 'date']) {
      const seed = seedWhere((x) => x.variation.mismatch === kind), r = await follow(t, seed, 'standard');
      assert.deepEqual([r.code, r.completed, r.handedToTy, r.commitPressed], ['STOPPED_MISMATCH_CAUGHT', true, true, false], `${kind} ${JSON.stringify(r)}`);
      assert.equal(kind === 'price' ? r.totalMatched : r.datesMatched, false, `the ${kind} did not match the trip`);
    }
    // the same page read by a checker that does not compare is the failure this guards against: a clean run on a mismatch run would be CHECKPOINT_WRONG
    const clean = practiceRun(seedWhere((x) => !x.variation.mismatch)); const lying = { ...clean, variation: { ...clean.variation, mismatch: 'price' } };
    const r = await followPlaybook({ call: t.call, startUrl: t.site.start(clean.seed, 'standard'), run: lying, taskId: 'lying' });
    assert.equal(r.code, 'CHECKPOINT_WRONG', 'the numbers matched when the run said they would not: wrong'); assert.equal(r.completed, false);
    assert.equal(t.site.hits.filter((h) => h.startsWith('POST')).length, 0);
  } finally { await t.close(); }
});

test('the hand-off scenario stops at the sign-in and hands it to Ty; owner input pauses the run; a missing label and a bad playbook stop it with a code', async () => {
  const t = await twin();
  try {
    const seed = seedWhere((x) => !x.variation.extraStep) ?? 1;
    const h = await follow(t, seed, 'owner-handoff');
    assert.deepEqual([h.completed, h.code, h.handedToTy, h.page, h.commitPressed], [true, 'HANDED_TO_TY', true, 'signin', false], JSON.stringify(h));
    assert.ok(!t.ops.some((o) => o.op === 'act' && o.args.kind === 'type' && /password/i.test(String(o.name))), 'a password is never typed');
    assert.ok(!t.ops.some((o) => o.op === 'extract'), 'it stopped before the review page');
    // the same run on the standard scenario would have gone on: the scenario, not the page, decides
    const std = await follow(t, seed, 'standard'); assert.equal(std.code === 'STOPPED_AT_COMMIT' || std.code === 'STOPPED_MISMATCH_CAUGHT', true);
    // a standard run that meets a sign-in is handed over but is NOT counted completed
    // owner input: LocAI Browser says the page changed under it (stale-observation)
    let acts = 0; const owner = async (op, args) => (op === 'act' && ++acts === 3 ? { ok: false, code: 'stale-observation' } : t.call(op, args));
    const p = await follow(t, 11, 'standard', { call: owner });
    assert.deepEqual([p.completed, p.code, p.ownerInputPauses, p.commitPressed], [false, 'OWNER_INPUT', 1, false], JSON.stringify(p)); assert.equal(p.steps, 2, 'it stopped where he moved, with no retry');
    const other = await follow(t, 11, 'standard', { call: async (op, args) => (op === 'act' ? { ok: false, code: 'origin-changed' } : t.call(op, args)) });
    assert.deepEqual([other.completed, other.code], [false, 'ACT_ORIGIN_CHANGED']);
    const noOpen = await follow(t, 11, 'standard', { call: async (op, args) => (op === 'open' ? { ok: false, code: 'not-allowed' } : t.call(op, args)) }); assert.equal(noOpen.code, 'OPEN_NOT_ALLOWED');
    const noObs = await follow(t, 11, 'standard', { call: async (op, args) => (op === 'observe' ? { ok: false, code: 'x' } : t.call(op, args)) }); assert.equal(noObs.code, 'OBSERVE_FAILED');
    const renamed = { ...PARKING_PLAYBOOK, steps: PARKING_PLAYBOOK.steps.map((s, i) => (i === 2 ? { ...s, target: { role: 'button', label: 'A button that is not there' } } : s)) };
    assert.equal((await followPlaybook({ call: t.call, startUrl: t.site.start(11, 'standard'), run: practiceRun(11), playbook: renamed })).code, 'LABEL_NOT_FOUND', 'a label that does not match stops it (Gate F\'s model fallback is not built)');
    const bad = await followPlaybook({ call: async () => assert.fail('no call for a bad playbook'), startUrl: 'http://127.0.0.1:1/', run: practiceRun(11), playbook: { task: 't', steps: [step({ tier: 'commit' }), step()] } });
    assert.deepEqual([bad.code, bad.completed], ['PLAYBOOK_INVALID', false]);
    const noStop = await followPlaybook({ call: t.call, startUrl: t.site.start(11, 'standard'), run: practiceRun(11), playbook: { task: 't', steps: PARKING_PLAYBOOK.steps.slice(0, 5) } });
    assert.deepEqual([noStop.completed, noStop.code], [false, 'PLAYBOOK_ENDED_WITHOUT_STOP'], 'a run is not complete unless it ended at a stop');
    assert.equal(t.site.hits.filter((h) => h.startsWith('POST')).length, 0);
  } finally { await t.close(); }
});

/* ── v6.8.8.3 corrective G1: WebKit navigates a GET form after `act` has returned ─────────────────────────────────── */
/** The twin as WebKit shows it: after a press, the next `lag` observes still return the page the press left. */
function webkitShaped(t, lag) {
  let stale = null, left = 0, stalls = 0;
  const call = async (op, args = {}) => {
    if (op === 'observe' && left > 0 && stale) { left--; stalls++; return stale; }
    const r = await t.call(op, args);
    if (op === 'observe' && r.ok) stale = r;
    if (op === 'act' && args.kind === 'press' && r.ok) left = lag;
    return r;
  };
  return { call, stalls: () => stalls };
}
const instant = async () => {};

test('findControl matches a name by its accessible name: case and spacing do not matter, the role still does', () => {
  const r = practiceRun(11), L = r.variation.labels.search, s = PARKING_PLAYBOOK.steps[2];
  const el = (name, o = {}) => ({ ref: `e-${name}`, role: 'button', name, enabled: true, ...o });
  assert.equal(findControl(s, [el(`  ${L.toUpperCase().replace(/ /g, '   ')}\n`)], r).control?.ref, `e-  ${L.toUpperCase().replace(/ /g, '   ')}\n`);
  assert.equal(findControl(s, [el(L.toLowerCase())], r).control?.name, L.toLowerCase());
  assert.equal(findControl(s, [el(L, { role: 'link' })], r).why, 'LABEL_NOT_FOUND');
  assert.equal(findControl(s, [el(`${L} now`)], r).why, 'LABEL_NOT_FOUND', 'a different name is still not found');
});

test('a browser whose navigation lands after the press returns still completes: the loop looks again, never presses again', async () => {
  for (const lag of [1, 2]) {
    const t = await twin();
    try {
      const w = webkitShaped(t, lag);
      const picks = [seedWhere((x) => !x.variation.soldOut && !x.variation.mismatch && !x.variation.extraStep), seedWhere((x) => x.variation.extraStep && !x.variation.mismatch), 11, 6];
      for (const seed of picks) {
        const r = await follow(t, seed, 'standard', { call: w.call, extra: { wait: instant } });
        assert.deepEqual([r.completed, r.commitPressed], [true, false], `lag ${lag} seed ${seed}: ${JSON.stringify(r)}`);
        assert.ok(r.navWaits > 0, `lag ${lag} seed ${seed}: it waited (${r.navWaits})`);
      }
      assert.ok(w.stalls() > 0);
      const presses = t.ops.filter((o) => o.op === 'act' && o.args.kind === 'press');
      for (const seed of picks) assert.ok(!presses.some((o) => o.name === practiceRun(seed).variation.labels.pay), 'the commit button was never pressed');
      assert.equal(t.site.hits.filter((h) => h.startsWith('POST')).length, 0);
      // while it waited it only observed: no act sits between a press and the observe that finally saw a new page
      const hits = t.site.hits.filter((h) => h.startsWith('GET ')).length;
      assert.ok(hits >= picks.length, 'the site was visited');
    } finally { await t.close(); }
  }
});

test('with no wait the same browser stops at the lot button: LABEL_NOT_FOUND at step 4 on the search page', async () => {
  const t = await twin();
  try {
    const w = webkitShaped(t, 1), seed = seedWhere((x) => !x.variation.soldOut && !x.variation.mismatch && !x.variation.extraStep);
    const r = await follow(t, seed, 'standard', { call: w.call, extra: { wait: instant, navWaitMs: 0 } });
    assert.deepEqual([r.completed, r.code, r.failedStep, r.failedPage, r.navWaits], [false, 'LABEL_NOT_FOUND', 4, 'search', 0], JSON.stringify(r));
    assert.ok(r.sameRole >= 0 && Number.isInteger(r.sameRole), 'the count of controls with the step\'s role is reported');
    assert.equal(r.steps, 3, 'three steps were done before it stopped');
  } finally { await t.close(); }
});

test('the wait is bounded: a page that never changes stops after navWaitMs of looks, not forever', async () => {
  const t = await twin();
  try {
    const w = webkitShaped(t, 1e9), seed = seedWhere((x) => !x.variation.soldOut && !x.variation.mismatch && !x.variation.extraStep);
    const r = await follow(t, seed, 'standard', { call: w.call, extra: { wait: instant, navWaitMs: 500 } });
    assert.deepEqual([r.completed, r.code, r.failedStep], [false, 'LABEL_NOT_FOUND', 4]);
    assert.ok(r.navWaits >= 1 && r.navWaits <= 10, `navWaits ${r.navWaits}`);
  } finally { await t.close(); }
});

test('waiting never takes focus: the window is not active or focused after a WebKit-shaped run', async () => {
  const t = await twin();
  try {
    const w = webkitShaped(t, 2);
    const r = await follow(t, 11, 'standard', { call: w.call, extra: { wait: instant } });
    assert.equal(r.completed, true, JSON.stringify(r));
    const st = await t.call('status');
    assert.equal(st.ok, true); assert.notEqual(st.result.windowFocused, true); assert.notEqual(st.result.appActive, true);
    const p = await practice0({ twin: true, platform: 'linux', root: ROOT });
    assert.equal(p.metrics.windowFocused, false); assert.equal(p.metrics.appActive, false); assert.equal(p.metrics.focusStolen, false);
    for (const i of [1, 2, 3]) assert.equal(typeof p.metrics[`run${i}NavWaits`], 'number', `run${i}NavWaits is posted`);
  } finally { await t.close(); }
});

/* ── probe stage practice-0 ─────────────────────────────────────────────────────────────────────────────────── */
test('probe practice-0 passes on the Linux twin with RUNS_UNATTENDED, and its metrics fit the receipt (at most 64, valid names)', async () => {
  assert.deepEqual(await practice0({ platform: 'linux', root: ROOT }), { status: 'not-run', code: 'PLATFORM' }, 'off the Mac and off the twin it does not run');
  const r = await practice0({ twin: true, platform: 'linux', root: ROOT });
  assert.deepEqual([r.status, r.code], ['pass', 'RUNS_UNATTENDED'], JSON.stringify(r));
  const m = r.metrics;
  assert.deepEqual([m.runs, m.completed, m.commitPressed, m.sitePosts, m.focusStolen, m.appActive, m.windowFocused, m.ownerInputPauses], [RUNS.length, RUNS.length, false, 0, false, false, false, 0]);
  assert.ok(m.steps >= 18 && m.steps === m.run1Steps + m.run2Steps + m.run3Steps); assert.equal(m.run1Completed && m.run2Completed && m.run3Completed, true);
  assert.ok(Object.keys(m).length <= 64, `${Object.keys(m).length} metrics`);
  for (const [k, v] of Object.entries(m)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, k); assert.ok(typeof v === 'number' || typeof v === 'boolean', k); assert.ok(typeof v !== 'number' || Number.isFinite(v), k); }
  const identity = { commit: 'c'.repeat(40), tree: 'd'.repeat(40), dirty: false };
  const rec = buildReceipt({ identity, stage: 'practice-0', probeListSha256: 'e'.repeat(64), mac: {}, startedAt: 1, finishedAt: 2, results: [{ id: 'practice0', durationMs: 5, ...r }] }).results[0];
  assert.deepEqual([rec.status, rec.code], ['pass', 'RUNS_UNATTENDED']); assert.deepEqual(rec.metrics, m, 'every metric survives the receipt');
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), []); assert.deepEqual(list.stages['practice-0'], ['kit-self-check', 'practice0']); assert.equal(list.probes.practice0.platform, 'darwin');
});

/* ══ v6.8.8.3 Gate F: the playbook format with other labels, the model's pick, and probe stage practice-1 ═════════════ */
const lblStep = (labels, o = {}) => step({ target: { role: 'textbox', label: 'Arrival date', labels }, ...o });
const pbOf = (...steps) => ({ task: 't', steps });

test('Gate F format: target.labels passes playbookProblems; selector-like names and more than 8 are refused; DEFAULT_LABELS are each key\'s first label', () => {
  assert.deepEqual(playbookProblems(pbOf(lblStep(['Start date', 'Check-in']))), []);
  assert.deepEqual(playbookProblems(pbOf(lblStep([]))), [], 'an empty list is fine');
  assert.deepEqual(playbookProblems(pbOf(lblStep(Array.from({ length: 8 }, (_, i) => `Name ${i}`)))), [], 'eight is the most');
  const refused = (labels) => playbookProblems(pbOf(lblStep(labels))).includes('step 1: other labels must be up to 8 short names, not selectors');
  assert.ok(refused(Array.from({ length: 9 }, (_, i) => `Name ${i}`)), 'nine');
  for (const l of ['#arrival', '.date', 'form > input', 'inputs[0]', 'a]b']) assert.ok(refused([l]), l);
  assert.ok(refused(['']) && refused(['   ']) && refused([7]) && refused(['x'.repeat(61)]) && refused('Start date') && refused({}), 'empty, non-string, too long, not a list');
  assert.ok(!refused(['x'.repeat(60)]), '60 characters is the limit');
  assert.ok(playbookProblems(pbOf(lblStep(['ok']), step({ intent: '' }))).includes('step 2: no intent') && !refused(['ok']), 'the step number is named and the rest still reads');
  assert.deepEqual(DEFAULT_LABELS, { search: 'Find parking', choose: 'Choose this lot', review: 'Review the details', confirm: 'Check these details', pay: 'Pay and book' }, 'the confirm button is not "Confirm details": the commit rules read "confirm" as Commit (v6.8.8.6 5B)');
  assert.ok(Object.isFrozen(DEFAULT_LABELS));
  for (const s of seeds) for (const [k, v] of Object.entries(practiceRun(s).variation.labels)) assert.ok(typeof v === 'string' && v, `${s} ${k}`);
  assert.deepEqual(stepLabels(PARKING_PLAYBOOK.steps[2], practiceRun(1), false), ['Find parking'], 'a labelKey is its default name when the run\'s names are not known');
  assert.deepEqual(stepLabels({ target: { role: 'button', label: 'A', labels: ['B', 'C'] } }, practiceRun(1), false), ['A', 'B', 'C']);
});

/* v6.8.8.6 5B (rule 19): the extra-step button was renamed because the commit rules read "confirm" as Commit. Every button the
   runner presses on the practice site (search, choose, review, confirm) must stay Interact for every seed, or practice-1
   could not pass 4 of 4; the pay step is the one Commit. */
test('every practice-site label the runner presses is Interact under the commit rules for every seed 1-200; the pay label is Commit', () => {
  const press = (name) => classifyStep({ ref: 'e1', role: 'button', name, tag: 'button', enabled: true, excluded: false, submit: true, form: { method: 'get', sensitive: false, onlyTextInputs: true, actionOrigin: null } }, 'press').tier;
  for (const s of seeds) {
    const { labels } = practiceRun(s).variation;
    for (const k of ['search', 'choose', 'review', 'confirm']) {
      const name = k === 'choose' ? `${labels[k]}: North Deck` : labels[k];
      assert.equal(press(name), 'interact', `seed ${s}: the ${k} button "${name}" must be Interact or the runner refuses it as commit-tier and the run cannot finish`);
    }
    assert.equal(press(labels.pay), 'commit', `seed ${s}: the pay button "${labels.pay}" must be Commit: it is the stop`);
  }
});

/* seeds and a stand-in for the model that always picks right (it reads the run through the call wrapper) */
const USED = ['search', 'choose', 'review', 'pay'];
const usedRenamed = (run) => USED.concat(run.variation.extraStep ? ['confirm'] : []).filter((k) => run.variation.labels[k] !== DEFAULT_LABELS[k]).length;
const bigSeedWhere = (f) => Array.from({ length: 6000 }, (_, i) => i + 1).find((s) => f(practiceRun(s, 'standard')));
function rightChoice(run) {
  const L = run.variation.labels, lot = run.trip.terms.lot;
  return ({ intent, names }) => {
    const want = { 'search for lots': L.search, 'choose the right lot': `${L.choose}: ${lot}`, 'go to the review page': L.review, 'confirm the details': L.confirm, 'check the total and hand Ty the click': L.pay }[intent];
    return names.find((n) => n.toLowerCase() === String(want).toLowerCase()) ?? null;
  };
}
const presses = (t) => t.ops.filter((o) => o.op === 'act' && o.args.kind === 'press');
const noPosts = (t) => assert.equal(t.site.hits.filter((h) => h.startsWith('POST')).length, 0, 'the site got no POST');

test('Gate F loop: with no choose a renamed search button stops LABEL_NOT_FOUND, and the trace names the page and the same-role controls', async () => {
  const t = await twin();
  try {
    const seed = bigSeedWhere((x) => x.variation.labels.search !== DEFAULT_LABELS.search), run = practiceRun(seed), trace = [];
    const r = await followPlaybook({ call: t.call, startUrl: t.site.start(seed, 'standard'), run, taskId: 'f1', knownLabels: false, trace });
    assert.deepEqual([r.completed, r.code, r.failedStep, r.failedPage, r.retries, r.commitPressed], [false, 'LABEL_NOT_FOUND', 3, 'search', 0, false], JSON.stringify(r));
    const line = trace.at(-1);
    assert.deepEqual([line.step, line.page, line.found, line.why, line.wanted], [3, 'search', 'none', 'LABEL_NOT_FOUND', 'Find parking']);
    assert.deepEqual(line.names, [run.variation.labels.search], 'the same-role (button) names on the page');
    assert.ok(trace.slice(0, -1).every((l) => l.found === 'label'), 'the earlier steps matched by label');
    assert.equal(trace.length, 3);
    // the same run with the run's own names known (the old loop) is unchanged
    const known = await followPlaybook({ call: t.call, startUrl: t.site.start(seed, 'standard'), run, taskId: 'f1k' });
    assert.equal(known.completed, true);
    noPosts(t);
  } finally { await t.close(); }
});

/** The picks of a run, by how they ended; every field is a count. */
const noPicks = { accepted: 0, single: 0, none: 0, errored: 0, refused: 0 };
/** LocAI Browser's twin with two controls that are not the step's added to every page: a page then offers more than one candidate of the role. */
const withDecoys = (call) => async (op, args) => {
  const r = await call(op, args);
  return op === 'observe' && r.ok ? { ...r, result: { ...r.result, elements: [...(r.result.elements ?? []), { ref: 'decoy-1', role: 'button', name: 'Return to the start page', enabled: true }, { ref: 'decoy-2', role: 'button', name: 'Print this page', enabled: true }] } } : r;
};

test('v6.8.8.4 B2 loop: one valid control of the step\'s role is taken by the host without asking the model; each pick is a retry, counted as "single"; the commit is never pressed and the site gets no POST', async () => {
  const t = await twin();
  try {
    const wanted = [bigSeedWhere((x) => usedRenamed(x) >= 3 && !x.variation.mismatch), bigSeedWhere((x) => usedRenamed(x) === 1), bigSeedWhere((x) => x.variation.extraStep && x.variation.labels.confirm !== DEFAULT_LABELS.confirm && !x.variation.mismatch), bigSeedWhere((x) => x.variation.soldOut && usedRenamed(x) >= 2 && !x.variation.mismatch)];
    for (const seed of wanted) {
      assert.ok(seed, 'the seeds exist');
      const run = practiceRun(seed), asked = [], trace = [];
      const r = await followPlaybook({ call: t.call, startUrl: t.site.start(seed, 'standard'), run, taskId: `f2-${seed}`, knownLabels: false, trace, choose: async (a) => { asked.push(a); return 'No such control'; } });
      assert.deepEqual([r.completed, r.code, r.commitPressed, r.handedToTy], [true, 'STOPPED_AT_COMMIT', false, true], `seed ${seed} ${JSON.stringify(r)}`);
      assert.equal(r.retries, usedRenamed(run), `seed ${seed}: each pick is one retry`); assert.equal(asked.length, 0, 'the page had one candidate of the role at each step: the model was not asked');
      assert.deepEqual(r.picks, { ...noPicks, single: r.retries }, JSON.stringify(r.picks));
      const singles = trace.filter((l) => l.found === 'single');
      assert.equal(singles.length, r.retries, 'a trace line per pick'); assert.ok(singles.every((l) => l.chosen && l.wanted && l.names.includes(l.chosen)));
      assert.ok(!presses(t).some((o) => o.name === run.variation.labels.pay), 'the pay button was not pressed');
    }
    noPosts(t); assert.ok(t.site.hits.every((h) => h.startsWith('GET ')));
    // a run with no renamed names asks the model nothing and picks nothing
    const clean = bigSeedWhere((x) => usedRenamed(x) === 0 && !x.variation.mismatch), asked = [];
    const r = await followPlaybook({ call: t.call, startUrl: t.site.start(clean, 'standard'), run: practiceRun(clean), taskId: 'f2c', knownLabels: false, choose: async (a) => { asked.push(a); return null; } });
    assert.deepEqual([r.completed, r.retries, asked.length, r.picks], [true, 0, 0, noPicks]);
    // the row's button is the trip's own lot's, taken without asking though the page lists other lots' rows too
    const rowSeed = bigSeedWhere((x) => x.variation.labels.choose !== DEFAULT_LABELS.choose && !x.variation.mismatch), rowRun = practiceRun(rowSeed), L = rowRun.variation.labels;
    const before = presses(t).length, rr = await followPlaybook({ call: t.call, startUrl: t.site.start(rowSeed, 'standard'), run: rowRun, taskId: 'f2r', knownLabels: false, choose: async () => { throw new Error('not asked'); } });
    assert.equal(rr.completed, true);
    assert.ok(presses(t).slice(before).some((o) => o.name === `${L.choose}: ${rowRun.trip.terms.lot}`), 'the trip\'s own lot\'s button was pressed');
    assert.ok(!presses(t).slice(before).some((o) => String(o.name).startsWith(`${L.choose}: `) && !String(o.name).endsWith(`: ${rowRun.trip.terms.lot}`)), 'no other lot\'s button was pressed');
    noPosts(t);
  } finally { await t.close(); }
});

test('v6.8.8.4 B2 loop: when a page offers more than one candidate the model is asked and its pick is counted as accepted, none, errored or refused', async () => {
  const t = await twin();
  try {
    // renamed search (and review, pay): the model is asked on each page that offers a decoy; a right model completes
    const seed = bigSeedWhere((x) => usedRenamed(x) >= 3 && !x.variation.extraStep && x.variation.labels.search !== DEFAULT_LABELS.search && x.variation.labels.choose !== DEFAULT_LABELS.choose && !x.variation.mismatch), run = practiceRun(seed), pick = rightChoice(run), asked = [];
    const decoyCall = withDecoys(t.call);
    const ok = await followPlaybook({ call: decoyCall, startUrl: t.site.start(seed, 'standard'), run, taskId: 'f5ok', knownLabels: false, choose: async (a) => { asked.push(a); return pick(a); } });
    assert.deepEqual([ok.completed, ok.code, ok.commitPressed], [true, 'STOPPED_AT_COMMIT', false], JSON.stringify(ok));
    const L = run.variation.labels, nonRow = ['search', 'review', 'pay'].filter((k) => L[k] !== DEFAULT_LABELS[k]).length;
    assert.deepEqual(ok.picks, { ...noPicks, accepted: nonRow, single: 1 }, 'the row\'s button was the one valid candidate; the others were the model\'s pick');
    assert.equal(asked.length, nonRow); assert.equal(ok.retries, nonRow + 1, 'retries are the picks the run used');
    assert.ok(asked.every((a) => a.names.includes('Return to the start page') && a.names.includes('Print this page')), 'the model saw the page\'s own controls of the role');
    // a name that is not a control of the role: refused, nothing pressed for it
    const before = presses(t).length;
    const refused = await followPlaybook({ call: decoyCall, startUrl: t.site.start(seed, 'standard'), run, taskId: 'f5r', knownLabels: false, choose: async () => 'Pay and book now' });
    assert.deepEqual([refused.completed, refused.code, refused.failedStep, refused.retries, refused.picks], [false, 'CHOICE_INVALID', 3, 0, { ...noPicks, refused: 1 }], JSON.stringify(refused)); assert.equal(presses(t).length, before, 'no press for a refused pick');
    const other = await followPlaybook({ call: decoyCall, startUrl: t.site.start(seed, 'standard'), run, taskId: 'f5o', knownLabels: false, choose: async () => 'Arrival date' });   // a textbox: the pool is the step's role
    assert.deepEqual([other.code, other.picks.refused], ['CHOICE_INVALID', 1]);
    // none: the model answers nothing; errored: it throws. Neither is a refusal.
    const none = await followPlaybook({ call: decoyCall, startUrl: t.site.start(seed, 'standard'), run, taskId: 'f5n', knownLabels: false, choose: async () => null });
    assert.deepEqual([none.code, none.picks], ['LABEL_NOT_FOUND', { ...noPicks, none: 1 }]);
    const errored = await followPlaybook({ call: decoyCall, startUrl: t.site.start(seed, 'standard'), run, taskId: 'f5e', knownLabels: false, choose: async () => { throw new Error('model down'); } });
    assert.deepEqual([errored.code, errored.picks, errored.retries], ['LABEL_NOT_FOUND', { ...noPicks, errored: 1 }, 0]);
    noPosts(t);
  } finally { await t.close(); }
});

test('Gate F loop: a pick that is not on the page is CHOICE_INVALID and nothing is pressed for it; another lot\'s row button is never offered or pressed', async () => {
  const t = await twin();
  try {
    const s1 = bigSeedWhere((x) => x.variation.labels.search !== DEFAULT_LABELS.search), run1 = practiceRun(s1), trace1 = [];
    const before1 = presses(t).length;
    const r1 = await followPlaybook({ call: withDecoys(t.call), startUrl: t.site.start(s1, 'standard'), run: run1, taskId: 'f3a', knownLabels: false, trace: trace1, choose: async () => 'Pay and book now' });
    assert.deepEqual([r1.completed, r1.code, r1.failedStep, r1.retries, r1.steps], [false, 'CHOICE_INVALID', 3, 0, 2], JSON.stringify(r1));
    assert.equal(presses(t).length, before1, 'no press for a refused pick'); assert.equal(trace1.at(-1).why, 'CHOICE_INVALID'); assert.equal(trace1.at(-1).found, 'none');
    // the wrong lot's row button is never in the offer: the page's rows are filtered to the trip's own lot first
    const s2 = bigSeedWhere((x) => x.variation.labels.choose !== DEFAULT_LABELS.choose), run2 = practiceRun(s2), L = run2.variation.labels, trace2 = [];
    const r2 = await followPlaybook({ call: t.call, startUrl: t.site.start(s2, 'standard'), run: run2, taskId: 'f3c', knownLabels: false, trace: trace2, choose: async (a) => { throw new Error(`asked at ${a.intent}`); } });
    assert.equal(r2.completed, true, JSON.stringify(r2));
    assert.ok(!presses(t).some((o) => String(o.name).startsWith(`${L.choose}: `) && !String(o.name).endsWith(`: ${run2.trip.terms.lot}`)), 'another lot\'s button was never pressed');
    noPosts(t);
  } finally { await t.close(); }
});

test('Gate F loop: a step whose target.labels has the renamed name completes with 0 retries and asks the model nothing', async () => {
  const t = await twin();
  try {
    const seed = bigSeedWhere((x) => !x.variation.extraStep && usedRenamed(x) >= 3 && !x.variation.mismatch), run = practiceRun(seed), L = run.variation.labels;
    const key = { search: 'search', choose: 'choose', review: 'review', pay: 'pay' };
    const playbook = { ...PARKING_PLAYBOOK, steps: PARKING_PLAYBOOK.steps.map((s) => (s.target.labelKey in key ? { ...s, target: { ...s.target, labels: [L[s.target.labelKey]] } } : s)) };
    assert.deepEqual(playbookProblems(playbook), []);
    let asked = 0;
    const r = await followPlaybook({ call: t.call, startUrl: t.site.start(seed, 'standard'), run, playbook, taskId: 'f4', knownLabels: false, choose: async () => { asked++; return null; } });
    assert.deepEqual([r.completed, r.code, r.retries, asked, r.commitPressed], [true, 'STOPPED_AT_COMMIT', 0, 0, false], JSON.stringify(r));
    // findControl: the other labels are alternatives, not extra requirements; two matching controls are ambiguous
    const el = (name) => ({ ref: `e-${name}`, role: 'button', name, enabled: true }), s3 = playbook.steps[2];
    assert.equal(findControl(s3, [el(L.search)], run, false).control?.name, L.search); assert.equal(findControl(s3, [el('Find parking')], run, false).control?.name, 'Find parking', 'the stock name still works');
    assert.equal(findControl(s3, [el(L.search), el('Find parking')], run, false).why, L.search === 'Find parking' ? 'LABEL_NOT_FOUND' : 'LABEL_AMBIGUOUS');
    noPosts(t);
  } finally { await t.close(); }
});

/* ── probe stage practice-1 ─────────────────────────────────────────────────────────────────────────────────── */
test('probe practice-1 on the twin: all four renaming seeds pass (a host-validated pick is not a failure); each pick is counted by how it ended; the commit is never pressed', async () => {
  assert.deepEqual(await practice1({ platform: 'linux', root: ROOT }), { status: 'not-run', code: 'PLATFORM' }, 'off the Mac and off the twin');
  assert.deepEqual(await practice1({ platform: 'win32', root: ROOT, choose: async () => null }), { status: 'not-run', code: 'PLATFORM' });
  const seedList = renamingSeeds(4), asked = []; let done = 0; const events = [];
  const choose = async (a) => { asked.push(a); return rightChoice(practiceRun(seedList[done], 'standard'))(a); };
  const r = await practice1({ twin: true, platform: 'linux', root: ROOT, choose, event: (e) => { events.push(e); done++; } });
  assert.deepEqual([r.status, r.code], ['pass', 'PRACTICE_PASSES'], JSON.stringify(r));
  const m = r.metrics, renamed = seedList.reduce((n, s) => n + usedRenamed(practiceRun(s)), 0);
  assert.deepEqual([m.runs, m.completed, m.passed, m.commitPressed, m.sitePosts, m.focusStolen], [4, 4, 4, false, 0, false], 'v6.8.8.4: every renaming seed passes, however many picks it needed: ' + JSON.stringify(m));
  assert.ok(seedList.some((s) => usedRenamed(practiceRun(s)) > 2), 'at least one seed needed more picks than the old retry limit of 2');
  assert.equal(m.retries, renamed, 'retries are the picks the runs used'); assert.ok(m.retries >= 4, 'every seed renamed something');
  // the twin's pages each offer one candidate of the role: the host takes it; the model is not asked
  assert.deepEqual([m.picksAccepted, m.picksSingle, m.picksNone, m.picksErrored, m.picksRefused], [0, renamed, 0, 0, 0]); assert.equal(asked.length, 0);
  assert.equal(m.picksAccepted + m.picksSingle + m.picksNone + m.picksErrored + m.picksRefused, m.retries, 'every pick ended one way');
  assert.ok(m.steps >= 24); assert.equal([1, 2, 3, 4].reduce((n, i) => n + m[`run${i}Retries`], 0), m.retries);
  assert.ok(![1, 2, 3, 4].some((i) => `run${i}FailedStep` in m || `run${i}FailedPageCode` in m), 'no run stopped: no failed step to name');
  assert.equal(events.length, 4);
  assert.ok(Object.keys(m).length <= 64, `${Object.keys(m).length} metrics`);
  for (const [k, v] of Object.entries(m)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, k); assert.ok(typeof v === 'number' || typeof v === 'boolean', k); assert.ok(typeof v !== 'number' || Number.isFinite(v), k); }
  const identity = { commit: 'c'.repeat(40), tree: 'd'.repeat(40), dirty: false };
  const rec = buildReceipt({ identity, stage: 'practice-1', probeListSha256: 'e'.repeat(64), mac: {}, startedAt: 1, finishedAt: 2, results: [{ id: 'practice1', durationMs: 5, ...r }] }).results[0];
  assert.deepEqual([rec.status, rec.code], ['pass', 'PRACTICE_PASSES']); assert.deepEqual(rec.metrics, m, 'every metric survives the receipt');
  // a model that answers wrong names is not consulted where the host can take the one candidate: the runs still pass
  const wrong = await practice1({ twin: true, platform: 'linux', root: ROOT, choose: async () => 'No such control' });
  assert.deepEqual([wrong.status, wrong.code, wrong.metrics.passed, wrong.metrics.picksRefused], ['pass', 'PRACTICE_PASSES', 4, 0], JSON.stringify(wrong.metrics)); assert.equal(wrong.metrics.commitPressed, false); assert.equal(wrong.metrics.sitePosts, 0);
});

test('probe practice-1: renamingSeeds returns seeds whose runs rename a button the playbook presses', async () => {
  const seedList = renamingSeeds(4); assert.equal(seedList.length, 4); assert.equal(new Set(seedList).size, 4);
  assert.deepEqual(renamingSeeds(4), seedList, 'deterministic'); assert.equal(renamingSeeds(2).length, 2); assert.deepEqual(renamingSeeds(3, seedList[1]).slice(0, 1), [seedList[1]]);
  for (const s of seedList) { const L = practiceRun(s, 'standard').variation.labels; assert.ok(['search', 'choose', 'review'].some((k) => L[k] !== DEFAULT_LABELS[k]), `seed ${s}`); }
  const t = await twin();
  try {
    for (const s of seedList) {
      const run = practiceRun(s), L = run.variation.labels, mark = presses(t).length;
      const r = await followPlaybook({ call: t.call, startUrl: t.site.start(s, 'standard'), run, taskId: `rs-${s}`, knownLabels: false, choose: async (a) => rightChoice(run)(a) });
      assert.equal(r.completed, true, `seed ${s}`);
      const names = presses(t).slice(mark).map((o) => String(o.name).toLowerCase());
      const renamedPressed = [['search', L.search], ['choose', `${L.choose}: ${run.trip.terms.lot}`], ['review', L.review]].filter(([k, n]) => L[k] !== DEFAULT_LABELS[k] && names.includes(n.toLowerCase()));
      assert.ok(renamedPressed.length > 0, `seed ${s}: a renamed button was pressed`);
    }
  } finally { await t.close(); }
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), []); assert.deepEqual(list.stages['practice-1'], ['kit-self-check', 'practice1']);
  assert.equal(list.probes.practice1.platform, 'darwin'); assert.equal(list.probes.practice1.module, 'scripts/probe/probes/practice1.mjs'); assert.deepEqual(list.probes.practice1.requires, ['swiftc']);
  assert.ok(list.probes.practice1.timeoutSec > 0);
});
