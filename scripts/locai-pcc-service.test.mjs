// v6.8.8.2 Gate A: the launcher's fm serve supervisor, its streaming client with receipts, and the 60-day usage log.
// Everything is injected: no real `fm`, no real network (the one local port check is a loopback connect). $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { callFacts, MESSAGE_CHARS, TOOL_ARGUMENTS_CHARS, MAX_TOOLS, MAX_TOOLS_CHARS, serveFlags, readBanner, backoffFor, learnThresholds, todayOf, createPccUsageLog, readChatStream, createPccService, RESTART_BACKOFF_MS, READY_TIMEOUT_MS, USAGE_KEEP_DAYS } from './locai-pcc-service.mjs';

const DAY = 86_400_000;
const tmp = (p) => mkdtempSync(join(tmpdir(), p));

test('serveFlags reads what fm serve --help offers', () => {
  const both = serveFlags('Usage: fm serve [options]\n  --port <n>   the port\n  --host <h>   the host\n');
  assert.equal(both.port, true); assert.equal(both.host, true); assert.equal(both.hostFlag, '--host');
  const none = serveFlags('Usage: fm serve\n  --verbose\n');
  assert.equal(none.port, false); assert.equal(none.host, false); assert.equal(none.hostFlag, null);
  const portOnly = serveFlags('  --port 1976');
  assert.equal(portOnly.port, true); assert.equal(portOnly.host, false);
  assert.equal(serveFlags(undefined).port, false);
});

test('readBanner: loopback url is loopback; a non-loopback host is not', () => {
  const ok = readBanner(['fm serve listening on http://127.0.0.1:8896']);
  assert.deepEqual(ok.url, { host: '127.0.0.1', port: 8896 }); 
  const said = readBanner(['Serving on http://localhost:1976 (loopback only)']);
  assert.equal(said.loopback, true); assert.equal(said.url.port, 1976);
  const lan = readBanner(['Serving on http://192.168.1.20:1976']);
  assert.equal(lan.loopback, false);
  assert.deepEqual(readBanner([]), { url: null, loopback: null });
});

test('backoffFor follows 1,2,5,15,30,60 s and is capped', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(backoffFor), [1000, 2000, 5000, 15_000, 30_000, 60_000]);
  assert.equal(backoffFor(6), 60_000); assert.equal(backoffFor(99), 60_000); assert.equal(backoffFor(-3), 1000);
  assert.equal(RESTART_BACKOFF_MS.at(-1), 60_000);
});

test('learnThresholds: medians over periods that began below the limit; resetAt groups periods', () => {
  const R1 = 9_000_000_000_000, R2 = R1 + DAY, base = 1_700_000_000_000;
  let t = base;
  const row = (appleState, resetAt) => ({ at: (t += 1000), ok: true, appleState, resetAt });
  const rows = [
    // period 1: approaching on the 3rd call, reached on the 5th
    row('below-limit', R1), row('below-limit', R1), row('approaching-limit', R1), row('approaching-limit', R1), row('limit-reached', R1),
    // period 2: approaching on the 2nd, reached on the 6th
    row('below-limit', R2), row('approaching-limit', R2), row('approaching-limit', R2), row('approaching-limit', R2), row('approaching-limit', R2), row('limit-reached', R2),
    // period 3 does not start below the limit: ignored
    row('approaching-limit', R2 + DAY), row('limit-reached', R2 + DAY),
  ];
  const l = learnThresholds(rows);
  assert.equal(l.periods, 3); assert.equal(l.learnedFrom, 2);
  assert.equal(l.approachingSamples, 2); assert.equal(l.reachedSamples, 2);
  assert.equal(l.beforeApproaching, 3); assert.equal(l.beforeReached, 6);   // medians of [3,2] and [5,6], rounded
  const none = learnThresholds([row('approaching-limit', R1), row('limit-reached', R1)]);
  assert.equal(none.learnedFrom, 0); assert.equal(none.beforeApproaching, null); assert.equal(none.beforeReached, null);
});

test('todayOf: calls today, answered, via, Apple\'s last state and the most recent change', () => {
  const now = new Date(2026, 10, 12, 15, 0, 0).getTime();
  const yesterday = new Date(2026, 10, 11, 10, 0, 0).getTime();
  const t1 = new Date(2026, 10, 12, 9, 0, 0).getTime(), t2 = new Date(2026, 10, 12, 10, 0, 0).getTime(), t3 = new Date(2026, 10, 12, 11, 0, 0).getTime(), t4 = new Date(2026, 10, 12, 12, 0, 0).getTime();
  const rows = [
    { at: yesterday, ok: true, via: 'serve', appleState: 'below-limit', resetAt: null },
    { at: t1, ok: true, via: 'serve', appleState: 'below-limit', resetAt: null },
    { at: t2, ok: false, via: 'shortcut', appleState: 'below-limit', resetAt: null },
    { at: t3, ok: true, via: 'serve', appleState: 'approaching-limit', resetAt: 5 },
    { at: t4, ok: true, via: 'serve', appleState: 'approaching-limit', resetAt: 5 },
  ];
  const t = todayOf(rows, now);
  assert.equal(t.calls, 4); assert.equal(t.answered, 3); assert.equal(t.viaServe, 3); assert.equal(t.viaShortcut, 1);
  assert.equal(t.appleState, 'approaching-limit'); assert.equal(t.appleStateAt, t4);
  assert.equal(t.lastChangedAt, t3, 'the most recent state change, not the latest row');
  assert.equal(t.resetAt, 5);
  const empty = todayOf([], now);
  assert.equal(empty.calls, 0); assert.equal(empty.appleState, null); assert.equal(empty.lastChangedAt, null);
});

test('v6.8.8.3 Gate E2: todayOf splits the day\'s calls into sleep\'s and the live turns\'; a row with no purpose is a live one', () => {
  const now = new Date(2026, 10, 28, 15, 0, 0).getTime(), at = (h) => new Date(2026, 10, 28, h, 0, 0).getTime();
  const rows = [{ at: at(1), ok: true, via: 'serve', purpose: 'sleep', appleState: 'below-limit' }, { at: at(2), ok: true, via: 'serve', purpose: 'sleep', appleState: 'below-limit' }, { at: at(3), ok: false, via: 'serve', purpose: 'sleep', appleState: 'approaching-limit' },
    { at: at(9), ok: true, via: 'serve', purpose: 'turn', appleState: 'approaching-limit' }, { at: at(10), ok: true, via: 'shortcut', appleState: 'approaching-limit' },
    { at: new Date(2026, 10, 27, 23, 0, 0).getTime(), ok: true, via: 'serve', purpose: 'sleep', appleState: 'below-limit' }];
  const t = todayOf(rows, now);
  assert.deepEqual([t.calls, t.sleepCalls, t.liveCalls], [5, 3, 2], 'yesterday\'s call is not today\'s');
  assert.equal(t.sleepCalls + t.liveCalls, t.calls);
  assert.deepEqual([todayOf([], now).sleepCalls, todayOf([], now).liveCalls], [0, 0]);
});

test('v6.8.8.4 B4: todayOf counts check-ups, probes and tests apart; liveCalls is only her conversation', () => {
  const now = new Date(2026, 10, 29, 15, 0, 0).getTime(), at = (h) => new Date(2026, 10, 29, h, 0, 0).getTime();
  const rows = [{ at: at(1), ok: true, via: 'serve', purpose: 'sleep' }, { at: at(2), ok: true, via: 'serve', purpose: 'checkup' }, { at: at(3), ok: true, via: 'serve', purpose: 'probe' }, { at: at(4), ok: false, via: 'serve', purpose: 'test' },
    { at: at(9), ok: true, via: 'serve', purpose: 'turn' }, { at: at(10), ok: true, via: 'shortcut' }, { at: at(11), ok: true, via: 'serve', purpose: 'escalation' }];
  const t = todayOf(rows, now);
  assert.deepEqual([t.calls, t.sleepCalls, t.checkCalls, t.liveCalls], [7, 1, 3, 3], 'check-up, probe and test are check calls; turn, escalation and a row with no purpose are conversation');
  assert.equal(t.sleepCalls + t.checkCalls + t.liveCalls, t.calls, 'every call is in exactly one bucket');
  const none = todayOf([], now); assert.deepEqual([none.checkCalls, none.liveCalls], [0, 0]);
});

test('v6.8.8.12 s2B: a call to read a new model\u2019s pages (purpose facts) keeps its purpose in the usage log and counts as a check, never as her conversation', async () => {
  const r = rig({ port: PORT, fetchImpl: okFetch(SSE) });
  await r.svc.start();
  await r.svc.chat({ messages: [{ role: 'user', content: 'pages about a model' }], model: 'pcc', purpose: 'facts' });
  assert.equal(r.svc.status().receipts.at(-1).purpose, 'facts');
  let rows = [];
  for (let i = 0; i < 40 && !rows.length; i++) { rows = r.svc.usage.rows(); if (!rows.length) await new Promise(res => setImmediate(res)); }
  assert.equal(rows[0]?.purpose, 'facts', 'the usage log keeps it');
  await r.svc.stop();
  const now = new Date(2026, 10, 28, 15, 0, 0).getTime();
  const t = todayOf([{ at: now - 1000, ok: true, via: 'serve', purpose: 'facts' }, { at: now - 500, ok: true, via: 'serve', purpose: 'turn' }], now);
  assert.deepEqual([t.calls, t.checkCalls, t.liveCalls, t.sleepCalls], [2, 1, 1, 0]);
});

test('usage log: append keeps only the clean fields; via defaults to serve', () => {
  const dir = tmp('pcc-log-');
  const now = 1_760_000_000_000;
  const log = createPccUsageLog({ dir, now: () => now });
  const clean = log.append({ ok: true, httpStatus: 200, appleState: 'below-limit', resetAt: 1234, prompt: 'SECRET PROMPT', text: 'SECRET REPLY', extra: 1 });
  assert.deepEqual(Object.keys(clean).sort(), ['appleState', 'at', 'httpStatus', 'ok', 'resetAt', 'via']);
  assert.equal(clean.via, 'serve'); assert.equal(clean.at, now);
  const bad = log.append({ ok: 'yes', httpStatus: 'x', appleState: 'weird', resetAt: 'soon', via: 'other', purpose: 'nonsense' });
  assert.equal(bad.ok, false); assert.equal(bad.httpStatus, null); assert.equal(bad.appleState, null); assert.equal(bad.resetAt, null); assert.equal(bad.via, 'serve'); assert.ok(!('purpose' in bad));
  assert.equal(log.append({ ok: true, via: 'shortcut', purpose: 'probe' }).purpose, 'probe');
  const rows = log.rows();
  assert.equal(rows.length, 3);
  assert.ok(!JSON.stringify(rows).includes('SECRET'));
});

test('usage log: rows older than 60 days are pruned', () => {
  assert.equal(USAGE_KEEP_DAYS, 60);
  const dir = tmp('pcc-prune-');
  const now = 1_760_000_000_000;
  mkdirSync(dir, { recursive: true });
  const old = { at: now - 61 * DAY, ok: true, httpStatus: 200, appleState: null, resetAt: null, via: 'serve' };
  const edge = { at: now - 59 * DAY, ok: true, httpStatus: 200, appleState: null, resetAt: null, via: 'serve' };
  writeFileSync(join(dir, 'usage.jsonl'), [old, edge].map(r => JSON.stringify(r)).join('\n') + '\n');
  const log = createPccUsageLog({ dir, now: () => now });
  assert.equal(log.rows().length, 2);
  log.append({ ok: true });
  const rows = log.rows();
  assert.equal(rows.length, 2, 'the 61-day row is gone, the 59-day row and the new one stay');
  assert.ok(rows.every(r => r.at >= now - 60 * DAY));
  assert.ok(rows.some(r => r.at === edge.at));
});

const sseBody = (pieces) => new ReadableStream({ start(c) { const enc = new TextEncoder(); for (const p of pieces) c.enqueue(enc.encode(p)); c.close(); } });
const chunk = (delta, finish = null) => `data: ${JSON.stringify({ choices: [{ delta, finish_reason: finish }] })}\n\n`;

test('readChatStream: content deltas split across reads concatenate; finish reason and [DONE] are seen', async () => {
  const full = chunk({ role: 'assistant' }) + chunk({ content: 'Hel' }) + chunk({ content: 'lo, ' }) + chunk({ content: 'world' }) + chunk({}, 'stop') + 'data: [DONE]\n\n';
  const cut = [7, 40, 90, 130];
  const pieces = []; let prev = 0;
  for (const c of cut) { pieces.push(full.slice(prev, c)); prev = c; }
  pieces.push(full.slice(prev));
  const got = [];
  const r = await readChatStream(sseBody(pieces), { onText: (t) => got.push(t) });
  assert.equal(got.join(''), 'Hello, world');
  assert.equal(r.finishReason, 'stop'); assert.equal(r.sawDone, true); assert.equal(r.toolCalls, 0);
  const tools = [];
  const t = await readChatStream(sseBody([chunk({ tool_calls: [{ function: { name: 'probe_time_of_day' } }] }, 'tool_calls'), 'data: [DONE]\n\n']), { onTool: (n) => tools.push(n) });
  assert.deepEqual(tools, ['probe_time_of_day']); assert.equal(t.toolCalls, 1); assert.equal(t.finishReason, 'tool_calls');
});

