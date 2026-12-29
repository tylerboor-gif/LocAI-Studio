// v6.8.8.6 session 5B (Gate G1): the one step runner and the commit rules it shares with the app. A scripted LocAI Browser
// (`call`) for the checks, the Linux twin for one real page. Made-up pages only; loopback only; no model; no Mac.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStepRunner, stepTier, changeOf, codeOf, NAV_WAIT_MS } from './step-runner.mjs';
import { classifyStep, takesPayment, isExcludedField, COMMIT_WORDS, COMMIT_REFUSAL } from './commit-rules.mjs';
import { createNativeSupervisor } from './supervisor.mjs';
import { startPracticeServer } from './practice-site.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const START = 'http://127.0.0.1:4100/practice/park';
const form = (o = {}) => ({ method: 'get', sensitive: false, onlyTextInputs: true, actionOrigin: null, ...o });
const ctl = (o = {}) => ({ ref: 'e1', role: 'button', name: 'Find parking', tag: 'button', enabled: true, excluded: false, submit: true, form: form(), ...o });
const instant = async () => {};

/** A scripted browser: `pages` is the list of observations returned in turn (the last repeats); every call is recorded. */
function scripted(pages, { actResult = { ok: true, result: {} } } = {}) {
  const calls = []; let i = 0;
  const call = async (op, args = {}) => {
    calls.push({ op, args });
    if (op === 'observe') { const p = pages[Math.min(i, pages.length - 1)]; i++; return typeof p === 'function' ? p() : p; }
    if (op === 'act') return actResult;
    return { ok: true, result: {} };
  };
  return { call, calls, reads: () => i, acts: () => calls.filter((c) => c.op === 'act') };
}
const page = (url = `${START}`, o = {}) => ({ ok: true, result: { url, observationId: `o-${url}`, elements: [ctl()], domRevision: 1, textHash: 'a', ...o } });

