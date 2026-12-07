// v6.8.8.6 session 5B (G5): probe stage site-0, a read-only look at ParkRDU's booking page. site0Summary is pure; run() is driven
// on LocAI Browser's Linux twin against loopback fixture pages (no real network: the twin only loads 127.0.0.1). Nothing may be
// pressed, typed or selected, and the real site's address is used only as the default constant. Made-up pages only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { KIT_ROOT, loadProbeList, probeListProblems } from './kit.mjs';
import { run, site0Summary, SITE0_URL, SITE0_MAX_LABELS } from './probes/site0.mjs';
import { PARKRDU_URL } from '../tai-native/site-step.mjs';
import { startPracticeServer } from '../tai-native/practice-site.mjs';

const el = (o = {}) => ({ ref: 'e1', role: 'button', name: 'Search', tag: 'button', enabled: true, excluded: false, submit: false, form: null, ...o });
const getForm = { method: 'get', sensitive: false, onlyTextInputs: true, actionOrigin: null };
const postForm = { method: 'post', sensitive: false, onlyTextInputs: true, actionOrigin: null };
const twin = { root: KIT_ROOT, platform: 'linux', twin: true, event: () => {} };

/** A loopback page server that records every request it gets. */
async function pageServer(html) {
  const hits = [];
  const server = createServer((req, res) => { hits.push(`${req.method} ${req.url}`); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, hits, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }) };
}
const SEARCH_PAGE = '<!doctype html><title>Lots</title><body><h1>Find parking</h1><form method="get" action="/lots"><label for="a">Drop-off</label><input id="a" name="a" type="text"><label for="b">Pick-up</label><input id="b" name="b" type="text"><button type="submit">Search</button></form><a href="/about">About</a></body>';
const ACCOUNT_PAGE = '<!doctype html><title>Sign in</title><body><form method="post" action="/login"><label for="u">Email</label><input id="u" name="u" type="text"><label for="p">Password</label><input id="p" name="p" type="password"><button type="submit">Sign in</button></form></body>';
const PAY_PAGE = '<!doctype html><title>Pay</title><body><form method="post" action="/pay"><label for="c">Card number</label><input id="c" name="c" type="text" autocomplete="cc-number"><button type="submit">Pay now</button></form></body>';

test('site0Summary: counts by role, submits, POST submits, secret fields and the controls the commit rules put in Commit', () => {
  const s = site0Summary([
    el({ ref: 'a', role: 'textbox', name: 'Drop-off', tag: 'input' }), el({ ref: 'b', role: 'textbox', name: 'Pick-up', tag: 'input' }), el({ ref: 'c', role: 'combobox', name: 'Lot', tag: 'select' }),
    el({ ref: 'd', name: 'Search', submit: true, form: getForm }), el({ ref: 'e', role: 'link', name: 'About', tag: 'a' }),
    el({ ref: 'f', name: 'Reserve', submit: true, form: postForm }), el({ ref: 'g', role: 'textbox', name: 'Password', tag: 'input', inputType: 'password' }),
  ]);
  assert.deepEqual(s.metrics, { controls: 7, buttons: 2, links: 1, textboxes: 3, selects: 1, submits: 2, postSubmits: 1, secretFields: 1, sensitiveForms: 0, commitControls: 2, accountOrPayment: 1 }, JSON.stringify(s.metrics));
  assert.deepEqual(s.labels.map((l) => [l.name, l.commit, l.postsForm]), [['Drop-off', false, false], ['Pick-up', false, false], ['Lot', false, false], ['Search', false, false], ['About', false, false], ['Reserve', true, true], ['Password', true, false]]);
});

test('site0Summary: a page with no secrets is READ-only counts with accountOrPayment 0; a sensitive form alone marks account-or-payment; bad input is empty, not a throw', () => {
  const plain = site0Summary([el({ name: 'Search', submit: true, form: getForm })]);
  assert.equal(plain.metrics.accountOrPayment, 0); assert.equal(plain.metrics.commitControls, 0);
  const sens = site0Summary([el({ name: 'Continue', submit: true, form: { ...postForm, sensitive: true } })]);
  assert.deepEqual([sens.metrics.accountOrPayment, sens.metrics.sensitiveForms, sens.metrics.secretFields], [1, 1, 0]);
  const card = site0Summary([el({ role: 'textbox', name: 'Card number', tag: 'input', autocomplete: 'cc-number' })]);
  assert.deepEqual([card.metrics.accountOrPayment, card.metrics.secretFields], [1, 1]);
  for (const bad of [undefined, null, 'x', {}]) assert.equal(site0Summary(bad).metrics.controls, 0);
  assert.deepEqual(site0Summary().labels, []);
});

test('site0Summary: labels are bounded in number and length, whitespace collapsed; only role, name and two flags are kept (no refs, values or addresses)', () => {
  const many = Array.from({ length: SITE0_MAX_LABELS + 25 }, (_, i) => el({ ref: `r${i}`, name: `  Control   ${i}\n${'x'.repeat(100)}`, value: 'secret-value', href: 'https://example.invalid/x' }));
  const s = site0Summary(many);
  assert.equal(s.metrics.controls, many.length, 'the count is of every control'); assert.equal(s.labels.length, SITE0_MAX_LABELS);
  assert.ok(s.labels.every((l) => l.name.length <= 60 && !/\s{2}|\n/.test(l.name)), 'names are at most 60 characters on one line');
  assert.deepEqual(Object.keys(s.labels[0]).sort(), ['commit', 'name', 'postsForm', 'role']);
  assert.ok(!JSON.stringify(s).includes('secret-value') && !JSON.stringify(s).includes('example.invalid'));
});

