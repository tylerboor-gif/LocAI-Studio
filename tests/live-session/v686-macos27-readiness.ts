// v6.8.6 Gate G — macOS 27 readiness, inert on 26.5.2. The native build stamp records the macOS build, SDK and compiler,
// so an OS (or SDK/compiler) change marks both apps stale and rebuilds them, with the re-prompt warning recorded; the
// LOCAI_SDK_27 compile flag is passed only for SDK ≥ 27; and LocAI uses a context size macOS reports, else the 4,096-token
// fallback. Fake toolchain (no Mac, no Xcode); the flagged Swift itself is VERIFY-ON-27.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildNative, freshness, staleReason, sdkCompileFlags, platformStampOf, OS_UPGRADE_PERMISSION_WARNING } from '../../scripts/tai-native/build.mjs';
import { noteAppleContextTokens, appleContextTokens, appleContextBasis, applePromptBudgetChars, APPLE_CONTEXT, APPLE_PROMPT_BUDGET_CHARS } from '../../src/utils/governor/apple';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

function fakeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'locai-native-27-'));
  mkdirSync(join(root, 'scripts'), { recursive: true }); cpSync(join(process.cwd(), 'scripts', 'tai-native'), join(root, 'scripts', 'tai-native'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '6.8.6' }));
  return root;
}
function toolchain(o: { os: string; sdk: string; swift?: string }) {
  const calls: Array<{ cmd: string; args: string[] }> = [];
  const run = async (cmd: string, args: string[]) => {
    calls.push({ cmd, args });
    if (cmd === 'swiftc' && args[0] === '--version') return { code: 0, stdout: `${o.swift ?? 'Apple Swift version 6.3.3'}\n`, stderr: '' };
    if (cmd === 'swiftc') { writeFileSync(args[args.indexOf('-o') + 1], 'binary'); return { code: 0, stdout: '', stderr: '' }; }
    if (cmd === 'xcrun') return { code: 0, stdout: args[0] === '--show-sdk-version' ? `${o.sdk}\n` : '/sdk\n', stderr: '' };
    if (cmd === 'sw_vers') return { code: 0, stdout: args[0] === '-productVersion' ? '26.5.2\n' : `${o.os}\n`, stderr: '' };
    if (cmd === 'security') return { code: 0, stdout: '0 valid identities found\n', stderr: '' };
    if (cmd === 'codesign') return { code: 0, stdout: '', stderr: '' };
    return { code: 1, stdout: '', stderr: 'unexpected' };
  };
  return { calls, run, compiles: () => calls.filter(c => c.cmd === 'swiftc' && c.args[0] === '-O') };
}

