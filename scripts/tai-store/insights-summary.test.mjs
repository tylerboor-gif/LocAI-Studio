// v6.8.7.2 D10 — the insights summary: raw aggregates for the TAI's models lens, read when asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTelemetryStore } from './telemetry.mjs';

const DAY = 86_400_000;
const T = Date.UTC(2026, 10, 13, 15, 0, 0);
const store = () => createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-insights-')), now: () => T });
const turn = (id, at, answeredBy, extra = {}) => ({ turnId: id, sessionId: 's1', mode: 'qwen-apple', at, answeredBy, fingerprintId: extra.fp ?? null,
  stages: { transcriptFinal: at, brainFirstToken: at + (extra.firstMs ?? 900), turnEnd: at + (extra.totalMs ?? 3000) },
  route: extra.route ?? null, assists: extra.assists ?? [], apple: null, qwen: extra.qwen ?? null,
  outcome: { reaskedWithin30s: false, ownerCorrection: false, ownerRating: null, cancelledByBargeIn: false, delivery: 'heard', endedBy: null }, resources: null, text: { prompt: 'p', response: 'r' } });

test('summary counts who answered in range, keeps 14 days of speed points for "your normal", and tags each point', () => {
  const tel = store();
  const fp = tel.putFingerprint({ macOS: { build: '26B123' } }).id;
  tel.putTurns([
    turn('a1', T - 1000, 'apple', { fp, firstMs: 800 }),
    turn('q1', T - 2000, 'qwen', { fp, firstMs: 2500, qwen: { ttftMs: 2500, tokensPerSecond: 20, promptTokens: 10, outputTokens: 50, contextTokens: 100 } }),
    turn('q2', T - 3000, 'qwen', { assists: [{ kind: 'recall', ms: 5, charsSaved: 1, estQwenTokensSaved: 1, estimate: true }] }),
    turn('w1', T - 4000, 'qwen', { route: { intent: 'web', read: 'host-first' } }),
    turn('b1', T - 4500, 'none', { route: { intent: 'browser-interact' } }),
    turn('c1', T - 5000, 'cloud'),
    turn('old', T - 10 * DAY, 'apple', { firstMs: 700 }),   // outside 7d, inside the 14-day normal window
    turn('ancient', T - 40 * DAY, 'apple', { firstMs: 600 }),
  ]);
  const s = tel.insightsSummary({ range: '7d' });
  assert.equal(s.range, '7d');
  assert.equal(s.turns, 6, 'only turns inside the range are counted');
  assert.deepEqual(s.routing, { apple: 1, appleAssisted: 1, qwen: 1, web: 1, cloud: 1, none: 1, deepPcc: 0, deepApple: 0 });   // v6.8.8.2: the deep seat's private-cloud and Apple-on-device counts (none in these records)
  assert.equal(s.models.apple.turns, 1);
  assert.deepEqual(Object.keys(s.byIntent).sort(), ['browser-interact', 'unknown', 'web'], 'turns without a routed intent count as unknown');
  assert.equal(s.byIntent.web.web, 1, 'answers from the web are counted (v6.8.7.1 fresh-information turns)');
  assert.equal(s.byIntent['browser-interact'].interact, 1, 'LocAI Browser Interact tasks are counted');
  assert.deepEqual(s.models.apple.firstWordsMs.map((p) => p.value), [700, 800], 'speed points look back 14 days, not 40');
  const p = s.models.apple.firstWordsMs.find((x) => x.value === 800);
  assert.deepEqual([p.model, p.mode, p.macosBuild], ['apple', 'qwen-apple', '26B123'], 'each point says which model, mode and macOS build');
  assert.deepEqual(s.models.qwen.wordsPerSecond.map((x) => [x.value, x.estimate]), [[15, true]], 'writing speed is tokens × 0.75, labelled an estimate');
  assert.equal(s.models.qwen.wholeTurnMs.length, 3);
});

