// v6.8.8.6 session 6 (Gate H7): a site's playbook practised on the practice site's made-up copy of its shape. The copy's pages are
// plain loopback pages (GET only; its commit forms are never sent); each step is found by role and label among decoys, made-up
// values are typed, commit steps are checked as commit and never pressed. No real site, no model, no Mac, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeSupervisor } from './supervisor.mjs';
import { startPracticeServer } from './practice-site.mjs';
import { MADE_UP, practiceShape, shapePage, shapePages } from './practice-shape.mjs';
import { PRACTICE_PLAYBOOK } from './practice-booking.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const PB = { origin: 'https://example.com', steps: [
  { page: '/book/', action: 'fill', role: 'textbox', label: 'Entry Date', key: 'in-date', tier: 'interact' },
  { page: '/book/', action: 'fill', role: 'textbox', label: 'Exit Date', key: 'out-date', tier: 'interact' },
  { page: '/book/', action: 'press', role: 'button', label: 'Search', purpose: 'search', tier: 'commit' },
  { page: '/book/products', action: 'press', role: 'button', label: 'Book Now', key: 'lot', purpose: 'choose-lot', tier: 'commit' },
  { page: '/book/details', action: 'fill', role: 'textbox', label: 'Email', key: 'email', tier: 'interact' },
  { page: '/book/details', action: 'press', role: 'link', label: 'Skip sign in', purpose: 'guest', tier: 'interact' },
  { page: '/book/details', action: 'press', role: 'button', label: 'Continue', purpose: 'continue', tier: 'interact' },
] };
const posts = (site) => site.hits.filter((h) => h.startsWith('POST'));
async function rig() {
  const site = await startPracticeServer();
  const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, platform: 'linux', log: () => {} }); await sup.ensure('browser');
  const call = async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); return { ok: true, result: o.result }; } catch (e) { return { ok: false, code: e?.code ?? 'error' }; } };
  return { site, call, b: { call, shapeStart: site.shapeStart }, close: async () => { await sup.shutdown().catch(() => {}); await site.close(); } };
}

test('shapePages groups a playbook\'s steps by page in the order they first reach it; shapePage writes one made-up page with decoys, no real address and no value of Ty\'s', () => {
  const pages = shapePages(PB);
  assert.deepEqual(pages.map((p) => p.length), [3, 1, 3]);
  const html = shapePage(PB, 0, '/practice/shape/1/1');
  assert.match(html, /^<!doctype html>/); assert.match(html, /Practice only/);
  for (const label of ['Entry Date', 'Exit Date', 'Search']) assert.ok(html.includes(`>${label}<`), label);
  assert.match(html, /<form method="post" action="\/practice\/shape\/1\/1">/, 'a commit step is a POST form (so the page makes it commit)');
  assert.ok(html.includes('>Other<') && html.includes('>Help<'), 'decoys of the same roles');
  const lots = shapePage(PB, 1, '/n');
  assert.ok(lots.indexOf('Economy') < lots.indexOf(MADE_UP.lot) && lots.includes('<strong>Central</strong>'), 'a lot\'s button is in the row of the made-up lot, beside a decoy row');
  const details = shapePage(PB, 2, '/n');
  assert.ok(details.includes('<a href="/n">Skip sign in</a>') && details.includes('<form method="get"'), 'a link step is a link; an interact press is a GET form');
  assert.equal(shapePage(PB, 3, '/n'), null); assert.deepEqual(shapePages(null), []);
  assert.ok(!/https?:\/\/(?!127\.0\.0\.1)/.test(html), 'the copy names no real site');
  assert.equal(shapePage({ steps: [{ page: '/p', action: 'press', role: 'button', label: '<img src=x>', tier: 'interact' }] }, 0, '/n').includes('<img src=x>'), false, 'a label is escaped');
});

test('MADE_UP holds made-up values only', () => {
  const all = JSON.stringify(MADE_UP);
  assert.equal(MADE_UP.lot, 'Central'); assert.equal(MADE_UP.plate, 'DEMO-123'); assert.equal(MADE_UP.email, 'test@example.com');
  assert.ok(!/password|card|4111/i.test(all)); assert.ok(Object.isFrozen(MADE_UP));
});

