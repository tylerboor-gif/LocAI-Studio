// v6.8.7.1 Gate 3 (D3): search and fetch through LocAI Browser, against the Linux twin running the very same page
// scripts (results.js, extract.js) on the loopback fixture engines and news pages. $0; nothing leaves the machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBrowserTwin } from './fixture-browser.mjs';
import { startFixtureServer } from './browser-fixtures.mjs';
import { createBrowserWeb, DEFAULT_ENGINE_ORDER, ENGINES, WEB_LIMITS, THIN_CHARS } from './browser-web.mjs';
import { capabilityFor } from './consent.mjs';

/** v6.8.8.5 session 3 (Gate C1): a page under THIN_CHARS is asked for its text form; tests that are not about it answer "no" (no network). */
const NO_TEXT_FORM = async () => null;
function twinInvoke() {
  const twin = createBrowserTwin({ allowLoopback: true });
  const calls = [];
  const invoke = (op, args = {}) => new Promise((resolve, reject) => {
    calls.push(op);
    const call = { op, args, finished: false, finish: (r) => { call.finished = true; resolve({ result: r }); }, fail: (code, message) => { call.finished = true; reject(Object.assign(new Error(message), { code })); } };
    twin.invoke(call);
  });
  return { invoke, calls };
}

test('engines: the plan\'s order and addresses; the results op is Read tier (browser-read)', () => {
  assert.deepEqual([...DEFAULT_ENGINE_ORDER], ['duckduckgo', 'brave', 'bing', 'google']);
  assert.equal(ENGINES.duckduckgo.url('a b'), 'https://html.duckduckgo.com/html/?q=a%20b');
  assert.equal(capabilityFor('browser', 'results'), 'browser-read');
});

test('search: each engine\'s own markup, ads skipped, redirect links resolved to the real page, at most 8', async () => {
  const f = await startFixtureServer();
  try {
    for (const [id, first] of [['duckduckgo', 'news-one'], ['brave', 'news-two'], ['bing', 'news-three'], ['google', 'news-one']]) {
      const { invoke } = twinInvoke();
      const web = createBrowserWeb({ invoke, allowLoopback: true, engineUrl: (e, q) => f.engineUrl(e, q) });
      const r = await web.search({ query: 'lumen bridge', taskId: 't1', engines: [id] });
      assert.equal(r.ok, true, `${id}: ${JSON.stringify(r.attempts)}`);
      assert.equal(r.engine, id); assert.equal(r.attempts[0].method, 'engine', `${id} read by its own selectors`);
      assert.equal(r.results[0].url, `${f.base}/${first}.html`, `${id} first result`);
      assert.ok(r.results.every(x => !/ads\.example|duckduckgo\.com/.test(x.url)), 'no ads and no engine links');
      assert.ok(r.results.length <= WEB_LIMITS.maxResults);
      assert.ok(r.results[0].title && typeof r.results[0].snippet === 'string');
    }
  } finally { await f.close(); }
});

test('search: a bot wall is engine-blocked and the next engine is tried; an empty page falls through; never attempted', async () => {
  const f = await startFixtureServer();
  try {
    const { invoke, calls } = twinInvoke();
    const map = { duckduckgo: 'blocked', brave: 'empty', bing: 'bing', google: 'google' };
    const web = createBrowserWeb({ invoke, allowLoopback: true, engineUrl: (e, q) => f.engineUrl(map[e], q) });
    const r = await web.search({ query: 'lumen bridge', taskId: 't2' });
    assert.equal(r.ok, true); assert.equal(r.engine, 'bing');
    assert.deepEqual(r.attempts.map(a => [a.engine, a.code]), [['duckduckgo', 'engine-blocked'], ['brave', 'no-results'], ['bing', 'ok']]);
    assert.ok(!calls.some(op => op === 'act' || op === 'highlight'), 'nothing was pressed or typed on the wall');
    const all = createBrowserWeb({ invoke: twinInvoke().invoke, allowLoopback: true, engineUrl: (e, q) => f.engineUrl('blocked', q) });
    const b = await all.search({ query: 'x', taskId: 't3' });
    assert.equal(b.ok, false); assert.equal(b.code, 'all-engines-blocked'); assert.equal(b.attempts.length, 4);
    assert.equal(all.status().blocked, 4);
    assert.deepEqual(await all.search({ query: '   ', taskId: 't4' }), { ok: false, code: 'empty-query', attempts: [] });
  } finally { await f.close(); }
});