/* ── the supervisor, with fakes ── */
function fakeChild() {
  const c = new EventEmitter();
  Object.assign(c, { stdout: new PassThrough(), stderr: new PassThrough(), pid: 4242, exitCode: null, signalCode: null, signals: [], kill(s) { this.signals.push(s); return true; } });
  return c;
}
function rig({ proveOnStart, platform = 'darwin', fm = true, port = null, fetchImpl, readQuota = null, helpText = 'Usage: fm serve\n  --port <n>\n  --host <h>\n',
  checkContext = false, tty = false, env = {}, osascript = null, pidAlive = null } = {}) {
  const spawned = [], timers = [], scripts = [], killed = [], closedFds = [];
  const spawnImpl = (cmd, args, opts) => {
    const child = fakeChild();
    spawned.push({ cmd, args, child, stdin: opts?.stdio?.[0] });
    if (args.includes('--help')) setImmediate(() => { child.stdout.write(helpText); child.emit('exit', 0, null); });
    return child;
  };
  const setTimer = (fn, ms) => { const t = { fn, ms, cleared: false, unref() {} }; timers.push(t); return t; };
  const clearTimer = (t) => { if (t) t.cleared = true; };
  const fetches = [];
  const defaultFetch = async (url) => { fetches.push(url); if (String(url).endsWith('/health')) return new Response('ok', { status: 200 }); throw new Error(`unexpected ${url}`); };
  const fi = fetchImpl ? async (url, init) => { fetches.push(url); return fetchImpl(url, init); } : defaultFetch;
  const dir = tmp('pcc-svc-');
  const osa = async (script) => { scripts.push(script); return osascript ? osascript(script, { dir }) : { code: 1, stdout: '', stderr: 'no Terminal in tests' }; };
  const svc = createPccService({ selfRoot: dir, dir, platform, spawnImpl, fetchImpl: fi, setTimer, clearTimer, exists: () => fm, readQuota,
    envValue: (k) => (k === 'LOCAI_PCC_PORT' && port ? String(port) : env[k] ?? ''),
    checkContext, proveOnStart, openTty: () => { if (!tty) throw Object.assign(new Error('no tty'), { code: 'ENXIO' }); return 77; }, closeFd: (fd) => closedFds.push(fd),
    osascript: osa, osascriptSync: (script) => scripts.push(script), pidAlive: pidAlive ?? (() => false), killPid: (pid, sig) => killed.push([pid, sig]), procName: () => '/usr/bin/fm',
    sleep: () => new Promise(r => setImmediate(r)) });
  const serves = () => spawned.filter(s => !s.args.includes('--help'));
  return { svc, spawned, serves, timers, fetches, dir, scripts, killed, closedFds };
}
const PORT = 48_731;
const okFetch = (pieces, status = 200) => async (url) => {
  if (String(url).endsWith('/health')) return new Response('ok', { status: 200 });
  return new Response(sseBody(pieces), { status, headers: { 'content-type': 'text/event-stream' } });
};
const SSE = [chunk({ role: 'assistant' }), chunk({ content: 'The reply ' }), chunk({ content: 'is here.' }), chunk({}, 'stop'), 'data: [DONE]\n\n'];

test('not a Mac: unsupported, nothing spawned', async () => {
  const r = rig({ platform: 'linux' });
  const s = await r.svc.start();
  assert.equal(s.state, 'unsupported'); assert.equal(r.spawned.length, 0);
});

test('a Mac without fm: missing, nothing spawned', async () => {
  const r = rig({ fm: false });
  const s = await r.svc.start();
  assert.equal(s.state, 'missing'); assert.equal(r.spawned.length, 0);
});

test('fm present: --help is read, serve gets --port and our port, /health makes it ready; stop does not restart', async () => {
  const r = rig({ port: PORT });
  const s = await r.svc.start();
  assert.equal(s.state, 'ready'); assert.equal(s.port, PORT); assert.equal(s.flags.port, true);
  assert.deepEqual(r.spawned[0].args, ['serve', '--help']);
  const [serve] = r.serves();
  assert.equal(serve.args[0], 'serve');
  const i = serve.args.indexOf('--port');
  assert.ok(i > 0 && serve.args[i + 1] === String(PORT));
  assert.ok(r.fetches.some(u => u === `http://127.0.0.1:${PORT}/health`));
  assert.ok(!serve.args.includes('0.0.0.0'));
  const before = r.timers.filter(t => t.ms === 1000).length;
  const stopped = await r.svc.stop();
  assert.equal(stopped.state, 'stopped');
  assert.ok(serve.child.signals.includes('SIGTERM'));
  serve.child.exitCode = 0; serve.child.emit('exit', 0, null);
  assert.equal(r.svc.status().state, 'stopped');
  assert.equal(r.timers.filter(t => t.ms === 1000).length, before, 'no restart scheduled after stop');
});

test('the default port is 8896 when --port is offered and LOCAI_PCC_PORT is unset; fm default 1976 without --port', async () => {
  const a = rig({ port: 0 });
  const s = await a.svc.start();
  if (s.state === 'ready') { assert.equal(s.port, 8896); assert.ok(a.serves()[0].args.includes('8896')); await a.svc.stop(); }
  else assert.equal(s.state, 'port-clash', 'only a busy 8896 may stop it');
  const b = rig({ helpText: 'Usage: fm serve\n' });
  const sb = await b.svc.start();
  if (sb.state === 'ready') { assert.equal(sb.port, 1976); assert.ok(!b.serves()[0].args.includes('--port')); await b.svc.stop(); }
  else assert.equal(sb.state, 'port-clash');
});

test('a child that exits while wanted is restarted after the first backoff, 1000 ms', async () => {
  const r = rig({ port: PORT });
  await r.svc.start();
  const [serve] = r.serves();
  const before = r.timers.length;
  serve.child.exitCode = 1; serve.child.emit('exit', 1, null);
  const restart = r.timers.slice(before).find(t => t.ms === 1000);
  assert.ok(restart, 'a restart timer of 1000 ms');
  assert.equal(r.svc.status().state, 'restarting');
  await r.svc.stop();
});

test('chat: text streams through onText; the receipt has timings and sizes and never holds the prompt or reply', async () => {
  const r = rig({ port: PORT, fetchImpl: okFetch(SSE) });
  await r.svc.start();
  const PROMPT = 'Tell me about my secret garden zebra plan';
  const got = [];
  const { text, receipt } = await r.svc.chat({ messages: [{ role: 'system', content: 'Be brief.' }, { role: 'user', content: PROMPT }], onText: (t) => got.push(t), requestId: 'test-1' });
  assert.equal(text, 'The reply is here.'); assert.equal(got.join(''), text);
  assert.equal(receipt.ok, true); assert.equal(receipt.httpStatus, 200);
  assert.ok(Number.isFinite(receipt.firstTextMs) && Number.isFinite(receipt.totalMs));
  assert.equal(receipt.promptChars, 'Be brief.'.length + PROMPT.length); assert.equal(receipt.outputChars, text.length);
  assert.equal(receipt.finishReason, 'stop');
  const json = JSON.stringify(receipt);
  assert.ok(!json.includes(PROMPT) && !json.includes('The reply') && !json.includes('is here.'));
  assert.ok(!JSON.stringify(r.svc.status().receipts).includes(PROMPT));
  await r.svc.stop();
});

