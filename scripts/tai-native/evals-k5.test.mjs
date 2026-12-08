// v6.8.8.6 session 6C, item K5: the check-up says what happened, in words. Pure parts, made-up data, no network, no Swift.
// Cause: AppleEvaluation.swift throws when every sample's model call failed, so there is no result.json and `swift test`
// exits 1 in about half a second; the launcher reads the private cloud's receipts for the step's window instead of printing
// the test tail. These tests pin the receipt filter, the scoring split, the call facts and the export's calls cell.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { failedCallsSince, scoredOnly, CALL_FAILED, CALLS_KEPT, PCC_NOT_RUN_LINE, MODEL_NOT_RUN_LINE } from './evals.mjs';
import { callFacts, readChatStream } from '../locai-pcc-service.mjs';
import { createTelemetryStore, BENCH_KINDS } from '../tai-store/telemetry.mjs';

const T = 1_700_000_000_000;   // a fixed made-up clock; nothing here reads today's date
const rec = (over = {}) => ({ purpose: 'checkup', ok: false, at: T + 10, httpStatus: 429, finishReason: null, bytes: 87, totalMs: 412, error: { code: 'http-429', body: 'slow down' }, ...over });

test('callFacts: code, status, finish reason, bytes and ms as numbers and codes; a message only on a failed receipt with a body (v6.8.8.7 s1 P1)', () => {
  assert.deepEqual(callFacts(rec({ error: { code: 'http-429' } })), { code: 'http-429', httpStatus: 429, finishReason: null, bytes: 87, ms: 412 }, 'no body: no message');
  assert.deepEqual(callFacts({ ok: true, httpStatus: 200, finishReason: 'stop', bytes: 2048, totalMs: 900 }), { code: 'ok', httpStatus: 200, finishReason: 'stop', bytes: 2048, ms: 900 });
  assert.deepEqual(callFacts({ ok: false }), { code: 'error', httpStatus: null, finishReason: null, bytes: 0, ms: null }, 'a receipt with nothing on it reads as an error with nothing known');
  assert.deepEqual(callFacts(undefined), { code: 'error', httpStatus: null, finishReason: null, bytes: 0, ms: null });
  assert.equal(callFacts({ error: { code: 'c'.repeat(100) }, finishReason: 'f'.repeat(100) }).code.length, 40);
  assert.equal(callFacts({ finishReason: 'f'.repeat(100) }).finishReason.length, 32);
  assert.deepEqual(Object.keys(callFacts(rec({ error: { code: 'x' } }))), ['code', 'httpStatus', 'finishReason', 'bytes', 'ms']);
  // the message: Apple's words on a failed receipt, trimmed and bounded
  const said = callFacts(rec());
  assert.equal(said.message, 'slow down', 'a failed receipt with a body carries it');
  assert.deepEqual(Object.keys(said), ['code', 'httpStatus', 'finishReason', 'bytes', 'ms', 'message']);
  assert.equal(callFacts(rec({ error: { code: 'x', body: '   padded words \n ' } })).message, 'padded words', 'trimmed');
  assert.equal(callFacts(rec({ error: { code: 'x', body: 'm'.repeat(500) } })).message.length, 200, 'bounded to 200 characters');
  assert.equal('message' in callFacts(rec({ error: { code: 'x', body: '' } })), false, 'an empty body: no message');
  assert.equal('message' in callFacts(rec({ error: { code: 'x', body: '  \n ' } })), false, 'a blank body: no message');
  assert.equal('message' in callFacts(rec({ error: { code: 'x' } })), false, 'no body: no message');
  assert.equal('message' in callFacts({ ok: true, httpStatus: 200, finishReason: 'stop', bytes: 1, totalMs: 1, error: { body: 'left over' } }), false, 'an ok receipt never carries one');
});