await provesAsync({ claim: ['v686.macos27_readiness'], id: 'v686.g.os_change_rebuilds_both_apps', evidence: ['production-behavior', 'artifact'], sourceRef: 'build.mjs buildNative / staleReason / freshness with a fake toolchain' }, async () => {
  const root = fakeRoot();
  let t = toolchain({ os: '25F84', sdk: '26.5' });
  let r = await buildNative({ selfRoot: root, run: t.run as never, platform: 'darwin' });
  assert.equal(r.ok, true); assert.equal(t.compiles().length, 5, 'v6.8.7.1: Voice, Senses and LocAI Browser; v6.8.8.1: LocAI Shape; v6.8.8.13 s1: LocAI Vault');
  const stamp = JSON.parse(readFileSync(join(root, '.locai', 'native', 'senses.source-sha256'), 'utf8'));
  assert.deepEqual(Object.keys(stamp).sort(), ['macOSBuild', 'sdk27Enabled', 'sdkVersion', 'sourceHash', 'swiftVersion']); assert.equal(stamp.macOSBuild, '25F84'); assert.equal(stamp.sdkVersion, '26.5');
  const same = platformStampOf({ macOS: { build: '25F84' }, sdkVersion: '26.5', swiftVersion: 'Apple Swift version 6.3.3' });
  for (const app of ['voice', 'senses']) assert.equal(freshness(root, app, same), 'fresh');
  t = toolchain({ os: '25F84', sdk: '26.5' }); r = await buildNative({ selfRoot: root, run: t.run as never, platform: 'darwin' });
  assert.equal(t.compiles().length, 0, 'nothing rebuilds when nothing changed'); assert.equal(r.warnings, undefined);
  const upgraded = platformStampOf({ macOS: { build: '27A5123' }, sdkVersion: '26.5', swiftVersion: 'Apple Swift version 6.3.3' });
  for (const app of ['voice', 'senses']) { assert.equal(freshness(root, app, upgraded), 'stale'); assert.equal(staleReason(root, app, upgraded), 'os'); }
  t = toolchain({ os: '27A5123', sdk: '26.5' }); r = await buildNative({ selfRoot: root, run: t.run as never, platform: 'darwin' });
  assert.equal(t.compiles().length, 4, 'an OS upgrade rebuilds every app but LocAI Vault, which only its own sources rebuild (v6.8.8.13 s1)'); assert.equal(r.apps.vault.skipped, true); assert.equal(r.apps.vault.rebuildReason, undefined); assert.equal(r.apps.voice.rebuildReason, 'os'); assert.equal(r.apps.senses.rebuildReason, 'os'); assert.equal(r.apps.browser.rebuildReason, 'os'); assert.equal(r.apps.shape.rebuildReason, 'os');
  assert.deepEqual(r.warnings, [OS_UPGRADE_PERMISSION_WARNING]); assert.match(OS_UPGRADE_PERMISSION_WARNING, /ad-hoc signing, macOS may ask again/);
  assert.equal(staleReason(root, 'voice', platformStampOf({ macOS: { build: '27A5123' }, sdkVersion: '26.5', swiftVersion: 'Apple Swift version 6.4' })), 'compiler');
  writeFileSync(join(root, '.locai', 'native', 'voice.source-sha256'), `${stamp.sourceHash === undefined ? '' : JSON.parse(readFileSync(join(root, '.locai', 'native', 'voice.source-sha256'), 'utf8')).sourceHash}\n`);
  assert.equal(staleReason(root, 'voice', upgraded), 'os', 'a pre-6.8.6 stamp (sources only) rebuilds once to record the OS');
  assert.equal(staleReason(root, 'voice', null), null, 'off the Mac only sources count');
});

await provesAsync({ claim: ['v686.macos27_readiness'], id: 'v687.g.sdk27_bindings_gated_by_sdk_and_explicit_disable', evidence: ['production-behavior', 'artifact'], sourceRef: 'build.mjs sdkCompileFlags → swiftc args' }, async () => {
  // SDK27 uses the owner-compile-probed bindings; older SDKs and explicit disable stay inert.
  const off = {} as NodeJS.ProcessEnv, on = { LOCAI_ENABLE_SDK_27: '1' } as NodeJS.ProcessEnv;
  for (const sdk of ['26.5', '26.6.1', 'Unknown']) assert.deepEqual(sdkCompileFlags(sdk, off), [], `default build, SDK ${sdk}`);
  assert.deepEqual(sdkCompileFlags('27.2', { LOCAI_ENABLE_SDK_27: '0' }), []);
  assert.deepEqual(sdkCompileFlags('27.2', off), ['-D', 'LOCAI_SDK_27']);
  assert.deepEqual(sdkCompileFlags('26.5', on), []); assert.deepEqual(sdkCompileFlags('Unknown', on), []);
  assert.deepEqual(sdkCompileFlags('27.0', on), ['-D', 'LOCAI_SDK_27']); assert.deepEqual(sdkCompileFlags('28.1', on), ['-D', 'LOCAI_SDK_27']);
  for (const sdk of ['26.5', '27.0', '27.2']) {
    const t = toolchain({ os: '27A1', sdk }); const r = await buildNative({ selfRoot: fakeRoot(), run: t.run as never, platform: 'darwin' });
    for (const c of t.compiles()) assert.equal(c.args.includes('LOCAI_SDK_27'), Number.parseInt(sdk, 10) >= 27, `SDK ${sdk}: the default build compiles exactly what built on macOS 26`);
    assert.equal(r.apps.senses.rebuildReason, undefined, 'a first build has no rebuild reason');
  }
});

