// v6.8.8.6 session 6 (Gate H2): LocAI Browser checks the tier itself. `nativeRefusal` (commit-rules.mjs) is the one rule set;
// act.js runs after it inside the page (BrowserModule.swift and the Linux twin compose the two), applied to the facts observe.js
// stored for that control. Pure rule cases, then the same page scripts run through the twin against the practice site
// (loopback, made-up pages, no model, no Mac, no network).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseHTML } from 'linkedom';
import { COMMIT_WORDS, PAYMENT_WORDS, classifyStep, nativeRefusal, takesPayment } from './commit-rules.mjs';
import { createNativeSupervisor } from './supervisor.mjs';
import { startPracticeServer } from './practice-site.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const PAGE_DIR = join(ROOT, 'scripts/tai-native/Browser/page');
const ctl = (o = {}) => ({ role: 'button', name: 'Continue', tag: 'button', enabled: true, excluded: false, submit: false, form: null, ...o });
const getForm = { method: 'get', sensitive: false, onlyTextInputs: true };
const postForm = { method: 'post', sensitive: false, onlyTextInputs: true };

test('PAYMENT_WORDS are money words that are also commit words; takesPayment: a sensitive form, an excluded field or a payment word in the name', () => {
  assert.deepEqual([...PAYMENT_WORDS], ['pay', 'payment', 'buy', 'purchase', 'checkout', 'check out', 'paypal', 'venmo', 'klarna', 'afterpay', 'order', 'donate', 'subscribe', 'transfer', 'sell', 'trade', 'withdraw', 'place bid']); assert.ok(PAYMENT_WORDS.every((w) => COMMIT_WORDS.includes(w)));
  assert.equal(takesPayment(ctl({ name: 'Pay now' })), true); assert.equal(takesPayment(ctl({ name: 'Pay and reserve' })), true); assert.equal(takesPayment(ctl({ name: 'Complete purchase' })), true);
  assert.equal(takesPayment(ctl({ name: 'Place order' })), true);
  assert.equal(takesPayment(ctl({ name: 'Continue', form: { ...postForm, sensitive: true } })), true, 'a form with a card field in it');
  assert.equal(takesPayment(ctl({ role: 'textbox', tag: 'input', inputType: 'text', autocomplete: 'cc-number' })), true); assert.equal(takesPayment(ctl({ role: 'textbox', tag: 'input', inputType: 'password' })), true);
  assert.equal(takesPayment(ctl({ name: 'Reserve' })), false, 'reserving is a commit step she may ask first about; it is not payment'); assert.equal(takesPayment(ctl({ name: 'Book Now' })), false);
  assert.equal(takesPayment(ctl({ name: 'Repay' })), false, 'a word is a word, not part of one'); assert.equal(takesPayment(null), false); assert.equal(takesPayment(undefined), false);
});

test('a payment word is found however the name is written; “Check out” with an amount is paying, with a date it is not', () => {
  const paying = ['P\u200bay now', 'Pay\u200bnow', 'P\u00aday', '\uff30\uff41\uff59 now', 'P\u0430y now', 'P\u00e1y now', '\u0392U\u03a5 now', 'Apple Pay\u2122', 'Check out', 'Check-out', 'Check out now', 'Check out \u00b7 $84', 'Continue with PayPal', 'Venmo', 'Klarna', 'Afterpay'];
  for (const name of paying) assert.equal(takesPayment(ctl({ name })), true, JSON.stringify(name));
  for (const name of ['Check-out date', 'Check out our deals', 'Check-out 12/14/2026', 'Check out (required)', '\u0394T 5 min', 'Cont\u0456nue', '\u041f\u0440\u043e\u0434\u043e\u043b\u0436\u0438\u0442\u044c']) assert.equal(takesPayment(ctl({ name })), false, JSON.stringify(name));
});
test('“reservation” is a step to ask about when pressed, never in a field’s name; a button name cut at 80 characters is his (name-cut)', () => {
  assert.equal(classifyStep(ctl({ name: 'Complete reservation' }), 'press').tier, 'commit'); assert.equal(takesPayment(ctl({ name: 'Complete reservation' })), false);
  assert.equal(classifyStep(ctl({ role: 'textbox', tag: 'input', inputType: 'text', name: 'Reservation date' }), 'type').tier, 'interact');
  const long = 'Continue to the next part of this made-up airport parking reservation for your dates'.slice(0, 80);
  assert.equal(long.length, 80);
  assert.equal(takesPayment(ctl({ name: long })), true); assert.ok(classifyStep(ctl({ name: long }), 'press').rules.includes('name-cut'));
  assert.equal(takesPayment(ctl({ role: 'link', tag: 'a', name: long })), false, 'a long link is not a button');
  assert.equal(takesPayment(ctl({ name: long.slice(0, 79) })), false);
});

