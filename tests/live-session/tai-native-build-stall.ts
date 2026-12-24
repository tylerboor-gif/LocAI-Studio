// v6.8.5 M1 — stall monitor from synthetic performance entries, acceptance report privacy, the native build script
// against a fake toolchain (signing choice, rebuild-on-change, report scrubbing), bundle usage strings, and the
// Voice.app speech policy staying identical to the legacy helper's. $0: nothing compiled, nothing launched.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, existsSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { ingestStallEntries, getStallSnapshot, clearStallBadge, resetStallsForTests, attributionFor, runSyntheticStall, STALL_BADGE_MS } from '../../src/utils/perf/stallMonitor';
import { applyOwnerAnswer, buildAcceptanceReport, checksForLoop, acceptanceFileName, type CheckRecord } from '../../src/utils/tai/acceptance';
import { buildNative, freshness, sourceHash, platformStampOf, APPS, SIGNING_IDENTITY } from '../../scripts/tai-native/build.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await provesAsync({ claim: ['v685.stall_monitor'], id: 'v685.m1.stall_monitor_synthetic_entries', evidence: 'production-behavior', sourceRef: 'stallMonitor.ts ingestStallEntries/attributionFor/badge/runSyntheticStall' }, async () => {
  resetStallsForTests();
  assert.equal(ingestStallEntries([{ entryType: 'longtask', startTime: 10, duration: 40 }], 0), 0, 'under 50 ms is not a stall');
  ingestStallEntries([{ entryType: 'longtask', startTime: 20, duration: 120, attribution: [{ containerType: 'window', containerName: '' }] }], 0);
  assert.equal(getStallSnapshot().stalls.length, 1); assert.equal(getStallSnapshot().badge, null, '120 ms records but does not badge');
  ingestStallEntries([{ entryType: 'long-animation-frame', startTime: 30, duration: 310, blockingDuration: 260, scripts: [{ invoker: 'TimerHandler:setTimeout', sourceURL: 'http://localhost/src/utils/hub.ts?t=1', sourceFunctionName: 'fanOut', duration: 290 }, { invoker: 'other', duration: 5 }] }], 0);
  await new Promise(r => setTimeout(r, 5));
  const s = getStallSnapshot();
  assert.equal(s.badge?.durationMs, 310); assert.equal(s.badge?.blockingMs, 260); assert.equal(s.badge?.attribution, 'TimerHandler:setTimeout → fanOut @ hub.ts'); assert.equal(s.overBadgeCount, 1); assert.equal(s.worstMs, 310);
  assert.equal(attributionFor({ entryType: 'longtask', startTime: 0, duration: 60 }), 'long task (browser gave no script attribution)');
  clearStallBadge(); assert.equal(getStallSnapshot().badge, null); assert.equal(getStallSnapshot().stalls.length, 2, 'clearing the badge keeps the record');
  ingestStallEntries(Array.from({ length: 250 }, (_, i) => ({ entryType: 'longtask', startTime: i, duration: 60 })), 0); assert.equal(getStallSnapshot().stalls.length, 200, 'bounded ring');
  resetStallsForTests();
  const smoke = await runSyntheticStall(300);
  assert.equal(smoke.observedBy, 'synthetic-measured', 'Node has no long-task observer, so the smoke records the measured block and says so');
  assert.ok(smoke.stall.durationMs >= STALL_BADGE_MS); assert.equal(getStallSnapshot().badge?.attribution, 'Acceptance smoke → runSyntheticStall');
  resetStallsForTests();
});

