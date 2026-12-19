// v6.8.8.9 s9 Gate 0 (0.2) — scripts/local-loads.mjs on its own (node --test). The record of every local load: a load row on a
// worker's first ready health, an `off` row when a feature that was on goes off (with the worker's reason), a `kept-check` row, the last 50.
// The launcher's route and the receipt's warmRead.why are proved in tests/live-session/v6889-s9-gate-0-loads.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalLoads, featureStates, localLoadsPath, readLocalLoads, LOCAL_LOADS_KEEP } from './local-loads.mjs';

const feat = (enabled, reason) => ({ enabled, reason });
const ready = (over = {}) => ({ state: 'ready', features: { prefixCache: feat(true, 'ok'), prefillAbort: feat(true, 'ok'), tools: feat(true, 'ok') }, ...over });
let t = 0; const now = () => (t += 1);
const dir = mkdtempSync(join(tmpdir(), 'locai-loads-unit-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));

test('the record lives under .locai/tai in the checkout', () => assert.equal(localLoadsPath('/x'), '/x/.locai/tai/local-loads.jsonl'));

test('a load row on a worker\'s first ready health, an off row (with the worker\'s reason) when a feature goes off, a kept-check row once', () => {
  const path = join(dir, 'one.jsonl'), loads = createLocalLoads({ path, now });
  loads.observe({ state: 'loading' }, { workerId: 1, profile: 'm' }); assert.deepEqual(loads.rows(), [], 'not ready, no row');
  loads.observe(ready(), { workerId: 1, profile: 'm', launchedAt: 0, readyAt: 2000 });
  loads.observe(ready({ features: { ...ready().features, tools: feat(false, 'tool probe failed') } }), { workerId: 1, profile: 'm', readyAt: 2000 });
  loads.observe(ready({ features: { ...ready().features, tools: feat(false, 'tool probe failed'), prefixCache: { ...feat(true, 'ok'), keptCheck: { boundaryTokens: 100, cachedTokens: 96, ms: 4 } } } }), { workerId: 1, profile: 'm', readyAt: 2000 });
  const rows = loads.rows();
  assert.deepEqual(rows.map(r => r.kind), ['load', 'off', 'kept-check'], 'one row for each, none repeated');
  assert.deepEqual([rows[1].feature, rows[1].why], ['tools', 'tool probe failed']);
  assert.deepEqual([rows[2].boundaryTokens, rows[2].cachedTokens, rows[2].prefixCacheOn], [100, 96, true]);
});

test('only the last 50 rows are kept, and a feature the worker does not report is unknown, never off', () => {
  const path = join(dir, 'many.jsonl'), loads = createLocalLoads({ path, now });
  for (let i = 0; i < LOCAL_LOADS_KEEP + 5; i++) loads.observe(ready(), { workerId: i, profile: 'm' });
  assert.equal(readLocalLoads(path, 999).length, LOCAL_LOADS_KEEP); assert.equal(readFileSync(path, 'utf8').trim().split('\n').length, LOCAL_LOADS_KEEP);
  assert.equal(featureStates({ state: 'ready' }).prefixCache.on, null, 'unknown is null, so a missing report never reads as turned off');
});