test('chat: a 413 is a failed receipt with the error body cut to 200 characters', async () => {
  const r = rig({ port: PORT, fetchImpl: async (url) => (String(url).endsWith('/health') ? new Response('ok') : new Response('x'.repeat(500), { status: 413 })) });
  await r.svc.start();
  const { receipt } = await r.svc.chat({ messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(receipt.ok, false); assert.equal(receipt.httpStatus, 413);
  assert.equal(receipt.error.code, 'http-413'); assert.ok(receipt.error.body.length <= 200 && receipt.error.body.length > 0);
  await r.svc.stop();
});

test('chat: a pcc call appends a usage row with Apple\'s state; a system call does not', async () => {
  const resetAtMs = 1_800_000_000_000;
  const r = rig({ port: PORT, fetchImpl: okFetch(SSE), readQuota: async () => ({ state: 'approaching-limit', resetAtMs }) });
  await r.svc.start();
  await r.svc.chat({ messages: [{ role: 'user', content: 'hi' }], model: 'pcc', purpose: 'test' });
  let rows = [];
  for (let i = 0; i < 40 && !rows.length; i++) { rows = r.svc.usage.rows(); if (!rows.length) await new Promise(res => setTimeout(res, 25)); }
  assert.equal(rows.length, 1);
  assert.equal(rows[0].appleState, 'approaching-limit'); assert.equal(rows[0].resetAt, resetAtMs);
  assert.equal(rows[0].via, 'serve'); assert.equal(rows[0].ok, true); assert.equal(rows[0].httpStatus, 200);
  await r.svc.chat({ messages: [{ role: 'user', content: 'hi' }], model: 'system' });
  await new Promise(res => setTimeout(res, 150));
  assert.equal(r.svc.usage.rows().length, 1, 'the on-device model spends no private-cloud call');
  await r.svc.stop();
});

test('chat: when not ready, not-running and no fetch', async () => {
  const r = rig({ port: PORT });
  const { receipt } = await r.svc.chat({ messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(receipt.ok, false); assert.equal(receipt.error.code, 'not-running');
  assert.equal(r.fetches.length, 0);
});

/* ── A1b: where fm serve runs (Ty, 11-25) ── */
const REFUSED_503 = "Model 'pcc' is unavailable: Private Cloud Compute is not available in this context. Please use the Terminal app.";
/** A fetch for fm serve: /health answers; a pcc call answers or is refused per `refuse(callNumber)`; system always answers. */
const routeFetch = (refuse) => { let n = 0; return async (url, init) => {
  if (String(url).endsWith('/health')) return new Response('ok', { status: 200 });
  const body = JSON.parse(init.body);
  if (body.model === 'pcc' && refuse(++n)) return new Response(JSON.stringify({ error: { message: REFUSED_503 } }), { status: 503 });
  return new Response(sseBody(SSE), { status: 200, headers: { 'content-type': 'text/event-stream' } });
}; };

test('isContextRefusal reads fm\'s 503, not any 503', async () => {
  const { isContextRefusal } = await import('./locai-pcc-service.mjs');
  assert.equal(isContextRefusal({ httpStatus: 503, error: { body: REFUSED_503 } }), true);
  assert.equal(isContextRefusal({ httpStatus: 503, error: { body: 'busy' } }), false);
  assert.equal(isContextRefusal({ httpStatus: 500, error: { body: REFUSED_503 } }), false);
});

test('tty route: fm serve\'s stdin is the launcher\'s own terminal, output still piped; one tiny pcc call proves it', async () => {
  const r = rig({ proveOnStart: true, port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(() => false) });
  const s = await r.svc.start();
  assert.equal(s.state, 'ready'); assert.equal(s.route, 'tty');
  const [serve] = r.serves();
  assert.equal(serve.stdin, 77, 'the real /dev/tty descriptor, opened by the launcher'); assert.deepEqual(r.closedFds, [77], 'the launcher closes its copy');
  assert.equal(s.pccCheck.available, true); assert.equal(s.pccCheck.via, 'tty');
  assert.deepEqual(s.pccCheck.tried.map(t => [t.route, t.code]), [['tty', 'ok']]);
  const pccCalls = r.fetches.filter(u => String(u).endsWith('/v1/chat/completions'));
  assert.equal(pccCalls.length, 1, 'exactly one check call');
  assert.equal(r.svc.status().receipts.at(-1).purpose, 'prove', 'the proving call is its own purpose, never a check');
  assert.match(s.routeLine, /LocAI's own Terminal session/);
  assert.equal(r.scripts.length, 0, 'no Terminal window when the tty route works');
  await r.svc.stop();
});

test('no controlling terminal: the tty route is skipped (no spawn with ignore stdin pretending to be one)', async () => {
  const r = rig({ port: PORT, checkContext: true, tty: false, env: { CI: '1' }, fetchImpl: routeFetch(() => false) });
  const s = await r.svc.start();
  assert.equal(s.route, 'plain'); assert.equal(r.serves().length, 1); assert.equal(r.serves()[0].stdin, 'ignore');
  assert.deepEqual(s.pccCheck.tried.map(t => t.code), ['no-terminal']);
  assert.equal(s.pccCheck.available, null, 'nothing was refused, so nothing is claimed');
  assert.equal(r.scripts.length, 0, 'never a Terminal window under CI');
  await r.svc.stop();
});

test('tty refused with "not available in this context": a minimised "LocAI private cloud" window, its PID used and stopped on quit', async () => {
  const { WINDOW_TITLE } = await import('./locai-pcc-service.mjs');
  let alive = true;
  const r = rig({ proveOnStart: true, port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(n => n === 1), pidAlive: (pid) => pid === 5150 && alive,
    osascript: async (script, { dir }) => { if (/do script/.test(script)) { writeFileSync(join(dir, 'terminal.pid'), '5150\n'); return { code: 0, stdout: '321', stderr: '' }; } return { code: 0, stdout: 'true', stderr: '' }; } });
  const s = await r.svc.start();
  assert.equal(s.state, 'ready'); assert.equal(s.route, 'window');
  assert.deepEqual(s.pccCheck.tried.map(t => [t.route, t.code]), [['tty', 'not-in-this-context'], ['window', 'ok']]);
  assert.equal(s.pccCheck.available, true); assert.equal(s.pid, 5150); assert.deepEqual(s.window, { title: WINDOW_TITLE, id: 321, pid: 5150 });
  assert.ok(r.serves()[0].child.signals.includes('SIGTERM'), 'the refused tty child is stopped first');
  const open = r.scripts.find(x => /do script/.test(x));
  assert.ok(open.includes(`"${WINDOW_TITLE}"`) && /miniaturized/.test(open) && /exec '\/usr\/bin\/fm' 'serve' '--port' '48731'/.test(open) && /echo \$\$ >/.test(open));
  assert.match(s.routeLine, /Closing that window turns the private cloud off/);
  r.svc.shutdown();
  assert.deepEqual(r.killed, [[5150, 'SIGKILL']]);
  assert.ok(r.scripts.some(x => /close window id 321/.test(x)), 'its window is closed on quit');
});

test('window closed by Ty: the private cloud is off and not reopened until Restart', async () => {
  let alive = true, windowOpen = true;
  const r = rig({ proveOnStart: true, port: PORT, checkContext: true, tty: false, fetchImpl: routeFetch(() => false), pidAlive: (pid) => pid === 5150 && alive,
    osascript: async (script, { dir }) => { if (/do script/.test(script)) { writeFileSync(join(dir, 'terminal.pid'), '5150'); return { code: 0, stdout: '321' }; } if (/exists window/.test(script)) return { code: 0, stdout: String(windowOpen) }; return { code: 0, stdout: '' }; } });
  const s = await r.svc.start();
  assert.equal(s.route, 'window'); assert.deepEqual(s.pccCheck.tried.map(t => t.code), ['no-terminal', 'ok']);
  alive = false; windowOpen = false;
  const watch = r.timers.filter(t => t.ms === 2000 && !t.cleared).at(-1);
  const before = r.timers.length;
  await watch.fn();
  const st = r.svc.status();
  assert.equal(st.state, 'window-closed'); assert.match(st.reason, /window was closed.*private cloud is off.*Restart/);
  assert.equal(r.timers.slice(before).filter(t => RESTART_BACKOFF_MS.includes(t.ms)).length, 0, 'no restart behind Ty\'s back');
});

test('window refused (Automation not allowed) and tty refused: plain fm serve, unavailable, the shortcut lane stays', async () => {
  const r = rig({ proveOnStart: true, port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(() => true),
    osascript: async () => ({ code: 1, stdout: '', stderr: 'execution error: Not authorized to send Apple events to Terminal. (-1743)' }) });
  const s = await r.svc.start();
  assert.equal(s.state, 'ready'); assert.equal(s.route, 'plain');
  assert.deepEqual(s.pccCheck.tried.map(t => [t.route, t.code]), [['tty', 'not-in-this-context'], ['window', 'automation-refused']]);
  assert.equal(s.pccCheck.available, false);
  assert.match(s.routeLine, /TAI Cloud/);
  assert.equal(r.serves().at(-1).stdin, 'ignore');
  await r.svc.stop();
});

/* ── routes ── */
async function call(svc, method, path, body, headers = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' }, res = {}) {
  const req = Object.assign(new EventEmitter(), { method, headers });
  let out;
  const done = svc.handle(new URL(`http://127.0.0.1${path}`), req, (code, b) => { out = { code, body: b }; }, res);
  if (method === 'POST') { req.emit('data', Buffer.from(JSON.stringify(body ?? {}))); req.emit('end'); }
  assert.equal(await done, true);
  return out;
}

test('routes: status answers; the client header is required; the usage route logs a shortcut call and refuses anything else', async () => {
  const r = rig();
  const st = await call(r.svc, 'GET', '/tai/pcc/status');
  assert.equal(st.code, 200); assert.equal(st.body.state, 'stopped');
  const denied = await call(r.svc, 'GET', '/tai/pcc/status', null, { host: '127.0.0.1:5173' });
  assert.equal(denied.code, 403);
  const used = await call(r.svc, 'POST', '/tai/pcc/usage', { via: 'shortcut', ok: false });
  assert.equal(used.code, 200); assert.equal(used.body.row.via, 'shortcut'); assert.equal(used.body.row.ok, false);
  const rows = r.svc.usage.rows();
  assert.equal(rows.length, 1); assert.equal(rows[0].via, 'shortcut');
  const bad = await call(r.svc, 'POST', '/tai/pcc/usage', { via: 'serve' });
  assert.equal(bad.code, 422);
  assert.equal(r.svc.usage.rows().length, 1, 'a refused note writes nothing');
  const q = await call(r.svc, 'GET', '/tai/pcc/quota');
  assert.equal(q.code, 200);
});

/* ── v6.8.8.2 Gate B: the deep seat's route ── */
test('fitMessages: the system message and Ty\'s turn stay; the oldest turns go first; a lone answer at the front goes too', async () => {
  const { fitMessages } = await import('./locai-pcc-service.mjs');
  const m = (role, n, c = 'x') => ({ role, content: c.repeat(n) });
  const all = [m('system', 100), m('user', 200, 'a'), m('assistant', 200, 'b'), m('user', 200, 'c'), m('assistant', 200, 'd'), m('user', 50, 'e')];
  const f = fitMessages(all, 600);
  assert.deepEqual(f.messages.map(x => x.content[0]), ['x', 'c', 'd', 'e']); assert.equal(f.dropped, 2); assert.ok(f.chars <= 600);
  assert.deepEqual(fitMessages(all, 10_000).messages.length, 6);
  assert.equal(fitMessages([m('system', 500), m('user', 200)], 600), null, 'over budget even without earlier turns');
});

test('generate: Qwen\'s stream from the private cloud (started with fm serve\'s identity, text, metrics, completed); refused when not ready', async () => {
  const { PCC_IDENTITY } = await import('./locai-pcc-service.mjs');
  const notReady = rig({ port: PORT });
  const res0 = Object.assign(new EventEmitter(), { writeHead() {}, write() {}, end() {}, flushHeaders() {}, writableEnded: false, destroyed: false });
  const out0 = await call(notReady.svc, 'POST', '/tai/pcc/generate', { requestId: 'g0', messages: [{ role: 'user', content: 'hi' }] }, undefined, res0);
  assert.equal(out0.code, 503); assert.equal(out0.body.code, 'not-running');
  const r = rig({ port: PORT, fetchImpl: okFetch(SSE) });
  await r.svc.start();
  const lines = [];
  const res = Object.assign(new EventEmitter(), { writeHead() {}, flushHeaders() {}, write(s) { lines.push(...String(s).split('\n').filter(Boolean).map(l => JSON.parse(l))); }, end() { this.writableEnded = true; }, writableEnded: false, destroyed: false });
  await call(r.svc, 'POST', '/tai/pcc/generate', { requestId: 'g1', messages: [{ role: 'system', content: 'Be brief.' }, { role: 'user', content: 'Ty asks: why?' }], maxTokens: 300 }, undefined, res);
  assert.deepEqual(lines.map(l => l.type), ['started', 'text', 'text', 'metrics', 'completed']);
  assert.ok(lines.every(l => l.requestId === 'g1'));
  assert.deepEqual(lines[0].identity, PCC_IDENTITY);
  assert.equal(lines.filter(l => l.type === 'text').map(l => l.text).join(''), 'The reply is here.');
  assert.equal(r.svc.status().receipts.at(-1).purpose, 'turn', 'the receipt and usage log count it as a turn');
  await r.svc.stop();
});

test('6C K5: generate\'s 503 refusals (not-running, pcc-unavailable) keep a receipt, and receipts() hands out a copy', async () => {
  const sink = () => Object.assign(new EventEmitter(), { writeHead() {}, flushHeaders() {}, write() {}, end() {}, writableEnded: false, destroyed: false });
  const ask = { requestId: 'k5-refused', purpose: 'turn', messages: [{ role: 'user', content: 'hi' }] };
  // not ready: refused as not-running, kept
  const down = rig({ port: PORT });
  const out0 = await call(down.svc, 'POST', '/tai/pcc/generate', ask, undefined, sink());
  assert.equal(out0.code, 503); assert.equal(out0.body.code, 'not-running');
  const kept0 = down.svc.receipts();
  assert.equal(kept0.length, 1); assert.equal(down.fetches.length, 0, 'nothing reached Apple');
  assert.deepEqual([kept0[0].id, kept0[0].ok, kept0[0].purpose, kept0[0].httpStatus, kept0[0].bytes, kept0[0].totalMs, kept0[0].error], ['k5-refused', false, 'turn', null, 0, 0, { code: 'not-running', body: '' }]);
  // ready but the private cloud is refused in this context: refused as pcc-unavailable, kept
  const noPcc = rig({ proveOnStart: true, port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(() => true), osascript: async () => ({ code: 1, stdout: '', stderr: 'execution error: Not authorized to send Apple events to Terminal. (-1743)' }) });
  const s = await noPcc.svc.start();
  assert.equal(s.state, 'ready'); assert.equal(s.pccCheck.available, false);
  const out1 = await call(noPcc.svc, 'POST', '/tai/pcc/generate', { ...ask, requestId: 'k5-nopcc', purpose: 'not-a-purpose' }, undefined, sink());
  assert.equal(out1.code, 503); assert.equal(out1.body.code, 'pcc-unavailable');
  const kept1 = noPcc.svc.receipts().filter(r => r.id === 'k5-nopcc');
  assert.equal(kept1.length, 1); assert.deepEqual([kept1[0].ok, kept1[0].purpose, kept1[0].httpStatus, kept1[0].bytes, kept1[0].error], [false, 'turn', null, 0, { code: 'pcc-unavailable', body: '' }], 'a purpose it does not know reads as turn');
  // receipts() is a copy: changing what it returned changes nothing inside the service
  const copy = down.svc.receipts();
  copy[0].ok = true; copy[0].error.code = 'changed'; copy.length = 0;
  const again = down.svc.receipts();
  assert.equal(again.length, 1); assert.equal(again[0].ok, false); assert.equal(down.svc.receipts()[0].id, 'k5-refused');
  await noPcc.svc.stop();
});

/* ── v6.8.8.2 after Gate B: pictures (B6) and the prompt budget (B8) ── */
test('withImage: the picture goes beside the text of the LAST user message; without a picture or a user message nothing changes', async () => {
  const { withImage } = await import('./locai-pcc-service.mjs');
  const image = { mime: 'image/png', base64: 'AAAA' };
  const msgs = [{ role: 'system', content: 'Be brief.' }, { role: 'user', content: 'first' }, { role: 'assistant', content: 'ok' }, { role: 'user', content: 'What is this?' }];
  const out = withImage(msgs, image);
  assert.deepEqual(out[3].content, [{ type: 'text', text: 'What is this?' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }]);
  assert.deepEqual(out.slice(0, 3), msgs.slice(0, 3), 'earlier messages are untouched');
  assert.equal(typeof msgs[3].content, 'string', 'the input is not changed');
  assert.equal(withImage(msgs, null), msgs); assert.equal(withImage(msgs, undefined), msgs);
  const noUser = [{ role: 'system', content: 's' }, { role: 'assistant', content: 'a' }];
  assert.equal(withImage(noUser, image), noUser);
  assert.equal(withImage([{ role: 'user', content: 'x' }], { mime: 'image/jpeg', base64: 'BBBB' })[0].content[1].image_url.url, 'data:image/jpeg;base64,BBBB');
});

test('the prompt budget is 64,000 characters (B8, Ty 11-25): a 40,000-character turn fits, 64,001 does not', async () => {
  const { PCC_PROMPT_BUDGET_CHARS, fitMessages } = await import('./locai-pcc-service.mjs');
  assert.equal(PCC_PROMPT_BUDGET_CHARS, 64_000);
  const big = (n) => [{ role: 'system', content: 's' }, { role: 'user', content: 'x'.repeat(n) }];
  assert.ok(fitMessages(big(40_000), PCC_PROMPT_BUDGET_CHARS));
  assert.equal(fitMessages(big(PCC_PROMPT_BUDGET_CHARS + 1), PCC_PROMPT_BUDGET_CHARS), null);
  const r = rig();
  assert.equal((await call(r.svc, 'GET', '/tai/pcc/status')).body.promptBudgetChars, 64_000, 'status reports it');
});

test('capability route: a verdict word is stored and /tai/pcc/status reports it as image; anything else is refused and changes nothing', async () => {
  const r = rig();
  assert.equal((await call(r.svc, 'GET', '/tai/pcc/status')).body.image, null, 'nothing recorded yet');
  for (const verdict of ['taken', 'ignored', 'refused']) {
    const w = await call(r.svc, 'POST', '/tai/pcc/capability', { image: verdict });
    assert.equal(w.code, 200); assert.deepEqual(w.body, { ok: true, image: verdict });
    assert.equal((await call(r.svc, 'GET', '/tai/pcc/status')).body.image, verdict);
  }
  const bad = await call(r.svc, 'POST', '/tai/pcc/capability', { image: 'maybe' });
  assert.equal(bad.code, 422); assert.match(bad.body.error, /taken, ignored, refused/);
  assert.equal((await call(r.svc, 'GET', '/tai/pcc/status')).body.image, 'refused', 'a refused write keeps the last verdict');
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/capability', {})).code, 422);
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/capability', { image: 'taken' }, { host: '127.0.0.1:5173' })).code, 403, 'the client header is required');
  // It survives a new service on the same folder (kept on this Mac).
  const again = createPccService({ selfRoot: r.dir, dir: r.dir, platform: 'darwin', exists: () => true, spawnImpl: () => fakeChild(), fetchImpl: async () => new Response('ok'), setTimer: () => ({ unref() {} }), clearTimer() {} });
  assert.equal(again.status().image, 'refused');
});

/* ── v6.8.8.7 session 1, Gate P: what the private cloud really said ── */
const toolDelta = (tool_calls, finish = null) => chunk({ tool_calls }, finish);
const sink = () => { const lines = []; const res = Object.assign(new EventEmitter(), { writeHead() {}, flushHeaders() {}, write(s) { lines.push(...String(s).split('\n').filter(Boolean).map(l => JSON.parse(l))); }, end() { this.writableEnded = true; }, writableEnded: false, destroyed: false }); return { res, lines }; };

test('P1 readChatStream: the first line that is not a chat chunk is kept as the problem (a data: line or a bare JSON line); chunks count only chat chunks', async () => {
  const sse = await readChatStream(sseBody([chunk({ content: 'Hi' }), 'data: {"error":{"message":"The model is   busy\\nright now","type":"overloaded"}}\n\n', 'data: {"error":{"message":"a second error","type":"other"}}\n\n']));
  assert.deepEqual(sse.problem, { code: 'overloaded', message: 'The model is busy right now' }, 'Apple\'s error object on a data: line: its type and its message with whitespace collapsed');
  assert.equal(sse.chunks, 1, 'only the real chat chunk is counted');
  assert.equal(sse.finishReason, null); assert.equal(sse.sawDone, false);
  const bare = await readChatStream(sseBody(['{"error":{"message":"No capacity","code":"capacity"}}\n']));
  assert.deepEqual(bare.problem, { code: 'capacity', message: 'No capacity' }, 'a bare JSON line (no data: prefix) is read too, the code over the type');
  assert.equal(bare.chunks, 0);
  const long = await readChatStream(sseBody([`data: ${JSON.stringify({ error: { message: 'w'.repeat(500), type: 't' } })}\n\n`]));
  assert.equal(MESSAGE_CHARS, 200); assert.equal(long.problem.message.length, 200, 'the message is bounded to 200 characters');
  const good = await readChatStream(sseBody([chunk({ content: 'ok' }, 'stop'), 'data: [DONE]\n\n']));
  assert.equal(good.problem, null, 'a clean stream has no problem');
});

test('P1 readChatStream: head is the first 200 characters of what arrived when nothing parses', async () => {
  const none = await readChatStream(sseBody(['Service temporarily unavailable, please try again\n', '<html>' + 'z'.repeat(400) + '</html>\n']));
  assert.equal(none.problem, null, 'lines that are not JSON are not a problem object');
  assert.equal(none.chunks, 0);
  assert.equal(none.head.length, 200, 'bounded to 200');
  assert.ok(none.head.startsWith('Service temporarily unavailable, please try again <html>'), 'the lines in order, joined by a space');
  assert.equal((await readChatStream(sseBody([]))).head, '', 'nothing arrived: empty');
});

/** Starts a ready service whose chat reply is the given pieces; returns what its chat() made of them. */
async function chatOver(pieces, opts = {}) {
  const r = rig({ port: PORT, fetchImpl: okFetch(pieces) });
  await r.svc.start();
  const tools = [], out = await r.svc.chat({ messages: [{ role: 'user', content: 'hi' }], requestId: 'p1', onTool: (n, a) => tools.push([n, a]), ...opts });
  await r.svc.stop();
  return { ...out, tools };
}

test('P1 chat: with no [DONE] and no finish reason, Apple\'s error object is apple-error with its code; nothing readable is stream-ended-early with the head; text alone is stream-ended-early with an empty body', async () => {
  const withProblem = await chatOver([chunk({ content: 'Part of an ans' }), 'data: {"error":{"message":"Apple stopped this one","type":"server_error"}}\n\n']);
  assert.equal(withProblem.receipt.ok, false);
  assert.deepEqual(withProblem.receipt.error, { code: 'apple-error', body: 'Apple stopped this one', apple: 'server_error' }, 'Apple\'s message and its code, even though text had arrived');
  const noText = await chatOver(['Gateway timeout upstream\n']);
  assert.deepEqual(noText.receipt.error, { code: 'stream-ended-early', body: 'Gateway timeout upstream' }, 'no text and no problem: the head of what arrived, and no apple code');
  const textOnly = await chatOver([chunk({ content: 'Some words' })]);
  assert.deepEqual(textOnly.receipt.error, { code: 'stream-ended-early', body: '' }, 'text arrived and Apple said nothing: empty, never the head of the answer itself');
  assert.ok(!JSON.stringify(textOnly.receipt).includes('Some words'), 'the reply text is not in the receipt');
  const ok = await chatOver(SSE);
  assert.equal(ok.receipt.ok, true); assert.equal(ok.receipt.error, null, 'an answered call has no error');
});

test('F1 chat: an error object is not ok even when [DONE] or a finish reason came after it; Apple\'s message and code are kept', async () => {
  const err = 'data: {"error":{"message":"Made-up capacity trouble","type":"busy"}}\n\n';
  const afterDone = await chatOver([chunk({ content: 'Half' }), err, 'data: [DONE]\n\n']);
  assert.equal(afterDone.receipt.ok, false, '[DONE] after an error object does not make the call ok');
  assert.deepEqual(afterDone.receipt.error, { code: 'apple-error', body: 'Made-up capacity trouble', apple: 'busy' });
  const afterFinish = await chatOver([chunk({ content: 'Half' }), err, chunk({}, 'stop')]);
  assert.equal(afterFinish.receipt.ok, false, 'a finish reason after an error object does not make the call ok');
  assert.equal(afterFinish.receipt.finishReason, 'stop', 'the finish reason is still reported');
  assert.deepEqual(afterFinish.receipt.error, { code: 'apple-error', body: 'Made-up capacity trouble', apple: 'busy' });
  const bare = await chatOver(['{"status":"overloaded"}\n', 'data: [DONE]\n\n']);
  assert.equal(bare.receipt.ok, false, 'a JSON object with no error message is still not a chat chunk');
  assert.equal(bare.receipt.error.code, 'apple-error');
  assert.equal(bare.receipt.error.body, '{"status":"overloaded"}', 'with no message and no text, the head of what arrived');
  assert.deepEqual(callFacts(afterDone.receipt).message, 'Made-up capacity trouble', 'callFacts carries the message of that receipt');
});

test('F1 chat: a usage-only chunk (empty choices, or object chat.completion.chunk) followed by [DONE] is a chunk, not a problem; the call stays ok', async () => {
  const usage = `data: ${JSON.stringify({ object: 'chat.completion.chunk', choices: [], usage: { prompt_tokens: 3, completion_tokens: 2 } })}\n\n`;
  const noChoices = `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 3 } })}\n\n`;
  const a = await chatOver([chunk({ content: 'Fine' }), chunk({}, 'stop'), usage, 'data: [DONE]\n\n']);
  assert.equal(a.receipt.ok, true); assert.equal(a.receipt.error, null, 'object chat.completion.chunk with no choices is no problem');
  const b = await chatOver([chunk({ content: 'Fine' }), noChoices, 'data: [DONE]\n\n']);
  assert.equal(b.receipt.ok, true); assert.equal(b.receipt.error, null, 'a chunk with empty choices is no problem');
  assert.equal(b.text, 'Fine');
});

test('F1 the chat route sends type error (not done) with apple-error and Apple\'s message for an error object followed by [DONE]', async () => {
  const r = rig({ port: PORT, fetchImpl: okFetch([chunk({ content: 'Half' }), 'data: {"error":{"message":"Made-up route trouble","type":"busy"}}\n\n', 'data: [DONE]\n\n']) });
  await r.svc.start();
  const { res, lines } = sink();
  await call(r.svc, 'POST', '/tai/pcc/chat', { requestId: 'f1-route', messages: [{ role: 'user', content: 'hi' }] }, undefined, res);
  await r.svc.stop();
  assert.equal(lines.some(l => l.type === 'done'), false, 'no done line');
  const last = lines.at(-1);
  assert.equal(last.type, 'error'); assert.equal(last.code, 'apple-error'); assert.equal(last.message, 'Made-up route trouble');
  assert.equal(last.call.message, 'Made-up route trouble', 'the call facts carry it too');
});

test('P1 callFacts: message is what the receipt\'s error body said, only for a failed receipt with a body', async () => {
  const { receipt } = await chatOver(['data: {"error":{"message":"  Apple said this  "}}\n\n']);
  assert.equal(callFacts(receipt).message, 'Apple said this', 'a failed receipt\'s body, trimmed');
  assert.equal('message' in callFacts({ ok: false, error: { code: 'x', body: '' } }), false, 'an empty body says nothing');
  assert.equal('message' in callFacts({ ok: true, error: { code: 'x', body: 'stale' } }), false, 'an answered receipt says nothing');
});

test('P2 readChatStream: a tool call\'s arguments are gathered by index across pieces and sent once, whole, when the stream finishes', async () => {
  const calls = [];
  const s = await readChatStream(sseBody([
    toolDelta([{ index: 0, id: 'c1', function: { name: 'probe_time_of_day', arguments: '{"zo' } }, { index: 1, function: { name: 'second_tool', arguments: '{"a":' } }]),
    toolDelta([{ index: 1, function: { arguments: '1}' } }, { index: 0, function: { arguments: 'ne":"x"}' } }]),
    chunk({}, 'tool_calls'), 'data: [DONE]\n\n']), { onTool: (n, a) => calls.push([n, a]) });
  assert.deepEqual(calls, [['probe_time_of_day', '{"zone":"x"}'], ['second_tool', '{"a":1}']], 'each call once, its pieces joined in order, interleaved indexes kept apart');
  assert.equal(s.toolCalls, 2); assert.equal(s.finishReason, 'tool_calls');
  // no index: a name starts a new call, no name and no index continues the last one
  const loose = [];
  await readChatStream(sseBody([toolDelta([{ function: { name: 'first', arguments: '{"k":' } }]), toolDelta([{ function: { arguments: '"v"}' } }]), toolDelta([{ function: { name: 'next', arguments: '{}' } }]), chunk({}, 'stop')]), { onTool: (n, a) => loose.push([n, a]) });
  assert.deepEqual(loose, [['first', '{"k":"v"}'], ['next', '{}']], 'with no index, a name starts a call and a nameless piece continues the last');
});

test('P2 readChatStream: arguments are bounded to 4000 characters; a piece with arguments but no name makes no call', async () => {
  assert.equal(TOOL_ARGUMENTS_CHARS, 4000);
  const calls = [];
  const s = await readChatStream(sseBody([toolDelta([{ index: 0, function: { name: 'big', arguments: 'a'.repeat(3000) } }]), toolDelta([{ index: 0, function: { arguments: 'b'.repeat(3000) } }]), chunk({}, 'tool_calls')]), { onTool: (n, a) => calls.push([n, a]) });
  assert.equal(calls.length, 1); assert.equal(calls[0][1].length, 4000, 'cut at 4000 characters');
  assert.equal(calls[0][1], 'a'.repeat(3000) + 'b'.repeat(1000), 'the first 4000 characters, in order');
  const nameless = [];
  const n = await readChatStream(sseBody([toolDelta([{ index: 0, function: { arguments: '{}' } }]), chunk({}, 'stop')]), { onTool: (x, a) => nameless.push([x, a]) });
  assert.deepEqual(nameless, []); assert.equal(n.toolCalls, 0, 'toolCalls counts calls with a name only');
});

test('P2 readChatStream: a stream that broke off reports no tool call', async () => {
  const calls = [];
  const broke = await readChatStream(sseBody([toolDelta([{ index: 0, function: { name: 'half', arguments: '{"x":' } }])]), { onTool: (n, a) => calls.push([n, a]) });
  assert.deepEqual(calls, [], 'no finish reason and no [DONE]: the half call is never reported');
  assert.equal(broke.toolCalls, 1, 'it is still counted as seen');
  const done = [];
  await readChatStream(sseBody([toolDelta([{ index: 0, function: { name: 'whole', arguments: '{}' } }]), 'data: [DONE]\n\n']), { onTool: (n, a) => done.push([n, a]) });
  assert.deepEqual(done, [['whole', '{}']], '[DONE] alone finishes it');
});

test('P2 chat: the receipt\'s toolCalls counts the named calls and onTool gets name and arguments', async () => {
  const { receipt, tools } = await chatOver([toolDelta([{ index: 0, function: { name: 'look_up', arguments: '{"q":"cats"}' } }]), chunk({}, 'tool_calls'), 'data: [DONE]\n\n']);
  assert.deepEqual(tools, [['look_up', '{"q":"cats"}']]); assert.equal(receipt.toolCalls, 1); assert.equal(receipt.ok, true);
});

test('P2 the chat route sends {type:"tool", name, arguments} once per whole call, never "tool-call"', async () => {
  const r = rig({ port: PORT, fetchImpl: okFetch([toolDelta([{ index: 0, function: { name: 'look_up', arguments: '{"q":' } }]), toolDelta([{ index: 0, function: { arguments: '"dogs"}' } }]), chunk({}, 'tool_calls'), 'data: [DONE]\n\n']) });
  await r.svc.start();
  const { res, lines } = sink();
  await call(r.svc, 'POST', '/tai/pcc/chat', { requestId: 'p2-route', messages: [{ role: 'user', content: 'hi' }] }, undefined, res);
  assert.deepEqual(lines.filter(l => l.type === 'tool'), [{ type: 'tool', name: 'look_up', arguments: '{"q":"dogs"}', id: 'call_0' }], 'one line, whole arguments');
  assert.equal(lines.some(l => l.type === 'tool-call'), false, 'the old line type is gone');
  assert.equal(lines.at(-1).type, 'done');
  await r.svc.stop();
});

test('F2 the chat route passes on MAX_TOOLS (26) tools and exactly MAX_TOOLS_CHARS (16384) characters; one tool more, one character more or a non-array is a 422 too-many-tools and fm serve receives nothing', async () => {
  assert.equal(MAX_TOOLS, 26, 'v6.8.8.11 s4 Gate C: recall_past joins the longest list there is (was 24, 19, 18, 16, 13)'); assert.equal(MAX_TOOLS_CHARS, 16384);
  const tool = (n, pad = 0) => ({ type: 'function', function: { name: `t${n}`, description: 'd'.repeat(pad), parameters: { type: 'object', properties: {} } } });
  async function sent(tools, id) {
    const bodies = [];
    const r = rig({ port: PORT, fetchImpl: async (url, init) => { if (String(url).endsWith('/health')) return new Response('ok'); bodies.push(JSON.parse(init.body)); return new Response(sseBody(SSE), { status: 200 }); } });
    await r.svc.start();
    const { res, lines } = sink();
    const out = await call(r.svc, 'POST', '/tai/pcc/chat', { requestId: id, messages: [{ role: 'user', content: 'hi' }], tools }, undefined, res);
    const receipts = r.svc.status().receipts.length;
    await r.svc.stop();
    return { bodies, lines, out, receipts };
  }
  const passes = async (tools, id, n, why) => { const x = await sent(tools, id); assert.equal(x.bodies.length, 1, `${why}: the call goes to Apple`); assert.equal(x.bodies[0].tools.length, n, why); assert.equal(x.lines.at(-1).type, 'done', `${why}: and answers`); };
  const refused = async (tools, id, why) => {
    const x = await sent(tools, id);
    assert.equal(x.out.code, 422, `${why}: HTTP 422`); assert.equal(x.out.body.code, 'too-many-tools', why);
    assert.equal(typeof x.out.body.error, 'string', `${why}: a plain sentence`); assert.ok(x.out.body.error.length > 10);
    assert.equal(x.bodies.length, 0, `${why}: fm serve receives nothing`); assert.equal(x.lines.length, 0, `${why}: no stream`); assert.equal(x.receipts, 0, `${why}: no receipt`);
  };
  const eight = Array.from({ length: MAX_TOOLS }, (_, i) => tool(i));
  await passes(eight, 'f2-eight', MAX_TOOLS, 'the most tools pass');
  await refused([...eight, tool(MAX_TOOLS)], 'f2-nine', 'one tool more');
  const base = JSON.stringify([tool(0)]).length, edge = [tool(0, MAX_TOOLS_CHARS - base)];
  assert.equal(JSON.stringify(edge).length, MAX_TOOLS_CHARS, 'the test\'s own tool is exactly the limit');
  await passes(edge, 'f2-edge', 1, 'the most characters pass');
  const over = [tool(0, MAX_TOOLS_CHARS + 1 - base)];
  assert.equal(JSON.stringify(over).length, MAX_TOOLS_CHARS + 1);
  await refused(over, 'f2-over', 'one character more');
  await refused({ not: 'an array' }, 'f2-object', 'a non-array');
  await refused('t0', 'f2-string', 'a string');
  const empty = await sent([], 'f2-empty');
  assert.equal(empty.bodies.length, 1, 'an empty array means no tools: the call goes on'); assert.equal('tools' in empty.bodies[0], false, 'and no tools field is sent');
  const none = await sent(null, 'f2-null');
  assert.equal(none.bodies.length, 1, 'null means no tools'); assert.equal('tools' in none.bodies[0], false);
});

test('P1 generate: the error line says what Apple said, first, with its apple-error code and HTTP status; as before (stream-ended-early) when Apple said nothing', async () => {
  const run = async (pieces, id) => { const r = rig({ port: PORT, fetchImpl: okFetch(pieces) }); await r.svc.start(); const { res, lines } = sink(); await call(r.svc, 'POST', '/tai/pcc/generate', { requestId: id, messages: [{ role: 'user', content: 'hi' }] }, undefined, res); await r.svc.stop(); return lines.find(l => l.type === 'error'); };
  const said = await run(['data: {"error":{"message":"Daily limit reached","type":"quota"}}\n\n'], 'p1-said');
  assert.equal(said.message, 'Apple\'s private cloud did not answer: "Daily limit reached" (apple-error, HTTP 200).');
  assert.equal(said.code, 'apple-error'); assert.equal(said.call.message, 'Daily limit reached', 'the call facts carry it too');
  const silent = await run([chunk({ content: 'Some words' })], 'p1-silent');
  assert.equal(silent.message, 'Apple\'s private cloud did not answer (stream-ended-early, HTTP 200).', 'no words from Apple: the old line');
  assert.equal('message' in silent.call, false);
});

/* ── v6.8.8.7 session 2, Gate A: the allowance account in the launcher (A1, A2, A4) ── */
const LIMIT_STREAM = ['data: {"error":{"message":"Too many requests","code":429}}\n\n'];
/** A ready service whose fm serve is a recorder: `reply()` gives the pieces for each request that reaches it. */
async function accountRig(reply = () => SSE) {
  const reached = [];
  const r = rig({ port: PORT, fetchImpl: async (url, init) => { if (String(url).endsWith('/health')) return new Response('ok'); reached.push(JSON.parse(init.body)); return new Response(sseBody(reply(reached.length)), { status: 200 }); } });
  await r.svc.start();
  const chatVia = async (body) => { const { res, lines } = sink(); const out = await call(r.svc, 'POST', '/tai/pcc/chat', { messages: [{ role: 'user', content: 'hi' }], ...body }, undefined, res); return { out, lines, last: lines.at(-1) }; };
  return { ...r, reached, chatVia };
}
const rowsOf = (r) => r.svc.usage.rows();

test('A2 a 429 from Apple (the stream\'s error object with code 429) is logged at once as a limit row; the next probe and the next turn are refused with code limited and nothing reaches fm serve', async () => {
  const r = await accountRig((n) => (n === 1 ? LIMIT_STREAM : SSE));
  const first = await r.chatVia({ requestId: 'a2-first', purpose: 'turn' });
  assert.equal(first.last.type, 'error'); assert.equal(r.reached.length, 1);
  const rows = rowsOf(r);
  assert.equal(rows.length, 1, 'logged without waiting for Apple\'s gauge'); assert.equal(rows[0].limit, true); assert.equal(rows[0].ok, false); assert.equal(rows[0].via, 'serve'); assert.equal(rows[0].code, '429');
  assert.equal(rows[0].appleState, null, 'Apple\'s gauge was not asked');
  assert.ok(r.svc.usage.account().routes.pcc.limited, 'the account says limited now');
  for (const purpose of ['probe', 'turn']) {
    const again = await r.chatVia({ requestId: `a2-${purpose}`, purpose });
    assert.equal(r.reached.length, 1, `${purpose}: nothing reached fm serve`);
    assert.equal(again.last.type, 'error'); assert.equal(again.last.code, 'limited', purpose);
    assert.match(again.last.message, /at its limit.*nothing is sent until about /);
  }
  assert.equal(rowsOf(r).length, 1, 'a refused call is not logged as a call');
  assert.equal(r.svc.status().usage.account.routes.pcc.limited.refusals, 1, 'status().usage.account carries it');
  await r.svc.stop();
});

test('A2 an HTTP 429 answer is a limit row too; a plain stream-ended-early and an HTTP 500 are not', async () => {
  const mk = async (status, pieces) => { const r = rig({ port: PORT, fetchImpl: async (url) => (String(url).endsWith('/health') ? new Response('ok') : new Response(sseBody(pieces), { status })) }); await r.svc.start(); const { res } = sink(); await call(r.svc, 'POST', '/tai/pcc/chat', { requestId: 'x', messages: [{ role: 'user', content: 'hi' }] }, undefined, res); await r.svc.stop(); return r.svc.usage.rows(); };
  const http429 = await mk(429, ['{"error":"slow down"}\n']);
  assert.equal(http429.length, 1); assert.equal(http429[0].limit, true); assert.equal(http429[0].httpStatus, 429);
  const early = await mk(200, [chunk({ content: 'Some words' })]);
  assert.equal(early[0].ok, false); assert.equal('limit' in early[0], false, 'a stream that ended early is not a refusal for the limit');
  const five = await mk(500, ['oops\n']);
  assert.equal(five[0].ok, false); assert.equal('limit' in five[0], false);
});

test('A2 system-model calls are not gated and not logged: a limited route does not stop the on-device model', async () => {
  const r = await accountRig((n) => (n === 1 ? LIMIT_STREAM : SSE));
  await r.chatVia({ requestId: 's-first', purpose: 'turn' });
  assert.ok(r.svc.usage.account().routes.pcc.limited);
  const sys = await r.chatVia({ requestId: 's-sys', model: 'system', purpose: 'probe' });
  assert.equal(sys.last.type, 'done'); assert.equal(r.reached.length, 2, 'it reached fm serve');
  assert.equal(r.reached[1].model, 'system'); assert.equal(rowsOf(r).length, 1, 'and made no usage row');
  await r.svc.stop();
});

test('A2 after the wait only a turn goes first: with the limit row 31 minutes old a probe is refused turn-first and a turn goes', async () => {
  const r = await accountRig();
  const old = Date.now() - 31 * 60_000;
  for (let i = 0; i < 20; i++) r.svc.usage.append({ at: old - 60_000 * (20 - i), ok: true, via: 'serve', purpose: 'turn' });
  r.svc.usage.append({ at: old, ok: false, limit: true, via: 'serve', purpose: 'turn', code: '429' });
  const probe = await r.chatVia({ requestId: 'tf-probe', purpose: 'probe' });
  assert.equal(probe.last.code, 'turn-first'); assert.equal(r.reached.length, 0);
  const turn = await r.chatVia({ requestId: 'tf-turn', purpose: 'turn' });
  assert.equal(turn.last.type, 'done'); assert.equal(r.reached.length, 1, 'the turn went to Apple');
  const acct = r.svc.usage.account().routes.pcc;
  assert.equal(acct.turnFirst, false, 'it answered: the run is over'); assert.equal(acct.limited, null);
  await r.svc.stop();
});

test('A4 a check beyond the budget or under the reserve is refused before it reaches fm serve, with the plan\'s code', async () => {
  const r = await accountRig();
  const at = Date.now() - 60_000;
  for (let i = 0; i < 40; i++) r.svc.usage.append({ at: at - i, ok: true, via: 'serve', purpose: 'checkup' });
  const budget = await r.chatVia({ requestId: 'b-probe', purpose: 'probe' });
  assert.equal(budget.last.code, 'check-budget'); assert.equal(r.reached.length, 0);
  const turn = await r.chatVia({ requestId: 'b-turn', purpose: 'turn' });
  assert.equal(turn.last.type, 'done', 'conversation does not draw on the checks\' budget');
  const r2 = await accountRig();
  for (let i = 0; i < 80; i++) r2.svc.usage.append({ at: at - i, ok: true, via: 'serve', purpose: 'turn' });
  assert.equal((await r2.chatVia({ requestId: 'r-probe', purpose: 'probe' })).last.code, 'reserve'); assert.equal(r2.reached.length, 0);
  await r.svc.stop(); await r2.svc.stop();
});

// v6.8.8.7 s2 (Gate A1): /tai/pcc/account is a GET route (pccAccount.ts readPccAccount reads it with a plain GET).
test('A1 GET /tai/pcc/account answers the account, and refuses a caller without the client header', async () => {
  const r = rig({ port: PORT, fetchImpl: okFetch(SSE) });
  r.svc.usage.append({ at: Date.now() - 1000, ok: true, via: 'serve', purpose: 'turn' });
  r.svc.usage.append({ at: Date.now() - 900, ok: true, via: 'shortcut', purpose: 'sleep' });
  r.svc.usage.append({ at: Date.now() - 800, ok: true, via: 'shortcut', purpose: 'probe', route: 'cloud-pro' });
  const a = await call(r.svc, 'GET', '/tai/pcc/account');
  assert.equal(a.code, 200);
  assert.deepEqual(a.body.routes.pcc.byKind, { conversation: 1, sleep: 1, checks: 0, overrides: 0, proving: 0 }); assert.equal(a.body.routes['cloud-pro'].used, 1);
  assert.equal(a.body.routes.pcc.limit.value, 140); assert.equal(a.body.checks.budget, 40);
  assert.equal((await call(r.svc, 'GET', '/tai/pcc/account', undefined, { host: '127.0.0.1:5173' })).code, 403);
});

test('A1 the account the launcher keeps: usage.account() splits by kind and route, and status().usage carries it', () => {
  const r = rig({ port: PORT, fetchImpl: okFetch(SSE) });
  r.svc.usage.append({ at: Date.now() - 1000, ok: true, via: 'serve', purpose: 'turn' });
  r.svc.usage.append({ at: Date.now() - 900, ok: true, via: 'shortcut', purpose: 'sleep' });
  r.svc.usage.append({ at: Date.now() - 800, ok: true, via: 'shortcut', purpose: 'probe', route: 'cloud-pro' });
  const a = r.svc.usage.account();
  assert.deepEqual(a.routes.pcc.byKind, { conversation: 1, sleep: 1, checks: 0, overrides: 0, proving: 0 }); assert.equal(a.routes['cloud-pro'].used, 1); assert.equal(a.routes['cloud-pro'].byKind.checks, 1);
  assert.equal(a.routes.pcc.limit.value, 140); assert.equal(a.checks.budget, 40); assert.equal(a.checks.used, 2, 'the sleep call and the Cloud Pro probe share the budget');
  assert.deepEqual(r.svc.status().usage.account.routes.pcc.byKind, a.routes.pcc.byKind);
});

test('A4 POST /tai/pcc/plan answers allowed or the reason, in words; planned out of range reads as 1; upTo shrinks to what fits; cloud-pro is its own route', async () => {
  const r = rig({ port: PORT, fetchImpl: okFetch(SSE) });
  const ok = await call(r.svc, 'POST', '/tai/pcc/plan', { purpose: 'probe', planned: 3 });
  assert.equal(ok.code, 200); assert.equal(ok.body.allowed, true); assert.equal(ok.body.planned, 3); assert.match(ok.body.line, /will spend up to 3 calls/);
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/plan', { purpose: 'probe', planned: 9999 })).body.planned, 1, 'over 500 reads as 1');
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/plan', { purpose: 'probe', planned: 41 })).body.why, 'check-budget');
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/plan', { purpose: 'sleep', planned: 16 })).body.why, 'sleep-cap');
  const up = await call(r.svc, 'POST', '/tai/pcc/plan', { purpose: 'sleep', planned: 40, upTo: true });
  assert.equal(up.body.allowed, true); assert.equal(up.body.planned, 15, 'sleep\'s share');
  const pro = await call(r.svc, 'POST', '/tai/pcc/plan', { purpose: 'probe', planned: 1, route: 'cloud-pro' });
  assert.match(pro.body.line, /Cloud Pro/); assert.equal(pro.body.limit, 50);
  r.svc.usage.append({ at: Date.now() - 600_000, ok: false, limit: true, via: 'serve', purpose: 'turn', code: '429' });
  const lim = await call(r.svc, 'POST', '/tai/pcc/plan', { purpose: 'probe', planned: 1 });
  assert.deepEqual([lim.body.allowed, lim.body.why], [false, 'limited']);
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/plan', { purpose: 'probe', planned: 1, route: 'cloud-pro' })).body.allowed, true, 'the other route is not limited');
  assert.equal(r.svc.plan({ purpose: 'probe', planned: 1 }).allowed, false, 'the service\'s own plan() answers the same');
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/plan', { purpose: 'probe', planned: 1 }, { host: '127.0.0.1:5173' })).code, 403);
});

test('A1 POST /tai/pcc/usage with route cloud-pro lands on that route; limit and code are kept only for a failed call; no route is pcc', async () => {
  const r = rig({ port: PORT, fetchImpl: okFetch(SSE), readQuota: async () => ({ state: 'below-limit', resetAtMs: null }) });
  const pro = await call(r.svc, 'POST', '/tai/pcc/usage', { via: 'shortcut', ok: true, purpose: 'probe', route: 'cloud-pro' });
  assert.equal(pro.code, 200); assert.equal(pro.body.row.route, 'cloud-pro');
  await call(r.svc, 'POST', '/tai/pcc/usage', { via: 'shortcut', ok: true, purpose: 'turn' });
  const a = r.svc.usage.account();
  assert.equal(a.routes['cloud-pro'].used, 1); assert.equal(a.routes.pcc.used, 1); assert.equal(a.routes['cloud-pro'].byKind.checks, 1);
  assert.equal(rowsOf(r).find(x => x.purpose === 'turn').route, undefined, 'a pcc row carries no route field');
  const limit = await call(r.svc, 'POST', '/tai/pcc/usage', { via: 'shortcut', ok: false, limit: true, code: 'http-429', route: 'cloud-pro', purpose: 'probe' });
  assert.equal(limit.body.row.limit, true); assert.equal(limit.body.row.code, 'http-429');
  assert.ok(r.svc.usage.account().routes['cloud-pro'].limited, 'Cloud Pro is limited');
  assert.equal(r.svc.usage.account().routes.pcc.limited, null, 'the private cloud is not');
  const notLimit = await call(r.svc, 'POST', '/tai/pcc/usage', { via: 'shortcut', ok: true, limit: true, code: 'x' });
  assert.equal('limit' in notLimit.body.row, false, 'an answered call is never a limit'); assert.equal('code' in notLimit.body.row, false, 'and has no code');
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/usage', { via: 'serve', ok: true })).code, 422);
});

/* ── v6.8.8.7 session 2, Gate T (T1): the deep seat's tool exchange ── */
const tcall = (id, name = 'look_up', args = '{"query":"dogs"}') => ({ id, type: 'function', function: { name, arguments: args } });

test('T1 cleanMessages: accepts the model\'s tool call and the tool\'s result; refuses a tool message without its call, with an unknown id, or after a user message', async () => {
  const { cleanMessages } = await import('./locai-pcc-service.mjs');
  const ask = { role: 'user', content: 'Ty asks about dogs.' };
  const made = { role: 'assistant', content: '', tool_calls: [tcall('c1')] };
  const ok = cleanMessages([ask, made, { role: 'tool', tool_call_id: 'c1', content: 'Dogs are mammals.' }]);
  assert.ok(ok, 'the exchange is accepted');
  assert.deepEqual(ok.messages[1], { role: 'assistant', content: '', tool_calls: [tcall('c1')] });
  assert.deepEqual(ok.messages[2], { role: 'tool', tool_call_id: 'c1', content: 'Dogs are mammals.' });
  assert.ok(cleanMessages([ask, { ...made, content: null }, { role: 'tool', tool_call_id: 'c1', content: 'x' }]), 'null content on a call is read as empty');
  assert.equal(cleanMessages([ask, { role: 'tool', tool_call_id: 'c1', content: 'x' }]), null, 'no call before it');
  assert.equal(cleanMessages([ask, made, { role: 'tool', tool_call_id: 'zzz', content: 'x' }]), null, 'an unknown id');
  assert.equal(cleanMessages([ask, made, { role: 'user', content: 'and?' }, { role: 'tool', tool_call_id: 'c1', content: 'x' }]), null, 'after a user message');
  assert.equal(cleanMessages([ask, made, { role: 'tool', content: 'x' }]), null, 'no tool_call_id');
  assert.equal(cleanMessages([ask, { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'look up!', arguments: '{}' } }] }]), null, 'a bad tool name');
});

test('T1 fitMessages: a tool exchange in the tail keeps his turn, the call and the result; older turns go; the kept middle never starts with a non-user message', async () => {
  const { fitMessages, messageChars } = await import('./locai-pcc-service.mjs');
  const m = (role, n, c = 'x') => ({ role, content: c.repeat(n) });
  const call = { role: 'assistant', content: '', tool_calls: [tcall('c1')] };
  assert.ok(messageChars(call) > 0, 'a call has a size');
  const result = { role: 'tool', tool_call_id: 'c1', content: 'r'.repeat(50) };
  const all = [m('system', 100), m('user', 200, 'a'), m('assistant', 200, 'b'), m('user', 200, 'c'), m('assistant', 200, 'd'), m('user', 50, 'e'), call, result];
  const f = fitMessages(all, 600);
  assert.deepEqual(f.messages.slice(-3).map(x => x.role), ['user', 'assistant', 'tool'], 'his turn, the call and the result are kept');
  assert.equal(f.messages.at(-3).content[0], 'e');
  assert.equal(f.dropped, 4, 'every older turn went');
  assert.equal(fitMessages(all, 10_000).messages.length, 8, 'nothing dropped when it fits');
  // a budget that keeps one old pair: the kept middle starts with a user message
  const g = fitMessages(all, 100 + 400 + 50 + messageChars(call) + 50 + 10);
  assert.equal(g.messages[1].role, 'user'); assert.equal(g.messages[1].content[0], 'c');
  assert.ok(g.chars <= 100 + 400 + 50 + messageChars(call) + 50 + 10);
  // an assistant left at the front of the middle goes
  const h = fitMessages([m('system', 10), m('user', 100, 'a'), m('assistant', 10, 'b'), m('user', 10, 'e'), call, result], 10 + 10 + messageChars(call) + 50 + 15);
  assert.ok(h.messages.slice(1).every((x, i, a) => i > 0 || x.role === 'user'), 'starts with a user turn');
});

test('T1 generate: tools go to fm serve\'s body and each whole call streams back as {type:"tool", name, arguments, id}; the completed line counts it', async () => {
  const bodies = [];
  const pieces = [toolDelta([{ index: 0, id: 'call_abc', function: { name: 'look_up', arguments: '{"query":' } }]), toolDelta([{ index: 0, function: { arguments: '"dogs"}' } }]), chunk({}, 'tool_calls'), 'data: [DONE]\n\n'];
  const r = rig({ port: PORT, fetchImpl: async (url, init) => { if (String(url).endsWith('/health')) return new Response('ok'); bodies.push(JSON.parse(init.body)); return new Response(sseBody(pieces), { status: 200 }); } });
  await r.svc.start();
  const { res, lines } = sink();
  const tools = [{ type: 'function', function: { name: 'look_up', description: 'd', parameters: { type: 'object', properties: {} } } }];
  await call(r.svc, 'POST', '/tai/pcc/generate', { requestId: 't1-gen', messages: [{ role: 'user', content: 'hi' }], tools }, undefined, res);
  assert.equal(bodies.length, 1); assert.deepEqual(bodies[0].tools, tools);
  assert.deepEqual(lines.filter(l => l.type === 'tool'), [{ requestId: 't1-gen', type: 'tool', name: 'look_up', arguments: '{"query":"dogs"}', id: 'call_abc' }]);
  assert.equal(lines.at(-1).type, 'completed'); assert.equal(lines.at(-1).toolCalls, 1);
  await r.svc.stop();
});

test('T1 generate: a second call with the tool exchange reaches fm serve; one tool more than MAX_TOOLS is a 422 too-many-tools and nothing is sent', async () => {
  const bodies = [];
  const r = rig({ port: PORT, fetchImpl: async (url, init) => { if (String(url).endsWith('/health')) return new Response('ok'); bodies.push(JSON.parse(init.body)); return new Response(sseBody(SSE), { status: 200 }); } });
  await r.svc.start();
  const second = { requestId: 't1-two', messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: '', tool_calls: [tcall('c1')] }, { role: 'tool', tool_call_id: 'c1', content: 'Dogs.' }] };
  const a = sink();
  await call(r.svc, 'POST', '/tai/pcc/generate', second, undefined, a.res);
  assert.equal(bodies.length, 1);
  assert.deepEqual(bodies[0].messages.map(x => x.role), ['user', 'assistant', 'tool']);
  assert.equal(a.lines.at(-1).type, 'completed');
  const nine = Array.from({ length: MAX_TOOLS + 1 }, (_, i) => ({ type: 'function', function: { name: `t${i}`, parameters: { type: 'object', properties: {} } } }));
  const b = sink();
  const out = await call(r.svc, 'POST', '/tai/pcc/generate', { requestId: 't1-nine', messages: [{ role: 'user', content: 'hi' }], tools: nine }, undefined, b.res);
  assert.equal(out.code, 422); assert.equal(out.body.code, 'too-many-tools');
  assert.equal(bodies.length, 1, 'fm serve received nothing more'); assert.equal(b.lines.length, 0);
  await r.svc.stop();
});