await provesAsync({ claim: ['v685.acceptance_report'], id: 'v685.m1.acceptance_report_and_owner_answers', evidence: 'production-behavior', sourceRef: 'acceptance.ts checksForLoop/applyOwnerAnswer/buildAcceptanceReport' }, async () => {
  const a = checksForLoop('A').map(c => c.id);
  for (const id of ['broker-supervision', 'voice-identity', 'voice-speak', 'voice-interrupt', 'stall-monitor']) assert.ok(a.includes(id), `loop A includes ${id}`);
  const pass: CheckRecord = { id: 'stall-monitor', capability: 'Stall monitor', loop: 'A', status: 'pass', detail: 'ok' };
  assert.equal(applyOwnerAnswer(pass, 'no').status, 'pass', 'an owner answer cannot overturn a measured result');
  const asked: CheckRecord = { id: 'voice-speak', capability: 'Voice', loop: 'A', status: 'needs-owner', detail: 'accepted', ownerQuestion: 'Did you hear it?' };
  assert.equal(applyOwnerAnswer(asked, 'yes').status, 'pass'); assert.equal(applyOwnerAnswer(asked, 'no').status, 'fail');
  const report = buildAcceptanceReport([pass, applyOwnerAnswer(asked, 'yes')], { mode: 'fixture', platform: 'linux', building: false, protocol: 'locai-broker/1', receipts: 0, hint: null, build: {} as never, lastBuild: null, apps: { voice: { hello: { build: { id: 'b1' }, os: { version: '26.5.2', build: '25F84' } } }, senses: { hello: { build: { id: 'b2' }, os: { version: '26.5.2', build: '25F84' } } } } as never });
  assert.equal(report.schema, 'locai-native-acceptance/1'); assert.equal(report.fingerprint.macOS.build, '25F84'); assert.equal(report.summary.pass, 2);
  assert.match(acceptanceFileName(new Date('2026-10-17T12:00:00Z')), /^locai-native-acceptance-2026-10-17\.json$/);
  const keys = JSON.stringify(report); for (const banned of ['transcript', 'calendarTitle', 'screenText']) assert.ok(!keys.includes(banned));
});

function fakeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'locai-native-build-'));
  mkdirSync(join(root, 'scripts'), { recursive: true }); cpSync(join(process.cwd(), 'scripts', 'tai-native'), join(root, 'scripts', 'tai-native'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '6.8.5' }));
  return root;
}
function fakeToolchain({ identity, timeRangeError }: { identity: boolean; timeRangeError?: string }) {
  const calls: Array<{ cmd: string; args: string[] }> = [];
  const run = async (cmd: string, args: string[]) => {
    calls.push({ cmd, args });
    if (cmd === 'swiftc' && args[0] === '--version') return { code: 0, stdout: 'swift-driver version: 1.127 Apple Swift version 6.3.3 (swiftlang-6.3.3.1.3)\n', stderr: '' };
    if (cmd === 'swiftc') { const out = args[args.indexOf('-o') + 1]; writeFileSync(out, 'binary'); return { code: 0, stdout: '', stderr: `warning: something in ${homedir()}/x.swift\n` }; }
    if (cmd === 'xcrun' && timeRangeError && args[0] === 'swiftc' && args.includes('-typecheck') && String(args.at(-1)).endsWith('speech-time-range-check.swift')) return { code: 1, stdout: '', stderr: `${timeRangeError}\nnote: elsewhere\n` };
    if (cmd === 'xcrun') return { code: 0, stdout: args[0] === '--show-sdk-version' ? '26.5\n' : `${homedir()}/sdk\n`, stderr: '' };
    if (cmd === 'sw_vers') return { code: 0, stdout: args[0] === '-productVersion' ? '26.5.2\n' : '25F84\n', stderr: '' };
    if (cmd === 'security') return { code: 0, stdout: identity ? `  1) ABCDEF "${SIGNING_IDENTITY}" (CSSMERR_TP_NOT_TRUSTED)\n` : '0 valid identities found\n', stderr: '' };
    if (cmd === 'codesign') return { code: 0, stdout: '', stderr: args[0] === '-dv' ? 'Identifier=local.locai.voice\nAuthority=LocAI Local Code Signing\n# designated => identifier "local.locai.voice"\n' : '' };
    return { code: 1, stdout: '', stderr: 'unexpected' };
  };
  return { calls, run };
}

