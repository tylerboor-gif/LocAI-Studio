// v6.8.8.6 session 4 (Gate M): `node scripts/sleep-heavy.mjs` prints what the heavier pass did. heavyRunLines is pure; importing the
// module must not run main (it guards on argv), so this file never reaches the launcher. No network, no clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { heavyRunLines } from './sleep-heavy.mjs';

const STOPS = ['kept', 'nothing-to-try', 'no-draft', 'unsupported', 'composed-failed', 'set-lost', 'check-unavailable', 'cap', 'conversation'];

test('importing the module does not run main: no request is made', async () => {
  const real = globalThis.fetch; let called = 0;
  globalThis.fetch = async () => { called++; throw new Error('must not be called'); };
  try { await import(`./sleep-heavy.mjs?again=${called}`); } finally { globalThis.fetch = real; }
  assert.equal(called, 0); assert.equal(typeof heavyRunLines, 'function');
});

test('a run that did not happen says why: a conversation is going on, and the other reasons', () => {
  assert.deepEqual(heavyRunLines({ ran: false, why: 'conversation' }), ['No pass ran: a conversation is going on.']);
  assert.match(heavyRunLines({ ran: false, why: 'paused' })[0], /sleep is paused/);
  assert.match(heavyRunLines({ ran: false, why: 'idle-work-off' })[0], /“Idle work” is off/);
  assert.match(heavyRunLines({ ran: false, why: 'memory-critical' })[0], /short of memory/);
  assert.equal(heavyRunLines({ ran: false, why: 'not-yet' })[0], 'No pass ran: not-yet.', 'an unknown reason is printed as it is');
  assert.match(heavyRunLines({ ran: false })[0], /did not say why/);
  assert.match(heavyRunLines(null)[0], /did not say why/); assert.equal(heavyRunLines(undefined).length, 1);
});

test('a finished run prints how long it took and the private-cloud calls, then the heavier step and the changes', () => {
  const lines = heavyRunLines({ ran: true, finished: true, tookMs: 42_000, pccCalls: 5, changes: 2 }, { heavy: { stop: 'kept', candidates: 2, cases: 4, decisions: 19 } });
  assert.equal(lines[0], 'Took 42 s; 5 private-cloud calls.');
  assert.equal(lines[1], 'The heavier step kept a change (Check-up › System & Spend › Sleep shows it with Undo): 2 candidates on 4 cases, 19 decisions.');
  assert.equal(lines[2], '2 change(s) in this pass.'); assert.equal(lines.length, 3);
  assert.equal(heavyRunLines({ ran: true, tookMs: 600_000, pccCalls: 1, changes: [] }, null)[0], 'Took 10 min; 1 private-cloud call.', 'minutes past 90 seconds, a singular call');
  assert.equal(heavyRunLines({ ran: true, tookMs: 89_000, pccCalls: 0, changes: [] }, null)[0], 'Took 89 s; 0 private-cloud calls.');
  assert.equal(heavyRunLines({ ran: true, tookMs: 90_000 }, null)[0], 'Took 2 min; 0 private-cloud calls.', 'a missing count is none');
  assert.match(heavyRunLines({ ran: true }, null)[0], /^Took \?;/, 'no time is a question mark, never NaN');
  assert.equal(heavyRunLines({ ran: true, tookMs: 1000, changes: [{}, {}, {}] }, null).at(-1), '3 change(s) in this pass.', 'a list of changes is counted');
});

test('each heavy stop code has words, and none falls through to the raw code', () => {
  for (const stop of STOPS) {
    const line = heavyRunLines({ ran: true, tookMs: 1000, pccCalls: 0, changes: 0 }, { heavy: { stop } })[1];
    assert.match(line, /^The heavier step /, stop); assert.ok(!line.includes(`(${stop})`), `${stop} has its own words: ${line}`);
  }
  assert.match(heavyRunLines({ ran: true, tookMs: 1, changes: 0 }, { heavy: { stop: 'set-lost' } })[1], /cost the routing set a case/);
  assert.match(heavyRunLines({ ran: true, tookMs: 1, changes: 0 }, { heavy: { stop: 'check-unavailable' } })[1], /waits for the next night/);
  assert.match(heavyRunLines({ ran: true, tookMs: 1, changes: 0 }, { heavy: { stop: 'cap' } })[1], /drafts are used up/);
  assert.match(heavyRunLines({ ran: true, tookMs: 1, changes: 0 }, { heavy: { stop: 'strange' } })[1], /stopped \(strange\)/, 'an unknown code is shown in brackets');
  assert.match(heavyRunLines({ ran: true, tookMs: 1, changes: 0 }, { heavy: { stop: null } })[1], /did not finish/);
  assert.equal(heavyRunLines({ ran: true, tookMs: 1, changes: 0 }, null)[1], 'The heavier step did not run.');
  assert.equal(heavyRunLines({ ran: true, tookMs: 1, changes: 0 }, { heavy: null })[1], 'The heavier step did not run.');
  assert.ok(!heavyRunLines({ ran: true, tookMs: 1, changes: 0 }, { heavy: { stop: 'no-draft', cases: 0 } })[1].includes('candidates'), 'no cases, no counts');
});

test('a run that yielded says it stopped, and why, and that the rest waits', () => {
  const lines = heavyRunLines({ ran: true, yielded: 'conversation', tookMs: 5000, pccCalls: 2, changes: 0 }, { heavy: { stop: 'conversation' } });
  assert.equal(lines[0], 'Took 5 s; 2 private-cloud calls.');
  assert.equal(lines[1], 'It stopped (a conversation is going on); the rest waits for the next pass.');
  assert.equal(lines[2], 'The heavier step stopped for a conversation.');
  assert.match(heavyRunLines({ ran: true, yielded: 'paused', tookMs: 1 }, null)[1], /It stopped \(sleep is paused/);
  assert.match(heavyRunLines({ ran: true, yielded: 'odd', tookMs: 1 }, null)[1], /It stopped \(odd\)/);
  assert.ok(!heavyRunLines({ ran: true, tookMs: 1 }, null).some((l) => l.startsWith('It stopped')), 'a finished run does not say it stopped');
});