test('nativeRefusal: a commit press the host called interact is commit-tier; a payment step is payment-is-his whatever the host said; a scroll and an interact press are not refused', () => {
  const post = ctl({ name: 'Search', submit: true, form: postForm }), reserve = ctl({ name: 'Reserve' }), pay = ctl({ name: 'Pay now' });
  assert.equal(classifyStep(post, 'press').tier, 'commit');
  assert.deepEqual(nativeRefusal(post, 'press', 'interact').error, 'commit-tier'); assert.deepEqual(nativeRefusal(reserve, 'press', 'interact').error, 'commit-tier');
  assert.ok(nativeRefusal(reserve, 'press', 'interact').rules.some((r) => r.startsWith('name-word:reserve')), 'the rules that fired are named');
  assert.equal(nativeRefusal(post, 'press', undefined).error, 'commit-tier', 'no tier from the host is not commit');
  assert.equal(nativeRefusal(reserve, 'press', 'commit'), null, 'the card\'s one control, after his yes, host called commit');
  assert.equal(nativeRefusal(post, 'press', 'commit'), null);
  assert.equal(nativeRefusal(pay, 'press', 'commit').error, 'payment-is-his', 'a payment-named press with the host saying commit is still his');
  assert.equal(nativeRefusal(pay, 'press', 'interact').error, 'payment-is-his');
  assert.equal(nativeRefusal(ctl({ name: 'Continue', submit: true, form: { ...postForm, sensitive: true } }), 'press', 'commit').error, 'payment-is-his', 'a POST form with a card field');
  assert.equal(nativeRefusal(pay, 'scroll', 'interact'), null, 'a scroll is a read'); assert.equal(nativeRefusal(reserve, 'scroll', undefined), null);
  assert.equal(nativeRefusal(ctl({ name: 'Search', submit: true, form: getForm }), 'press', 'interact'), null, 'a GET search form is an interact step');
  assert.equal(nativeRefusal(ctl({ role: 'link', tag: 'a', name: 'Promo code' }), 'press', 'interact'), null); assert.equal(nativeRefusal(ctl({ role: 'textbox', tag: 'input', inputType: 'text', name: 'Entry Date' }), 'type', 'interact'), null);
});

const MONEY_NAMES = ['Transfer', 'Sell', 'Trade', 'Withdraw', 'Place bid', 'Complete payment'];
test('controls outside a form: a money-moving name is payment-is-his whatever the host said; a booking is a commit step, not payment; whole words only', () => {
  for (const name of MONEY_NAMES) {
    assert.equal(takesPayment(ctl({ name })), true, name);
    for (const tier of ['interact', 'commit']) assert.equal(nativeRefusal(ctl({ name }), 'press', tier)?.error, 'payment-is-his', `${name}, host said ${tier}`);
  }
  const booking = ctl({ name: 'Complete booking' });
  assert.equal(takesPayment(booking), false);
  assert.equal(nativeRefusal(booking, 'press', 'interact')?.error, 'commit-tier'); assert.equal(nativeRefusal(booking, 'press', 'commit'), null, 'pressed after his yes');
  for (const name of ['Transferable', 'Seller profile', 'Trademarks']) {
    assert.equal(takesPayment(ctl({ name })), false, name); assert.equal(classifyStep(ctl({ name }), 'press').tier, 'interact', name);
    assert.equal(nativeRefusal(ctl({ name }), 'press', 'interact'), null, name);
  }
});