await provesAsync({ claim: ['v685.native_build_signing'], id: 'v685.m1.build_script_signing_and_rebuild_rules', evidence: ['production-behavior', 'artifact'], sourceRef: 'build.mjs buildNative with a fake swiftc/codesign/security: identity choice, ad-hoc disclosure, skip when unchanged, --force, scrubbed report' }, async () => {
  const root = fakeRoot();
  const signed = fakeToolchain({ identity: true });
  const r1 = await buildNative({ selfRoot: root, run: signed.run as never, platform: 'darwin' });
  assert.equal(r1.ok, true); assert.equal(r1.toolchain.signing.identity, SIGNING_IDENTITY);
  const compile = signed.calls.filter(c => c.cmd === 'swiftc' && c.args[0] === '-O');
  // v6.8.7.1 D2: three broker bundles (Voice, Senses and LocAI Browser); v6.8.8.1 Gate A adds LocAI Shape, SHARP's one-shot
  // runner, which is no broker client; v6.8.8.13 s1 A1 adds LocAI Vault (the provider keys). Every one compiles, targets macOS 26 and signs.
  assert.equal(compile.length, Object.keys(APPS).length); assert.equal(compile.length, 5);
  for (const c of compile) { assert.ok(c.args.includes('-target')); assert.match(c.args[c.args.indexOf('-target') + 1], /-apple-macosx26\.0$/); }
  for (const c of compile.slice(0, 3)) assert.ok(c.args.some(a => a.endsWith('Shared/BrokerCore.swift')));
  assert.ok(compile[3].args.some(a => a.endsWith('Shape/ShapeRunner.swift')) && !compile[3].args.some(a => a.includes('/Shared/') || a.includes('/Senses/')), 'LocAI Shape compiles its own sources only');
  assert.ok(compile[4].args.some(a => a.endsWith('Shared/BrokerCore.swift')) && compile[4].args.some(a => a.endsWith('Vault/VaultModule.swift')) && !compile[4].args.some(a => a.includes('/Senses/') || a.includes('/Voice/')), 'LocAI Vault compiles the broker core and its own sources only');
  assert.ok(compile[0].args.some(a => a.endsWith('Voice/VoiceModule.swift')) && compile[0].args.some(a => a.endsWith('Voice/main.swift')));
  const sign = signed.calls.filter(c => c.cmd === 'codesign' && c.args[0] === '--force');
  assert.deepEqual(sign.map(c => c.args[2]), [SIGNING_IDENTITY, SIGNING_IDENTITY, SIGNING_IDENTITY, SIGNING_IDENTITY, SIGNING_IDENTITY]); assert.deepEqual(sign.map(c => c.args[4]), ['local.locai.voice', 'local.locai.senses', 'local.locai.browser', 'local.locai.shape', 'local.locai.vault']);
  assert.ok(compile[2].args.some(a => a.endsWith('Browser/BrowserModule.swift')) && !compile[2].args.some(a => a.includes('/Senses/')), 'LocAI Browser compiles its own sources only');
  assert.ok(existsSync(join(root, '.locai', 'native', APPS.browser.bundle, 'Contents', 'Resources', 'observe.js')), 'the page scripts ship inside the bundle');
  // v6.8.7.1 ci: freshness is judged against the fake toolchain's own stamp (macOS build, SDK, compiler). Without it,
  // on a Mac freshness() reads the real sw_vers/xcrun/swiftc, which never match the fake, and every bundle is "stale".
  const fakePlatform = platformStampOf(r1.toolchain);
  for (const app of Object.keys(APPS)) { assert.equal(freshness(root, app, fakePlatform), 'fresh'); assert.ok(existsSync(join(root, '.locai', 'native', APPS[app as 'voice'].bundle, 'Contents', 'Info.plist'))); }
  const raw = readFileSync(join(root, '.locai', 'native', 'report.json'), 'utf8');
  assert.ok(!raw.includes(homedir() + '/'), 'the home folder is shortened to ~'); assert.ok(raw.includes('~/x.swift'));
  const again = fakeToolchain({ identity: true }); const r2 = await buildNative({ selfRoot: root, run: again.run as never, platform: 'darwin' });
  assert.equal(r2.apps.voice.skipped, true); assert.equal(again.calls.filter(c => c.cmd === 'swiftc' && c.args[0] === '-O').length, 0, 'no rebuild while sources are unchanged');
  writeFileSync(join(root, 'scripts', 'tai-native', 'Senses', 'SensesModules.swift'), readFileSync(join(root, 'scripts', 'tai-native', 'Senses', 'SensesModules.swift'), 'utf8') + '\n// changed\n');
  assert.equal(freshness(root, 'senses', fakePlatform), 'stale'); assert.equal(freshness(root, 'voice', fakePlatform), 'fresh', 'a Senses change does not rebuild Voice');
  const forced = fakeToolchain({ identity: false }); const r3 = await buildNative({ selfRoot: root, run: forced.run as never, platform: 'darwin', force: true });
  assert.equal(r3.toolchain.signing.identity, 'ad-hoc'); assert.match(r3.toolchain.signing.note, /permissions may not persist/);
  assert.deepEqual(forced.calls.filter(c => c.cmd === 'codesign' && c.args[0] === '--force').map(c => c.args[2]), ['-', '-', '-', '-', '-']);
  const linux = await buildNative({ selfRoot: fakeRoot(), platform: 'linux' }); assert.equal(linux.ok, false); assert.match(linux.reason, /only on macOS/);
  assert.notEqual(sourceHash(root, 'voice'), sourceHash(root, 'senses'));
});

