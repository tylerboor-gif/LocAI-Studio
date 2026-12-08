// v6.8.8.2 Gate A (A4) — stage pcc-1: the pure verdicts (Gate A's two stop rules at their boundaries), the filler prompt's
// exact size, the real-size prompt built from the app's own code, and the stage's list entry. No launcher, no Apple, $0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runServe, runTools, pccCall, serveResult, speedResult, imageResult, sizeResult, toolsResult, systemResult, quotaAfterResult, qwenColdResult, fillerMessages, realSizeMessages, appCode, REAL_QUESTION, FIRST_TEXT_LIMIT_MS, MIN_LARGEST_CHARS } from './probes/pcc1-lib.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const rc = (o = {}) => ({ ok: true, httpStatus: 200, firstTextMs: 500, totalMs: 900, outputChars: 100, toolCalls: 0, finishReason: 'stop', error: null, ...o });
const call = (o = {}) => ({ ok: true, status: 200, receipt: rc(o), pieces: 3, tools: 0 });
const failed = (code = 'http-500', body = 'boom') => { const st = Number(/^http-(\d+)$/.exec(code)?.[1] ?? 0); return { ok: false, status: 200, receipt: rc({ ok: false, httpStatus: st, error: { code, body } }) }; };
const UNAVAILABLE_503 = "Model 'pcc' is unavailable: Private Cloud Compute is not available in this context. Please use the Terminal app.";

test('serveResult: not running, missing, not ready, port clash, running', () => {
  assert.deepEqual([serveResult({ notRunning: true }).status, serveResult({ notRunning: true }).code], ['not-run', 'LOCAI_NOT_RUNNING']);
  assert.deepEqual([serveResult({ ok: false, status: 500 }).status, serveResult({ ok: false, status: 500 }).code], ['fail', 'HTTP_500']);
  for (const state of ['missing', 'unsupported']) { const r = serveResult({ ok: true, body: { state, reason: 'no fm' } }, null); assert.equal(r.status, 'not-run'); assert.equal(r.code, 'FM_MISSING'); }
  assert.equal(serveResult({ ok: true, body: { state: 'port-clash' } }, null).code, 'PORT_CLASH');
  const nr = serveResult({ ok: true, body: { state: 'failed', lastExit: { code: 1, signal: null } } }, null);
  assert.equal(nr.status, 'fail'); assert.equal(nr.code, 'SERVE_NOT_RUNNING');
  const ok = serveResult({ ok: true, body: { state: 'ready', fm: '/usr/bin/fm', port: 8896, flags: { port: true }, banner: { loopback: true }, upMs: 180_000, usage: { today: { calls: 2 }, learned: { learnedFrom: 1 } } } }, { appleState: 'approaching-limit' });
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'SERVE_RUNNING');
  assert.equal(ok.metrics.serveReady, true); assert.equal(ok.metrics.port, 8896); assert.equal(ok.metrics.loopbackSaid, true); assert.equal(ok.metrics.quotaBefore, 1); assert.equal(ok.metrics.upMinutes, 3);
});

test('serveResult: which route proved pcc at start (Ty, 11-25), and a failing check when no Terminal route worked', () => {
  const base = { state: 'ready', fm: '/usr/bin/fm', port: 8896, flags: { port: true }, banner: {}, upMs: 60_000 };
  const tty = serveResult({ ok: true, body: { ...base, route: 'tty', pccCheck: { available: true, tried: [{ route: 'tty', code: 'ok', httpStatus: 200 }] } } }, null);
  assert.equal(tty.code, 'SERVE_RUNNING'); assert.equal(tty.metrics.pccRoute, 1); assert.equal(tty.metrics.pccAvailable, 1); assert.equal(tty.detail.tried, 'tty:ok:200');
  const win = serveResult({ ok: true, body: { ...base, route: 'window', pccCheck: { available: true, tried: [{ route: 'tty', code: 'not-in-this-context', httpStatus: 503 }, { route: 'window', code: 'ok', httpStatus: 200 }] } } }, null);
  assert.equal(win.metrics.pccRoute, 2); assert.equal(win.detail.tried, 'tty:not-in-this-context:503,window:ok:200');
  const none = serveResult({ ok: true, body: { ...base, route: 'plain', pccCheck: { available: false, tried: [{ route: 'tty', code: 'not-in-this-context', httpStatus: 503 }, { route: 'window', code: 'automation-refused', httpStatus: null }] } } }, null);
  assert.equal(none.status, 'fail'); assert.equal(none.code, 'PCC_NOT_IN_TERMINAL'); assert.equal(none.metrics.pccRoute, 0);
  assert.equal(serveResult({ ok: true, body: { state: 'window-closed', reason: 'closed' } }, null).code, 'WINDOW_CLOSED');
  assert.equal(serveResult({ ok: true, body: base }, null).metrics.pccRoute, -1, 'an older launcher says nothing about routes');
});

