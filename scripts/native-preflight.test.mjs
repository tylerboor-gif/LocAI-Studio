import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyLine, nativePreflight } from './native-preflight.mjs';
import { APPS } from './tai-native/build.mjs';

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

// v6.8.8.13 session 2 Gate 0.1: the line said "vault", because it named the apps from a list of its own that LocAI Vault was not on.
test('every app the build knows is named as it is on the Mac, never by its key', () => {
  assert.equal(readyLine({ ok: true, apps: { vault: { built: true, ms: 7, rebuildReason: 'sources' } } }), 'Native components ready: built LocAI Vault (7 ms, its sources changed).');
  assert.equal(readyLine({ ok: true, apps: Object.fromEntries(Object.keys(APPS).map((app) => [app, { built: true, skipped: true }])) }),
    `Native components ready: ${Object.values(APPS).map((app) => app.bundle.slice(0, -'.app'.length)).join(', ')} unchanged, reused.`);
  for (const app of Object.values(APPS)) assert.match(app.bundle, /^LocAI \w+\.app$/);
});

test('nativePreflight logs the line made from the report it was given', async () => {
  const logs = [];
  await nativePreflight({ platform: 'darwin', build: async () => ({ ok: true, apps: { shape: { built: true, ms: 900, rebuildReason: 'os' } } }), log: (m) => logs.push(m) });
  assert.deepEqual(logs, ['Native components ready: built LocAI Shape (900 ms, macOS changed).']);
});