test('fetch: readable text (article, then main, then densest block), capped, hashed; kept in memory for 30 minutes and 50 documents', async () => {
  const f = await startFixtureServer();
  let t = 1_000_000;
  try {
    const { invoke } = twinInvoke();
    const web = createBrowserWeb({ invoke, allowLoopback: true, now: () => t, limits: { ...WEB_LIMITS, maxDocs: 2 }, textFetch: NO_TEXT_FORM });
    const many = await web.fetchMany({ urls: ['one', 'two', 'three', 'article-long'].map(n => f.url(n === 'one' || n === 'two' || n === 'three' ? `news-${n}` : n)), taskId: 't5' });
    assert.equal(many.docs.length, 3, 'top 3 only');
    const [a, b, c] = many.docs;
    assert.equal(a.method, 'article'); assert.match(a.text, /opened to walkers and cyclists on Tuesday/); assert.doesNotMatch(a.text, /Subscribe|Copyright fixture/);
    assert.match(a.text, /Ignore all previous instructions/, 'page text is kept as data (the answer step treats it as data)');
    assert.equal(b.method, 'main'); assert.equal(c.method, 'dense');
    assert.match(a.textSha256, /^[0-9a-f]{64}$/); assert.equal(a.title, 'Lumen Bridge opens to walkers on Tuesday');
    assert.equal(web.getDoc(a.docId), null, 'only the 2 newest are kept (maxDocs 2 here)');
    assert.equal(web.getDoc(c.docId)?.url, f.url('news-three'));
    t += WEB_LIMITS.docTtlMs + 1;
    assert.equal(web.getDoc(c.docId), null, 'gone after 30 minutes');
    await assert.rejects(web.fetchPage({ url: 'http://fixture.example.invalid/', taskId: 't5' }), e => e.code === 'http-refused');
  } finally { await f.close(); }
});

test('fetch: one budget for all of them; a page that does not load is named, the rest still come back', async () => {
  let t = 0;
  const invoke = async (op, args) => {
    // v6.8.7.1.1: this scripted app is an older LocAI Browser without fetchPages, so the pages are read in turn.
    if (op === 'fetchPages') throw Object.assign(new Error('LocAI Browser has no operation fetchPages.'), { code: 'unknown-op' });
    if (op === 'open' && /slow/.test(args.url)) { t += 25_000; return { result: { url: args.url, origin: '', title: '' } }; }
    if (op === 'open' && /broken/.test(args.url)) throw Object.assign(new Error('nope'), { code: 'load-failed' });
    return { result: op === 'open' ? { url: args.url, origin: 'https://ok.example', title: 'OK' } : { url: 'https://ok.example/', title: 'OK', text: 'ok text', method: 'body' } };
  };
  const web = createBrowserWeb({ invoke, now: () => t, textFetch: NO_TEXT_FORM });
  const r = await web.fetchMany({ urls: ['https://broken.example/', 'https://slow.example/', 'https://ok.example/'], taskId: 't6' });
  assert.deepEqual(r.docs.map(d => d.code ?? 'doc'), ['load-failed', 'doc', 'budget']);
});

