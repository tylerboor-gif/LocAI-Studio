import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyLine, nativePreflight } from './native-preflight.mjs';

// v6.8.8.6 session 2 Gate H: the line used to say "unchanged source/platform stamps reused" even when an app was built.
test('a run that built an app says which, how long and why; reused apps are named as reused', () => {
  const line = readyLine({ ok: true, apps: {
    voice: { built: true, skipped: true, reason: 'sources unchanged' },
    senses: { built: true, ms: 41200, rebuildReason: 'sources' },
    browser: { built: true, skipped: true },
  } });
  assert.equal(line, 'Native components ready: built LocAI Senses (41200 ms, its sources changed); LocAI Voice, LocAI Browser unchanged, reused.');
  assert.ok(!/stamps reused/.test(line), 'the old fixed line is gone');
});

test('a run that built nothing says every app was reused, and never says built', () => {
  const line = readyLine({ ok: true, apps: { voice: { built: true, skipped: true }, shape: { built: true, skipped: true } } });
  assert.equal(line, 'Native components ready: LocAI Voice, LocAI Shape unchanged, reused.');
  assert.ok(!/built/.test(line));
});

test('nativePreflight logs the line made from the report it was given', async () => {
  const logs = [];
  await nativePreflight({ platform: 'darwin', build: async () => ({ ok: true, apps: { shape: { built: true, ms: 900, rebuildReason: 'os' } } }), log: (m) => logs.push(m) });
  assert.deepEqual(logs, ['Native components ready: built LocAI Shape (900 ms, macOS changed).']);
});
