// v6.8.8.9 session 1 (Gate E2): the night's read-score journal row carries `readBound`: his turns since the last night (PCC_NIGHT_MS)
// whose on-device read reached its bound (route.commandFirst.readBound === true). Made-up turns, a fixed injected clock, a temp
// folder, a stub reader, no model, no network. Counts only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from './memory.mjs';
import { createSleepService } from './sleep.mjs';
import { PCC_NIGHT_MS } from './sleepDream.mjs';

const HOUR = 3_600_000;
const NOW = new Date(2031, 0, 6, 14).getTime();
const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const turn = (id, at, commandFirst, extra = {}) => ({ turnId: id, sessionId: `s-${id}`, at, mode: 'qwen-apple', answeredBy: 'qwen', route: { intent: 'chat', deepBrain: 'pcc', ...(commandFirst ? { commandFirst } : {}) }, text: { prompt: `made-up sentence ${id}`, response: 'Made up.' }, ...extra });

async function night(turns) {
  const store = createMemoryStore({ dir: tmp('rb-mem-'), now: () => NOW });
  const pcc = { ready: () => true, plan: async () => ({ allowed: true }), quota: async () => ({ appleState: 'ready' }), chat: async () => ({ text: '{}', receipt: { ok: true, totalMs: 1 } }) };
  const commandReader = { kindOf: {}, read: async () => ({ commands: [], trace: { why: null, calls: [] } }) };
  const svc = createSleepService({ dir: tmp('rb-dir-'), memory: () => store, turns: () => turns, decide: async () => ({ values: {} }), now: () => NOW, autoTick: false, pcc,
    conversationLive: () => false, critical: () => false, idleWork: () => true, routingSet: () => null, rules: () => ({ rules: [] }), setPin: () => {}, commandReader });
  await svc.run({ scheduled: false });
  return svc.diagnosticsRows().journal.filter((x) => x.type === 'read-score');
}

test('readBound counts his turns since the last night whose read reached its bound, and no other', async () => {
  const rows = await night([
    turn('a', NOW - 2 * HOUR, { readBound: true, way: 'simple' }),
    turn('b', NOW - 3 * HOUR, { readBound: true, way: 'simple' }),
    turn('c', NOW - 4 * HOUR, { way: 'simple' }),                       // a read that ended in time: no key
    turn('d', NOW - 5 * HOUR, { readBound: false }),                    // not the value true
    turn('e', NOW - 6 * HOUR),                                           // no command read on this turn
    turn('f', NOW - PCC_NIGHT_MS - HOUR, { readBound: true }),          // an earlier night's
  ]);
  assert.equal(rows.length, 1); assert.equal(rows[0].readBound, 2); assert.ok(!JSON.stringify(rows[0]).includes('made-up sentence'), 'a count, no sentence');
});

test('with no turn that reached its bound, readBound is 0 and the row is still written', async () => {
  const rows = await night([turn('a', NOW - 2 * HOUR, { way: 'simple' })]);
  assert.equal(rows.length, 1); assert.equal(rows[0].readBound, 0);
});