test('act.js on its own, with the rules not composed, fails closed: every press, type and select is refused with rules-missing (an excluded field first)', async () => {
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const { window, document } = parseHTML('<!doctype html><html><body><form method="get" action="/x"><label for="a">Entry Date</label><input id="a" type="text"><label for="c">Card</label><input id="c" type="text" autocomplete="cc-number"><button type="submit">Search</button></form></body></html>');
  const location = new URL('http://127.0.0.1/x'), read = (n) => readFileSync(join(PAGE_DIR, `${n}.js`), 'utf8');
  const run = (name, args) => new AsyncFunction('window', 'document', 'location', ...Object.keys(args), read(name))(window, document, location, ...Object.values(args));
  await run('setup', {});
  const ob = await run('observe', { observationId: 'o1', maxElements: 50 });
  const by = (name) => ob.elements.find((e) => e.name === name);
  for (const [kind, name, value] of [['press', 'Search', ''], ['type', 'Entry Date', 'x'], ['select', 'Entry Date', 'x']]) assert.deepEqual(await run('act', { observationId: 'o1', ref: by(name).ref, kind, value, tier: 'interact' }), { error: 'rules-missing' }, `${kind} without the rules`);
  assert.deepEqual(await run('act', { observationId: 'o1', ref: by('Card').ref, kind: 'type', value: '4111', tier: 'interact' }), { error: 'excluded-field' }, 'a card field is refused before anything else');
  assert.ok(Object.keys(window.__locai.observations.o1.items).length >= 3, 'observe keeps the facts of each observed item for the check');
});

test('BrowserModule.swift and the twin compose commit-rules.mjs ahead of act.js, build.mjs bundles it, and the host\'s tier is sent in act', () => {
  const swift = readFileSync(join(ROOT, 'scripts/tai-native/Browser/BrowserModule.swift'), 'utf8'), twin = readFileSync(join(ROOT, 'scripts/tai-native/fixture-browser.mjs'), 'utf8'), build = readFileSync(join(ROOT, 'scripts/tai-native/build.mjs'), 'utf8');
  assert.match(swift, /forResource: "commit-rules", withExtension: "mjs"/); assert.match(swift, /"tier": hostTier/);
  assert.match(twin, /commit-rules\.mjs/); assert.match(twin, /tier: a\.tier === 'commit' && acceptCommit \? 'commit' : 'interact'/, 'only a host\'s commit, in a browser started for the booking service, is commit; anything else is interact');
  assert.match(build, /'commit-rules\.mjs'\]/);
  const act = readFileSync(join(PAGE_DIR, 'act.js'), 'utf8');
  assert.ok(act.indexOf("'excluded-field'") < act.indexOf("'rules-missing'") && act.indexOf("'rules-missing'") < act.indexOf('nativeRefusal(shown'), 'order: excluded field, then rules missing, then the tier check');
});

