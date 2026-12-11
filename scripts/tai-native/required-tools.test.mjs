// v6.8.8.8 session 5 (Gate F, F7) — the required tool-calling mode for the `gated` command read, the parts that run without a Mac:
//   · build.mjs requiredToolsFlags with a stub compiler (the flag only when AppleRequiredTools.swift typechecks by itself with the
//     SDK 27 flags, and never without LOCAI_SDK_27 or for another app),
//   · buildNative passing -D LOCAI_REQUIRED_TOOLS to LocAI Senses alone and only when it compiled (buildOne's compile line), and the
//     report saying why not,
//   · the Swift file's own shape (it stands alone and the required mode sits behind `#if LOCAI_SDK_27 && LOCAI_REQUIRED_TOOLS`),
//   · AppleModelModule.swift's `open` answering the toolMode words the stand-in and the probe read.
// Swift itself runs only on a Mac. No clock, no network, nothing real is compiled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requiredToolsFlags, REQUIRED_TOOLS_SOURCE, nativeDirFor, APPS, buildNative, sourceHash } from './build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SDK27 = ['-D', 'LOCAI_SDK_27'], TARGET = 'arm64-apple-macosx26.0';
const fake = (answer) => { const calls = []; return { calls, run: async (cmd, args, opts) => { calls.push({ cmd, args, opts }); return answer; } }; };

/* ── build.mjs requiredToolsFlags ── */
test('the flag is passed only when AppleRequiredTools.swift typechecks by itself, with the SDK 27 flags and the same target', async () => {
  const ok = fake({ code: 0, stdout: '', stderr: '' });
  const r = await requiredToolsFlags(ROOT, 'senses', SDK27, TARGET, ok.run);
  assert.deepEqual(r, { flags: ['-D', 'LOCAI_REQUIRED_TOOLS'], checked: true, compiled: true });
  assert.equal(ok.calls.length, 1, 'one typecheck');
  const { cmd, args } = ok.calls[0];
  assert.equal(cmd, 'xcrun'); assert.equal(args[0], 'swiftc'); assert.ok(args.includes('-typecheck'), 'a typecheck, nothing is built');
  assert.deepEqual(args.filter((a) => a.endsWith('.swift')), [join(nativeDirFor(ROOT), REQUIRED_TOOLS_SOURCE)], 'that file alone');
  for (const flag of ['LOCAI_SDK_27', 'LOCAI_REQUIRED_TOOLS']) assert.equal(args[args.indexOf(flag) - 1], '-D', flag);
  assert.equal(args[args.indexOf('-target') + 1], TARGET, 'for the same target LocAI Senses is built for');
});

test('a file that does not typecheck gives no flag and the compiler’s first error, cut to 300 characters', async () => {
  const file = join(nativeDirFor(ROOT), REQUIRED_TOOLS_SOURCE);
  const bad = fake({ code: 1, stdout: '', stderr: `${file}:62:10: error: value of type 'Profile' has no member 'toolCallingMode'\n${file}:63:10: error: another\n` });
  const r = await requiredToolsFlags(ROOT, 'senses', SDK27, TARGET, bad.run);
  assert.deepEqual(r.flags, [], 'LocAI Senses is then compiled without the required mode, and still builds'); assert.equal(r.checked, true); assert.equal(r.compiled, false);
  assert.match(r.firstError, /:62:10: error: value of type 'Profile' has no member 'toolCallingMode'/); assert.doesNotMatch(r.firstError, /another/);
  const long = await requiredToolsFlags(ROOT, 'senses', SDK27, TARGET, fake({ code: 1, stdout: '', stderr: `error: ${'x'.repeat(900)}\n` }).run); assert.ok(long.firstError.length <= 300);
  const silent = await requiredToolsFlags(ROOT, 'senses', SDK27, TARGET, fake({ code: 1, stdout: '', stderr: '' }).run);
  assert.deepEqual([silent.flags, silent.compiled, silent.firstError], [[], false, null], 'a failure with no error line is still a failure');
});