test('readChatStream: onBytes is told each piece read, so a stream that breaks still says how much came back', async () => {
  const enc = new TextEncoder();
  const pieces = ['data: {"choices":[{"delta":{"content":"Hi"}}]}\n\n', 'data: {"choices":[{"delta":{"content":" there"},"finish_reason":"stop"}]}\n\n', 'data: [DONE]\n\n'].map(p => enc.encode(p));
  const body = new ReadableStream({ start(c) { for (const p of pieces) c.enqueue(p); c.close(); } });
  let bytes = 0, text = '';
  const s = await readChatStream(body, { onBytes: n => { bytes += n; }, onText: t => { text += t; } });
  assert.equal(bytes, pieces.reduce((n, p) => n + p.byteLength, 0), 'every byte read is counted');
  assert.equal(text, 'Hi there'); assert.equal(s.finishReason, 'stop');
  // without onBytes nothing changes
  const again = await readChatStream(new ReadableStream({ start(c) { c.enqueue(pieces[1]); c.close(); } }));
  assert.equal(again.finishReason, 'stop');
});

test('failedCallsSince: only failed check-up calls from the step\'s start on, as call facts, newest kept', () => {
  const receipts = [
    rec({ at: T - 1 }),                                   // before the step began
    rec({ purpose: 'turn' }),                             // a conversation turn, not the check-up
    rec({ ok: true, httpStatus: 200, error: null }),      // answered
    rec({ at: T, error: { code: 'aborted' } }),           // the step's first instant counts
    rec({ at: T + 5, httpStatus: null, bytes: 0, totalMs: 0, error: { code: 'not-running' } }),
    null, 'junk', { purpose: 'checkup' },                 // not receipts / no ok:false
  ];
  const got = failedCallsSince(receipts, T);
  assert.deepEqual(got.map(c => c.code), ['aborted', 'not-running']);
  assert.deepEqual(got[1], { code: 'not-running', httpStatus: null, finishReason: null, bytes: 0, ms: 0 });
  assert.deepEqual(failedCallsSince(receipts, T + 6), [], 'a later window sees none');
  assert.deepEqual(failedCallsSince(undefined, T), []); assert.deepEqual(failedCallsSince('x', T), []);
});

test('failedCallsSince: at most CALLS_KEPT, the latest ones', () => {
  assert.equal(CALLS_KEPT, 12);
  const many = Array.from({ length: 30 }, (_, i) => rec({ at: T + i, error: { code: `e${i}` } }));
  const got = failedCallsSince(many, T);
  assert.equal(got.length, CALLS_KEPT);
  assert.equal(got[0].code, 'e18'); assert.equal(got.at(-1).code, 'e29');
  assert.equal(failedCallsSince(many, T, 3).length, 3);
});

test('scoredOnly: a sample whose model call failed leaves the score; counts are redone on the scored rows', () => {
  const rows = [{ id: 'a', pass: true, grade: 'good' }, { id: 'b', pass: false, grade: 'wrong', actual: CALL_FAILED }, { id: 'c', pass: false, grade: 'poor', actual: 'meh' }, { id: 'd', pass: true, grade: 'good' }, { id: 'e', pass: false, grade: 'wrong', actual: CALL_FAILED }];
  const r = scoredOnly(rows, { samples: 5, passed: 2, graded: { good: 2, wrong: 3 }, metrics: { x: 1 } });
  assert.deepEqual(r.rows.map(x => x.id), ['a', 'c', 'd']);
  assert.deepEqual(r.notRun, ['b', 'e']);
  assert.deepEqual(r.summary, { samples: 3, passed: 2, graded: { good: 2, poor: 1 }, metrics: { x: 1 }, notRun: 2 });
});

test('scoredOnly: nothing failed leaves the rows and the summary untouched; all failed leaves nothing scored', () => {
  const rows = [{ id: 'a', pass: true, grade: 'good' }], summary = { samples: 1, passed: 1, graded: { good: 1 } };
  const same = scoredOnly(rows, summary);
  assert.deepEqual(same, { rows, summary, notRun: [] });
  const all = scoredOnly([{ id: 'a', actual: CALL_FAILED }, { id: 'b', actual: CALL_FAILED }], { samples: 2, passed: 0, graded: { wrong: 2 } });
  assert.deepEqual(all.rows, []); assert.deepEqual(all.notRun, ['a', 'b']);
  assert.deepEqual(all.summary, { samples: 0, passed: 0, graded: {}, notRun: 2 });
  assert.deepEqual(scoredOnly(undefined, null), { rows: [], summary: null, notRun: [] });
});