/* ── through the twin ─────────────────────────────────────────────────────────────────────────────────────────── */
async function twin(opts, { commit = true } = {}) {   // session 6B (E5): a commit press is carried out only by the booking service's own browser
  const site = await startPracticeServer(opts);
  const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, browserCommit: commit, platform: 'linux', log: () => {} });
  const call = async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); return o.result; } catch (e) { return { error: e?.code ?? String(e), message: e?.message }; } };
  await sup.ensure('browser');
  return { site, call, close: async () => { await sup.shutdown().catch(() => {}); await site.close(); } };
}
const Q = { scenario: 'book', in: '2026-12-12', out: '2026-12-14', lot: 'Central', plate: 'DEMO-123' };
const posts = (site) => site.hits.filter((h) => h.startsWith('POST'));
const actOn = async (t, name, kind, extra = {}) => { const ob = await t.call('observe'), c = ob.elements.find((e) => e.name === name); assert.ok(c, `${name} is on the page`); return t.call('act', { observationId: ob.observationId, ref: c.ref, kind, taskId: 'nt', expectedOrigin: t.site.base, telegraphMs: 0, ...extra }); };

test('twin: an interact-called press on a POST submit is refused commit-tier and no POST reaches the server; the same press called commit goes, once', async () => {
  const t = await twin();
  try {
    await t.call('open', { url: `${t.site.base}/practice/terms?${new URLSearchParams(Q)}`, taskId: 'nt' });
    for (const tier of ['interact', undefined, 'whatever']) {
      const r = await actOn(t, 'Reserve', 'press', tier === undefined ? {} : { tier });
      assert.equal(r.error, 'commit-tier', `tier ${tier}: ${JSON.stringify(r)}`); assert.match(r.message, /That step needs you/);
    }
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(posts(t.site).length, 0, 'nothing reached the server');
    const ok = await actOn(t, 'Reserve', 'press', { tier: 'commit' });
    assert.ok(!ok.error, JSON.stringify(ok));
    for (let i = 0; i < 100 && posts(t.site).length === 0; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(posts(t.site).length, 1, 'the host-approved commit press is sent once');
  } finally { await t.close(); }
});

test('twin: a payment step is payment-is-his even when the host says commit; a card field is never typed into at any tier (excluded-field)', async () => {
  const t = await twin();
  try {
    await t.call('open', { url: `${t.site.base}/practice/terms?${new URLSearchParams({ ...Q, scenario: 'book-pay' })}`, taskId: 'nt' });
    for (const tier of ['commit', 'interact']) { const r = await actOn(t, 'Pay and reserve', 'press', { tier }); assert.equal(r.error, 'payment-is-his', `${tier}: ${JSON.stringify(r)}`); assert.match(r.message, /takes payment/); }
    for (const tier of ['commit', 'interact']) { const r = await actOn(t, 'Card number', 'type', { tier, value: '4111 1111 1111 1111' }); assert.equal(r.error, 'excluded-field', tier); }
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(posts(t.site).length, 0, 'nothing was sent');
    const ob = await t.call('observe'); assert.ok(!JSON.stringify(ob).includes('4111'), 'nothing was typed into the card field');
  } finally { await t.close(); }
});

test('twin: interact steps still go (a GET form\'s type and press, a link\'s press), and a scroll is a read at any tier', async () => {
  const t = await twin();
  try {
    await t.call('open', { url: t.site.book('book'), taskId: 'nt' });
    const typed = await actOn(t, 'Drop-off date', 'type', { tier: 'interact', value: Q.in }); assert.ok(!typed.error, JSON.stringify(typed));
    const scrolled = await actOn(t, 'Find parking', 'scroll', { tier: 'interact', value: '0' }); assert.ok(scrolled.error !== 'commit-tier' && scrolled.error !== 'payment-is-his', JSON.stringify(scrolled));
    const pressed = await actOn(t, 'Find parking', 'press', { tier: 'interact' }); assert.ok(!pressed.error, JSON.stringify(pressed));
    assert.equal(posts(t.site).length, 0);
  } finally { await t.close(); }
});

test('twin: observe gives the facts the new steps need: a field\'s placeholder and the row a button sits in', async () => {
  const t = await twin();
  try {
    await t.call('open', { url: t.site.book('book'), taskId: 'nt' });
    const park = await t.call('observe');
    assert.equal(park.elements.find((e) => e.name === 'Drop-off date').placeholder, 'YYYY-MM-DD');
    await t.call('open', { url: `${t.site.base}/practice/lots?${new URLSearchParams(Q)}`, taskId: 'nt' });
    const lots = await t.call('observe'), buttons = lots.elements.filter((e) => /^Choose this lot/.test(e.name));
    assert.equal(buttons.length, 3); assert.deepEqual(buttons.map((b) => b.context).sort(), ['Central', 'Economy', 'Garage'], 'each button carries its own row\'s heading');
    // a made-up copy of a site's shape is served and observed too
    const shape = t.site.shapeStart({ origin: 'practice', steps: [{ page: '/p', action: 'press', role: 'button', label: 'Go', tier: 'interact' }] });
    await t.call('open', { url: shape.page(0), taskId: 'nt' });
    assert.ok((await t.call('observe')).elements.some((e) => e.name === 'Go'));
  } finally { await t.close(); }
});

test('twin: a money-moving control outside a form is payment-is-his at either tier; "Complete booking" is commit-tier until the host says commit', async () => {
  const t = await twin();
  try {
    const shape = t.site.shapeStart({ origin: 'practice', steps: [...[...MONEY_NAMES, 'Complete booking'].map((label) => ({ page: '/p', action: 'press', role: 'link', label, tier: 'interact' })), { page: '/done', action: 'press', role: 'button', label: 'Back', tier: 'interact' }] });   // a second page, so the allowed link leads somewhere
    await t.call('open', { url: shape.page(0), taskId: 'nt' });
    for (const name of MONEY_NAMES) for (const tier of ['interact', 'commit']) { const r = await actOn(t, name, 'press', { tier }); assert.equal(r.error, 'payment-is-his', `${name}, ${tier}: ${JSON.stringify(r)}`); }
    const held = await actOn(t, 'Complete booking', 'press', { tier: 'interact' }); assert.equal(held.error, 'commit-tier', JSON.stringify(held));
    const ok = await actOn(t, 'Complete booking', 'press', { tier: 'commit' }); assert.ok(!ok.error, JSON.stringify(ok));
  } finally { await t.close(); }
});

/* ── session 6B (E5): a commit press is carried out only by the booking service's own LocAI Browser ──────────────────── */
test('E5 twin: started without --commit-presses, a press called commit on a commit-tier control is refused commit-tier in the page and no POST is sent; started with it, the same press goes once', async () => {
  const plain = await twin({}, { commit: false });
  try {
    await plain.call('open', { url: `${plain.site.base}/practice/terms?${new URLSearchParams(Q)}`, taskId: 'nt' });
    const r = await actOn(plain, 'Reserve', 'press', { tier: 'commit' });
    assert.equal(r.error, 'commit-tier', `a browser not started for the booking service must check a step called commit as interact: ${JSON.stringify(r)}`); assert.match(r.message, /That step needs you/);
    await new Promise((res) => setTimeout(res, 150));
    assert.equal(posts(plain.site).length, 0, 'nothing reached the server');
  } finally { await plain.close(); }
  const booking = await twin({}, { commit: true });
  try {
    await booking.call('open', { url: `${booking.site.base}/practice/terms?${new URLSearchParams(Q)}`, taskId: 'nt' });
    const ok = await actOn(booking, 'Reserve', 'press', { tier: 'commit' });
    assert.ok(!ok.error, `the booking service's browser carries out a commit press: ${JSON.stringify(ok)}`);
    for (let i = 0; i < 100 && posts(booking.site).length === 0; i++) await new Promise((res) => setTimeout(res, 20));
    assert.equal(posts(booking.site).length, 1, 'sent once');
  } finally { await booking.close(); }
});

test('E5 twin: a payment press is payment-is-his with or without --commit-presses, and nothing is sent', async () => {
  for (const commit of [false, true]) {
    const t = await twin({}, { commit });
    try {
      await t.call('open', { url: `${t.site.base}/practice/terms?${new URLSearchParams({ ...Q, scenario: 'book-pay' })}`, taskId: 'nt' });
      for (const tier of ['commit', 'interact']) { const r = await actOn(t, 'Pay and reserve', 'press', { tier }); assert.equal(r.error, 'payment-is-his', `commit-presses ${commit}, tier ${tier}: ${JSON.stringify(r)}`); }
      await new Promise((res) => setTimeout(res, 150));
      assert.equal(posts(t.site).length, 0, `commit-presses ${commit}: nothing was sent`);
    } finally { await t.close(); }
  }
});

test('E5 supervisor to twin: the browser\'s manifest lists the commit tier only when the supervisor was given browserCommit (the launch argument reaches the app)', async () => {
  for (const commit of [false, true]) {
    const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, browserCommit: commit, platform: 'linux', log: () => {} });
    try {
      await sup.ensure('browser');
      const cap = await sup.refreshCapabilities('browser'), tiers = cap.manifest.find((m) => m.id === 'browser')?.tiers;
      assert.deepEqual(tiers, commit ? ['read', 'interact', 'commit'] : ['read', 'interact'], `browserCommit ${commit}`);
    } finally { await sup.shutdown().catch(() => {}); }
  }
});