/* ── v6.8.8.7 session 3, Gate F: the account counts answers (F1), Run it anyway (F3), the use view (F4), the proving call and
      the private cloud's closed window (F5) ── */
const settle = async (r, n) => { for (let i = 0; i < 80 && r.svc.usage.rows().length < n; i++) await new Promise(res => setTimeout(res, 10)); return r.svc.usage.rows(); };
const windowOsa = (state = { alive: true }) => async (script, { dir }) => { if (/do script/.test(script)) { writeFileSync(join(dir, 'terminal.pid'), '5150\n'); return { code: 0, stdout: '321', stderr: '' }; } return { code: 0, stdout: 'true', stderr: '' }; };
const addRows = (r, n, row) => { const at = Date.now() - 60_000; for (let i = 0; i < n; i++) r.svc.usage.append({ at: at - i, ok: true, via: 'serve', ...row }); };

test('F5 with the check budget spent, a start still reaches the window route: the proving call is never refused by the account', async () => {
  const r = rig({ proveOnStart: true, port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(n => n === 1), pidAlive: (pid) => pid === 5150, osascript: windowOsa() });
  addRows(r, 45, { purpose: 'checkup' });   // the checks' budget (40) is spent
  assert.equal(r.svc.usage.account().checks.left, 0);
  const s = await r.svc.start();
  assert.equal(s.state, 'ready'); assert.equal(s.route, 'window', 'the tty route got fm\'s context refusal and the window route was tried');
  assert.equal(s.pccCheck.available, true); assert.deepEqual(s.pccCheck.tried.map(t => [t.route, t.code]), [['tty', 'not-in-this-context'], ['window', 'ok']]);
  const pccCalls = r.fetches.filter(u => String(u).endsWith('/v1/chat/completions'));
  assert.equal(pccCalls.length, 2, 'one proving call on each route, none held back in the launcher');
  const rows = await settle(r, 47);
  const prove = rows.filter(x => x.purpose === 'prove');
  assert.equal(prove.length, 2, 'both proving calls are logged under their own purpose');
  assert.deepEqual(prove.map(x => x.ok), [false, true]); assert.equal(prove[0].code, 'not-in-this-context'); assert.equal('limit' in prove[0], false, 'a closed window is not a refusal for the limit');
  assert.equal(r.svc.usage.account().checks.left, 0, 'proving is drawn from no budget');
  r.svc.shutdown();
});

