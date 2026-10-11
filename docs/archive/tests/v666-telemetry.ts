// v6.6.6 §34–§39 — cross-space outcome telemetry.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  confidenceOf, mayRankOn, summarizeQuality, failedGenerationAccounting,
  type ConversationalOutcome,
} from '../src/utils/outcomeBridge';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };

let passed = 0, failed = 0;
const test = (name: string, run: () => unknown) => {
  try { run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1200) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');
const o = (over: Partial<ConversationalOutcome> = {}): ConversationalOutcome =>
  ({ surface: 'interact', executionIds: ['e1'], status: 'succeeded', ...over });

test('§34: the bridge normalizes into telemetry v2 — no third schema', () => {
  const bridge = src('src/utils/outcomeBridge.ts');
  assert.match(bridge, /from '\.\/telemetry'/, 'it must use the existing module');
  assert.match(bridge, /recordOutcome\(/, 'and the existing recorder');
  /* The failure mode named in the plan: a new datastore instead of consistent
     emission into the one that exists. */
  /* Checked against CODE: the module's own header names the thing it refuses
     to build, which is documentation rather than a violation. */
  const code = bridge.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /TelemetryV3|schemaVersion: 3|idbPut|new Map\(\)/,
    'no second datastore, ring buffer or schema version');
  assert.doesNotMatch(bridge.replace(/\/\*[\s\S]*?\*\//g, ''), /interface .*Execution\b/,
    'execution shapes belong to telemetry.ts');
});

test('§36: confidence comes from what happened, not from which surface', () => {
  /* A Roundtable outcome a person accepted outranks an unchecked Hub one. */
  assert.equal(confidenceOf(o({ surface: 'roundtable', userAccepted: true })), 'reviewed');
  assert.equal(confidenceOf(o({ surface: 'hub' })), 'observed');
  assert.equal(confidenceOf(o({ surface: 'interact', verifier: 'passed' })), 'verified');
  assert.equal(confidenceOf(o({ surface: 'interact', verifier: 'failed' })), 'verified',
    'a verifier that ran and failed is still verified evidence');
  /* Explicit rejection is reviewed evidence too — it is a judgement. */
  assert.equal(confidenceOf(o({ userAccepted: false })), 'reviewed');
});

test('§36/§37: silence is history, never a quality signal', () => {
  /* The exact flattening the plan warns about: "nobody complained" must not
     aggregate into "this model is good". */
  assert.equal(mayRankOn('observed'), false);
  assert.equal(mayRankOn('reviewed'), true);
  assert.equal(mayRankOn('verified'), true);

  const silent = Array.from({ length: 20 }, () => o());
  const q = summarizeQuality(silent);
  assert.equal(q.rankable, 0, 'twenty unchecked successes rank nothing');
  assert.equal(q.observedOnly, 20, 'but they are still recorded as history');
  assert.equal(q.insufficient, true);
  assert.match(q.note, /history rather than evidence/);
});

test('§37: a small amount of real evidence beats a large amount of silence', () => {
  const mixed = [
    o({ verifier: 'passed' }),
    o({ verifier: 'passed' }),
    o({ userAccepted: false, status: 'failed' }),
    ...Array.from({ length: 50 }, () => o()),
  ];
  const q = summarizeQuality(mixed);
  assert.equal(q.rankable, 3);
  assert.equal(q.observedOnly, 50);
  assert.equal(q.succeeded, 2);
  assert.equal(q.failed, 1);
  assert.equal(q.insufficient, false);
  assert.match(q.note, /3 checked outcomes/);
});

test('§38: quality evidence carries no spend', () => {
  const q = summarizeQuality([o({ verifier: 'passed' }), o({ verifier: 'passed' }), o({ verifier: 'passed' })]);
  assert.equal(Object.prototype.hasOwnProperty.call(q, 'usd'), false);
  assert.doesNotMatch(JSON.stringify(q), /usd|cost|spend/i,
    'an expensive model is not a wrong model — joining them here is how cost becomes a quality score');
  const bridge = src('src/utils/outcomeBridge.ts').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(bridge, /usd:/, 'the bridge never writes cost onto an outcome');
});

test('§39: a failed generation still costs money, and says so', () => {
  const acct = failedGenerationAccounting(o({ surface: 'projects', status: 'failed' }));
  assert.equal(acct.outcomeStatus, 'failed');
  assert.equal(acct.spendStillCounts, true);
  assert.match(acct.note, /still counted on the ledger/);
  /* Neither hidden cost nor invented success. */
  assert.doesNotMatch(acct.note, /succeeded/);
});

test('§35: outcomes carry references, never payloads', () => {
  const bridge = src('src/utils/outcomeBridge.ts');
  assert.match(bridge, /executionIds: o\.executionIds/, 'executions are referenced by id');
  assert.doesNotMatch(bridge.replace(/\/\*[\s\S]*?\*\//g, ''), /content|messages|transcript/,
    'no conversation content may enter telemetry');
});

console.log(`v6.6.6 telemetry bridge: ${passed} passed, ${failed} failed. $0 — no provider, no network.`);
process.exit(failed ? 1 : 0);
