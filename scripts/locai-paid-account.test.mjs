// v6.8.8.9 session 2, Gate F: every brain's use kept in the launcher (scripts/locai-paid-account.mjs). Pure functions over made-up
// rows and a fixed local clock; the log over a temp folder; the routes over a real loopback server with the launcher's own guard and
// body reader (scripts/locai-local-services.mjs guardRequest, readBoundedJson: a stand-in obeys the real gate, house rule 22); the
// local worker's finished reply reaching the use sink through the real createQwenService stream. No model, no network beyond
// loopback, no clock but the ones given. $0.
// Proves: cleanPaidRow and cleanLocalRow keep numbers and ids only (no text), default what, never in the future, null with no model;
//   paidUseOf and localUseOf total today and this month on the Mac's clock, an unpriced call counted apart, a probe's asks apart;
//   the log appends one line per row, reads it back, skips a damaged line, keeps 60 days and writes mode 600; the routes
//   (GET /tai/use/brains, GET /tai/use/paid/rows, POST /tai/use/paid, /tai/use/local) answer, refuse a request without the client
//   header (403), a GET where POST is needed (405), a row with no model (422) and an oversized one (413); the move of the browser's
//   rows happens once (the second is 409 and nothing is counted twice); a completed generate through the launcher's local stream
//   writes one local row (a probe's ask marked as one), a stream with no completion writes none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request as httpRequest } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cleanPaidRow, cleanLocalRow, paidUseOf, localUseOf, createBrainUseLog, createBrainUseService, BRAIN_USE_KEEP_DAYS, PAID_WHAT, LOCAL_WHAT } from './locai-paid-account.mjs';
import { guardRequest, readBoundedJson } from './locai-local-services.mjs';
import { createQwenService, QWEN_PROTOCOL } from './locai-qwen-service.mjs';

const DAY = 86_400_000, HOUR = 3_600_000;
const NOW = new Date(2031, 0, 15, 12, 0, 0).getTime();   // a made-up fixed local noon
const at = (m, d, h = 9) => new Date(2031, m, d, h, 0, 0).getTime();
const tmp = (p) => mkdtempSync(join(tmpdir(), p));

test('constants: sixty days kept; what a paid call and a local reply were for', () => {
  assert.equal(BRAIN_USE_KEEP_DAYS, 60); assert.deepEqual([...PAID_WHAT], ['answer', 'query', 'lesson', 'errand']); assert.deepEqual([...LOCAL_WHAT], ['turn', 'probe']);
});

test('cleanPaidRow: the model, dollars (null: no price), what it was for, the conversation id and the run; nothing else', () => {
  assert.deepEqual(cleanPaidRow({ at: NOW - HOUR, model: 'gemini-4-hydrogen', usd: 0.0123, what: 'query', conversation: 'conv:abc', run: 'r1', text: 'a private sentence', prompt: 'more words' }, NOW),
    { at: NOW - HOUR, model: 'gemini-4-hydrogen', usd: 0.0123, what: 'query', conversation: 'conv:abc', run: 'r1' }, 'no text field survives');
  assert.deepEqual(cleanPaidRow({ model: 'claude-sonnet-5-5' }, NOW), { at: NOW, model: 'claude-sonnet-5-5', usd: null, what: 'answer' }, 'a missing time is now, a missing price is null, what is an answer');
  assert.equal(cleanPaidRow({ model: 'm', usd: -1 }, NOW).usd, null, 'a negative price is no price'); assert.equal(cleanPaidRow({ model: 'm', usd: 0 }, NOW).usd, 0, 'free is a price');
  assert.equal(cleanPaidRow({ model: 'm', at: NOW + DAY }, NOW).at, NOW, 'never in the future'); assert.equal(cleanPaidRow({ model: 'm', at: NOW + 30_000 }, NOW).at, NOW + 30_000, 'a minute of clock slack');
  assert.equal(cleanPaidRow({ model: 'm', what: 'whatever' }, NOW).what, 'answer');
  for (const bad of [null, undefined, {}, { model: '' }, { model: 'has spaces' }, { model: 'x'.repeat(300) }, { model: 42 }, { usd: 1 }]) assert.equal(cleanPaidRow(bad, NOW), null, JSON.stringify(bad));
  assert.equal('conversation' in cleanPaidRow({ model: 'm', conversation: 'has spaces and words' }, NOW), false, 'a conversation is named by its id, never words');
});