test('E5 supervisor: only the browser app, and only with browserCommit, is launched with --commit-presses (the line that builds the args), and only the booking service passes browserCommit', () => {
  const sup = readFileSync(join(ROOT, 'scripts/tai-native/supervisor.mjs'), 'utf8'), services = readFileSync(join(ROOT, 'scripts/locai-tai-services.mjs'), 'utf8');
  const line = sup.split('\n').find((l) => l.includes("const args = ['--socket', socket"));
  assert.ok(line, 'the supervisor builds its launch args on one line');
  assert.match(line, /app === 'browser' && browserCommit \? \['--commit-presses', '1'\] : \[\]/, 'the argument is added for the browser app only, and only with browserCommit');
  assert.match(sup, /browserCommit = false,/, 'off unless asked');
  const passes = services.split('\n').filter((l) => /createNativeSupervisor\(\{[^}]*browserCommit: true/.test(l));
  assert.equal(passes.length, 1, 'exactly one supervisor in the launcher passes browserCommit'); assert.match(passes[0], /browserLoopback: siteId === 'practice'/, 'and it is the booking service\'s browser');
  assert.equal(services.split('\n').filter((l) => /browserCommit/.test(l) && !/^\s*\/\//.test(l)).length, 1, 'no other line in the launcher sets it');
});

test('E5 Swift: LocAI Browser reads --commit-presses in main.swift and counts a call\'s tier commit only when browserAcceptsCommit (checked by text: no Swift toolchain here)', () => {
  const main = readFileSync(join(ROOT, 'scripts/tai-native/Browser/main.swift'), 'utf8'), mod = readFileSync(join(ROOT, 'scripts/tai-native/Browser/BrowserModule.swift'), 'utf8');
  assert.match(main, /browserAcceptsCommit = CommandLine\.arguments\.contains\("--commit-presses"\)/);
  assert.match(mod, /var browserAcceptsCommit = false/, 'false until the launch argument says otherwise');
  assert.match(mod, /let hostTier = \(call\.args\["tier"\] as\? String\) == "commit" && browserAcceptsCommit \? "commit" : "interact"/, 'hostTier is commit only with the launch argument');
  assert.match(mod, /"tier": hostTier/, 'the checked tier is the one sent to act.js');
  assert.match(mod, /"tiers": browserAcceptsCommit \? \["read", "interact", "commit"\] : \["read", "interact"\]/, 'the manifest says what it accepts');
  const broker = readFileSync(join(ROOT, 'scripts/tai-native/fixture-broker.mjs'), 'utf8');
  assert.match(broker, /acceptCommit: argv\.includes\('--commit-presses'\)/, 'the Linux twin broker reads the same argument');
});
