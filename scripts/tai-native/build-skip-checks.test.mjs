// v6.8.8.10 session 2, Gate B3 — a native build that skips an unchanged app keeps that app's last compile checks.
// Cause (the .9 close report, part A, R5): the skipped entry was written afresh and report.json lost speechConfidence, musicLibrary,
// toolOrder, pccProfile and the rest. keptCompileChecks (build.mjs) reads the last report's entry and carries the check keys over only
// when its sourceHash is the app's current one. A temp copy of the native sources, a stand-in toolchain (no Swift), no clock. $0.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS, buildNative, bundlePath, freshness, keptCompileChecks, COMPILE_CHECK_KEYS, nativeDirFor, platformStampOf, sourceHash } from './build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const tmps = [];
after(() => { for (const d of tmps) rmSync(d, { recursive: true, force: true }); });
function fakeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'locai-native-skip-')); tmps.push(root);
  mkdirSync(join(root, 'scripts'), { recursive: true }); cpSync(join(ROOT, 'scripts', 'tai-native'), join(root, 'scripts', 'tai-native'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '6.8.5' }));
  return root;
}
function fakeToolchain() {
  const calls = [];
  const run = async (cmd, args) => {
    calls.push({ cmd, args });
    if (cmd === 'swiftc' && args[0] === '--version') return { code: 0, stdout: 'swift-driver version: 1.127 Apple Swift version 6.3.3\n', stderr: '' };
    if (cmd === 'swiftc') { writeFileSync(args[args.indexOf('-o') + 1], 'binary'); return { code: 0, stdout: '', stderr: '' }; }
    if (cmd === 'xcrun') return { code: 0, stdout: args[0] === '--show-sdk-version' ? '27.2\n' : `${homedir()}/sdk\n`, stderr: '' };
    if (cmd === 'sw_vers') return { code: 0, stdout: args[0] === '-productVersion' ? '27.0.1\n' : '26A1\n', stderr: '' };
    if (cmd === 'security') return { code: 0, stdout: '0 valid identities found\n', stderr: '' };
    if (cmd === 'codesign') return { code: 0, stdout: '', stderr: args[0] === '-dv' ? 'Identifier=x\n' : '' };
    return { code: 1, stdout: '', stderr: 'unexpected' };
  };
  return { calls, run };
}
const reportPath = (root) => join(root, '.locai', 'native', 'report.json');
const readReport = (root) => JSON.parse(readFileSync(reportPath(root), 'utf8'));
const CHECKS = { speechConfidence: { compiled: true }, speechTimeRange: { compiled: false, firstError: 'x' }, speechVocabulary: { compiled: true }, musicLibrary: { compiled: true },
  toolOrder: { compiled: true }, visionTables: { compiled: true }, turnProfiles: { compiled: true }, pccProfile: { compiled: false }, pasteboardAccess: { compiled: true } };
function putEntry(root, app, patch) { const rep = readReport(root); Object.assign(rep.build.apps[app], patch); writeFileSync(reportPath(root), JSON.stringify(rep)); }

test('keptCompileChecks: the same sourceHash keeps every check key present, a different hash keeps none, an unreadable or missing report keeps {}', () => {
  const root = fakeRoot(); mkdirSync(join(root, '.locai', 'native'), { recursive: true });
  const hash = sourceHash(root, 'senses');
  writeFileSync(reportPath(root), JSON.stringify({ build: { apps: { senses: { built: true, sourceHash: hash, ms: 5, bundleId: 'x', ...CHECKS, sdkFlags: ['-D', 'LOCAI_SDK_27'], target: 'arm64-apple-macosx26.0', codesignDetails: ['a'] } } } }));
  const kept = keptCompileChecks(root, 'senses', hash);
  assert.deepEqual(Object.keys(kept).sort(), [...Object.keys(CHECKS), 'sdkFlags', 'target'].sort());
  for (const k of Object.keys(CHECKS)) assert.deepEqual(kept[k], CHECKS[k], k);
  assert.equal(kept.ms, undefined, 'only compile-check keys, never the old build time'); assert.equal(kept.codesignDetails, undefined);
  for (const k of ['speechConfidence', 'musicLibrary', 'toolOrder', 'pccProfile', 'pasteboardAccess']) assert.ok(COMPILE_CHECK_KEYS.includes(k), k);
  assert.deepEqual(keptCompileChecks(root, 'senses', 'f'.repeat(64)), {}, 'another hash');
  assert.deepEqual(keptCompileChecks(root, 'senses', ''), {}, 'no hash'); assert.deepEqual(keptCompileChecks(root, 'voice', hash), {}, 'an app the report does not hold');
  writeFileSync(reportPath(root), '{ not json'); assert.deepEqual(keptCompileChecks(root, 'senses', hash), {}, 'unreadable');
  assert.deepEqual(keptCompileChecks(fakeRoot(), 'senses', hash), {}, 'no report at all');
  writeFileSync(reportPath(root), JSON.stringify({ build: { apps: { senses: 'text' } } })); assert.deepEqual(keptCompileChecks(root, 'senses', hash), {}, 'an entry that is not an object');
});