test('cleanLocalRow: tokens as whole numbers, what it was for; nothing else', () => {
  assert.deepEqual(cleanLocalRow({ at: NOW, model: 'qwen3.5-4b', promptTokens: 60.4, cachedPromptTokens: 40, outputTokens: 7, what: 'probe', text: 'words' }, NOW), { at: NOW, model: 'qwen3.5-4b', promptTokens: 60, cachedPromptTokens: 40, outputTokens: 7, what: 'probe' });
  assert.deepEqual(cleanLocalRow({ model: 'q', promptTokens: -5, outputTokens: 'x' }, NOW), { at: NOW, model: 'q', promptTokens: 0, cachedPromptTokens: 0, outputTokens: 0, what: 'turn' }, 'bad counts are zero, what is a turn');
  assert.equal(cleanLocalRow({}, NOW), null); assert.equal(cleanLocalRow(null, NOW), null);
});

test('paidUseOf: today, this month and today by model on the Mac\'s clock; an unpriced call counted apart; a future row and an earlier month left out', () => {
  const rows = [
    { at: at(0, 15, 8), model: 'gemini-4-hydrogen', usd: 0.01, what: 'answer' }, { at: at(0, 15, 9), model: 'gemini-4-hydrogen', usd: 0.02, what: 'query' }, { at: at(0, 15, 10), model: 'claude-sonnet-5-5', usd: null, what: 'answer' },
    { at: at(0, 3, 9), model: 'claude-sonnet-5-5', usd: 0.5, what: 'lesson' },   // this month, not today
    { at: at(11, 30, 23), model: 'claude-sonnet-5-5', usd: 9, what: 'answer' },   // last month
    { at: at(0, 15, 18), model: 'gemini-4-hydrogen', usd: 4, what: 'answer' },   // later today than NOW: the future
  ];
  const u = paidUseOf(rows, NOW);
  assert.deepEqual(u.today, { calls: 3, usd: 0.03, unpriced: 1 }); assert.deepEqual(u.month, { calls: 4, usd: 0.53, unpriced: 1 });
  assert.deepEqual(u.todayByModel, [{ model: 'gemini-4-hydrogen', calls: 2, usd: 0.03, unpriced: 0 }, { model: 'claude-sonnet-5-5', calls: 1, usd: 0, unpriced: 1 }]);
  assert.deepEqual(paidUseOf([], NOW), { today: { calls: 0, usd: 0, unpriced: 0 }, month: { calls: 0, usd: 0, unpriced: 0 }, todayByModel: [] }); assert.deepEqual(paidUseOf(null, NOW).today.calls, 0);
  assert.equal(paidUseOf([{ at: at(0, 15, 8), model: 'm', usd: 0.1 }, { at: at(0, 15, 9), model: 'm', usd: 0.2 }], NOW).today.usd, 0.3, 'the sum is rounded to the millionth, not 0.30000000000000004');
});

test('localUseOf: turns and tokens today and this month; a probe\'s asks apart; $0', () => {
  const r = (when, extra = {}) => ({ at: when, model: 'qwen3.5-4b', promptTokens: 100, cachedPromptTokens: 60, outputTokens: 10, what: 'turn', ...extra });
  const u = localUseOf([r(at(0, 15, 8)), r(at(0, 15, 9)), r(at(0, 15, 10), { what: 'probe' }), r(at(0, 2, 9)), r(at(11, 31, 9)), r(at(0, 15, 20))], NOW);
  assert.deepEqual(u.today, { turns: 2, promptTokens: 200, cachedPromptTokens: 120, outputTokens: 20, probes: 1 });
  assert.deepEqual(u.month, { turns: 3, promptTokens: 300, cachedPromptTokens: 180, outputTokens: 30 }); assert.equal(u.usd, 0);
  assert.deepEqual(localUseOf(undefined, NOW).today, { turns: 0, promptTokens: 0, cachedPromptTokens: 0, outputTokens: 0, probes: 0 });
});

test('the log: a line per row, read back, a damaged line skipped, mode 600, a row with no model refused', () => {
  const dir = join(tmp('locai-use-'), 'paid'); let now = NOW;
  const log = createBrainUseLog({ dir, clean: cleanPaidRow, now: () => now });
  assert.deepEqual(log.rows(), [], 'nothing yet');
  assert.equal(log.append({ nope: 1 }), null); assert.equal(existsSync(log.file), false, 'a refused row writes nothing');
  const a = log.append({ at: NOW - 5 * HOUR, model: 'gemini-4-hydrogen', usd: 0.01 }), b = log.append({ at: NOW - HOUR, model: 'claude-sonnet-5-5', usd: 0.02, what: 'lesson' });
  assert.equal(a.model, 'gemini-4-hydrogen'); assert.deepEqual(log.rows().map((x) => x.model), ['gemini-4-hydrogen', 'claude-sonnet-5-5']);
  assert.equal(readFileSync(log.file, 'utf8').trim().split('\n').length, 2, 'one JSON line per row'); assert.equal(statSync(log.file).mode & 0o777, 0o600);
  writeFileSync(log.file, `${readFileSync(log.file, 'utf8')}{not json\n\n`);
  const again = createBrainUseLog({ dir, clean: cleanPaidRow, now: () => now });
  assert.deepEqual(again.rows().map((x) => x.model), ['gemini-4-hydrogen', 'claude-sonnet-5-5'], 'a damaged line is skipped, the rest read'); void b;
});

