// v6.8.8.6 session 2 (Gate B6), probe stage recall-0: the week's recall, from stored turn records. recallWeek counts (made-up
// records: old records without the new flag read helperUnloaded 0), the memory store says `embedder-unavailable` when its
// embedder throws (it was only logged before), and GET /tai/diagnostics/g0?part=recall answers with counts only.
// Fixed clock (NOW); nothing reads today's date. No model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { createMemoryStore } from './memory.mjs';
import { recallWeek } from './g0Diagnostics.mjs';
import { receiptMetrics } from '../probe/probes/g0-lib.mjs';
import { createTaiServices } from '../locai-tai-services.mjs';

const DAY = 86_400_000, HOUR = 3_600_000;
const NOW = new Date(2026, 10, 27, 12).getTime();
const rec = (n, memory, extra = {}) => ({ turnId: `t${n}`, at: NOW - n * HOUR, mode: 'qwen-apple', text: { prompt: 'PRIVATE ASK', response: 'PRIVATE ANSWER' }, route: memory === undefined ? {} : { memory }, ...extra });

test('recallWeek: asked, some/none, gave up (with its median), slow embedding, helper unloaded, word gate, tagger, basis and recall time', () => {
  const turns = [
    rec(1, { recalled: 3, basis: 'embedding', ms: 120, gate: 'tagger' }),
    rec(2, { recalled: 0, basis: 'keyword', ms: 80, gate: 'tagger', reason: 'no content words' }),
    rec(3, { recalled: 0, basis: 'none', ms: 600, gaveUpAfterMs: 600 }),
    rec(4, { recalled: 0, basis: 'none', ms: 800, gaveUpAfterMs: 800, fallback: 'query-embedding-slow' }),
    rec(5, { recalled: 1, basis: 'keyword', ms: 40, fallback: 'embedder-unavailable', gate: 'words' }),
    rec(6, { recalled: 2, basis: 'keyword', ms: 60, fallback: 'query-embedding-slow', gate: 'words', tagFailed: 'timeout' }),
    rec(7, { recalled: 0, basis: 'keyword', ms: 20, tagFailed: 'error' }),
    rec(8, undefined, { waits: [{ name: 'memory-recall', ms: 500 }, { name: 'memory-recall-gave-up', ms: 500 }] }),   // asked, gave up, no route.memory
    rec(9, undefined),                                                                                                    // never asked memory
    rec(10, { recalled: 5, basis: 'embedding', ms: 999 }, { at: NOW - 8 * DAY }),                                         // outside the week
  ];
  const out = recallWeek({ turns, now: NOW });
  assert.equal(out.turns, 9, 'the week only');
  assert.equal(out.recallAsked, 8);
  assert.equal(out.recalledSome, 3); assert.equal(out.recalledNone, 4, 'a turn that asked but recorded no count (only the wait) is in neither');
  assert.equal(out.gaveUp, 3, 'two by gaveUpAfterMs and one by the named wait');
  assert.equal(out.gaveUpMedianMs, 700, 'median of the two that recorded how long (600 and 800)');
  assert.equal(out.embeddingSlow, 2);
  assert.equal(out.helperUnloaded, 1);
  assert.equal(out.helperUnloadedStored, true);
  assert.equal(out.wordGateEmpty, 1);
  assert.equal(out.gateTagger, 2); assert.equal(out.gateWords, 2);
  assert.equal(out.taggerTimeout, 1); assert.equal(out.taggerError, 1);
  assert.equal(out.byEmbedding, 1); assert.equal(out.byKeyword, 4);
  assert.equal(out.recallMsMedian, 80, 'median of the recorded recall times');
  assert.equal(out.recallMsP75, 600);
  assert.ok(!JSON.stringify(out).includes('PRIVATE'), 'counts only: no turn text');
});

test('recallWeek: records from before this build read helperUnloaded 0 (the flag was only logged), and say so', () => {
  const old = [rec(1, { recalled: 0, basis: 'keyword', ms: 30 }), rec(2, { recalled: 1, basis: 'keyword', ms: 30, fallback: 'query-embedding-slow' })];
  const out = recallWeek({ turns: old, now: NOW });
  assert.equal(out.helperUnloaded, 0, 'old fault: before this build a helper that did not answer left no trace in the record, so it can only read 0 for old turns');
  assert.equal(out.embeddingSlow, 1);
  assert.equal(out.helperUnloadedStored, true, 'the reader says the launcher stores it from this build on');
});

test('recallWeek: no turns, junk records, and a custom window', () => {
  const none = recallWeek({ turns: [], now: NOW });
  assert.equal(none.turns, 0); assert.equal(none.recallAsked, 0); assert.equal(none.gaveUpMedianMs, -1); assert.equal(none.recallMsMedian, -1); assert.equal(none.recallMsP75, -1);
  const junk = recallWeek({ turns: [null, undefined, {}, { at: NOW, route: { memory: 'x' } }, { at: NOW, waits: 'no' }], now: NOW });
  assert.equal(junk.recallAsked, 0, 'a record that is not shaped like one asks nothing');
  const two = recallWeek({ turns: [rec(1, { recalled: 1, basis: 'embedding', ms: 5 }), rec(3 * 24, { recalled: 1, basis: 'embedding', ms: 5 })], now: NOW, days: 2 });
  assert.equal(two.recallAsked, 1);
});