test('F5 the proving call goes even when the route is limited, and at most once per route per start', async () => {
  const r = rig({ proveOnStart: true, port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(() => false) });
  const t = Date.now() - 5 * 60_000;
  for (let i = 0; i < 20; i++) r.svc.usage.append({ at: t - 60_000 * (20 - i), ok: true, via: 'serve', purpose: 'turn' });
  r.svc.usage.append({ at: t, ok: false, limit: true, via: 'serve', purpose: 'turn', code: '429' });
  assert.ok(r.svc.usage.account().routes.pcc.limited);
  const s = await r.svc.start();
  assert.equal(s.pccCheck.available, true, 'it reached Apple: the proving call is how the route is known');
  assert.equal(r.fetches.filter(u => String(u).endsWith('/v1/chat/completions')).length, 1);
  await r.svc.stop();
});

test('F5 a proving call that did not reach Apple does not mark the route proved', async () => {
  const r = rig({ proveOnStart: true, port: PORT, checkContext: true, tty: true, fetchImpl: async (url) => (String(url).endsWith('/health') ? new Response('ok') : new Response('busy', { status: 500 })) });
  const s = await r.svc.start();
  assert.equal(s.route, 'tty'); assert.equal(s.pccCheck.available, null, 'not marked proved');
  assert.equal(s.pccCheck.tried.at(-1).proved, false); assert.equal(s.pccCheck.tried.at(-1).code, 'http-500');
  await r.svc.stop();
});