test('the log keeps sixty days: an older row is dropped when a later day writes, a newer one stays', () => {
  const dir = join(tmp('locai-use-'), 'local'); let now = NOW;
  const log = createBrainUseLog({ dir, clean: cleanLocalRow, now: () => now });
  log.append({ at: NOW - 70 * DAY, model: 'qwen3.5-4b', outputTokens: 1 }); log.append({ at: NOW - 59 * DAY, model: 'qwen3.5-4b', outputTokens: 2 });
  now = NOW + DAY;   // a new day: the prune runs on the first write of the day
  log.append({ at: NOW + DAY - HOUR, model: 'qwen3.5-4b', outputTokens: 3 });
  assert.deepEqual(log.rows().map((r) => r.outputTokens), [2, 3], 'the 70-day-old row is gone');
  assert.deepEqual(createBrainUseLog({ dir, clean: cleanLocalRow, now: () => now }).rows().map((r) => r.outputTokens), [2, 3], 'and gone from the file');
});

/* ── the routes, over a real loopback server with the launcher's own guard and reader ── */
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
async function serve(dir, now = () => NOW) {
  const svc = createBrainUseService({ dir, now, guardRequest, readBoundedJson });
  const server = createServer(async (req, res) => {
    const json = (code, body) => { if (!res.headersSent) res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json))) json(404, { error: 'not mine' });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body, headers = H) => { const r = await fetch(`${base}${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); return { code: r.status, body: await r.json() }; };
  return { svc, call, base, close: () => new Promise((r) => server.close(r)) };
}

test('routes: POST a paid row and a local row, then GET /tai/use/brains and /tai/use/paid/rows', async () => {
  const dir = tmp('locai-use-'), s = await serve(dir);
  try {
    let r = await s.call('POST', '/tai/use/paid', { row: { at: at(0, 15, 9), model: 'gemini-4-hydrogen', usd: 0.04, what: 'answer', conversation: 'c-1', text: 'never kept' } });
    assert.equal(r.code, 200); assert.equal(r.body.row.model, 'gemini-4-hydrogen'); assert.equal('text' in r.body.row, false);
    r = await s.call('POST', '/tai/use/local', { row: { at: at(0, 15, 10), model: 'qwen3.5-4b', promptTokens: 50, cachedPromptTokens: 30, outputTokens: 5, what: 'turn' } }); assert.equal(r.code, 200);
    r = await s.call('GET', '/tai/use/brains'); assert.equal(r.code, 200);
    assert.equal(r.body.at, NOW); assert.deepEqual(r.body.paid.today, { calls: 1, usd: 0.04, unpriced: 0 }); assert.deepEqual(r.body.local.today, { turns: 1, promptTokens: 50, cachedPromptTokens: 30, outputTokens: 5, probes: 0 }); assert.equal(r.body.moved, false);
    r = await s.call('GET', '/tai/use/paid/rows'); assert.equal(r.code, 200); assert.deepEqual(r.body.rows.map((x) => x.model), ['gemini-4-hydrogen']); assert.equal(r.body.moved, false);
    assert.equal(statSync(join(dir, 'paid', 'usage.jsonl')).isFile() && statSync(join(dir, 'local', 'usage.jsonl')).isFile(), true, 'one folder per brain');
  } finally { await s.close(); }
});

test('routes: the launcher\'s guard and the row checks', async () => {
  const s = await serve(tmp('locai-use-'));
  try {
    assert.equal((await s.call('GET', '/tai/use/brains', undefined, {})).code, 403, 'no client header: refused');
    assert.equal((await s.call('POST', '/tai/use/paid', { row: { model: 'm' } }, { 'Content-Type': 'application/json' })).code, 403);
    const foreign = await new Promise((resolve) => { const q = httpRequest(`${s.base}/tai/use/brains`, { headers: { ...H, Host: 'evil.example' } }, (res) => { res.resume(); resolve(res.statusCode); }); q.end(); });
    assert.equal(foreign, 403, 'a request that is not for a loopback host is refused');
    const wrongVerb = await fetch(`${s.base}/tai/use/paid`, { method: 'PUT', headers: H, body: '{}' }); assert.equal(wrongVerb.status, 405, 'a mutating route takes POST only');
    assert.equal((await s.call('POST', '/tai/use/paid', { row: {} })).code, 422); assert.equal((await s.call('POST', '/tai/use/local', { row: { model: 'bad model' } })).code, 422);
    assert.equal((await s.call('GET', '/tai/use/nothing')).code, 404); assert.equal((await s.call('POST', '/tai/use/nothing', {})).code, 404);
    assert.equal((await s.call('GET', '/tai/other')).code, 404, 'another path is not this service\'s');
    assert.equal((await s.call('GET', '/tai/use/paid/rows')).body.rows.length, 0, 'a refused row wrote nothing');
  } finally { await s.close(); }
});

test('routes: a body over the limit is 413, and the move\'s limit is wider than a row\'s', async () => {
  const s = await serve(tmp('locai-use-'));
  try {
    const huge = { row: { model: 'm', conversation: 'c', pad: 'x'.repeat(2 * 1024 * 1024 + 10) } };
    assert.equal((await s.call('POST', '/tai/use/paid/move', huge)).code, 413);
    const wide = { rows: Array.from({ length: 3000 }, (_, i) => ({ at: NOW - i * 1000, model: 'm', usd: 0.001, conversation: 'c'.repeat(100) })) };
    assert.ok(JSON.stringify(wide).length > 256 * 1024, 'wider than the default bound');
    const r = await s.call('POST', '/tai/use/paid/move', wide); assert.equal(r.code, 200); assert.equal(r.body.moved, 3000);
  } finally { await s.close(); }
});

test('the move happens once: the browser\'s rows are kept, the second move is 409 and nothing is counted twice', async () => {
  const dir = tmp('locai-use-'), s = await serve(dir);
  try {
    const rows = [{ at: at(0, 14, 9), model: 'gemini-4-hydrogen', usd: 0.01 }, { at: at(0, 15, 9), model: 'claude-sonnet-5-5', usd: 0.02, what: 'lesson' }, { at: at(0, 15, 10), model: 'bad model' }, 'junk'];
    await s.call('POST', '/tai/use/paid', { row: { at: at(0, 15, 9), model: 'claude-sonnet-5-5', usd: 0.02, what: 'lesson' } });   // one the launcher already holds
    let r = await s.call('POST', '/tai/use/paid/move', { rows });
    assert.equal(r.code, 200); assert.equal(r.body.moved, 1, 'the launcher\'s own row is not doubled, the bad ones are not kept');
    assert.equal(existsSync(join(dir, 'paid', 'moved-from-browser')), true, 'the marker file says it was done');
    r = await s.call('POST', '/tai/use/paid/move', { rows: [{ at: at(0, 15, 11), model: 'm', usd: 1 }] });
    assert.equal(r.code, 409); assert.deepEqual(r.body, { moved: 0, already: true });
    const after = await s.call('GET', '/tai/use/paid/rows'); assert.equal(after.body.rows.length, 2, 'nothing doubled, the second rows not added'); assert.equal(after.body.moved, true);
    assert.equal((await s.call('GET', '/tai/use/brains')).body.moved, true);
    // a fresh service over the same folder still knows (the marker is on disk)
    const s2 = await serve(dir); try { assert.equal((await s2.call('POST', '/tai/use/paid/move', { rows })).code, 409); } finally { await s2.close(); }
  } finally { await s.close(); }
});

/* ── the local worker's finished reply reaches the use sink through the real service's stream ── */
async function localStream(frames, requestId) {
  const root = process.cwd(), dir = tmp('locai-qwen-use-'), model = join(dir, 'model'); mkdirSync(model, { recursive: true });
  writeFileSync(join(model, 'config.json'), JSON.stringify({ model_type: 'qwen3_5', text_config: { num_hidden_layers: 32, hidden_size: 2560 }, quantization: { bits: 4, group_size: 64 } }));
  const children = [], rows = [];
  // the stand-in worker process prints its protocol line and waits; its /generate answer is the injected fetch
  const spawnImpl = () => { const c = spawn(process.execPath, ['-e', `console.log(JSON.stringify({ protocol: ${JSON.stringify(QWEN_PROTOCOL)}, port: 41999 })); setTimeout(() => {}, 20000);`], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); return c; };
  const text = frames.map((f) => JSON.stringify({ ...f, requestId })).join('\n') + '\n';
  const fetchImpl = async (url) => {
    if (String(url).endsWith('/generate')) {   // split in odd pieces so a line spans two reads
      const bytes = Buffer.from(text); const parts = [bytes.subarray(0, 17), bytes.subarray(17, 90), bytes.subarray(90)];
      return new Response(new ReadableStream({ start(c) { for (const p of parts) c.enqueue(new Uint8Array(p)); c.close(); } }), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    }
    return new Response('{}', { status: 404 });
  };
  const envValue = (k) => (k === 'LOCAI_QWEN_PYTHON' ? process.execPath : k === 'LOCAI_QWEN_MODEL_PATH' ? model : '');
  const svc = createQwenService({ selfRoot: root, envValue, platform: 'linux', spawnImpl, fetchImpl, now: () => NOW, loadTimeoutMs: 5000, autoRestart: false });
  svc.setUseSink((row) => rows.push(row));
  const server = createServer(async (req, res) => {
    const json = (c, b) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const launched = await fetch(`${base}/tai/local/launch`, { method: 'POST', headers: H, body: '{}' }); assert.equal(launched.status, 202);
    for (let i = 0; i < 400; i++) { await new Promise((r) => setTimeout(r, 10)); const st = await fetch(`${base}/tai/local/status`, { headers: H }).then((r) => r.json()).catch(() => ({})); if (st.owned && st.port !== null) break; }
    const r = await fetch(`${base}/tai/local/generate`, { method: 'POST', headers: H, body: JSON.stringify({ requestId, messages: [{ role: 'user', content: 'Say hi.' }], maxTokens: 20 }) });
    const body = await r.text();
    return { rows, status: r.status, body };
  } finally { svc.shutdown(); for (const c of children) c.kill(); await new Promise((r) => server.close(r)); }
}

test('a completed generate through the launcher\'s stream writes one local row with its tokens (a turn)', async () => {
  const out = await localStream([{ type: 'started' }, { type: 'text', text: 'Hi there.' }, { type: 'completed', metrics: { promptTokens: 61, cachedPromptTokens: 40, outputTokens: 7, completionMs: 3 } }], 'turn-qwen-1');
  assert.equal(out.status, 200); assert.match(out.body, /"completed"/, 'the browser still gets every frame');
  assert.equal(out.rows.length, 1, 'one row for one reply'); const row = out.rows[0];
  assert.deepEqual({ ...row, model: typeof row.model }, { at: NOW, model: 'string', promptTokens: 61, cachedPromptTokens: 40, outputTokens: 7, what: 'turn' });
  assert.equal(JSON.stringify(row).includes('Hi there'), false, 'numbers only');
});

test('a probe\'s ask (a request id from replay-qwen) is marked as a probe; a stream that never completes writes no row', async () => {
  const probe = await localStream([{ type: 'started' }, { type: 'text', text: 'Ok.' }, { type: 'completed', metrics: { promptTokens: 10, outputTokens: 2 } }], 'replay-qwen-s1-abc');
  assert.equal(probe.rows.length, 1); assert.equal(probe.rows[0].what, 'probe');
  const cut = await localStream([{ type: 'started' }, { type: 'text', text: 'Half an answ' }], 'turn-qwen-2');
  assert.equal(cut.rows.length, 0, 'no completed frame, no row');
});

test('the launcher wires it: /tai/use/* is answered by createTaiServices and keeps its rows in LOCAI_TAI_USE_DIR', async () => {
  const { createTaiServices } = await import('./locai-tai-services.mjs');
  const dir = tmp('locai-use-wired-'), env = { LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_USE_DIR: dir };
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k) => env[k], platform: 'linux', now: () => NOW });
  const server = createServer(async (req, res) => { const json = (c, b) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {}); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const post = await fetch(`${base}/tai/use/paid`, { method: 'POST', headers: H, body: JSON.stringify({ row: { at: at(0, 15, 9), model: 'gemini-4-hydrogen', usd: 0.03 } }) }); assert.equal(post.status, 200);
    const got = await fetch(`${base}/tai/use/brains`, { headers: H }).then((r) => r.json());
    assert.deepEqual(got.paid.today, { calls: 1, usd: 0.03, unpriced: 0 }); assert.equal(existsSync(join(dir, 'paid', 'usage.jsonl')), true, 'in the folder the env names');
    assert.equal((await fetch(`${base}/tai/use/brains`)).status, 403, 'behind the launcher\'s guard');
  } finally { await tai.native.shutdown(); await new Promise((r) => server.close(r)); }
});