test('never without the SDK 27 flag (the compiler is not even run), and not for another app', async () => {
  const none = fake({ code: 0, stdout: '', stderr: '' });
  assert.deepEqual(await requiredToolsFlags(ROOT, 'senses', [], TARGET, none.run), { flags: [], checked: false }, 'no sdk flags');
  assert.deepEqual(await requiredToolsFlags(ROOT, 'senses', ['-D', 'LOCAI_TURN_PROFILES'], TARGET, none.run), { flags: [], checked: false }, 'flags that are not SDK 27');
  for (const app of ['voice', 'browser', 'shape']) assert.deepEqual(await requiredToolsFlags(ROOT, app, SDK27, TARGET, none.run), { flags: [], checked: false }, app);
  assert.equal(none.calls.length, 0, 'the compiler is not run');
});

/* ── buildNative: the flag only on LocAI Senses and only when it compiled ── */
function fakeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'locai-native-rt-'));
  mkdirSync(join(root, 'scripts'), { recursive: true }); cpSync(join(ROOT, 'scripts', 'tai-native'), join(root, 'scripts', 'tai-native'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '6.8.5' }));
  return root;
}
function fakeToolchain({ sdk = '27.2', requiredError } = {}) {
  const calls = [];
  const run = async (cmd, args) => {
    calls.push({ cmd, args });
    if (cmd === 'swiftc' && args[0] === '--version') return { code: 0, stdout: 'swift-driver version: 1.127 Apple Swift version 6.3.3\n', stderr: '' };
    if (cmd === 'swiftc') { writeFileSync(args[args.indexOf('-o') + 1], 'binary'); return { code: 0, stdout: '', stderr: '' }; }
    if (cmd === 'xcrun' && requiredError && args.includes('-typecheck') && String(args.at(-1)).endsWith('AppleRequiredTools.swift')) return { code: 1, stdout: '', stderr: `${requiredError}\nnote: elsewhere\n` };
    if (cmd === 'xcrun') return { code: 0, stdout: args[0] === '--show-sdk-version' ? `${sdk}\n` : `${homedir()}/sdk\n`, stderr: '' };
    if (cmd === 'sw_vers') return { code: 0, stdout: args[0] === '-productVersion' ? '27.0.1\n' : '26A1\n', stderr: '' };
    if (cmd === 'security') return { code: 0, stdout: '0 valid identities found\n', stderr: '' };
    if (cmd === 'codesign') return { code: 0, stdout: '', stderr: args[0] === '-dv' ? 'Identifier=x\n' : '' };
    return { code: 1, stdout: '', stderr: 'unexpected' };
  };
  return { calls, run };
}
const hasFlag = (args, flag) => args.some((a, i) => a === '-D' && args[i + 1] === flag);
const compiles = (calls) => calls.filter((c) => c.cmd === 'swiftc' && c.args[0] === '-O');
const moduleOf = (args) => args[args.indexOf('-module-name') + 1];