test('recallWeek: every metric passes receiptMetrics (numbers and flags with receipt-shaped names), none dropped', () => {
  const out = recallWeek({ turns: [rec(1, { recalled: 1, basis: 'embedding', ms: 5, gate: 'tagger' })], now: NOW });
  const kept = receiptMetrics(out);
  assert.deepEqual(Object.keys(kept).sort(), Object.keys(out).sort(), `a metric the receipt would drop: ${Object.keys(out).filter((k) => !(k in kept))}`);
  assert.ok(!('metricsDropped' in kept));
  assert.ok(Object.keys(out).length <= 64);
  for (const v of Object.values(out)) assert.ok(typeof v === 'number' || typeof v === 'boolean');
});

/* ── the memory store ───────────────────────────────────────────────────────────────────────────────────────────── */
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
function storeWith(embedder, extra = {}) {
  const s = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-recall0-')), embedder, queryWaitMs: 200, ...extra });
  s.setBackend('apple-nl');
  for (let i = 0; i < 3; i++) s.put({ text: `The owner likes synthetic fact ${i}`, kind: 'fact', source: 'owner' });
  return s;
}

test('memory store: an embedder that throws answers by keyword with fallback embedder-unavailable, and still finds the memories', async () => {
  const s = storeWith({ embed: async () => { throw new Error('helper not loaded'); } });
  try {
    await s.idle();
    const r = await s.search({ text: 'synthetic fact' });
    assert.equal(r.basis, 'fts5');   // rule 19, v6.8.8.11 s4: without the embedding the word index answers
    assert.equal(r.fallback, 'embedder-unavailable', 'old fault: the throw was only logged, so the turn record could not tell it from an ordinary keyword recall');
    assert.ok(r.hits.length >= 1, 'keyword recall still finds the memories');
    assert.ok(!('waitedMs' in r), 'it did not wait: no slow-embedding wait is claimed');
  } finally { s.close(); }
});

test('memory store: a slow embedder is still query-embedding-slow, a working one has no fallback, and none says nothing', async () => {
  const model = 'apple-nl-fixture';
  const slow = storeWith({ embed: async (t) => { if (t.length === 1 && t[0].startsWith('slow')) await tick(500); return { model, vectors: t.map(() => [1, 0, 0]) }; } }, { queryWaitMs: 40 });
  try {
    await slow.idle();
    const r = await slow.search({ text: 'slow synthetic fact' });
    assert.equal(r.basis, 'fts5'); assert.equal(r.fallback, 'query-embedding-slow', 'a slow embedder is not "unavailable"');
    await tick(520);
  } finally { slow.close(); }
  const ok = storeWith({ embed: async (t) => ({ model, vectors: t.map(() => [1, 0, 0]) }) });
  try {
    await ok.idle();
    const r = await ok.search({ text: 'synthetic fact' });
    assert.ok(!('fallback' in r), 'an answered embedding carries no fallback');
  } finally { ok.close(); }
  const none = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-recall0-')), embedder: null });
  try {
    none.put({ text: 'The owner likes synthetic fact', kind: 'fact', source: 'owner' });
    const r = await none.search({ text: 'synthetic fact' });
    assert.equal(r.basis, 'fts5'); assert.ok(!('fallback' in r), 'no embedder at all is the word index, not a fault');
  } finally { none.close(); }
});

/* ── the launcher route ─────────────────────────────────────────────────────────────────────────────────────────── */
test('GET /tai/diagnostics/g0?part=recall answers 200 { part, metrics } with numbers and flags only, in fixture mode', async () => {
  const r = mkdtempSync(join(tmpdir(), 'locai-recall0-route-'));
  const env = { LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_MEMORY_DIR: join(r, 'mem'), LOCAI_TAI_TELEMETRY_DIR: join(r, 'tel') };
  const tai = createTaiServices({ selfRoot: r, envValue: (k) => env[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c, b) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}/tai/diagnostics/g0`;
  try {
    const res = await fetch(`${base}?part=recall`, { headers: { 'X-LocAI-Client': 'locai-app' } });
    assert.equal(res.status, 200, 'old fault: the part was not served (404 unknown-part)');
    const b = await res.json();
    assert.equal(b.part, 'recall');
    for (const k of ['recallAsked', 'gaveUp', 'embeddingSlow', 'helperUnloaded', 'wordGateEmpty']) assert.equal(typeof b.metrics[k], 'number', k);
    for (const [k, v] of Object.entries(b.metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean', `recall.${k}`);
    assert.equal((await fetch(`${base}?part=recall`, { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app' } })).status, 405);
    assert.ok((await fetch(`${base}?part=recall`)).status >= 400, 'the same guard as the other parts');
  } finally { server.close(); tai.shutdown?.(); rmSync(r, { recursive: true, force: true }); }
});
