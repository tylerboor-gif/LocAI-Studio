// v6.8.7 corrective R3: the practice-Chrome helper (one helper for the Test Lab button and the probe) and the native
// exit record (numbers only). $0; no Chrome, no Mac: the command is captured, the crash folder is a temp fixture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync, writeFileSync, utimesSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openPracticeChrome, practiceChromeArgs, isPracticeUrl, practiceProfilePath } from './practice-chrome.mjs';
import { crashReportSince, exitRecord } from './exit-record.mjs';

test('practice Chrome: exact command, own 0700 profile folder, fixture URL only, macOS only', async () => {
  const root = mkdtempSync(join(tmpdir(), 'locai-practice-')), url = 'http://localhost:5173/hands-native-simulation.html', ran = [];
  try {
    const r = await openPracticeChrome({ selfRoot: root, url, platform: 'darwin', run: async (cmd, args) => { ran.push([cmd, args]); return { ok: true }; } });
    assert.equal(r.ok, true);
    assert.deepEqual(ran, [['open', ['-na', 'Google Chrome', '--args', `--user-data-dir=${join(root, '.locai/hands/chrome-profile')}`, '--force-renderer-accessibility', '--no-first-run', '--no-default-browser-check', '--new-window', url]]]);
    assert.equal(statSync(practiceProfilePath(root)).mode & 0o777, 0o700, 'the profile folder is private');
    for (const bad of ['https://localhost:5173/hands-native-simulation.html', 'http://example.com:5173/hands-native-simulation.html', 'http://localhost:5173/other.html', 'http://localhost:5173/hands-native-simulation.html?x=1', 'http://localhost:80/hands-native-simulation.html', 'file:///etc/passwd']) {
      assert.equal(isPracticeUrl(bad), false, bad);
      assert.equal((await openPracticeChrome({ selfRoot: root, url: bad, platform: 'darwin', run: async () => assert.fail('never runs') })).status, 422);
    }
    assert.equal((await openPracticeChrome({ selfRoot: root, url, platform: 'linux', run: async () => assert.fail('never runs') })).status, 424);
    assert.equal(practiceChromeArgs(root, url).filter(a => a.startsWith('--user-data-dir=')).length, 1);
  } finally { rmSync(root, { recursive: true, force: true }); }
  assert.equal(existsSync(join(process.cwd(), '.gitignore')), true);
});
test('exit record: crash report newer than the launch gives its signal; older or none is reported as such; no code invented', () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-crash-'));
  try {
    const launched = Date.now() - 60_000;
    assert.deepEqual(crashReportSince('LocAISenses', launched, dir), { crashReportNewer: false, crashSignal: 0 });
    const old = join(dir, 'LocAISenses-2026-11-10-090000.ips'); writeFileSync(old, '{}\n{"exception":{"signal":"SIGSEGV"}}');
    utimesSync(old, new Date(launched - 3_600_000), new Date(launched - 3_600_000));
    assert.equal(crashReportSince('LocAISenses', launched, dir).crashReportNewer, false, 'a report from before this launch does not count');
    writeFileSync(join(dir, 'LocAISenses-2026-11-11-100536.ips'), '{"app_name":"LocAISenses"}\n{"exception":{"type":"EXC_CRASH","signal":"SIGABRT"}}');
    writeFileSync(join(dir, 'LocAIVoice-2026-11-11-100536.ips'), '{}\n{"exception":{"signal":"SIGKILL"}}');
    assert.deepEqual(crashReportSince('LocAISenses', launched, dir), { crashReportNewer: true, crashSignal: 6 });
    const e = exitRecord({ at: launched + 5000, launchedAt: launched, byHeartbeat: false, byLocAI: false });
    assert.deepEqual(e, { at: launched + 5000, uptimeMs: 5000, launchedAt: launched, byHeartbeat: false, byLocAI: false, exitCodeKnown: false, exitCode: -1, exitSignal: 0 });
    assert.equal(exitRecord({ at: 1, launchedAt: 0, exitCode: 0, signal: null }).exitCodeKnown, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('Pocket worker applies LOCAI_POCKET_THREADS after importing pocket_tts (whose import sets 1 thread); default unchanged', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(join(process.cwd(), 'scripts/locai-pocket-worker.py'), 'utf8');
  const load = src.slice(src.indexOf('def load_model():'), src.indexOf('def load_voice('));
  assert.ok(load.indexOf('from pocket_tts import TTSModel') >= 0 && load.indexOf('from pocket_tts import TTSModel') < load.indexOf('apply_threads()'), 'threads are applied after the import');
  assert.match(src, /if not want\.isdigit\(\) or not 1 <= int\(want\) <= 64:\n\s+return/, 'unset or invalid leaves the default');
});
