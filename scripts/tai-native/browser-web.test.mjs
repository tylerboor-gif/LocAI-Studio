// v6.8.7.1 Gate 3 (D3): search and fetch through LocAI Browser, against the Linux twin running the very same page
// scripts (results.js, extract.js) on the loopback fixture engines and news pages. $0; nothing leaves the machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBrowserTwin } from './fixture-browser.mjs';
import { startFixtureServer } from './browser-fixtures.mjs';
import { createBrowserWeb, DEFAULT_ENGINE_ORDER, ENGINES, WEB_LIMITS } from './browser-web.mjs';
import { capabilityFor } from './consent.mjs';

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
    const web = createBrowserWeb({ invoke, allowLoopback: true, now: () => t, limits: { ...WEB_LIMITS, maxDocs: 2 } });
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
    if (op === 'open' && /slow/.test(args.url)) { t += 25_000; return { result: { url: args.url, origin: '', title: '' } }; }
    if (op === 'open' && /broken/.test(args.url)) throw Object.assign(new Error('nope'), { code: 'load-failed' });
    return { result: op === 'open' ? { url: args.url, origin: 'https://ok.example', title: 'OK' } : { url: 'https://ok.example/', title: 'OK', text: 'ok text', method: 'body' } };
  };
  const web = createBrowserWeb({ invoke, now: () => t });
  const r = await web.fetchMany({ urls: ['https://broken.example/', 'https://slow.example/', 'https://ok.example/'], taskId: 't6' });
  assert.deepEqual(r.docs.map(d => d.code ?? 'doc'), ['load-failed', 'doc', 'budget']);
});