/* ── the commit rules (the one file the app re-exports) ─────────────────────────────────────────────────────────── */
test('commit rules: the moved file keeps its tiers, and the app\'s TypeScript file is a re-export of it, not a second copy', () => {
  assert.equal(COMMIT_REFUSAL, 'That step needs you.');
  for (const w of ['pay', 'book', 'reserve', 'confirm', 'sign in', 'delete']) assert.ok(COMMIT_WORDS.includes(w), `${w} is a commit word`);
  assert.equal(classifyStep(ctl(), 'press').tier, 'interact', 'a GET search button');
  assert.equal(classifyStep(ctl({ name: 'Check these details' }), 'press').tier, 'interact');
  for (const name of ['Review booking', 'Complete booking']) {
    assert.equal(classifyStep(ctl({ name }), 'press').tier, 'commit', `${name}: "booking" is a commit word`);
    assert.equal(takesPayment(ctl({ name })), false, `${name} takes no payment`);
  }
  assert.equal(classifyStep(ctl({ name: 'Confirm details' }), 'press').tier, 'commit', 'confirm is a commit word');
  assert.equal(classifyStep(ctl({ name: 'Reserve' }), 'press').tier, 'commit');
  assert.equal(classifyStep(ctl({ name: 'Go', form: form({ method: 'post' }) }), 'press').tier, 'commit', 'a POST form submit');
  assert.equal(classifyStep(ctl({ name: 'Go', enabled: false }), 'press').tier, 'commit', 'disabled is not hers to force');
  assert.equal(classifyStep(ctl({ submit: true, form: null, name: 'Go' }), 'press').tier, 'commit', 'a submit with no form');
  assert.equal(classifyStep(ctl(), 'scroll').tier, 'read');
  assert.equal(classifyStep(ctl({ role: 'textbox', name: 'Plate', tag: 'input', submit: false }), 'type').tier, 'interact');
  assert.ok(classifyStep(ctl({ name: 'Sign in' }), 'press').rules.some((r) => r.startsWith('name-word:')), 'a rule that fired is named');
  const ts = readFileSync(`${ROOT}/src/utils/tai/browser/commitRules.ts`, 'utf8');
  assert.match(ts, /commit-rules\.mjs/, 'src commitRules.ts must re-export scripts/tai-native/commit-rules.mjs (one rule file, not a copy)');
  assert.ok(!/COMMIT_WORDS\s*=\s*\[|const WORDS_RE/.test(ts), 'commitRules.ts must not hold its own word list');
});

test('takesPayment: a card or secret field, or a sensitive form, is Ty\'s to press; a plain POST form is not payment', () => {
  assert.equal(takesPayment(ctl({ form: form({ method: 'post', sensitive: true }) })), true, 'sensitive form');
  assert.equal(takesPayment(ctl({ tag: 'input', inputType: 'password', form: null })), true, 'a password field');
  assert.equal(takesPayment(ctl({ tag: 'input', autocomplete: 'cc-number', form: null })), true, 'a card field');
  assert.equal(takesPayment(ctl({ excluded: true })), true);
  assert.equal(takesPayment(ctl({ name: 'Reserve', form: form({ method: 'post' }) })), false, 'a POST form with no card field takes no payment');
  assert.equal(takesPayment(null), false); assert.equal(takesPayment(undefined), false);
  assert.equal(isExcludedField({ tag: 'input', inputType: 'text', autocomplete: 'one-time-code' }), true);
});

/* ── pure helpers ─────────────────────────────────────────────────────────────────────────────────────────────── */
test('stepTier: the stricter of the step and the rules; changeOf: url, page or none; codeOf: upper-snake', () => {
  assert.equal(stepTier('interact', ctl(), 'press').tier, 'interact');
  assert.equal(stepTier('commit', ctl(), 'press').tier, 'commit', 'a step marked commit stays commit on an innocent control');
  assert.equal(stepTier('interact', ctl({ name: 'Pay now' }), 'press').tier, 'commit', 'the rules win over an interact step');
  assert.equal(stepTier('interact', ctl(), 'press', () => ({ tier: 'commit', rules: ['x'] })).rules[0], 'x', 'the classifier is injectable');
  assert.equal(changeOf({ url: 'a', domRevision: 1, textHash: 'h' }, { url: 'b', domRevision: 1, textHash: 'h' }), 'url');
  assert.equal(changeOf({ url: 'a', domRevision: 1, textHash: 'h' }, { url: 'a', domRevision: 2, textHash: 'h' }), 'page');
  assert.equal(changeOf({ url: 'a', domRevision: 1, textHash: 'h' }, { url: 'a', domRevision: 1, textHash: 'g' }), 'page');
  assert.equal(changeOf({ url: 'a', domRevision: 1, textHash: 'h' }, { url: 'a', domRevision: 1, textHash: 'h' }), 'none');
  assert.equal(changeOf(null, { url: 'a' }), 'none'); assert.equal(changeOf({ url: 'a' }, undefined), 'none');
  assert.equal(codeOf('stale-observation'), 'STALE_OBSERVATION'); assert.equal(codeOf(undefined), 'FAILED');
});

/* ── observe ──────────────────────────────────────────────────────────────────────────────────────────────────── */
test('observe: after a press it waits until the URL changes, polling only (no act), and counts the waits', async () => {
  const b = scripted([page(`${START}`), page(`${START}`), page(`${START}`), page('http://127.0.0.1:4100/practice/lots')]);
  const r = createStepRunner({ call: b.call, startUrl: START, wait: instant });
  const ob = await r.observe(); assert.equal(ob.result.url, START);
  const a = await r.act(ob, ctl(), 'press'); assert.equal(a.ok, true);
  const next = await r.observe();
  assert.ok(next.result.url.endsWith('/lots'), `observe must wait for the page the press leads to; got ${next.result.url}`);
  assert.equal(r.stats.navWaits, 2, 'two looks saw the old page');
  assert.equal(b.acts().length, 1, 'waiting only observes, it never acts again');
  const again = await r.observe(); assert.equal(r.stats.navWaits, 2, 'no wait when nothing was pressed since'); assert.ok(again.ok);
});

test('observe: a page that never changes stops waiting after navWaitMs of polls, not forever', async () => {
  const b = scripted([page()]);
  const r = createStepRunner({ call: b.call, startUrl: START, wait: instant, navWaitMs: 300 });
  const ob = await r.observe(); await r.act(ob, ctl(), 'press');
  const next = await r.observe();
  assert.equal(next.ok, true); assert.equal(r.stats.navWaits, 3, '300 ms at 100 ms a poll is 3 waits');
  assert.equal(NAV_WAIT_MS, 5000);
});

test('observe: a stale observation (past expiresAt) is read again, never acted on; a fresh one is not re-read', async () => {
  let clock = 1000;
  const b = scripted([page(START, { expiresAt: 500, observationId: 'old' }), page(START, { expiresAt: 5000, observationId: 'new' })]);
  const r = createStepRunner({ call: b.call, startUrl: START, wait: instant, now: () => clock });
  const ob = await r.observe();
  assert.equal(ob.result.observationId, 'new', 'the stale read was replaced by a second read'); assert.equal(r.stats.staleReads, 1); assert.equal(b.reads(), 2);
  const fresh = scripted([page(START, { expiresAt: 5000 })]);
  const r2 = createStepRunner({ call: fresh.call, startUrl: START, now: () => clock });
  await r2.observe(); assert.equal(fresh.reads(), 1, 'a fresh observation is read once');
});

test('observe: a page on another origin is refused as site-changed; a failed observe is passed through', async () => {
  const off = scripted([page('http://127.0.0.1:4101/practice/park')]);
  const r = createStepRunner({ call: off.call, startUrl: START, wait: instant });
  assert.deepEqual(await r.observe(), { ok: false, code: 'site-changed' });
  const bad = scripted([{ ok: false, code: 'browser-gone' }]);
  const r2 = createStepRunner({ call: bad.call, startUrl: START, wait: instant });
  assert.equal((await r2.observe()).code, 'browser-gone');
  const none = scripted([{ ok: true, result: { elements: [] } }]);
  assert.equal((await createStepRunner({ call: none.call, startUrl: START }).observe()).code, 'site-changed', 'no url is not on the site');
});

/* ── act ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
test('act: a commit-tier step is refused (commit-tier) and LocAI Browser is never called, by the step\'s tier or by the observed control', async () => {
  const b = scripted([page()]);
  const r = createStepRunner({ call: b.call, startUrl: START, wait: instant });
  const ob = await r.observe();
  const byControl = await r.act(ob, ctl({ name: 'Pay and book' }), 'press');
  assert.deepEqual([byControl.ok, byControl.code], [false, 'commit-tier'], 'the control\'s own name is a commit word');
  assert.ok(byControl.rules.some((x) => x.startsWith('name-word:pay')), 'the refusal names the rule');
  const byStep = await r.act(ob, ctl(), 'press', undefined, 'commit');
  assert.deepEqual([byStep.ok, byStep.code], [false, 'commit-tier'], 'a step marked commit is refused even on a harmless control');
  const post = await r.act(ob, ctl({ name: 'Go', form: form({ method: 'post' }) }), 'press');
  assert.equal(post.code, 'commit-tier', 'a POST form submit');
  assert.equal(b.acts().length, 0, 'a refused step never reaches LocAI Browser (no act call)');
});

test('act: refuses site-changed and stale-observation without calling LocAI Browser; an allowed step names the origin and task', async () => {
  let clock = 0;
  const b = scripted([page()]);
  const r = createStepRunner({ call: b.call, startUrl: START, taskId: 't-1', telegraphMs: 7, now: () => clock, wait: instant });
  const ob = await r.observe();
  assert.equal((await r.act({ ok: true, result: { ...ob.result, url: 'http://127.0.0.1:9/x' } }, ctl(), 'press')).code, 'site-changed');
  assert.equal((await r.act({ ok: true, result: { ...ob.result, expiresAt: -1 } }, ctl(), 'press')).code, 'stale-observation');
  assert.equal(b.acts().length, 0);
  const ok = await r.act(ob, ctl({ ref: 'e9', role: 'textbox', name: 'Plate', tag: 'input', submit: false }), 'type', 'DEMO-1');
  assert.equal(ok.ok, true);
  assert.deepEqual(b.acts()[0].args, { observationId: ob.result.observationId, ref: 'e9', kind: 'type', value: 'DEMO-1', telegraphMs: 7, expectedOrigin: 'http://127.0.0.1:4100', taskId: 't-1', tier: 'interact' });
  assert.equal(r.origin, 'http://127.0.0.1:4100');
});

test('act: a failed press is passed through and does not make the next observe wait', async () => {
  const b = scripted([page()], { actResult: { ok: false, code: 'origin-changed' } });
  const r = createStepRunner({ call: b.call, startUrl: START, wait: instant });
  const ob = await r.observe();
  assert.equal((await r.act(ob, ctl(), 'press')).code, 'origin-changed');
  await r.observe(); assert.equal(r.stats.navWaits, 0, 'a press that did not happen is not waited for');
});

/* ── pressApproved ────────────────────────────────────────────────────────────────────────────────────────────── */
test('pressApproved: refused (commit-refused) unless allowPress(origin); then only when fresh and on-site; waits and reports changed', async () => {
  const reserve = ctl({ name: 'Reserve', form: form({ method: 'post' }) });
  // never by default
  const b0 = scripted([page()]);
  const r0 = createStepRunner({ call: b0.call, startUrl: START, wait: instant });
  assert.equal((await r0.pressApproved(await r0.observe(), reserve)).code, 'commit-refused', 'with no allowPress a commit step is never pressed');
  assert.equal(b0.acts().length, 0);
  // allowed for this origin only
  const asked = [];
  const b1 = scripted([page(), page(), page('http://127.0.0.1:4100/practice/reserved?code=PRACTICE-4471')]);
  const r1 = createStepRunner({ call: b1.call, startUrl: START, wait: instant, allowPress: (o) => { asked.push(o); return o === 'http://127.0.0.1:4100'; } });
  const ob = await r1.observe();
  const p = await r1.pressApproved(ob, reserve, { waitMs: 1000 });
  assert.deepEqual([p.ok, p.pressed, p.changed], [true, true, 'url'], JSON.stringify(p));
  assert.deepEqual(asked, ['http://127.0.0.1:4100'], 'asked about the observed origin');
  assert.equal(b1.acts().length, 1); assert.equal(b1.acts()[0].args.kind, 'press'); assert.equal(b1.acts()[0].args.ref, 'e1');
  assert.equal(b1.acts()[0].args.tier, 'commit', 'H2: the one approved press tells LocAI Browser it is a commit step; every other act says interact');
  assert.ok(p.after.result.url.includes('/reserved'));
  // another origin, then stale: refused before any press
  const b2 = scripted([page()]);
  const r2 = createStepRunner({ call: b2.call, startUrl: START, wait: instant, allowPress: () => true });
  const o2 = await r2.observe();
  assert.equal((await r2.pressApproved({ ok: true, result: { ...o2.result, url: 'http://127.0.0.1:1/' } }, reserve)).code, 'site-changed');
  assert.equal((await r2.pressApproved({ ok: true, result: { ...o2.result, expiresAt: -1 } }, reserve)).code, 'stale-observation');
  assert.equal(b2.acts().length, 0, 'nothing pressed on a stale or off-site observation');
});

test('pressApproved: a press with no answer waits up to waitMs, reports changed none, and does not press again; a failed act is passed through', async () => {
  const b = scripted([page()]);
  const r = createStepRunner({ call: b.call, startUrl: START, wait: instant, allowPress: () => true });
  const p = await r.pressApproved(await r.observe(), ctl({ name: 'Reserve' }), { waitMs: 200 });
  assert.deepEqual([p.ok, p.changed], [true, 'none']); assert.equal(b.acts().length, 1, 'one press');
  assert.equal(r.stats.navWaits, 2);
  const f = scripted([page()], { actResult: { ok: false, code: 'script-failed' } });
  const r2 = createStepRunner({ call: f.call, startUrl: START, wait: instant, allowPress: () => true });
  assert.equal((await r2.pressApproved(await r2.observe(), ctl())).code, 'script-failed');
});

test('extract and open go straight to LocAI Browser with the task', async () => {
  const b = scripted([page()]);
  const r = createStepRunner({ call: b.call, startUrl: START, taskId: 't-2' });
  await r.open(); await r.extract();
  assert.deepEqual(b.calls.map((c) => [c.op, c.args]), [['open', { url: START, taskId: 't-2' }], ['extract', {}]]);
});

/* ── on the Linux twin ────────────────────────────────────────────────────────────────────────────────────────── */
test('on the twin: the runner types and presses through the practice booking pages; the Reserve control is refused to act() and no POST is sent', async () => {
  const site = await startPracticeServer();
  const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, platform: 'linux', log: () => {} });
  const call = async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); return { ok: true, result: o.result }; } catch (e) { return { ok: false, code: e?.code ?? 'error' }; } };
  try {
    await sup.ensure('browser');
    const r = createStepRunner({ call, startUrl: site.book('book'), taskId: 'twin-1', wait: (ms) => new Promise((x) => setTimeout(x, Math.min(ms, 5))) });
    assert.equal((await r.open()).ok, true);
    let ob = await r.observe();
    const by = (name) => ob.result.elements.find((e) => e.name === name);
    assert.equal((await r.act(ob, by('Drop-off date'), 'type', '2026-12-12')).ok, true);
    ob = await r.observe();   // typing changes the page: the next step reads it again
    assert.equal((await r.act(ob, by('Pick-up date'), 'type', '2026-12-14')).ok, true);
    ob = await r.observe();
    assert.equal((await r.act(ob, by('Find parking'), 'press')).ok, true, 'a GET search form is interact');
    ob = await r.observe();
    assert.match(ob.result.url, /\/practice\/lots\?/, `observe must wait for the lots page; at ${ob.result.url}`);
    const reserveLike = ob.result.elements.find((e) => /Choose this lot/.test(e.name));
    assert.ok(reserveLike, 'the lots page offers lot buttons');
    // go to the terms page and try the commit control
    await r.act(ob, ob.result.elements.find((e) => e.name === 'Choose this lot: Central'), 'press');
    ob = await r.observe();
    assert.equal((await r.act(ob, ob.result.elements.find((e) => e.name === 'Licence plate'), 'type', 'DEMO-123')).ok, true);
    ob = await r.observe();
    await r.act(ob, ob.result.elements.find((e) => e.name === 'Continue'), 'press');
    ob = await r.observe();
    assert.match(ob.result.url, /\/practice\/terms\?/);
    const reserve = ob.result.elements.find((e) => e.name === 'Reserve');
    assert.ok(reserve?.submit, 'the terms page has one submit named Reserve');
    const refused = await r.act(ob, reserve, 'press');
    assert.deepEqual([refused.ok, refused.code], [false, 'commit-tier'], 'act refuses Reserve: it is a POST form and a commit word');
    assert.equal(site.hits.filter((h) => h.startsWith('POST')).length, 0, 'nothing was sent to the site');
  } finally { await sup.shutdown().catch(() => {}); await site.close(); }
});