test('buildNative: an unchanged app is skipped and its last compile checks stay in report.json; changed sources or an unreadable report keep none', async () => {
  const root = fakeRoot(), tc = fakeToolchain();
  const first = await buildNative({ selfRoot: root, run: tc.run, platform: 'darwin', force: true, apps: ['senses'] });
  assert.equal(first.apps.senses.built, true); assert.equal(first.apps.senses.skipped, undefined);
  putEntry(root, 'senses', CHECKS);   // a compile that also recorded the other checks
  const before = tc.calls.filter((c) => c.cmd === 'swiftc' && c.args[0] === '-O').length;
  const second = await buildNative({ selfRoot: root, run: tc.run, platform: 'darwin', apps: ['senses'] });
  assert.equal(second.apps.senses.skipped, true, 'the unchanged app is skipped'); assert.equal(tc.calls.filter((c) => c.cmd === 'swiftc' && c.args[0] === '-O').length, before, 'nothing compiled');
  for (const k of Object.keys(CHECKS)) assert.deepEqual(second.apps.senses[k], CHECKS[k], `${k} carried onto the skipped entry`);
  assert.deepEqual(first.apps.senses.toolOrder, second.apps.senses.toolOrder, 'the checks the compile itself made are carried too');
  const written = readReport(root).build.apps.senses; assert.equal(written.skipped, true);
  for (const k of Object.keys(CHECKS)) assert.deepEqual(written[k], CHECKS[k], `${k} is in report.json after the skip`);
  // skipping again keeps them again (the skipped entry is itself the next last report)
  const third = await buildNative({ selfRoot: root, run: tc.run, platform: 'darwin', apps: ['senses'] }); assert.equal(third.apps.senses.skipped, true); assert.deepEqual(third.apps.senses.musicLibrary, CHECKS.musicLibrary);
  // a report entry of other sources keeps nothing
  putEntry(root, 'senses', { sourceHash: '0'.repeat(64) });
  const other = await buildNative({ selfRoot: root, run: tc.run, platform: 'darwin', apps: ['senses'] }); assert.equal(other.apps.senses.skipped, true);
  for (const k of Object.keys(CHECKS)) assert.equal(other.apps.senses[k], undefined, `${k} not carried from other sources`);
  // an unreadable report keeps nothing and does not throw
  writeFileSync(reportPath(root), '%%%'); const bad = await buildNative({ selfRoot: root, run: tc.run, platform: 'darwin', apps: ['senses'] });
  assert.equal(bad.apps.senses.skipped, true); assert.equal(bad.apps.senses.musicLibrary, undefined);
});

// v6.8.8.11 session 2, Gate 0 — a build killed between moving the new app into place and writing its stamp. Cause (GATE_S1, "The
// review"): the old stamp stayed beside the new app, so reverting the Swift change exactly made the wrong app read as fresh.
test('buildNative: killed between the move and the stamp, then the sources reverted, the app is built again (no stale stamp vouches for it)', async () => {
  const root = fakeRoot(), tc = fakeToolchain(), out = join(root, '.locai', 'native'), stamp = join(out, 'senses.source-sha256');
  const source = join(root, 'scripts', 'tai-native', 'Senses', 'DesktopBridgeRules.swift'), before = readFileSync(source, 'utf8');
  const first = await buildNative({ selfRoot: root, run: tc.run, platform: 'darwin', apps: ['senses'] });
  // Judged against the made-up toolchain that built it: left out, a real Mac's own macOS and compiler would make every build stale.
  const fresh = () => freshness(root, 'senses', platformStampOf(first.toolchain));
  const oldStamp = readFileSync(stamp, 'utf8');
  assert.equal(fresh(), 'fresh', 'the first build is stamped');
  // The changed sources build; the job dies at the first thing it does after the move (codesign -dv on the app in place).
  writeFileSync(source, `${before}\n// changed\n`);
  let stampAtTheKill = null, inPlace = null;
  const killed = async (cmd, args) => {
    if (cmd === 'codesign' && args[0] === '-dv') { stampAtTheKill = existsSync(stamp); inPlace = existsSync(bundlePath(root, 'senses')); throw new Error('killed'); }
    return tc.run(cmd, args);
  };
  await assert.rejects(buildNative({ selfRoot: root, run: killed, platform: 'darwin', apps: ['senses'] }), /killed/);
  assert.equal(inPlace, true, 'the new app was already in place'); assert.equal(stampAtTheKill, false, 'and no old stamp was left beside it');
  // An exact revert: the sources are again the ones the old stamp named.
  writeFileSync(source, before);
  assert.equal(JSON.parse(oldStamp).sourceHash, sourceHash(root, 'senses'), 'the old stamp would have matched');
  assert.equal(fresh(), 'unstamped', 'the app in place is not trusted');
  const again = await buildNative({ selfRoot: root, run: tc.run, platform: 'darwin', apps: ['senses'] });
  assert.equal(again.apps.senses.built, true); assert.equal(again.apps.senses.skipped, undefined, 'it was compiled again, not skipped');
  assert.equal(fresh(), 'fresh');
});