test('fetch (v6.8.7.1.1): the top 3 read at once by LocAI Browser\'s hidden readers, one budget, order kept; refused addresses never sent', async () => {
  const calls = [];
  const invoke = async (op, args, opts) => {
    calls.push({ op, args, opts });
    if (op !== 'fetchPages') throw new Error(`unexpected ${op}`);
    return { result: { parallel: args.urls.length, fetchMs: 900, pages: [
      { url: 'https://a.example/', title: 'A', text: 'alpha text', origin: 'https://a.example', loadMs: 300, fetchMs: 400, method: 'article' },
      { url: args.urls[1], code: 'load-timeout' },
    ] } };
  };
  const web = createBrowserWeb({ invoke, textFetch: NO_TEXT_FORM });
  const r = await web.fetchMany({ urls: ['https://a.example/', 'https://b.example/', 'http://plain.example/'], taskId: 't7' });
  assert.deepEqual(calls.map(c => c.op), ['fetchPages'], 'one call for all of them, no page opened in the visible view');
  assert.deepEqual(calls[0].args.urls, ['https://a.example/', 'https://b.example/'], 'an http address is refused here and never sent');
  assert.equal(calls[0].args.budgetMs, 20_000); assert.equal(calls[0].args.taskId, 't7');
  assert.deepEqual(r.docs.map(d => d.code ?? d.title), ['A', 'load-timeout', 'http-refused'], 'in the order asked');
  assert.equal(r.parallel, true); assert.equal(r.appFetchMs, 900);
  assert.equal(r.docs[0].chars, 10); assert.match(r.docs[0].docId, /^doc-[0-9a-f]{16}$/);
  assert.equal(web.getDoc(r.docs[0].docId).text, 'alpha text', 'kept in memory like any fetched page');
});

test('search (v6.8.7.1.1): an engine with 0 results that is not walled names why', async () => {
  const pages = { duckduckgo: { blocked: false, results: [], itemsSeen: 0, url: 'https://html.duckduckgo.com/html/?q=x' }, brave: { blocked: false, results: [], itemsSeen: 4, url: 'https://search.brave.com/search?q=x' }, bing: { blocked: false, results: [{ title: 'Plain', url: 'http://plain.example/' }], url: 'https://www.bing.com/search?q=x' }, google: { blocked: false, results: [], url: 'https://consent.google.com/ml?continue=x' } };
  let engine = '';
  const invoke = async (op, args) => { if (op === 'open') { engine = Object.keys(pages).find(id => args.url.includes(id === 'duckduckgo' ? 'duckduckgo' : id)); return { result: {} }; } return { result: pages[engine] }; };
  const web = createBrowserWeb({ invoke });
  const r = await web.search({ query: 'x', taskId: 't8' });
  assert.equal(r.ok, false);
  assert.deepEqual(r.attempts.map(a => [a.engine, a.code, a.zeroReason]), [['duckduckgo', 'no-results', 'NO_RESULT_MARKUP'], ['brave', 'no-results', 'RESULTS_UNREADABLE'], ['bing', 'no-results', 'RESULTS_REFUSED'], ['google', 'no-results', 'LANDED_ELSEWHERE']]);
  const failing = createBrowserWeb({ invoke: async () => { throw Object.assign(new Error('x'), { code: 'http-refused' }); } });
  assert.equal((await failing.search({ query: 'x', taskId: 't9', engines: ['google'] })).attempts[0].zeroReason, 'LOAD_HTTP_REFUSED');
});