await provesAsync({ claim: ['v686.macos27_readiness'], id: 'v687.g.sdk_feature_toggle_invalidates_cache', evidence: 'production-behavior', sourceRef: 'build.mjs staleReason sdk27Enabled fingerprint' }, async () => {
  const root = fakeRoot(), t = toolchain({ os: '27A1', sdk: '27.2' });
  await buildNative({ selfRoot: root, run: t.run as never, platform: 'darwin' });
  const previous = process.env.LOCAI_ENABLE_SDK_27;
  try {
    process.env.LOCAI_ENABLE_SDK_27 = '0';
    assert.equal(staleReason(root, 'senses', platformStampOf({ macOS: {build:'27A1'}, sdkVersion:'27.2', swiftVersion: JSON.parse(readFileSync(join(root,'.locai/native/senses.source-sha256'),'utf8')).swiftVersion })), 'sdk-features');
  } finally { if (previous === undefined) delete process.env.LOCAI_ENABLE_SDK_27; else process.env.LOCAI_ENABLE_SDK_27 = previous; }
});

proves({ claim: ['v686.macos27_readiness'], id: 'v686.g.flagged_swift_is_minimal', evidence: 'source-static', sourceRef: 'Senses/AppleModelModule.swift #if LOCAI_SDK_27' }, () => {
  const src = readFileSync('scripts/tai-native/Senses/AppleModelModule.swift', 'utf8');
  const block = src.slice(src.indexOf('#if LOCAI_SDK_27'), src.indexOf('#endif', src.indexOf('#if LOCAI_SDK_27')));
  assert.match(block, /SystemLanguageModel\.default\.contextSize/); // Grid modernization (2026-11-17): the #else branch now holds several inert stubs (4d5c6690, 77d17301), so the
  // context size is checked inside that branch rather than as its first line.
  const inert = src.slice(src.indexOf('#else', src.indexOf('#if LOCAI_SDK_27')), src.indexOf('#endif', src.indexOf('#if LOCAI_SDK_27')));
  assert.match(inert, /^#else\n/); assert.match(inert, /\nfunc appleRuntimeContextSize\(\) -> Int\? \{ nil \}\n/, 'inert without the flag');
  // v6.8.7.4 (grid question 9): three flagged blocks: the context size and token counts (v6.8.6 Gate G), and the D1.10
  // picture trial's two (whether it is available, and the call itself). Each is inert without the flag.
  assert.doesNotMatch(src, /PrivateCloudCompute/, 'no native PCC code'); assert.equal((src.match(/^#if LOCAI_SDK_27$/gm) ?? []).length, 3, 'three flagged blocks (directives, not the comment that names one)');
});

await provesAsync({ claim: ['v686.macos27_readiness'], id: 'v686.g.context_fallback', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'governor/apple.ts appleContextTokens ← appleBrain.availability(contextTokens)' }, async () => {
  noteAppleContextTokens(null);
  assert.equal(appleContextTokens(), 4096); assert.equal(appleContextBasis(), 'fallback'); assert.equal(applePromptBudgetChars(), APPLE_PROMPT_BUDGET_CHARS);
  for (const bad of [0, -1, 100, 1.5, 'x', 10_000_000]) { noteAppleContextTokens(bad); assert.equal(appleContextBasis(), 'fallback', String(bad)); }
  const brain = createAppleBrain({ invoke: (async () => ({ result: { state: 'available', detail: '', osBuild: '27A1', contextTokens: 8192 }, receipt: {} })) as never });
  await brain.availability!();
  assert.equal(appleContextTokens(), 8192); assert.equal(appleContextBasis(), 'runtime-reported'); assert.ok(applePromptBudgetChars() > APPLE_PROMPT_BUDGET_CHARS);
  const on26 = createAppleBrain({ invoke: (async () => ({ result: { state: 'available', detail: '', osBuild: '25F84' }, receipt: {} })) as never });
  await on26.availability!();
  assert.equal(appleContextTokens(), APPLE_CONTEXT.tokens, 'macOS 26.5.2 reports nothing: the fallback stands');
});

finishEvidenceSuite('v6.8.6 Gate G macOS 27 readiness — fake toolchain and scripted availability; the flagged Swift is VERIFY-ON-27');