test('practiceShape: a made-up playbook passes: every step found, fills typed, commit steps checked as commit and the practice server sees zero POSTs', async () => {
  const r = await rig();
  try {
    const out = await practiceShape({ b: r.b, playbook: PB });
    assert.deepEqual(out, { passed: true, steps: 7, found: 7, commitChecked: 2, why: null });
    assert.equal(posts(r.site).length, 0, 'the practice server saw no POST: a commit step is checked, never pressed');
    assert.ok(r.site.hits.every((h) => h.startsWith('GET')), JSON.stringify(r.site.hits));
    assert.ok(r.site.hits.some((h) => h.startsWith('GET /practice/shape/1/0')) && r.site.hits.some((h) => h.startsWith('GET /practice/shape/1/2')), 'each page of the copy was loaded');
  } finally { await r.close(); }
});

test('practiceShape: the practice site\'s own playbook passes on its copy too (the commit Reserve is checked, not pressed)', async () => {
  const r = await rig();
  try {
    const out = await practiceShape({ b: r.b, playbook: PRACTICE_PLAYBOOK });
    assert.equal(out.passed, true, JSON.stringify(out)); assert.equal(out.commitChecked, 1); assert.equal(out.steps, PRACTICE_PLAYBOOK.steps.length); assert.equal(posts(r.site).length, 0);
  } finally { await r.close(); }
});

test('practiceShape: a step the copy cannot show is not-found (named by page and role); a commit step the page does not make commit is commit-step-not-commit; no steps, and a browser that cannot open', async () => {
  const r = await rig();
  try {
    const missing = { origin: 'x', steps: [{ page: '/a', action: 'press', role: 'button', label: 'Go', tier: 'interact' }] };
    // the copy's page is rewritten by the browser's answers: the control is gone
    const gone = await practiceShape({ b: { ...r.b, call: async (op, a) => { const o = await r.call(op, a); if (op === 'observe' && o.ok) o.result.elements = []; return o; } }, playbook: missing });
    assert.deepEqual([gone.passed, gone.why, gone.found], [false, 'not-found:1:button', 0]);
    // a step the playbook says is commit, on a page whose control is a plain GET button
    const soft = { origin: 'x', steps: [{ page: '/a', action: 'press', role: 'button', label: 'Go', tier: 'commit' }] };
    const copy = r.b.shapeStart({ origin: 'x', steps: [{ page: '/a', action: 'press', role: 'button', label: 'Go', tier: 'interact' }] });
    const notCommit = await practiceShape({ b: { call: r.call, shapeStart: () => copy }, playbook: soft });
    assert.deepEqual([notCommit.passed, notCommit.why], [false, 'commit-step-not-commit']);
    assert.deepEqual(await practiceShape({ b: r.b, playbook: { origin: 'x', steps: [] } }), { passed: false, steps: 0, found: 0, commitChecked: 0, why: 'no-steps' });
    const noOpen = await practiceShape({ b: { call: async () => ({ ok: false, code: 'not-allowed' }), shapeStart: r.b.shapeStart }, playbook: PB });
    assert.equal(noOpen.why, 'open-not-allowed');
    assert.equal(posts(r.site).length, 0);
  } finally { await r.close(); }
});

test('the practice server serves a copy at /practice/shape/<id>/<n>: GET only (405 otherwise, nothing recorded), 404 past the last page and for an id it does not hold', async () => {
  const site = await startPracticeServer();
  try {
    const u = site.shapeStart(PB);
    const ok = await fetch(u.page(0)); assert.equal(ok.status, 200); assert.match(await ok.text(), /Entry Date/);
    assert.equal((await fetch(u.page(9))).status, 404);
    assert.equal((await fetch(`${site.base}/practice/shape/zz/0`)).status, 404, 'an id the server does not hold');
    const post = await fetch(u.page(0), { method: 'POST', body: 'x=1' }); assert.equal(post.status, 405); assert.equal(post.headers.get('allow'), 'GET');
    assert.equal(site.state.bookings.length, 0);
    assert.notEqual(site.shapeStart(PB).page(0), u.page(0), 'each copy has its own id');
  } finally { await site.close(); }
});