test('F5 reachedApple: an answer, a limit refusal or Apple\'s own error reached it; fm\'s refusal, a launcher refusal and a transport error did not', async () => {
  const { reachedApple } = await import('./locai-pcc-service.mjs');
  assert.equal(reachedApple({ ok: true }), true); assert.equal(reachedApple({ ok: false, httpStatus: 429 }), true); assert.equal(reachedApple({ ok: false, error: { code: 'apple-error' } }), true);
  assert.equal(reachedApple({ ok: false, httpStatus: 503, error: { code: 'http-503', body: REFUSED_503 } }), false); assert.equal(reachedApple({ ok: false, error: { code: 'check-budget' } }), false);
  assert.equal(reachedApple({ ok: false, error: { code: 'error' } }), false); assert.equal(reachedApple(null), false);
});

/** A started tty-route service that answers pcc until `close()`; then fm refuses with its 503 until a Terminal window is opened. */
async function liveRig({ proveOnStart = true, systemOpen = false } = {}) {
  let closed = false;
  const reached = [];
  const osa = async (script, o) => { if (/do script/.test(script)) closed = false; return windowOsa()(script, o); };
  const r = rig({ proveOnStart, port: PORT, checkContext: true, tty: true, pidAlive: (pid) => pid === 5150, osascript: osa,
    fetchImpl: async (url, init) => { if (String(url).endsWith('/health')) return new Response('ok'); const sent = JSON.parse(init.body); reached.push(sent); if (closed && !(systemOpen && sent.model === 'system')) return new Response(JSON.stringify({ error: { message: REFUSED_503 } }), { status: 503 }); return new Response(sseBody(SSE), { status: 200 }); } });
  const s = await r.svc.start();
  const chatVia = async (body) => { const { res, lines } = sink(); await call(r.svc, 'POST', '/tai/pcc/chat', { messages: [{ role: 'user', content: 'hi' }], ...body }, undefined, res); return lines.at(-1); };
  return { ...r, s, reached, chatVia, close: () => { closed = true; } };
}
const waitFor = async (f) => { for (let i = 0; i < 200 && !f(); i++) await new Promise(res => setTimeout(res, 10)); };