test('buildNative\'s compile of LocAI Senses includes requiredTools.flags (alone, only when it typechecked) and the report says so', async () => {
  const ok = fakeToolchain(), prev = process.env.LOCAI_ENABLE_SDK_27; delete process.env.LOCAI_ENABLE_SDK_27;
  try {
    const r1 = await buildNative({ selfRoot: fakeRoot(), run: ok.run, platform: 'darwin', force: true });
    const c1 = compiles(ok.calls); assert.equal(c1.length, Object.keys(APPS).length);
    const senses = c1.find((c) => c.args.some((a) => a.endsWith('Senses/AppleModelModule.swift'))); assert.ok(senses, 'LocAI Senses is compiled');
    assert.ok(senses.args.some((a) => a.endsWith('Senses/AppleRequiredTools.swift')), 'the file is one of its sources'); assert.ok(hasFlag(senses.args, 'LOCAI_SDK_27') && hasFlag(senses.args, 'LOCAI_REQUIRED_TOOLS'), 'with the SDK 27 flag and the required-tools flag');
    for (const c of c1.filter((x) => x !== senses)) assert.ok(!hasFlag(c.args, 'LOCAI_REQUIRED_TOOLS'), `${moduleOf(c.args)} does not get the flag`);
    assert.ok(ok.calls.some((c) => c.cmd === 'xcrun' && c.args.includes('-typecheck') && String(c.args.at(-1)).endsWith('AppleRequiredTools.swift')), 'the file was typechecked first');
    assert.deepEqual(r1.apps.senses.requiredTools, { compiled: true }); for (const app of ['voice', 'browser', 'shape']) assert.equal(r1.apps[app].requiredTools, undefined, `${app} reports no required mode`);
    // it does not typecheck: LocAI Senses still builds, without the flag, and the report keeps the first error
    const bad = fakeToolchain({ requiredError: `${homedir()}/x/AppleRequiredTools.swift:62:10: error: value of type 'Profile' has no member 'toolCallingMode'` });
    const r2 = await buildNative({ selfRoot: fakeRoot(), run: bad.run, platform: 'darwin', force: true });
    assert.equal(r2.ok, true, 'the build still succeeds'); for (const c of compiles(bad.calls)) assert.ok(!hasFlag(c.args, 'LOCAI_REQUIRED_TOOLS'), 'no compile carries the flag');
    assert.equal(r2.apps.senses.built, true, 'LocAI Senses was built without the required mode'); assert.equal(r2.apps.senses.requiredTools.compiled, false);
    assert.match(r2.apps.senses.requiredTools.firstError, /error: value of type 'Profile' has no member 'toolCallingMode'/); assert.ok(r2.apps.senses.requiredTools.firstError.includes('~/x/') && !r2.apps.senses.requiredTools.firstError.includes(homedir() + '/')); assert.ok(!r2.apps.senses.requiredTools.firstError.includes('note: elsewhere'));
    // an SDK before 27: never checked, never passed
    const old = fakeToolchain({ sdk: '26.5' }), r3 = await buildNative({ selfRoot: fakeRoot(), run: old.run, platform: 'darwin', force: true });
    assert.ok(!old.calls.some((c) => c.cmd === 'xcrun' && c.args.includes('-typecheck') && String(c.args.at(-1)).endsWith('AppleRequiredTools.swift')), 'not even typechecked'); for (const c of compiles(old.calls)) assert.ok(!hasFlag(c.args, 'LOCAI_REQUIRED_TOOLS') && !hasFlag(c.args, 'LOCAI_SDK_27'), 'no SDK 27, no required mode');
    assert.equal(r3.apps.senses.requiredTools, undefined, 'and the report says nothing about it');
    // LOCAI_ENABLE_SDK_27=0 turns the integration off for diagnosis: the required mode goes with it
    process.env.LOCAI_ENABLE_SDK_27 = '0'; const off = fakeToolchain(); await buildNative({ selfRoot: fakeRoot(), run: off.run, platform: 'darwin', force: true }); for (const c of compiles(off.calls)) assert.ok(!hasFlag(c.args, 'LOCAI_REQUIRED_TOOLS'));
  } finally { if (prev === undefined) delete process.env.LOCAI_ENABLE_SDK_27; else process.env.LOCAI_ENABLE_SDK_27 = prev; }
});

test('the required-tools file is part of LocAI Senses and its source hash, and of no other app', () => {
  assert.ok(APPS.senses.sources(nativeDirFor(ROOT)).includes(REQUIRED_TOOLS_SOURCE), 'compiled into LocAI Senses with the rest');
  for (const app of ['voice', 'browser', 'shape']) assert.ok(!APPS[app].sources(nativeDirFor(ROOT)).includes(REQUIRED_TOOLS_SOURCE), `${app} does not carry it`);
  const root = fakeRoot(), before = sourceHash(root, 'senses'), voice = sourceHash(root, 'voice');
  writeFileSync(join(root, 'scripts', 'tai-native', REQUIRED_TOOLS_SOURCE), readFileSync(join(root, 'scripts', 'tai-native', REQUIRED_TOOLS_SOURCE), 'utf8') + '\n// changed\n');
  assert.notEqual(sourceHash(root, 'senses'), before, 'a change to the file rebuilds LocAI Senses'); assert.equal(sourceHash(root, 'voice'), voice, 'and only it');
});

