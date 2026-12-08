// v6.8.8.2 Gate A: the launcher's fm serve supervisor, its streaming client with receipts, and the 60-day usage log.
// Everything is injected: no real `fm`, no real network (the one local port check is a loopback connect). $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serveFlags, readBanner, backoffFor, learnThresholds, todayOf, createPccUsageLog, readChatStream, createPccService, RESTART_BACKOFF_MS, USAGE_KEEP_DAYS } from './locai-pcc-service.mjs';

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
function rig({ platform = 'darwin', fm = true, port = null, fetchImpl, readQuota = null, helpText = 'Usage: fm serve\n  --port <n>\n  --host <h>\n',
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
    checkContext, openTty: () => { if (!tty) throw Object.assign(new Error('no tty'), { code: 'ENXIO' }); return 77; }, closeFd: (fd) => closedFds.push(fd),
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
  const r = rig({ port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(() => false) });
  const s = await r.svc.start();
  assert.equal(s.state, 'ready'); assert.equal(s.route, 'tty');
  const [serve] = r.serves();
  assert.equal(serve.stdin, 77, 'the real /dev/tty descriptor, opened by the launcher'); assert.deepEqual(r.closedFds, [77], 'the launcher closes its copy');
  assert.equal(s.pccCheck.available, true); assert.equal(s.pccCheck.via, 'tty');
  assert.deepEqual(s.pccCheck.tried.map(t => [t.route, t.code]), [['tty', 'ok']]);
  const pccCalls = r.fetches.filter(u => String(u).endsWith('/v1/chat/completions'));
  assert.equal(pccCalls.length, 1, 'exactly one check call');
  assert.equal(r.svc.status().receipts.at(-1).purpose, 'test');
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
  const r = rig({ port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(n => n === 1), pidAlive: (pid) => pid === 5150 && alive,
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
  const r = rig({ port: PORT, checkContext: true, tty: false, fetchImpl: routeFetch(() => false), pidAlive: (pid) => pid === 5150 && alive,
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
  const r = rig({ port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(() => true),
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
  const noPcc = rig({ port: PORT, checkContext: true, tty: true, fetchImpl: routeFetch(() => true), osascript: async () => ({ code: 1, stdout: '', stderr: 'execution error: Not authorized to send Apple events to Terminal. (-1743)' }) });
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