test('F5 a live call refused with "not available in this context" waits for the window and is asked once more there: it is answered, and only the refused try is logged as not reached', async () => {
  const r = await liveRig();
  assert.equal(r.s.route, 'tty'); assert.equal(r.s.down, null);
  r.close();
  const done = await r.chatVia({ requestId: 'f5-live', purpose: 'turn', conversation: 'sess-1' });
  assert.equal(done.type, 'done'); assert.equal(done.receipt.ok, true); assert.equal(done.receipt.httpStatus, 200);
  assert.equal(done.receipt.reopened.ready, true); assert.ok(done.receipt.reopened.waitMs >= 0);
  const st = r.svc.status();
  assert.equal(st.route, 'window', 'the next route is the window'); assert.equal(st.down, null); assert.equal(st.pccCheck.available, true);
  assert.equal(r.scripts.filter(x => /do script/.test(x)).length, 1, 'the window was opened once');
  const turns = (await settle(r, 3)).filter(x => x.purpose === 'turn');
  assert.deepEqual(turns.map(x => x.ok).sort(), [false, true], 'the refused try keeps its own row, beside the answered one');
  const no = turns.find(x => !x.ok);
  assert.equal(no.code, 'not-in-this-context'); assert.equal('limit' in no, false); assert.equal(no.conversation, 'sess-1');
  const acct = await call(r.svc, 'GET', '/tai/pcc/account');
  assert.equal(acct.body.down, null);
  assert.equal(acct.body.routes.pcc.notReached, 1); assert.equal(acct.body.routes.pcc.refused, 0); assert.equal(acct.body.routes.pcc.limited, null);
  r.svc.shutdown();
});

test('F5 a second context refusal in the same start sets available false and stops reopening (it goes round once only)', async () => {
  const r = await liveRig();
  r.close(); await r.chatVia({ requestId: 'f5-a' });
  await waitFor(() => r.svc.status().route === 'window' && r.svc.status().pccCheck.available === true);
  const windows = r.scripts.filter(x => /do script/.test(x)).length;
  r.close();
  assert.equal((await r.chatVia({ requestId: 'f5-b' })).code, 'not-in-this-context');
  const st = r.svc.status();
  assert.equal(st.pccCheck.available, false); assert.equal(st.down.reopening, false); assert.match(st.down.line, /tried to reopen it once and could not/);
  assert.equal(r.scripts.filter(x => /do script/.test(x)).length, windows, 'no second window is opened');
  r.svc.shutdown();
});

test('F3 POST /tai/pcc/override grants only when planCheck refused for the budget or the reserve; calls under it go and are logged override:true; it ends with its calls or by hand', async () => {
  const r = await accountRig();
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/override', { kind: 'checkup', planned: 3 })).body.why, 'not-needed', 'an allowed plan needs none');
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/override', { kind: 'nope', planned: 3 })).body.why, 'bad-request');
  addRows(r, 40, { purpose: 'checkup' });
  assert.equal((await r.chatVia({ requestId: 'o-no', purpose: 'probe' })).last.code, 'check-budget'); assert.equal(r.reached.length, 0);
  const g = await call(r.svc, 'POST', '/tai/pcc/override', { kind: 'probe', planned: 2 });
  assert.equal(g.code, 200); assert.equal(g.body.granted, true); assert.match(g.body.line, /Running it anyway.*up to 2 calls/);
  assert.equal((await r.chatVia({ requestId: 'o-1', purpose: 'probe' })).last.type, 'done');
  assert.equal((await r.chatVia({ requestId: 'o-2', purpose: 'probe' })).last.type, 'done');
  assert.equal((await r.chatVia({ requestId: 'o-3', purpose: 'probe' })).last.code, 'check-budget', 'the grant is used up');
  assert.equal(r.reached.length, 2);
  const over = (await settle(r, 42)).filter(x => x.override === true);
  assert.equal(over.length, 2); assert.ok(over.every(x => x.purpose === 'probe' && x.ok));
  const acct = r.svc.usage.account().routes.pcc;
  assert.equal(acct.byKind.overrides, 2); assert.equal(r.svc.usage.account().checks.used, 40, 'his override is not drawn from the checks\' budget');
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/override', { kind: 'checkup', planned: 2 })).body.granted, true);
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/override/end', { kind: 'checkup' })).body.ended, true);
  assert.equal((await r.chatVia({ requestId: 'o-4', purpose: 'checkup' })).last.code, 'check-budget', 'ended by hand');
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/override/end', { kind: 'checkup' })).body.ended, false);
  await r.svc.stop();
});

test('F3 a grant is never given for a limit, and a limited route still refuses a call under one', async () => {
  const r = await accountRig();
  const t = Date.now() - 5 * 60_000;
  for (let i = 0; i < 20; i++) r.svc.usage.append({ at: t - 60_000 * (20 - i), ok: true, via: 'serve', purpose: 'checkup' });
  r.svc.usage.append({ at: t, ok: false, limit: true, via: 'serve', purpose: 'turn', code: '429' });
  const g = await call(r.svc, 'POST', '/tai/pcc/override', { kind: 'checkup', planned: 1 });
  assert.equal(g.body.granted, false); assert.equal(g.body.why, 'limited');
  assert.equal((await r.chatVia({ requestId: 'ol', purpose: 'checkup' })).last.code, 'limited'); assert.equal(r.reached.length, 0);
  await r.svc.stop();
});

test('F3 a grant ends after two hours; the replay grant covers turn calls and Cloud Pro rows from /tai/pcc/usage', async () => {
  const r = await accountRig();
  addRows(r, 40, { purpose: 'checkup' });
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/override', { kind: 'replay', planned: 3 })).body.granted, true);
  assert.equal((await r.chatVia({ requestId: 'rp-1', purpose: 'turn' })).last.type, 'done');
  const used = await call(r.svc, 'POST', '/tai/pcc/usage', { via: 'shortcut', ok: true, purpose: 'turn', route: 'cloud-pro' });
  assert.equal(used.body.row.override, true, 'a Cloud Pro row logged during the replay is part of it');
  await call(r.svc, 'POST', '/tai/pcc/override/end', { kind: 'replay' });
  const after = await call(r.svc, 'POST', '/tai/pcc/usage', { via: 'shortcut', ok: true, purpose: 'turn' });
  assert.equal('override' in after.body.row, false, 'after the grant, a turn is an ordinary one');
  await r.svc.stop();
});