test('speedResult: the 4,000 ms stop rule (median first text of the real-size calls)', () => {
  assert.equal(FIRST_TEXT_LIMIT_MS, 4000);
  const count = [call(), call()];
  const real = (ms) => [call({ firstTextMs: ms }), call({ firstTextMs: ms }), call({ firstTextMs: ms })];
  const at = speedResult(count, real(4000), 6000);
  assert.equal(at.status, 'pass'); assert.equal(at.code, 'FAST_ENOUGH');
  const over = speedResult(count, real(4001), 6000);
  assert.equal(over.status, 'fail'); assert.equal(over.code, 'FIRST_TEXT_OVER_4S');
  const mixed = speedResult(count, [call({ firstTextMs: 100 }), call({ firstTextMs: 200 }), call({ firstTextMs: 9000 })], 6000);
  assert.equal(mixed.status, 'pass', 'the median decides, not the worst');
  assert.equal(mixed.metrics.realFirstTextWorstMs, 9000); assert.equal(mixed.metrics.realFirstTextMedianMs, 200);
  const allFail = speedResult(count, [failed(), failed(), failed()], 6000);
  assert.equal(allFail.status, 'fail'); assert.equal(allFail.code, 'REAL_SIZE_FAILED'); assert.equal(allFail.detail.errorCode, 'http-500');
  const some = speedResult([call(), failed()], real(500), 6000);
  assert.equal(some.status, 'pass'); assert.equal(some.code, 'FAST_ENOUGH_SOME_FAILED');
});

test('sizeResult: the 16,000 character stop rule (largest accepted prompt)', () => {
  assert.equal(MIN_LARGEST_CHARS, 16_000);
  const t = (chars, ok = true) => (ok ? { ...call(), chars } : { ...failed('http-413', 'too big'), chars });
  assert.equal(sizeResult([t(8000), t(16_000), t(32_000), t(64_000)]).code, 'ALL_SIZES_ACCEPTED');
  const at = sizeResult([t(8000), t(16_000), t(32_000, false)]);
  assert.equal(at.status, 'pass'); assert.equal(at.code, 'LIMIT_FOUND'); assert.equal(at.metrics.largestAcceptedChars, 16_000); assert.equal(at.metrics.firstRefusedChars, 32_000); assert.equal(at.detail.errorCode, 'http-413');
  const under = sizeResult([t(8000), t(15_999), t(32_000, false)]);
  assert.equal(under.status, 'fail'); assert.equal(under.code, 'LARGEST_UNDER_16K');
  const first = sizeResult([t(8000, false)]);
  assert.equal(first.status, 'fail'); assert.equal(first.code, 'LARGEST_UNDER_16K'); assert.equal(first.metrics.largestAcceptedChars, 0);
  // Ty's pcc-1 on c94ca5e7: every pcc call was a 503 "not available in this context". No size was measured.
  const off = sizeResult([{ ...failed('http-503', UNAVAILABLE_503), chars: 8000 }]);
  assert.equal(off.status, 'not-run'); assert.equal(off.code, 'PCC_UNAVAILABLE'); assert.equal(off.detail.httpStatus, 503);
});

test('toolsResult: honoured, ignored, rejected, no receipt', () => {
  assert.equal(toolsResult({ ...call({ toolCalls: 1, finishReason: 'tool_calls' }) }).code, 'TOOLS_HONOURED');
  assert.equal(toolsResult({ ...call({ toolCalls: 0 }) }).code, 'TOOLS_IGNORED');
  const rej = toolsResult(failed('http-400', 'tools not supported'));
  assert.equal(rej.status, 'pass'); assert.equal(rej.code, 'TOOLS_REJECTED'); assert.equal(rej.detail.errorCode, 'http-400');
  assert.equal(toolsResult({ ok: false, notRunning: true, receipt: null }).code, 'LOCAI_NOT_RUNNING');
  assert.equal(toolsResult({ ok: false, receipt: null }).code, 'NO_RECEIPT');
  // Ty, 11-25: a 503 is NOT RUN, not TOOLS_REJECTED; any other non-4xx failure measured nothing either.
  const off = toolsResult(failed('http-503', UNAVAILABLE_503));
  assert.equal(off.status, 'not-run'); assert.equal(off.code, 'PCC_UNAVAILABLE'); assert.match(off.detail.errorBody, /not available in this context/);
  const broke = toolsResult(failed('transport', 'socket hang up'));
  assert.equal(broke.status, 'fail'); assert.equal(broke.code, 'TOOLS_CALL_FAILED');
});