// v6.8.8.13 session 1 (A1): LocAI Vault is built again only when its own sources change (`ownSourcesOnly`), because macOS ties a
// saved key to the exact build of a self-signed app.
test('the vault bundle: BrokerCore and every Swift file in Vault/, and no other app\'s', () => {
  const dir = nativeDirFor(ROOT), sources = APPS.vault.sources(dir);
  assert.deepEqual(sources, ['Shared/BrokerCore.swift', ...readdirSync(join(dir, 'Vault')).filter((f) => f.endsWith('.swift')).sort().map((f) => `Vault/${f}`)]);
  for (const f of ['main.swift', 'VaultKeychain.swift', 'VaultModule.swift', 'VaultNet.swift', 'VaultRules.swift']) assert.ok(sources.includes(`Vault/${f}`), f);
  assert.deepEqual(Object.keys(APPS).filter((a) => APPS[a].ownSourcesOnly), ['vault']);
  assert.ok(Object.keys(APPS).filter((a) => a !== 'vault').every((a) => !APPS[a].sources(dir).some((f) => f.startsWith('Vault/'))));
});

test('another macOS build, SDK or compiler, or a change to build.mjs, makes the other apps stale and LocAI Vault not', async () => {
  const root = fakeRoot(), tc = fakeToolchain(), others = Object.keys(APPS).filter((a) => a !== 'vault');
  const first = await buildNative({ selfRoot: root, run: tc.run, platform: 'darwin' });
  assert.equal(first.apps.vault.built, true);
  const now = platformStampOf(first.toolchain);
  for (const app of Object.keys(APPS)) assert.equal(freshness(root, app, now), 'fresh', app);
  for (const key of ['macOSBuild', 'sdkVersion', 'swiftVersion']) {
    const moved = { ...now, [key]: 'made-up-other' };
    for (const app of others) assert.equal(freshness(root, app, moved), 'stale', `${key}: ${app}`);
    assert.equal(freshness(root, 'vault', moved), 'fresh', `${key}: vault`);
  }
  for (const file of ['build.mjs', 'build.sh']) {
    const path = join(nativeDirFor(root), file);
    writeFileSync(path, readFileSync(path, 'utf8') + (file.endsWith('.sh') ? '\n# made-up edit\n' : '\n// made-up edit\n'));
    for (const app of others) assert.equal(freshness(root, app, now), 'stale', `${file}: ${app}`);
    assert.equal(freshness(root, 'vault', now), 'fresh', `${file}: vault`);
  }
  const before = tc.calls.length;
  const again = await buildNative({ selfRoot: root, run: tc.run, platform: 'darwin', apps: ['vault'] });
  assert.equal(again.apps.vault.skipped, true);
  assert.ok(!tc.calls.slice(before).some((c) => (c.cmd === 'swiftc' && c.args[0] === '-O') || (c.cmd === 'codesign' && c.args[0] === '--force')), 'not compiled and not signed again');
});

test('a change to a Vault source, a new one, its Info.plist or BrokerCore.swift makes LocAI Vault stale', async () => {
  const root = fakeRoot(), tc = fakeToolchain();
  const first = await buildNative({ selfRoot: root, run: tc.run, platform: 'darwin', apps: ['vault'] });
  const now = platformStampOf(first.toolchain);
  assert.equal(freshness(root, 'vault', now), 'fresh');
  for (const file of ['Vault/VaultRules.swift', 'Vault/VaultModule.swift', 'Vault/MadeUpNew.swift', 'Vault/Info.plist', 'Shared/BrokerCore.swift']) {
    const path = join(nativeDirFor(root), file), had = existsSync(path) ? readFileSync(path, 'utf8') : null;
    writeFileSync(path, `${had ?? ''}\n${file.endsWith('.plist') ? '<!-- made-up -->' : '// made-up edit'}\n`);
    assert.equal(freshness(root, 'vault', now), 'stale', file);
    if (had === null) rmSync(path); else writeFileSync(path, had);
    assert.equal(freshness(root, 'vault', now), 'fresh', `${file} put back`);
  }
});