await provesAsync({ claim: ['v685.native_build_signing'], id: 'v6881.b9.speech_time_range_flag_only_when_its_snippet_typechecks', evidence: ['production-behavior', 'artifact'], sourceRef: 'build.mjs speechTimeRangeFlags → buildOne: LocAI Voice only, -D LOCAI_SPEECH_TIME_RANGE iff the snippet typechecks; report.apps.voice.speechTimeRange' }, async () => {
  const hasFlag = (args: string[]) => args.some((a, i) => a === '-D' && args[i + 1] === 'LOCAI_SPEECH_TIME_RANGE');
  const compiles = (calls: Array<{ cmd: string; args: string[] }>) => calls.filter(c => c.cmd === 'swiftc' && c.args[0] === '-O');
  const nameOf = (args: string[]) => args[args.indexOf('-module-name') + 1];
  // The snippet typechecks (the fake xcrun answers 0): only LocAI Voice's compile carries the flag.
  const ok = fakeToolchain({ identity: true });
  const r1 = await buildNative({ selfRoot: fakeRoot(), run: ok.run as never, platform: 'darwin' });
  const c1 = compiles(ok.calls); assert.equal(c1.length, 5);
  const voice = c1.find(c => c.args.some(a => a.endsWith('Voice/VoiceModule.swift')))!;
  assert.ok(hasFlag(voice.args), 'LocAI Voice compiles with -D LOCAI_SPEECH_TIME_RANGE');
  for (const c of c1.filter(x => x !== voice)) assert.ok(!hasFlag(c.args), `${nameOf(c.args)} does not get the flag`);
  assert.ok(ok.calls.some(c => c.cmd === 'xcrun' && c.args.includes('-typecheck') && String(c.args.at(-1)).endsWith('speech-time-range-check.swift')), 'the snippet was typechecked');
  assert.equal(r1.apps.voice.speechTimeRange.compiled, true);
  for (const app of ['senses', 'browser', 'shape', 'vault']) assert.equal((r1.apps as Record<string, { speechTimeRange?: unknown }>)[app].speechTimeRange, undefined, `${app} reports no speech time range`);
  // The snippet does not typecheck: LocAI Voice still builds, without the flag, and the report keeps the first error.
  const bad = fakeToolchain({ identity: true, timeRangeError: `${homedir()}/x/speech-time-range-check.swift:4:60: error: type 'AttributeScopes.SpeechAttributes' has no member 'TimeRangeAttribute'` });
  const r2 = await buildNative({ selfRoot: fakeRoot(), run: bad.run as never, platform: 'darwin' });
  const c2 = compiles(bad.calls); assert.equal(c2.length, 5);
  for (const c of c2) assert.ok(!hasFlag(c.args), 'no compile carries the flag');
  assert.equal(r2.ok, true, 'the build still succeeds');
  const t = r2.apps.voice.speechTimeRange;
  assert.equal(t.compiled, false); assert.match(t.firstError, /error: type 'AttributeScopes\.SpeechAttributes' has no member 'TimeRangeAttribute'/);
  assert.ok(t.firstError.includes('~/x/') && !t.firstError.includes(homedir() + '/'), 'the home folder is shortened'); assert.ok(!t.firstError.includes('note: elsewhere'));
});