test('systemResult: measured or failed', () => {
  assert.equal(systemResult([call(), call(), call()], 6000).code, 'SYSTEM_MEASURED');
  const f = systemResult([call(), failed(), failed()], 6000);
  assert.equal(f.status, 'pass', 'at least one answered');
  const none = systemResult([failed(), failed(), failed()], 6000);
  assert.equal(none.status, 'fail'); assert.equal(none.code, 'SYSTEM_FAILED');
});

test('quotaAfterResult: unchanged, changed, not read', () => {
  const soon = Date.now() + 3 * 3_600_000;
  assert.equal(quotaAfterResult({ appleState: 'below-limit' }, { appleState: 'below-limit', resetAt: soon }, 10).code, 'QUOTA_UNCHANGED');
  const ch = quotaAfterResult({ appleState: 'below-limit' }, { appleState: 'approaching-limit', resetAt: soon }, 10);
  assert.equal(ch.status, 'pass'); assert.equal(ch.code, 'QUOTA_CHANGED'); assert.equal(ch.metrics.quotaBefore, 0); assert.equal(ch.metrics.quotaAfter, 1); assert.equal(ch.metrics.callsSpent, 10);
  const nr = quotaAfterResult({ appleState: 'below-limit' }, { appleState: null, problem: 'not-readable' }, 4);
  assert.equal(nr.status, 'not-run'); assert.equal(nr.code, 'QUOTA_NOT_READ'); assert.equal(nr.metrics.quotaAfter, -1);
});

test('fillerMessages(n): exactly n characters of filler before the question', () => {
  for (const n of [8000, 16_000, 32_000, 64_000, 1, 100]) {
    const [m] = fillerMessages(n);
    assert.equal(m.role, 'user');
    const i = m.content.indexOf('\n\nHow many words');
    assert.equal(i, n, `${n} characters before the question`);
  }
  assert.equal(fillerMessages(8000).length, 1);
});

test('realSizeMessages: Qwen\'s own prompt from the app\'s code, 14 messages, about 6,000 characters, ending with the fixed question', async () => {
  const app = await appCode(ROOT);
  const p = realSizeMessages(app);
  assert.equal(p.messages.length, 14);
  assert.equal(p.messages[0].role, 'system');
  assert.deepEqual(p.messages.slice(1, 13).map(m => m.role), ['user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant']);
  const last = p.messages.at(-1);
  assert.equal(last.role, 'user'); assert.ok(last.content.endsWith(REAL_QUESTION));
  const total = p.messages.reduce((n, m) => n + m.content.length, 0);
  assert.ok(total >= 5500, `total ${total}`);
  assert.equal(p.chars, total);
});

test('imageResult (v6.8.8.2 B6): taken, ignored, refused, not run on 503, fail without a receipt', () => {
  const taken = imageResult(call(), true);
  assert.equal(taken.status, 'pass'); assert.equal(taken.code, 'IMAGE_TAKEN'); assert.equal(taken.verdict, 'taken'); assert.equal(taken.metrics.answerRight, true);
  const ignored = imageResult(call(), false);
  assert.equal(ignored.status, 'pass'); assert.equal(ignored.code, 'IMAGE_IGNORED'); assert.equal(ignored.verdict, 'ignored'); assert.equal(ignored.metrics.answerRight, false);
  const refused = imageResult(failed('http-400', 'images not supported'), false);
  assert.equal(refused.status, 'pass'); assert.equal(refused.code, 'IMAGE_REFUSED'); assert.equal(refused.verdict, 'refused'); assert.equal(refused.detail.errorCode, 'http-400');
  assert.equal(imageResult(failed('http-422', 'bad image'), false).verdict, 'refused', 'any 4xx is a refusal');
  // A 503 "not available in this context" measured nothing: NOT RUN, and no verdict is recorded for it.
  const off = imageResult(failed('http-503', UNAVAILABLE_503), false);
  assert.equal(off.status, 'not-run'); assert.equal(off.code, 'PCC_UNAVAILABLE'); assert.equal(off.verdict, undefined);
  // Any other failure measured nothing either: a failure, with no verdict.
  const broke = imageResult(failed('transport', 'socket hang up'), false);
  assert.equal(broke.status, 'fail'); assert.equal(broke.code, 'IMAGE_CALL_FAILED'); assert.equal(broke.verdict, undefined);
  assert.deepEqual([imageResult({ ok: false, receipt: null }, false).status, imageResult({ ok: false, receipt: null }, false).code], ['fail', 'NO_RECEIPT']);
  assert.equal(imageResult({ ok: false, notRunning: true, receipt: null }, false).code, 'LOCAI_NOT_RUNNING');
  assert.equal(imageResult({ ok: false, receipt: null }, true).verdict, undefined, 'a right answer without a receipt is still no verdict');
});