test('the not-run lines are plain words and carry no codes', () => {
  assert.equal(PCC_NOT_RUN_LINE, "Apple's private cloud did not answer; this skill was not scored");
  assert.equal(MODEL_NOT_RUN_LINE, 'The model did not answer; this skill was not scored');
  assert.equal(CALL_FAILED, '(the model call failed)');
});

test('telemetry: evaluation-not-run is a bench kind; its step exports a not-run row with the line as actual and the calls cell', () => {
  assert.ok(BENCH_KINDS.includes('evaluation-not-run'));
  const tel = createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-k5-')), now: () => T });
  const calls = [{ code: 'http-429', httpStatus: 429, finishReason: null, bytes: 87, ms: 412 }, { code: 'stream-ended-early', httpStatus: 200, finishReason: 'length', bytes: 1024, ms: 9000 }];
  tel.putBench({ id: 'r7:latency:pcc:not-run', kind: 'evaluation-not-run', suiteId: 'latency', at: T, runId: 'r7', size: 'quick', engine: 'swift', skillId: 'latency', subject: 'pcc', reason: PCC_NOT_RUN_LINE, calls });
  tel.putBench({ id: 'r8:latency:pcc:not-run', kind: 'evaluation-not-run', suiteId: 'latency', at: T, runId: 'r8', size: 'quick', engine: 'swift', skillId: 'latency', subject: 'pcc', reason: PCC_NOT_RUN_LINE });
  const csv = tel.exportData('checkup', 'csv', 'r7').trim().split('\n');
  const head = csv[0].split(',');
  assert.ok(head.includes('calls') && head.at(-1) === 'calls', 'the export has a calls column');
  assert.equal(csv.length, 2, 'one row for the step');
  const row = csv[1];
  assert.ok(row.includes(',not-run,'), 'grade not-run'); assert.ok(row.includes(PCC_NOT_RUN_LINE) || row.includes(`"${PCC_NOT_RUN_LINE}"`), 'the line is the actual');
  assert.ok(row.endsWith('code=http-429 status=429 finish=none bytes=87 ms=412; code=stream-ended-early status=200 finish=length bytes=1024 ms=9000'), 'calls are code, status, finish, bytes, ms joined by "; "');
  assert.ok(row.startsWith('r7,'), 'the run it belongs to');
  const none = tel.exportData('checkup', 'csv', 'r8').trim().split('\n')[1];
  assert.ok(none.endsWith(',') && !none.includes('code='), 'no calls: the cell is empty');
  const json = tel.exportData('checkup', 'json', 'r7');
  assert.equal(json.notRun.length, 1); assert.equal(json.notRun[0].reason, PCC_NOT_RUN_LINE); assert.equal(json.notRun[0].calls.length, 2);
  assert.equal(json.failures.length, 0, 'not run is not a failure'); assert.equal(json.rows.length, 0, 'and not a scored row');
});

test('telemetry: a sample whose call failed exports as a not-run row on its run, beside the scored ones', () => {
  const tel = createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-k5-')), now: () => T });
  tel.putBench({ id: 'r9:fast:pcc', kind: 'evaluation', suiteId: 'fast', at: T, runId: 'r9', subject: 'pcc', size: 'quick', engine: 'apple-evaluations', summary: { samples: 1, passed: 1, graded: { good: 1 }, notRun: 1 }, timing: {},
    samples: [{ id: 'f01', pass: true, grade: 'good' }], notRun: ['f02'], calls: [{ code: 'http-503', httpStatus: 503, finishReason: null, bytes: 0, ms: 50 }] });
  const lines = tel.exportData('checkup', 'csv', 'r9').trim().split('\n');
  assert.equal(lines.length, 3);
  const nr = lines.find(l => l.includes(',f02,'));
  assert.ok(nr && nr.includes(',,not-run,') && nr.endsWith('code=http-503 status=503 finish=none bytes=0 ms=50'));
  assert.ok(lines.find(l => l.includes(',f01,')).includes(',true,good,'));
});
