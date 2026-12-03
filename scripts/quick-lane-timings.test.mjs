// v6.8.8.5 session 2 (Gate 0): recorded quick-lane times. Pure functions; no date, no network.
//   node --test scripts/quick-lane-timings.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTimings, mergeTimings } from './quick-lane-timings.mjs';
import { shardFiles } from './quick-lane.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');

test('parseTimings: reads time and slowN lines, with or without the GitHub timestamp, and ignores the rest', () => {
  const log = [
    '2026-12-02T15:41:17.8863340Z quick lane slow1 tests/recovery-review/owner-decision.tsx:98474',
    'quick lane time tests/a/b.ts:1200',
    '2026-12-02T15:41:18.0000000Z quick lane time scripts/probe/x.test.mjs:350',
    '2026-12-02T15:41:18.0000000Z quick lane time src/App.tsx:500',
    '2026-12-02T15:41:18.0000000Z quick lane time ../tests/evil.ts:5',
    '2026-12-02T15:41:18.0000000Z quick lane 12 s; slowest: tests/a/b.ts 1 s',
    'something else tests/a/c.ts:77',
  ].join('\n');
  assert.deepEqual(parseTimings(log), { 'tests/recovery-review/owner-decision.tsx': 98474, 'tests/a/b.ts': 1200, 'scripts/probe/x.test.mjs': 350 });
});

test('parseTimings: a file named twice keeps its last time', () => {
  assert.equal(parseTimings('quick lane time tests/a.ts:1\nquick lane slow1 tests/a.ts:9')['tests/a.ts'], 9);
});

test('mergeTimings: overwrites only the given files, keeps others, sorts keys, and its note is replaced when applied twice', () => {
  const data = { about: 'Per-file times.', other: 7, timingsMs: { 'tests/z.ts': 5, 'tests/m.ts': 6, 'tests/a.ts': 7 } };
  const once = mergeTimings(data, { 'tests/m.ts': 600, 'tests/b.ts': 20 }, 'run 1');
  assert.deepEqual(once.timingsMs, { 'tests/a.ts': 7, 'tests/b.ts': 20, 'tests/m.ts': 600, 'tests/z.ts': 5 });
  assert.deepEqual(Object.keys(once.timingsMs), ['tests/a.ts', 'tests/b.ts', 'tests/m.ts', 'tests/z.ts'], 'keys should be sorted');
  assert.equal(once.other, 7, 'other fields are kept'); assert.equal(data.timingsMs['tests/m.ts'], 6, 'the input is not mutated');
  const twice = mergeTimings(once, { 'tests/a.ts': 70 }, 'run 2');
  assert.equal(twice.timingsMs['tests/a.ts'], 70); assert.equal(twice.timingsMs['tests/m.ts'], 600);
  assert.equal((twice.about.match(/Recorded on the sandbox Mac/g) ?? []).length, 1, `the note should be replaced, not stacked: ${twice.about}`);
  assert.match(twice.about, /run 2/); assert.ok(!/run 1/.test(twice.about), 'the first run label is gone');
  assert.ok(twice.about.startsWith('Per-file times.'));
});

test('shardFiles with the recorded times: the 98 s file is alone-ish and loads are balanced', () => {
  const data = JSON.parse(readFileSync(join(REPO, 'scripts/quick-lane-data.json'), 'utf8'));
  const t = data.timingsMs;
  assert.equal(t['tests/recovery-review/owner-decision.tsx'], 98474, 'the recorded 98 s time is in the data');
  const big = 'tests/recovery-review/owner-decision.tsx';
  const files = [big, ...Array.from({ length: 60 }, (_, i) => `tests/fake/f${i}.ts`)];
  const ms = f => t[f] ?? 2000;
  const { shards } = shardFiles(files, 6, { ms });
  const load = s => s.reduce((a, f) => a + ms(f), 0);
  const bigShard = shards.find(s => s.includes(big));
  assert.ok(bigShard.length <= 2, `the 98 s file should share with at most one other file, shard had ${bigShard.length}`);
  assert.equal(shards.flat().length, files.length, 'every file is in exactly one shard');
  const loads = shards.map(load);
  assert.ok(Math.max(...loads) <= 98474 + 2000, `no shard should exceed the big file plus one small one: ${loads}`);
});