test('the stage lists its seven steps in order (Gate B adds Qwen\'s cold load) and each step\'s module exists', () => {
  const list = JSON.parse(readFileSync(join(ROOT, 'scripts/probe/probe-list.json'), 'utf8'));
  const stage = list.stages['pcc-1'];
  assert.ok(Array.isArray(stage));
  assert.deepEqual(stage.filter(s => s.startsWith('pcc1-')), ['pcc1-serve', 'pcc1-speed', 'pcc1-size', 'pcc1-tools', 'pcc1-image', 'pcc1-system', 'pcc1-qwen-cold', 'pcc1-quota']);
  for (const id of stage) { const p = list.probes[id]; assert.ok(p, id); assert.ok(existsSync(join(ROOT, p.module)), `${id}: ${p.module}`); }
});

test('qwenColdResult: the cold load time against 8 s; not installed and not running are NOT RUN', () => {
  assert.equal(qwenColdResult({ ready: true, ms: 6200, wasLoaded: true }).code, 'COLD_LOAD_UNDER_8S');
  const over = qwenColdResult({ ready: true, ms: 11_400, wasLoaded: false });
  assert.equal(over.status, 'pass', 'over 8 s asks a question; it is not a failure'); assert.equal(over.code, 'COLD_LOAD_OVER_8S'); assert.equal(over.metrics.coldLoadMs, 11_400);
  assert.equal(qwenColdResult({ notRunning: true }).code, 'LOCAI_NOT_RUNNING');
  assert.equal(qwenColdResult({ notInstalled: true }).status, 'not-run');
  assert.equal(qwenColdResult({ ready: false, failed: true, reason: 'boom' }).code, 'QWEN_FAILED');
});

test('v6.8.8.7 s1 P2: pccCall counts the route\'s whole {type:"tool"} lines (the old "tool-call" line no longer counts)', async () => {
  const ndjson = [{ type: 'text', text: 'Hi' }, { type: 'tool', name: 'look_up', arguments: '{"q":"cats"}' }, { type: 'tool', name: 'second', arguments: '{}' }, { type: 'tool-call', name: 'old_style' }, { type: 'done', receipt: rc({ toolCalls: 2 }) }].map(o => JSON.stringify(o)).join('\n') + '\n';
  const heard = [];
  const r = await pccCall({ fetchImpl: async () => new Response(ndjson, { status: 200 }), onText: t => heard.push(t) }, { requestId: 'x', messages: [] });
  assert.equal(r.tools, 2, 'two whole tool lines are counted; the retired "tool-call" type is not');
  assert.equal(r.pieces, 1); assert.equal(r.ok, true); assert.deepEqual(heard, ['Hi']);
});

/* ── v6.8.8.7 session 2, Gate A4: the stage asks the account for its spend first ── */
function allowanceStub({ plan = { allowed: true, line: 'It may spend 11 calls.' } } = {}) {
  const log = { plan: [], chat: [], urls: [] };
  const json = (b) => new Response(JSON.stringify(b), { status: 200 });
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''); log.urls.push(path);
    const body = init.body ? JSON.parse(init.body) : null;
    if (path === '/tai/pcc/plan') { log.plan.push(body); return json(plan); }
    if (path === '/tai/pcc/status') return json({ state: 'ready', port: 8896 });
    if (path === '/tai/pcc/quota') return json({ appleState: 'below-limit' });
    if (path === '/tai/pcc/chat') { log.chat.push(body); return new Response(`${JSON.stringify({ type: 'text', text: 'ok' })}\n${JSON.stringify({ type: 'done', receipt: { httpStatus: 200 } })}\n`); }
    return json({});
  };
  return { fetchImpl, log, ctx: { platform: 'darwin', out: { write() {} }, fetchImpl } };
}

test('A4 runServe asks the account once for the stage\'s 11 calls; a step that spends does not run when the answer was no, naming why, and sends nothing', async () => {
  const no = allowanceStub({ plan: { allowed: false, why: 'check-budget', line: 'Checks have 3 of 40 left.' } });
  await runServe(no.ctx);
  assert.deepEqual(no.log.plan, [{ purpose: 'probe', planned: 11, route: 'pcc' }]);
  const r = await runTools(no.ctx);
  assert.deepEqual([r.status, r.code], ['not-run', 'ALLOWANCE_CHECK_BUDGET']); assert.equal(no.log.chat.length, 0, 'no private-cloud call');
  assert.equal(no.log.plan.length, 1, 'asked once for the whole stage, not per step');
  const yes = allowanceStub();
  await runServe(yes.ctx); await runTools(yes.ctx);
  assert.equal(yes.log.chat.length, 1, 'allowed: the tools step made its one call');
});
