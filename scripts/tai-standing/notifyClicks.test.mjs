// v6.8.8.6 session 3, Gate N — a click on one of TIA's notifications opens Today: the launcher half (notifyClicks.mjs), its
// route on the standing service, and the Linux twin's `pending`. Injected clock and `open`; no Mac, no browser is opened.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNotifyClicks, PAGE_ALIVE_MS, CLICKS_MAX } from './notifyClicks.mjs';
import { createStandingService } from './service.mjs';
import { createSensesTwins } from '../tai-native/fixture-senses.mjs';

const T0 = Date.UTC(2026, 11, 5, 15, 0, 0);
function rig(o = {}) {
  let t = T0; const opened = [], logs = [];
  const execFile = (cmd, args, _o, cb) => { opened.push([cmd, ...args]); setImmediate(() => cb(o.openFails ? new Error('open failed') : null)); };
  const c = createNotifyClicks({ now: () => t, execFile, platform: o.platform ?? 'darwin', log: (m) => logs.push(m), ...(o.pageUrl ? { pageUrl: o.pageUrl } : {}) });
  return { c, opened, logs, advance: (ms) => { t += ms; }, at: () => t };
}

test('a click with no page open opens LocAI at Today, once, and keeps nothing for a page', async () => {
  const r = rig();
  assert.equal(await r.c.clicked('cal:e1'), 'opened');
  assert.deepEqual(r.opened, [['open', 'http://localhost:5173/?open=tia-today']], 'the page url with ?open=tia-today (App.tsx reads it once)');
  assert.deepEqual(r.c.poll([]).clicks, [], 'the new page opens at Today itself: no click waits for it');
  const custom = rig({ pageUrl: 'http://127.0.0.1:4173/' }); await custom.c.clicked('rem:Pay-rent:1');
  assert.deepEqual(custom.opened, [['open', 'http://127.0.0.1:4173/?open=tia-today']], 'a trailing slash is not doubled');
  assert.match(r.logs.join('\n'), /cal:e1 clicked; opened LocAI at Today/);
});

test('with no page open, a click on a need notice is kept for the page that opens; any other is not', async () => {
  const r = rig();
  assert.equal(await r.c.clicked('need-hub:job_1:plan'), 'opened');
  assert.deepEqual(r.opened, [['open', 'http://localhost:5173/?open=tia-today']]);
  assert.equal(await r.c.clicked('cal:e1'), 'opened');
  assert.deepEqual(r.c.poll(['Safari']).clicks, [{ id: 'need-hub:job_1:plan', at: T0 }], 'the new page collects it and opens that thing');
  assert.deepEqual(r.c.poll(['Safari']).clicks, [], 'once');
});

test('a page that asked recently and named a browser: that browser comes forward, the page turns to Today, each click once', async () => {
  const r = rig();
  r.c.poll(['Safari', 'Safari Technology Preview']); r.advance(5000);
  assert.equal(await r.c.clicked('speakup-due:cal:e1:1'), 'page');
  assert.deepEqual(r.opened, [['open', '-a', 'Safari']], 'the first name, `open -a`');
  const got = r.c.poll(['Safari']);
  assert.deepEqual(got.clicks, [{ id: 'speakup-due:cal:e1:1', at: T0 + 5000 }], 'the page collects it');
  assert.deepEqual(r.c.poll(['Safari']).clicks, [], 'and it is returned once');
  assert.equal(r.opened.length, 1, 'LocAI is not opened a second time');
  r.c.poll(['Arc']); assert.equal(await r.c.clicked('cal:e2'), 'page'); assert.deepEqual(r.opened.at(-1), ['open', '-a', 'Arc']);
});

test('a page that named no browser (or too many) turns to Today without a browser being guessed', async () => {
  const r = rig();
  r.c.poll([]); assert.equal(await r.c.clicked('cal:e1'), 'page-only');
  assert.deepEqual(r.c.poll(['A', 'B', 'C']).clicks.map((x) => x.id), ['cal:e1'], 'the click waits for the page');
  assert.equal(await r.c.clicked('cal:e2'), 'page-only', 'three names are not one browser');
  assert.deepEqual(r.c.poll(['bad;name', 42, null, '$(x)']).clicks.map((x) => x.id), ['cal:e2']);
  assert.equal(await r.c.clicked('cal:e3'), 'page-only', 'names that are not app names are dropped, so none was named');
  assert.deepEqual(r.opened, [], 'nothing was run');
  assert.deepEqual(r.c.poll(['Safari']).clicks.map((x) => x.id), ['cal:e3']);
  r.c.poll(['Google Chrome']); assert.equal(await r.c.clicked('cal:e4'), 'page', 'a name with a space is fine');
  assert.deepEqual(r.opened, [['open', '-a', 'Google Chrome']]);
});

test('a page that has not asked within PAGE_ALIVE_MS is gone: LocAI opens at Today instead', async () => {
  assert.equal(PAGE_ALIVE_MS, 90_000);
  const r = rig();
  r.c.poll(['Safari']); r.advance(PAGE_ALIVE_MS);
  assert.equal(await r.c.clicked('cal:e1'), 'page', 'exactly at the limit it is still alive');
  r.advance(1);
  assert.equal(await r.c.clicked('cal:e2'), 'opened', 'one millisecond more and it is not');
  assert.deepEqual(r.opened.at(-1), ['open', 'http://localhost:5173/?open=tia-today']);
  assert.deepEqual(r.c.poll(['Safari']).clicks.map((x) => x.id), ['cal:e1'], 'the click that opened a new page is not also kept for an old one');
  assert.equal((await rig().c.clicked('cal:e9')), 'opened', 'no page ever asked');
});