test('F4 usage rows keep a conversation id only when it is an id; GET /tai/pcc/use answers days and conversations', async () => {
  const r = await accountRig();
  const a = await r.chatVia({ requestId: 'u-1', purpose: 'turn', conversation: 'sess-abc_1.2:3' });
  assert.equal(a.last.type, 'done');
  await r.chatVia({ requestId: 'u-2', purpose: 'turn', conversation: 'has spaces and <html>' });
  await r.chatVia({ requestId: 'u-3', purpose: 'turn', conversation: 'x'.repeat(65) });
  const rows = await settle(r, 3);
  assert.deepEqual(rows.map(x => x.conversation), ['sess-abc_1.2:3', undefined, undefined]);
  const viaUsage = await call(r.svc, 'POST', '/tai/pcc/usage', { via: 'shortcut', ok: true, route: 'cloud-pro', conversation: 'sess-abc_1.2:3' });
  assert.equal(viaUsage.body.row.conversation, 'sess-abc_1.2:3');
  const use = await call(r.svc, 'GET', '/tai/pcc/use');
  assert.equal(use.code, 200); assert.equal(use.body.days, 30); assert.ok(Array.isArray(use.body.dayRows) && use.body.dayRows.length >= 1);
  const named = use.body.conversations.find(c => c.id === 'sess-abc_1.2:3');
  assert.equal(named.calls, 2); assert.equal(named.routes.pcc.answered, 1); assert.equal(named.routes['cloud-pro'].answered, 1);
  assert.ok(use.body.conversations.some(c => c.id === '(no conversation named)'));
  assert.equal((await call(r.svc, 'GET', '/tai/pcc/use', undefined, { host: '127.0.0.1:5173' })).code, 403);
  await r.svc.stop();
});

/* ── v6.8.8.10 session 5, Gate Z0.3: a start spends no private-cloud call of its own; the first real call proves the route ── */
const PCC_PATH = '/v1/chat/completions';
const callsTo = (r) => r.fetches.filter(u => String(u).endsWith(PCC_PATH)).length;
const say = async (svc, body = {}) => { const { res, lines } = sink(); await call(svc, 'POST', '/tai/pcc/chat', { requestId: 'z03-turn', messages: [{ role: 'user', content: 'hi' }], purpose: 'turn', ...body }, undefined, res); return lines.at(-1); };

test('Z0.3 a start on the tty route makes no call to the private cloud and logs no prove row', async () => {
  const r = rig({ port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(() => false) });
  const s = await r.svc.start();
  assert.equal(s.state, 'ready'); assert.equal(s.route, 'tty');
  assert.equal(callsTo(r), 0); assert.equal(s.receipts.length, 0);
  assert.equal(r.svc.usage.rows().filter(x => x.purpose === 'prove').length, 0);
  assert.equal(s.pccCheck.available, null, 'nothing is claimed before a call reaches Apple'); assert.equal(s.pccCheck.checking, false);
  await r.svc.stop();
});

test('Z0.3 LOCAI_PCC_PROVE_ON_START=1 restores the one call at start', async () => {
  const r = rig({ port: PORT, checkContext: true, tty: true, env: { LOCAI_PCC_PROVE_ON_START: '1' }, fetchImpl: routeFetch(() => false) });
  const s = await r.svc.start();
  assert.equal(callsTo(r), 1); assert.equal(s.receipts.at(-1).purpose, 'prove');
  assert.equal(s.pccCheck.available, true); assert.equal(s.pccCheck.via, 'tty');
  await r.svc.stop();
});

test('Z0.3 the first real turn that reaches Apple marks the route proved', async () => {
  const r = rig({ port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(() => false) });
  await r.svc.start();
  assert.equal((await say(r.svc)).type, 'done');
  const s = r.svc.status();
  assert.equal(callsTo(r), 1, 'the turn is the only call');
  assert.equal(s.pccCheck.available, true); assert.equal(s.pccCheck.via, 'tty'); assert.ok(Number.isFinite(s.pccCheck.checkedAt));
  await r.svc.stop();
});

test('Z0.3 a first real turn that did not reach Apple does not mark the route proved', async () => {
  const r = rig({ port: PORT, checkContext: true, tty: true, fetchImpl: async (url) => (String(url).endsWith('/health') ? new Response('ok') : new Response('busy', { status: 500 })) });
  await r.svc.start();
  assert.equal((await say(r.svc)).type, 'error');
  assert.equal(r.svc.status().pccCheck.available, null);
  await r.svc.stop();
});

test('Z0.3 a first real turn refused "not available in this context" is answered on the window route by the same call', async () => {
  const r = rig({ port: PORT, checkContext: true, tty: true, pidAlive: (pid) => pid === 5150, osascript: windowOsa(), fetchImpl: routeFetch(n => n === 1) });
  await r.svc.start();
  assert.equal(callsTo(r), 0);
  assert.equal((await say(r.svc)).type, 'done');
  const s = r.svc.status();
  assert.equal(s.route, 'window'); assert.equal(s.state, 'ready');
  assert.equal(callsTo(r), 2, 'the refused try and the one retry; the move spends no call of its own');
  assert.equal(s.pccCheck.via, 'window'); assert.equal(s.pccCheck.available, true); assert.equal(s.down, null);
  r.svc.shutdown();
});

test('Z0.3 a system-model call never proves the route', async () => {
  const r = rig({ port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(() => false) });
  await r.svc.start();
  assert.equal((await say(r.svc, { model: 'system' })).type, 'done');
  const s = r.svc.status();
  assert.equal(s.pccCheck.available, null); assert.equal(s.pccCheck.via, null); assert.equal(s.pccCheck.checkedAt, null);
  await r.svc.stop();
});

test('Z0.3 a system-model call that answers never clears `down`', async () => {
  const r = await liveRig({ systemOpen: true });
  r.close(); await r.chatVia({ requestId: 'z03-a' });
  await waitFor(() => r.svc.status().route === 'window' && r.svc.status().pccCheck.available === true);
  r.close(); await r.chatVia({ requestId: 'z03-b' });
  assert.ok(r.svc.status().down, 'down after the second refusal');
  assert.equal((await r.chatVia({ requestId: 'z03-c', model: 'system' })).type, 'done');
  assert.equal(r.svc.status().down?.why, 'not-in-this-context'); assert.equal(r.svc.status().pccCheck.available, false);
  r.svc.shutdown();
});

test('Z0.3 a real call refused with HTTP 429 reached Apple, so it proves the route', async () => {
  const r = rig({ port: PORT, checkContext: true, tty: true, fetchImpl: async (url) => (String(url).endsWith('/health') ? new Response('ok') : new Response('limit reached', { status: 429 })) });
  await r.svc.start();
  assert.equal((await say(r.svc)).type, 'error');
  const s = r.svc.status();
  assert.equal(s.pccCheck.available, true); assert.equal(s.pccCheck.via, 'tty'); assert.equal(s.down, null);
  await r.svc.stop();
});

test('Z0.3 with no start proof, a live context refusal is answered from the window and leaves no "reopening" line', async () => {
  const r = await liveRig({ proveOnStart: false });
  assert.equal(r.reached.length, 0);
  r.close();
  assert.equal((await r.chatVia({ requestId: 'z03-move' })).type, 'done');
  const s = r.svc.status();
  assert.equal(s.route, 'window'); assert.equal(s.state, 'ready'); assert.equal(s.down, null);
  assert.equal(r.reached.length, 2, 'the refused try and the retry: no proving call on the window route');
  r.svc.shutdown();
});

/* ── v6.8.8.11 session 3, Gate 0.2: the refused call waits for the window and is asked once more there ── */
const scriptsOpened = (r) => r.scripts.filter(x => /do script/.test(x)).length;
/** A started tty-route service (no proving call) whose pcc is refused until a window is opened. `window` shapes what follows. */
async function waitRig({ refuseAlways = false, windowCode = 0, windowHealth = true, holdWindow = null, proveOnStart = false } = {}) {
  let opened = false;
  const r = rig({ proveOnStart, port: PORT, checkContext: true, tty: true, pidAlive: () => false,
    osascript: async (script, o) => {
      if (/do script/.test(script)) {
        if (holdWindow) await holdWindow;
        if (windowCode !== 0) return { code: windowCode, stdout: '', stderr: 'no window' };
        opened = true;
      }
      return windowOsa()(script, o);
    },
    fetchImpl: async (url, init) => {
      if (String(url).endsWith('/health')) return new Response('ok', { status: opened && !windowHealth ? 503 : 200 });
      if (JSON.parse(init.body).model === 'pcc' && (refuseAlways || !opened)) return new Response(JSON.stringify({ error: { message: REFUSED_503 } }), { status: 503 });
      return new Response(sseBody(SSE), { status: 200 });
    } });
  await r.svc.start();
  return r;
}
const ask = (r, requestId) => r.svc.chat({ messages: [{ role: 'user', content: 'hi' }], requestId });

test('s3 0.2 a start on the tty route makes no private-cloud call and opens no window', async () => {
  const r = await waitRig();
  assert.equal(callsTo(r), 0); assert.equal(scriptsOpened(r), 0); assert.equal(r.svc.status().route, 'tty');
  await r.svc.stop();
});

test('s3 0.2 two calls refused at the same time share one reopening, and both are answered', async () => {
  const r = await waitRig();
  const [a, b] = await Promise.all([ask(r, 'two-a'), ask(r, 'two-b')]);
  for (const got of [a, b]) { assert.equal(got.text, 'The reply is here.'); assert.equal(got.receipt.ok, true); assert.equal(got.receipt.reopened.ready, true); }
  assert.equal(scriptsOpened(r), 1, 'one window'); assert.equal(callsTo(r), 4);
  assert.equal(r.svc.status().down, null); assert.equal(r.svc.status().pccCheck.available, true);
  r.svc.shutdown();
});

test('s3 0.2 when the window cannot be opened the call ends with not-in-this-context at once, and down says it is no longer reopening', async () => {
  const r = await waitRig({ windowCode: 1 });
  const { text, receipt } = await ask(r, 'no-window');
  assert.equal(text, ''); assert.equal(receipt.ok, false); assert.equal(receipt.error.code, 'not-in-this-context');
  assert.equal(receipt.reopened.ready, false);
  assert.equal(callsTo(r), 1, 'not asked again');
  const s = r.svc.status();
  assert.equal(s.down.reopening, false); assert.match(s.down.line, /could not reopen it/); assert.equal(s.pccCheck.available, false);
  assert.equal(scriptsOpened(r), 1);
  r.svc.shutdown();
});

test('s3 0.2 /tai/pcc/cancel during the wait ends the call as aborted, and it is not asked again', async () => {
  let release;
  const r = await waitRig({ holdWindow: new Promise(res => { release = res; }) });
  const pending = ask(r, 'stop-me');
  await waitFor(() => scriptsOpened(r) === 1);
  assert.equal((await call(r.svc, 'POST', '/tai/pcc/cancel', { requestId: 'stop-me' })).body.matched, true);
  const { receipt } = await pending;
  assert.equal(receipt.ok, false); assert.equal(receipt.error.code, 'aborted'); assert.equal(receipt.reopened.ready, false);
  release();
  await waitFor(() => r.svc.status().route === 'window' && r.svc.status().state === 'ready');
  assert.equal(callsTo(r), 1, 'no retry after his Stop');
  r.svc.shutdown();
});

test('s3 0.2 the wait is bounded: after READY_TIMEOUT_MS a window that never got ready returns not-in-this-context', async () => {
  const r = await waitRig({ windowHealth: false });
  const pending = ask(r, 'slow-window');
  const bound = () => r.timers.find(t => t.ms === READY_TIMEOUT_MS && !t.cleared);
  await waitFor(() => bound() && scriptsOpened(r) === 1);
  bound().fn();
  const { receipt } = await pending;
  assert.equal(receipt.ok, false); assert.equal(receipt.error.code, 'not-in-this-context'); assert.equal(receipt.reopened.ready, false);
  assert.equal(callsTo(r), 1);
  r.svc.shutdown();
});

test('s3 0.2 a retry refused again returns not-in-this-context, sets available false and is not retried twice', async () => {
  const r = await waitRig({ refuseAlways: true });
  const { receipt } = await ask(r, 'twice');
  assert.equal(receipt.ok, false); assert.equal(receipt.error.code, 'not-in-this-context'); assert.equal(receipt.reopened.ready, true);
  assert.equal(callsTo(r), 2);
  const s = r.svc.status();
  assert.equal(s.pccCheck.available, false); assert.equal(s.down.reopening, false); assert.equal(scriptsOpened(r), 1);
  const rows = await settle(r, 2);
  assert.deepEqual(rows.map(x => [x.ok, x.code]), [[false, 'not-in-this-context'], [false, 'not-in-this-context']]);
  r.svc.shutdown();
});

test('s3 0.2 a proving call is never waited on or asked again', async () => {
  const r = await waitRig();
  const { receipt } = await r.svc.chat({ messages: [{ role: 'user', content: 'hi' }], purpose: 'prove', requestId: 'prove-1' });
  assert.equal(receipt.error.code, 'not-in-this-context'); assert.equal('reopened' in receipt, false);
  assert.equal(callsTo(r), 1); assert.equal(scriptsOpened(r), 0); assert.equal(r.svc.status().down, null);
  await r.svc.stop();
});