await provesAsync({ claim: ['v685.native_build_signing'], id: 'v685.m1.bundle_identity_and_usage_strings', evidence: 'artifact', sourceRef: 'scripts/tai-native/{Voice,Senses}/Info.plist' }, async () => {
  const voice = readFileSync('scripts/tai-native/Voice/Info.plist', 'utf8'), senses = readFileSync('scripts/tai-native/Senses/Info.plist', 'utf8');
  const val = (xml: string, key: string) => new RegExp(`<key>${key}</key>\\s*<true/>`).test(xml) ? 'true' : xml.match(new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`))?.[1] ?? null;
  assert.equal(val(voice, 'CFBundleIdentifier'), 'local.locai.voice'); assert.equal(val(senses, 'CFBundleIdentifier'), 'local.locai.senses');
  for (const xml of [voice, senses]) { assert.equal(val(xml, 'LSUIElement'), 'true'); assert.equal(val(xml, 'CFBundleShortVersionString'), '6.8.5'); }
  // Ty's 11-22 ruling (v6.8.8 decision 6): her permission prompts read TIA.
  for (const key of ['NSMicrophoneUsageDescription', 'NSSpeechRecognitionUsageDescription']) assert.match(val(voice, key) ?? '', /\bTIA\b/);
  for (const key of ['NSCalendarsFullAccessUsageDescription', 'NSCalendarsWriteOnlyAccessUsageDescription', 'NSDesktopFolderUsageDescription', 'NSDocumentsFolderUsageDescription', 'NSDownloadsFolderUsageDescription', 'NSCameraUsageDescription']) assert.ok((val(senses, key) ?? '').length > 20, `${key} is written out`);
  // v6.8.5.1 Gate B (owner-approved): TAI may see one camera frame the owner chose and previewed; never in the background.
  assert.match(val(senses, 'NSCameraUsageDescription') ?? '', /Used only when you ask/); assert.match(val(senses, 'NSCameraUsageDescription') ?? '', /you see it before TIA does/); assert.match(val(senses, 'NSCameraUsageDescription') ?? '', /Never in the background/);
  assert.equal(val(senses, 'NSMicrophoneUsageDescription'), null, 'Senses never asks for the microphone');
});

await provesAsync({ claim: ['v685.voice_app_speech_path'], id: 'v685.m1.voice_policy_parity_with_legacy_helper', evidence: 'artifact', sourceRef: 'R2-POLICY block in scripts/tai-native/Voice/VoiceModule.swift equals scripts/tai-speech/TaiSpeechHelper.swift' }, async () => {
  const block = (p: string) => { const s = readFileSync(p, 'utf8'); return s.slice(s.indexOf('// R2-POLICY-BEGIN'), s.indexOf('// R2-POLICY-END')); };
  const legacy = block('scripts/tai-speech/TaiSpeechHelper.swift'), voice = block('scripts/tai-native/Voice/VoiceModule.swift');
  assert.ok(legacy.length > 500); assert.equal(voice, legacy, 'barge-in and echo policy must not drift between the two speech paths');
  const v = readFileSync('scripts/tai-native/Voice/VoiceModule.swift', 'utf8');
  assert.ok(!v.includes('FileHandle.standardOutput'), 'Voice.app never writes events to stdout'); assert.ok(!/setPreferredSampleRate|setPreferredIOBufferDuration|AudioObjectSetPropertyData/.test(v), 'never changes the audio device configuration');
});

finishEvidenceSuite('v6.8.5 M1 stall monitor, acceptance report, native build script and bundle identity');