/* ── the Swift file's shape ── */
test('AppleRequiredTools.swift stands alone, and the required mode (the unproven spellings) sits behind `#if LOCAI_SDK_27 && LOCAI_REQUIRED_TOOLS`', () => {
  const file = join(nativeDirFor(ROOT), REQUIRED_TOOLS_SOURCE); assert.ok(existsSync(file));
  const swift = readFileSync(file, 'utf8'), code = swift.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.deepEqual(swift.match(/^import \w+$/gm), ['import Foundation', 'import FoundationModels'], 'only the system frameworks');
  for (const other of ['AppleDynamicTool', 'AppleConversation', 'AppleToolBroker', 'BrokerCall', 'appleMakeSession', 'appleOptions', 'brokerNowMs']) assert.ok(!code.includes(other), `${other} is defined elsewhere in LocAI Senses`);
  const guarded = [...code.matchAll(/#if LOCAI_SDK_27 && LOCAI_REQUIRED_TOOLS\n([\s\S]*?)#endif/g)].map((m) => m[1]);
  assert.ok(guarded.length >= 3, 'the helper that says whether it is compiled, the profile and the session maker each carry the guard');
  const outside = code.replace(/#if LOCAI_SDK_27 && LOCAI_REQUIRED_TOOLS[\s\S]*?#endif/g, '');
  assert.ok(guarded.some((g) => /DynamicProfile/.test(g) && /toolCallingMode/.test(g) && /\.required/.test(g) && /\.disallowed/.test(g) && /onToolCall/.test(g)), 'the profile with the mode, its switch to disallowed and its call hook is inside the guard');
  assert.doesNotMatch(outside, /DynamicProfile|toolCallingMode|\.required|\.disallowed|onToolCall|LanguageModelSession\(profile/, 'no unproven spelling outside the guard');
  for (const always of ['final class AppleRequiredToolState', 'func appleRequiredToolsCompiled() -> Bool', 'func appleRequiredToolSession<T: Tool>']) assert.ok(outside.includes(always), `${always} is always there (the module calls it whatever the build)`);
  assert.match(outside, /func appleRequiredToolsCompiled\(\) -> Bool \{[\s\S]*return false\s*\}/, 'with no guard compiled in, the mode is not carried'); assert.match(outside, /return nil\s*\}/, 'and no session is made');
  assert.doesNotMatch(code, /#if LOCAI_REQUIRED_TOOLS\b(?! &&)/, 'the flag alone never guards: the SDK 27 flag is always with it');
  assert.match(code, /state\.hasCalled \? \.disallowed : \.required/, 'required until the first batch of calls, then disallowed: a two-command sentence makes both in its one batch and the turn then ends');
});

test('AppleModelModule.swift opens a required session only for toolMode "required" and answers why not, in the words the stand-in and the probe read', () => {
  const swift = readFileSync(join(nativeDirFor(ROOT), 'Senses', 'AppleModelModule.swift'), 'utf8'), at = swift.indexOf('toolMode: "required"');
  assert.ok(at > 0, 'the open case says what asking for it means');
  const block = swift.slice(swift.indexOf('var toolMode = "not-asked"'), swift.indexOf('var toolMode = "not-asked"') + 900);
  assert.match(block, /\(a\["toolMode"\] as\? String\) == "required"/, 'only that value asks for it');
  const order = ['toolMode = "no-tools"', 'toolMode = "not-with-permissive"', 'appleRequiredToolSession(', 'toolMode = "required"', 'toolMode = "not-compiled"'].map((w) => block.indexOf(w)); assert.ok(order.every((i) => i > 0) && order.every((v, i) => i === 0 || v > order[i - 1]), 'no tools, then permissive, then the session, required, else not-compiled');
  assert.match(swift, /"toolMode": toolMode\]\)/, 'and the answer carries it');
  for (const word of ['required', 'no-tools', 'not-with-permissive', 'not-compiled', 'not-asked']) assert.ok(swift.includes(`"${word}"`), `${word}`);
});