test('summary groups check-up runs per skill and subject, newest first, with failures and the last check-up totals', () => {
  const tel = store();
  const run = (runId, at, skill, passed, graded, samples = []) => tel.putBench({ id: `${runId}:${skill}:apple`, kind: 'evaluation', suiteId: skill, at, runId, subject: 'apple', size: 'quick', engine: 'locai-checker',
    summary: { samples: 3, passed, graded }, samples, fingerprint: { macOS: { build: '26B123' } } });
  run('r1', T - 2 * DAY, 'routing-accuracy', 3, { good: 3 });
  run('r2', T - DAY, 'routing-accuracy', 2, { good: 2, wrong: 1 }, [{ id: 'x', pass: false, input: 'q', expected: 'a', actual: 'b' }, { id: 'y', pass: true }]);
  run('r2', T - DAY, 'typed-output', 3, { good: 3 });
  const s = tel.insightsSummary({ range: '30d' });
  const ra = s.skills.find((k) => k.skillId === 'routing-accuracy');
  assert.deepEqual(ra.runs.map((r) => r.runId), ['r2', 'r1']);
  assert.deepEqual(ra.runs[0].failures.map((f) => f.id), ['x'], 'only failures are listed, so Ty can see why a skill dropped');
  assert.equal(ra.runs[0].osBuild, '26B123');
  assert.deepEqual(s.lastCheckup.graded, { good: 5, wrong: 1 });
  assert.equal(s.lastCheckup.skills, 2);
});

test('an unknown range falls back to 7 days; today starts at local midnight; hardware samples are in range only', () => {
  const tel = store();
  tel.putSample({ id: 's-old', at: T - 9 * DAY, source: 'turn', memoryPressure: 'normal', thermalState: 'nominal' });
  tel.putSample({ id: 's-new', at: T - 60_000, source: 'evaluation', memoryPressure: 'warning', thermalState: 'fair' });
  assert.equal(tel.insightsSummary({ range: 'forever' }).range, '7d');
  const today = tel.insightsSummary({ range: 'today' });
  assert.equal(today.since, new Date(new Date(T).setHours(0, 0, 0, 0)).getTime());
  assert.deepEqual(tel.insightsSummary({ range: '7d' }).hardware.map((h) => h.id), ['s-new']);
  assert.equal(tel.insightsSummary({}).lastCheckup, null, 'no check-up yet reads as none, not zero');
});

test('v6.8.7.5 Gate 10: reading and writing speed per model come from the turn receipts', () => {
  const tel = store();
  tel.putTurns([
    // Qwen read 1,000 new prompt tokens (200 more from the prefix cache) in 2 s, and wrote at 24 tokens a second.
    turn('q1', T - 1000, 'qwen', { qwen: { ttftMs: 2100, tokensPerSecond: 24, promptTokens: 1200, cachedPromptTokens: 200, promptReadMs: 2000, outputTokens: 80, contextTokens: 1300 } }),
    // A Qwen turn with no prompt-read time gives a writing speed only.
    turn('q2', T - 2000, 'qwen', { qwen: { ttftMs: 900, tokensPerSecond: 20, promptTokens: 50, outputTokens: 40, contextTokens: 60 } }),
  ]);
  // Apple: 300 estimated tokens in the 3 s after first words; no prompt token count, so no reading speed.
  tel.putTurns([{ ...turn('a1', T - 3000, 'apple'), apple: { ttftMs: 500, totalMs: 3500, chars: 1200, estTokens: 300, prewarmed: true, compacted: false, overflowEvents: 0, resultClass: 'ok', osBuild: '26B123' } }]);
  const s = tel.insightsSummary({ range: '7d' });
  assert.deepEqual(s.models.qwen.readingTokensPerSecond.map((p) => p.value), [500]);
  assert.deepEqual(s.models.qwen.writingTokensPerSecond.map((p) => p.value).sort(), [20, 24]);
  assert.deepEqual(s.models.apple.readingTokensPerSecond, [], 'Apple reports no prompt token count: not measured');
  assert.deepEqual(s.models.apple.writingTokensPerSecond.map((p) => [p.value, p.estimate]), [[100, true]], 'an estimate, labelled so');
});