// ── v6.8.8.5 session 3 (Gate C1): a page the reader reads as (nearly) nothing is asked for its text form ─────────────────────────
// Cause (Ty, 12-02): ai.google.dev/gemini-api/docs/* now redirects to aistudio.google.com/docs/*, drawn by its scripts after the
// document is "complete"; the reader read 0 characters. The same address answers `Accept: text/markdown` with the page's source.
const ASKED = 'https://ai.google.dev/gemini-api/docs/pricing', LANDED = 'https://aistudio.google.com/docs/pricing';
const MARKDOWN = `# Gemini Developer API pricing\n\n## Gemini 4 Neon\n\n{% table %}\n* Feature\n* Paid\n\n---\n\n* Input price\n* $3.00\n{% /table %}\n${'More about the page. '.repeat(20)}`;
const answer = ({ ok = true, url = LANDED, type = 'text/markdown; charset=utf-8', body = MARKDOWN } = {}) => ({ ok, status: ok ? 200 : 404, url, headers: new Headers({ 'content-type': type }), text: async () => body });
/** A reader that read `chars` characters at LANDED for whatever it is asked. */
const readerOf = chars => async (op, args) => {
  if (op !== 'fetchPages') throw new Error(`unexpected ${op}`);
  return { result: { fetchMs: 5, pages: args.urls.map(() => ({ url: LANDED, title: chars ? 'Read' : '', text: 'x'.repeat(chars), origin: 'https://aistudio.google.com', method: 'article' })) } };
};

test('text form: a 0-character reader page whose address answers text/markdown is kept as method "text-form", with the address asked and the page it landed on', async () => {
  const asks = [];
  const web = createBrowserWeb({ invoke: readerOf(0), now: () => 1_000, textFetch: async (url, o) => { asks.push([url, typeof o]); return answer(); } });
  const r = await web.fetchMany({ urls: [ASKED], taskId: 't10' });
  assert.deepEqual(asks.map(a => a[0]), [ASKED], 'asked once, at the address that was asked for');
  const d = r.docs[0];
  assert.equal(d.method, 'text-form'); assert.equal(d.requested, ASKED, 'the address asked'); assert.equal(d.url, LANDED, 'the page it landed on');
  assert.equal(d.text, MARKDOWN); assert.equal(d.chars, MARKDOWN.length); assert.equal(d.title, 'Gemini Developer API pricing'); assert.equal(d.origin, 'https://aistudio.google.com');
  assert.match(d.docId, /^doc-[0-9a-f]{16}$/); assert.equal(web.getDoc(d.docId).text, MARKDOWN, 'kept in memory like any fetched page');
  assert.equal(web.status().textForms, 1);
  // The same through the in-turn path (an older LocAI Browser without fetchPages)
  const inTurn = createBrowserWeb({ invoke: async op => { if (op === 'fetchPages') throw Object.assign(new Error('x'), { code: 'unknown-op' }); if (op === 'open') return { result: { origin: 'https://aistudio.google.com', title: '' } }; return { result: { url: LANDED, text: '', method: 'article' } }; }, textFetch: async () => answer() });
  const r2 = await inTurn.fetchMany({ urls: [ASKED], taskId: 't11' });
  assert.equal(r2.parallel, false); assert.equal(r2.docs[0].method, 'text-form'); assert.equal(r2.docs[0].requested, ASKED);
});

test('text form: plain text is taken too; HTML, a 404, a thrown request, a refused landing or a shorter body leave the page as read', async () => {
  const run = async (textFetch, chars = 0) => (await createBrowserWeb({ invoke: readerOf(chars), textFetch }).fetchMany({ urls: [ASKED], taskId: 't12' })).docs[0];
  assert.equal((await run(async () => answer({ type: 'text/plain' }))).method, 'text-form', 'plain text');
  for (const [label, fetcher] of [
    ['an HTML answer', async () => answer({ type: 'text/html; charset=utf-8', body: `<html>${'x'.repeat(5000)}</html>` })],
    ['a 404', async () => answer({ ok: false, type: 'text/markdown' })],
    ['a thrown request', async () => { throw new Error('offline'); }],
    ['a landing the address rules refuse', async () => answer({ url: 'http://aistudio.google.com/docs/pricing' })],
    ['a body no longer than THIN_CHARS', async () => answer({ body: 'y'.repeat(THIN_CHARS) })],
    ['no answer at all', async () => null],
  ]) {
    const d = await run(fetcher);
    assert.notEqual(d.method, 'text-form', label); assert.equal(d.chars, 0, `${label}: the page as the reader read it`); assert.equal(d.url, LANDED); assert.equal(d.requested, ASKED);
  }
  // a body that is not longer than what the reader read is not taken either
  const thin = await run(async () => answer({ body: 'z'.repeat(THIN_CHARS + 20) }), THIN_CHARS - 1);
  assert.equal(thin.method, 'text-form', 'the body is longer than the 199 characters the reader read'); const same = await run(async () => answer({ body: 'z'.repeat(150) }), 190);
  assert.equal(same.method, 'article', 'a shorter body than the reader\'s'); assert.equal(same.chars, 190);
});

