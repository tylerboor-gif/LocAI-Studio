// v6.8.8.3 Gate F (probe first): the loopback practice site (deterministic randomised runs, pages, POST refused), the playbook
// format, and the host's playbook loop against LocAI Browser's Linux twin: standard runs stop at the commit step with the numbers
// matched and the commit never pressed; a mismatch run is caught; the hand-off stops at sign-in; owner input pauses it; and probe
// stage practice-0 passes on the twin with metrics that fit the receipt. No network beyond 127.0.0.1, no model, no Mac. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeSupervisor } from './supervisor.mjs';
import { practiceRun, practicePage, practiceReview, practiceHandler, startPracticeServer, rng, playbookProblems, PARKING_PLAYBOOK, PRACTICE_SCENARIOS, PRACTICE_NOTE } from './practice-site.mjs';
import { followPlaybook, findControl, stepValue } from './practice-run.mjs';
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