test('an id that is not a TIA notification id is ignored; open that fails, and a platform that is not macOS', async () => {
  const r = rig();
  for (const bad of ['', 'has space', 'semi;colon', '$(rm)', 'a'.repeat(121), null, undefined, { id: 1 }, '../x']) assert.equal(await r.c.clicked(bad), 'ignored', JSON.stringify(bad));
  assert.deepEqual([r.opened, r.c.state().pending], [[], 0], 'nothing was opened or kept');
  assert.equal(await r.c.clicked('a'.repeat(120)), 'opened', '120 characters is the limit');
  const f = rig({ openFails: true }); assert.equal(await f.c.clicked('cal:e1'), 'not-opened');
  f.c.poll(['Safari']); assert.equal(await f.c.clicked('cal:e2'), 'page-only', 'a browser that would not come forward still has the click waiting for the page');
  assert.deepEqual(f.c.poll(['Safari']).clicks.map((x) => x.id), ['cal:e2']);
  const linux = rig({ platform: 'linux' }); assert.equal(await linux.c.clicked('cal:e1'), 'not-opened'); assert.deepEqual(linux.opened, [], 'no `open` command off macOS');
});

test('CLICKS_MAX: at most twenty waiting clicks, the newest kept; poll sanitizes and bounds the browser names', async () => {
  assert.equal(CLICKS_MAX, 20);
  const r = rig(); r.c.poll([]);
  for (let i = 0; i < 25; i++) { await r.c.clicked(`cal:e${i}`); r.advance(1); }
  assert.equal(r.c.state().pending, 20);
  assert.deepEqual(r.c.poll([]).clicks.map((x) => x.id), Array.from({ length: 20 }, (_, i) => `cal:e${i + 5}`), 'the oldest five were dropped');
  assert.deepEqual(r.c.state(), { pending: 0, lastPollAt: r.at() });
  assert.equal(rig().c.state().lastPollAt, null, 'never polled');
  const many = rig(); many.c.poll(Array.from({ length: 30 }, (_, i) => `App ${i}`)); assert.equal(many.c.state().lastPollAt, T0);
  assert.equal(await many.c.clicked('cal:e1'), 'page-only', 'thirty names are not one named browser (only the first twelve are kept, which is still more than two)');
});

test('the standing service serves the clicks route, guarded, GET only, each click once', async () => {
  const svc = createStandingService({ prefsDir: '/tmp/locai-notify-clicks-unused', guardRequest: (req) => (req.headers?.['x-locai-client'] === 'locai-app' ? { ok: true } : { ok: false, code: 403, error: 'no' }), readBoundedJson: async (req) => ({ body: req.body }), platform: 'linux', now: () => T0 });
  const call = async (method, path, headers = { 'x-locai-client': 'locai-app' }) => { let out; const handled = await svc.handle(new URL(`http://x/tai/standing/${path}`), { method, headers }, (code, b) => { out = { code, body: b }; }); return { handled, ...out }; };
  assert.equal((await call('GET', 'notify/clicks', {})).code, 403, 'guarded like every standing route');
  assert.deepEqual((await call('GET', 'notify/clicks?host=Safari&host=Safari%20Technology%20Preview')).body, { clicks: [] });
  assert.equal(svc.notifyClicks.state().lastPollAt, T0, 'the poll told the launcher the page is alive');
  assert.equal(await svc.notifyClicks.clicked('cal:e1'), 'page-only', 'a named page is alive; `open` is not run off macOS, so the click waits for the page');
  assert.deepEqual((await call('GET', 'notify/clicks')).body.clicks.map((c) => c.id), ['cal:e1']); assert.deepEqual((await call('GET', 'notify/clicks')).body, { clicks: [] }, 'once');
  assert.equal((await call('POST', 'notify/clicks')).code, 404, 'a POST is not a route: only the page reads clicks')
});

const run = (twin, op, args = {}) => new Promise((resolve) => twin.invoke({ op, args, finish: (v) => resolve({ ok: true, value: v }), fail: (code, message) => resolve({ ok: false, code, message }) }));
test('the Linux twin: pending lists only the scheduled ones, ids without the locai-tia- prefix, times as ISO', async () => {
  const NOW = Date.UTC(2026, 10, 5, 12, 0, 0);
  const { notify } = createSensesTwins({ now: () => NOW });
  assert.deepEqual((await run(notify, 'pending')).value.items, [], 'nothing waiting');
  await run(notify, 'show', { id: 'now-one', body: 'Shown now' });
  await run(notify, 'show', { id: 'cal:e1', body: 'Dentist', at: new Date(NOW + 3_600_000).toISOString() });
  await run(notify, 'show', { id: 'rem:Pay-rent:1', body: 'Rent', at: new Date(NOW + 7_200_000).toISOString() });
  const items = (await run(notify, 'pending')).value.items;
  assert.deepEqual(items, [{ id: 'cal:e1', at: new Date(NOW + 3_600_000).toISOString() }, { id: 'rem:Pay-rent:1', at: new Date(NOW + 7_200_000).toISOString() }], 'the one shown now is not pending; `at` is a string, as Senses sends it');
  assert.equal(typeof items[0].at, 'string');
  await run(notify, 'cancel', { id: 'cal:e1' });
  assert.deepEqual((await run(notify, 'pending')).value.items.map((i) => i.id), ['rem:Pay-rent:1'], 'a cancelled one leaves the list');
  assert.ok(!JSON.stringify((await run(notify, 'pending')).value).includes('Rent'), 'ids and times only, never the text');
});
