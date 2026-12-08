// v6.8.8.7 session 1, Gate P1: what the private cloud really said, as the page shows it. Made-up data, a fixed clock, no network.
// Proves: pccCallFactsOf keeps Apple's words (bounded, whitespace collapsed) and drops a non-string; the check-up's callLine
// starts with them; lastFailureLine names the newest private-cloud call that did not answer, in words. (v6.8.8.7 s2: the
// page joins it to "Private cloud today" in PrivateCloudToday.tsx: mounted in v6887-s2-allowance-chip.tsx.)
import '../support/setup';
import { strict as assert } from 'node:assert';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { pccCallFactsOf } from '../../src/utils/tai/sessionProtocol';
import { callLine, type EvalCall } from '../../src/utils/tai/insights/client';
import { lastFailureLine, type PccReceipt } from '../../src/utils/tai/brains/pccServe';

const C = { claim: undefined as never };
const NOW = new Date(2026, 10, 28, 15, 0).getTime();            // a fixed made-up clock
const AT = new Date(2026, 10, 28, 14, 30).getTime();            // earlier the same day
const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const receipt = (over: Partial<PccReceipt> = {}): PccReceipt => ({ id: 'r', at: AT, model: 'pcc', purpose: 'turn', ok: false, httpStatus: 200, firstTextMs: null, totalMs: 900, promptChars: 10, outputChars: 0, finishReason: null, toolCalls: 0,
  error: { code: 'stream-ended-early', body: 'Daily limit reached' }, ...over });

proves({ ...C, id: 'v6887.s1.p1_a_call_keeps_what_apple_said_bounded_and_collapsed', evidence: 'production-behavior', sourceRef: 'sessionProtocol.ts pccCallFactsOf' }, () => {
  const base = { code: 'stream-ended-early', httpStatus: 200, finishReason: null, bytes: 321, ms: 900 };
  assert.deepEqual(pccCallFactsOf({ ...base, message: 'Daily limit reached' }), { ...base, message: 'Daily limit reached' }, 'a message is kept with the five facts');
  assert.equal(pccCallFactsOf({ ...base, message: '  Too   many\n requests \t today  ' })!.message, 'Too many requests today', 'whitespace is collapsed and the ends trimmed');
  assert.equal(pccCallFactsOf({ ...base, message: 'm'.repeat(500) })!.message!.length, 200, 'bounded to 200 characters');
  for (const bad of [42, null, { text: 'x' }, ['a'], true]) assert.equal('message' in pccCallFactsOf({ ...base, message: bad })!, false, `a ${typeof bad} message is dropped`);
  assert.equal('message' in pccCallFactsOf({ ...base, message: '  \n ' })!, false, 'a blank message is dropped, not kept as empty');
  assert.equal('message' in pccCallFactsOf(base)!, false, 'no message: none made up');
});

proves({ ...C, id: 'v6887.s1.p1_the_call_line_starts_with_apples_words_when_there_are_some', evidence: 'production-behavior', sourceRef: 'insights/client.ts callLine' }, () => {
  const c: EvalCall = { code: 'http-429', httpStatus: 429, finishReason: null, bytes: 87, ms: 412 };
  assert.equal(callLine(c), 'http-429 · HTTP 429 · finish none · 87 bytes · 412 ms', 'without a message the line is as before');
  assert.equal(callLine({ ...c, message: 'Slow down' }), 'Apple said "Slow down" · http-429 · HTTP 429 · finish none · 87 bytes · 412 ms', 'with one, Apple\'s words come first');
  assert.equal(callLine({ ...c, httpStatus: null, ms: null, message: 'Hm' }), 'Apple said "Hm" · http-429 · finish none · 87 bytes · time not known');
});

proves({ ...C, id: 'v6887.s1.p1_last_failure_line_names_the_newest_call_that_did_not_answer', evidence: 'production-behavior', sourceRef: 'pccServe.ts lastFailureLine' }, () => {
  assert.equal(lastFailureLine(undefined, NOW), null, 'no receipts: nothing to say'); assert.equal(lastFailureLine([], NOW), null);
  assert.equal(lastFailureLine([receipt({ at: AT - 5000 }), receipt({ ok: true, error: null })], NOW), null, 'the newest call answered, so an older failure is not news');
  assert.equal(lastFailureLine([receipt()], NOW), `Last call did not answer ${clock(AT)}: Apple said "Daily limit reached" (stream-ended-early, HTTP 200)`, 'a failed call with a body: the words, the code and the status, the time of day for today');
  assert.equal(lastFailureLine([receipt({ error: { code: 'stream-ended-early', body: '  Too   many\n today ' } })], NOW), `Last call did not answer ${clock(AT)}: Apple said "Too many today" (stream-ended-early, HTTP 200)`, 'the body\'s whitespace is collapsed');
  assert.equal(lastFailureLine([receipt({ error: { code: 'stream-ended-early', body: 'b'.repeat(400) } })], NOW)!.match(/"(b+)"/)![1].length, 200, 'the words are bounded to 200');
  assert.equal(lastFailureLine([receipt({ error: { code: 'stream-ended-early', body: '' }, httpStatus: null })], NOW), `Last call did not answer ${clock(AT)}: Apple said nothing readable (stream-ended-early)`, 'an empty body says so, and no status is invented');
  assert.equal(lastFailureLine([receipt({ error: { code: 'http-429', body: '   ' } })], NOW)!.includes('Apple said nothing readable'), true, 'a blank body is nothing readable');
  const newest = lastFailureLine([receipt({ at: AT + 60_000, error: { code: 'http-503', body: 'newer' }, httpStatus: 503 }), receipt({ at: AT, error: { code: 'old', body: 'older' } })], NOW)!;
  assert.match(newest, /"newer" \(http-503, HTTP 503\)/, 'the newest by time, whatever order the list is in');
  assert.equal(lastFailureLine([receipt({ at: AT - 5000 }), receipt({ at: AT, model: 'system', ok: true, error: null })], NOW)!.includes('Daily limit reached'), true, 'a system-model receipt is not the private cloud: it neither hides nor replaces its failure');
  assert.equal(lastFailureLine([receipt({ at: AT, model: 'system', error: { code: 'x', body: 'on-device' } })], NOW), null, 'a failed system receipt alone is ignored');
});

proves({ ...C, id: 'v6887.s1.p1_private_cloud_today_adds_the_failure_only_when_the_last_call_failed', evidence: 'production-behavior', sourceRef: 'pccServe.ts lastFailureLine (the page joins it after accountDetail)' }, () => {
  assert.equal(lastFailureLine([receipt({ ok: true, error: null })], NOW), null, 'the last call answered: no failure part to add');
  assert.equal(lastFailureLine(undefined, NOW), null, 'no receipts: no failure part');
  assert.match(lastFailureLine([receipt()], NOW)!, /^Last call did not answer .*Apple said "Daily limit reached"/, 'the last call failed: the part the page appends');
});

finishEvidenceSuite('v6887-s1-pcc-said');