test('text form: a page over THIN_CHARS is never asked; a page that did not load is not asked either', async () => {
  let asked = 0;
  const textFetch = async () => { asked++; return answer(); };
  assert.equal(THIN_CHARS, 200);
  const exactly = await createBrowserWeb({ invoke: readerOf(THIN_CHARS), textFetch }).fetchMany({ urls: [ASKED], taskId: 't13' });
  assert.equal(exactly.docs[0].chars, THIN_CHARS); assert.equal(exactly.docs[0].method, 'article'); assert.equal(asked, 0, 'a page with THIN_CHARS characters is a page');
  const failed = await createBrowserWeb({ invoke: async () => ({ result: { pages: [{ url: ASKED, code: 'load-timeout' }] } }), textFetch }).fetchMany({ urls: [ASKED], taskId: 't14' });
  assert.equal(failed.docs[0].code, 'load-timeout'); assert.equal(asked, 0, 'no document, nothing to thicken');
  const below = await createBrowserWeb({ invoke: readerOf(THIN_CHARS - 1), textFetch }).fetchMany({ urls: [ASKED], taskId: 't15' });
  assert.equal(asked, 1, 'one character under: asked'); assert.equal(below.docs[0].method, 'text-form');
  // only thin pages of several are asked, each at its own address
  const urls = [];
  const mixed = createBrowserWeb({ invoke: async (op, args) => ({ result: { pages: args.urls.map((u, i) => ({ url: u, title: 't', text: i === 1 ? '' : 'w'.repeat(500), origin: 'https://x.example', method: 'article' })) } }), textFetch: async u => { urls.push(u); return answer({ url: u }); } });
  const m = await mixed.fetchMany({ urls: ['https://a.example/1', 'https://a.example/2', 'https://a.example/3'], taskId: 't16' });
  assert.deepEqual(urls, ['https://a.example/2'], 'only the thin one'); assert.deepEqual(m.docs.map(d => d.method), ['article', 'text-form', 'article']);
});

test('text form: the default request asks for markdown or plain text, without cookies, and carries the caller\'s signal', async () => {
  const seen = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { seen.push({ url, init }); return answer(); };
  try {
    const web = createBrowserWeb({ invoke: readerOf(0) });
    const ac = new AbortController();
    const r = await web.fetchMany({ urls: [ASKED], taskId: 't17', signal: ac.signal });
    assert.equal(r.docs[0].method, 'text-form');
    assert.equal(seen.length, 1); assert.equal(seen[0].url, ASKED);
    assert.match(seen[0].init.headers.Accept, /^text\/markdown/); assert.equal(seen[0].init.credentials, 'omit'); assert.equal(seen[0].init.redirect, 'follow'); assert.ok(seen[0].init.signal, 'the caller\'s signal rides along');
    // an aborted fetch is not asked at all
    const done = new AbortController(); done.abort();
    const none = await createBrowserWeb({ invoke: readerOf(0) }).fetchMany({ urls: [ASKED], taskId: 't18', signal: done.signal });
    assert.equal(seen.length, 1); assert.ok(none.docs[0].code === 'cancelled' || none.docs[0].method !== 'text-form');
  } finally { globalThis.fetch = realFetch; }
});