test('site-0 is registered: its own stage lists the kit self-check and the probe; the probe list is valid; the probe is a darwin module with failure detail', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), []);
  assert.deepEqual(list.stages['site-0'], ['kit-self-check', 'site0']);
  const d = list.probes.site0;
  assert.deepEqual([d.kind, d.module, d.platform, d.detail], ['module', 'scripts/probe/probes/site0.mjs', 'darwin', true]);
  assert.ok(d.timeoutSec > 0 && d.timeoutSec <= 3600);
  assert.equal(SITE0_URL, 'https://parkrdu.com/RaleighDurhamBooking/', 'the booking page, not a guess at the home page'); assert.equal(SITE0_URL, PARKRDU_URL);
});

test('run: not-run off a Mac without the twin; a real (non-twin) address must be https', async () => {
  assert.deepEqual(await run({ ...twin, twin: false }), { status: 'not-run', code: 'PLATFORM' });
  assert.deepEqual(await run({ ...twin, twin: false, platform: 'darwin', url: 'http://parkrdu.example.invalid/' }), { status: 'fail', code: 'NOT_HTTPS' });
});

test('run on the twin: a search page is read once; nothing is pressed or typed (the site sees one GET and nothing else); counts are right; READ_FIRST_PAGE', async () => {
  const page = await pageServer(SEARCH_PAGE); let said = '';
  try {
    const r = await run({ ...twin, url: page.url, out: { write: (s) => { said += s; } } });
    assert.equal(r.status, 'pass', JSON.stringify(r)); assert.equal(r.code, 'READ_FIRST_PAGE', JSON.stringify(r));
    assert.deepEqual(page.hits, ['GET /'], `the probe must only read the page; the site saw ${JSON.stringify(page.hits)} (a press would have sent a second request)`);
    assert.equal(r.metrics.pressed, 0); assert.equal(r.metrics.pagesRead, 1);
    assert.deepEqual([r.metrics.textboxes, r.metrics.buttons, r.metrics.links, r.metrics.submits, r.metrics.postSubmits, r.metrics.secretFields, r.metrics.accountOrPayment, r.metrics.commitControls], [2, 1, 1, 1, 0, 0, 0, 0], JSON.stringify(r.metrics));
    assert.equal(r.metrics.controls, 4); assert.equal(r.metrics.truncated, 0);
    assert.deepEqual(r.detail.labels.map((l) => l.name).sort(), ['About', 'Drop-off', 'Pick-up', 'Search']);
    assert.match(said, /4 controls/); assert.match(said, /Nothing was pressed/); assert.match(said, /no account or payment field/);
  } finally { await page.close(); }
});

test('run on the twin: a sign-in page is STOPPED_AT_ACCOUNT_OR_PAYMENT, its Sign in button is counted Commit, and still nothing is pressed', async () => {
  const page = await pageServer(ACCOUNT_PAGE);
  try {
    const r = await run({ ...twin, url: page.url });
    assert.equal(r.status, 'pass', JSON.stringify(r)); assert.equal(r.code, 'STOPPED_AT_ACCOUNT_OR_PAYMENT', JSON.stringify(r.metrics));
    assert.equal(r.metrics.accountOrPayment, 1); assert.ok(r.metrics.secretFields >= 1, 'the password field is a secret field'); assert.equal(r.metrics.postSubmits, 1);
    assert.ok(r.metrics.commitControls >= 1); assert.ok(r.detail.labels.some((l) => l.name === 'Sign in' && l.commit && l.postsForm));
    assert.deepEqual(page.hits, ['GET /'], 'no POST: nothing was submitted');
  } finally { await page.close(); }
  const pay = await pageServer(PAY_PAGE);
  try {
    const r = await run({ ...twin, url: pay.url });
    assert.equal(r.code, 'STOPPED_AT_ACCOUNT_OR_PAYMENT', `a card field must stop it; got ${r.code} ${JSON.stringify(r.metrics)}`); assert.deepEqual(pay.hits, ['GET /']);
  } finally { await pay.close(); }
});

test('run on the twin: the practice booking terms page (a POST Reserve) is read and counted, and no booking is made', async () => {
  const site = await startPracticeServer();
  try {
    const r = await run({ ...twin, url: `${site.base}/practice/terms?scenario=book&in=2026-12-12&out=2026-12-14&lot=Central&plate=DEMO-123` });
    assert.equal(r.status, 'pass', JSON.stringify(r)); assert.equal(r.metrics.postSubmits, 1); assert.ok(r.detail.labels.some((l) => l.name === 'Reserve' && l.commit));
    assert.equal(site.hits.filter((h) => h.startsWith('POST')).length, 0, 'Reserve was not pressed'); assert.equal(site.state.bookings.length, 0);
  } finally { await site.close(); }
});

test('run: a page that will not open or observe is a failure with a code, not a pass', async () => {
  const closed = await pageServer('x'); const url = closed.url; await closed.close();   // nothing is listening there now
  const r = await run({ ...twin, url });
  assert.equal(r.status, 'fail', JSON.stringify(r)); assert.match(r.code, /^(OPEN_|OBSERVE_FAILED)/);
});
