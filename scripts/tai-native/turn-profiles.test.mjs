// v6.8.8 P1b (item 1) — the typecheck gate for the turn profiles (scripts/tai-native/build.mjs turnProfileFlags) with a
// fake toolchain. Senses/AppleTurnProfiles.swift uses spellings not all proven on the owner's SDK, so LocAI Senses is
// compiled with -D LOCAI_TURN_PROFILES only when that file typechecks by itself; a wrong spelling can never stop LocAI
// Senses building. Swift itself is compiled only on a Mac.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { turnProfileFlags, TURN_PROFILES_SOURCE, nativeDirFor, APPS } from './build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SDK27 = ['-D', 'LOCAI_SDK_27'], TARGET = 'arm64-apple-macosx26.0';
const fake = (answer) => { const calls = []; return { calls, run: async (cmd, args, opts) => { calls.push({ cmd, args, opts }); return answer; } }; };

test('the flag is passed only when the profile file typechecks by itself', async () => {
  const ok = fake({ code: 0, stdout: '', stderr: '' });
  const r = await turnProfileFlags(ROOT, 'senses', SDK27, TARGET, ok.run);
  assert.deepEqual(r, { flags: ['-D', 'LOCAI_TURN_PROFILES'], checked: true, compiled: true });
  assert.equal(ok.calls.length, 1, 'one typecheck');
  const { cmd, args } = ok.calls[0];
  assert.equal(cmd, 'xcrun'); assert.equal(args[0], 'swiftc'); assert.ok(args.includes('-typecheck'), 'a typecheck, nothing is built');
  const swift = args.filter(a => a.endsWith('.swift'));
  assert.deepEqual(swift, [join(nativeDirFor(ROOT), TURN_PROFILES_SOURCE)], 'that file alone');
  for (const flag of ['LOCAI_SDK_27', 'LOCAI_TURN_PROFILES']) assert.equal(args[args.indexOf(flag) - 1], '-D', flag);
  assert.equal(args[args.indexOf('-target') + 1], TARGET, 'for the same target LocAI Senses is built for');
});

test('a file that does not typecheck gives no flag and the compiler’s first error', async () => {
  const file = join(nativeDirFor(ROOT), TURN_PROFILES_SOURCE);
  const bad = fake({ code: 1, stdout: '', stderr: `${file}:78:17: error: closure containing control flow statement cannot be used with result builder 'DynamicInstructionsBuilder'\n${file}:79:17: error: another\n` });
  const r = await turnProfileFlags(ROOT, 'senses', SDK27, TARGET, bad.run);
  assert.deepEqual(r.flags, [], 'LocAI Senses is then compiled without the profiles, and still builds');
  assert.equal(r.checked, true); assert.equal(r.compiled, false);
  assert.match(r.firstError, /:78:17: error: closure containing control flow statement/); assert.doesNotMatch(r.firstError, /another/);
  assert.ok(r.firstError.length <= 300);
  const silent = await turnProfileFlags(ROOT, 'senses', SDK27, TARGET, fake({ code: 1, stdout: '', stderr: '' }).run);
  assert.deepEqual([silent.flags, silent.compiled, silent.firstError], [[], false, null], 'a failure with no error line is still a failure');
});

test('nothing is checked without the SDK 27 flag, or for another app', async () => {
  const none = fake({ code: 0, stdout: '', stderr: '' });
  assert.deepEqual(await turnProfileFlags(ROOT, 'senses', [], TARGET, none.run), { flags: [], checked: false });
  assert.deepEqual(await turnProfileFlags(ROOT, 'voice', SDK27, TARGET, none.run), { flags: [], checked: false });
  assert.deepEqual(await turnProfileFlags(ROOT, 'browser', SDK27, TARGET, none.run), { flags: [], checked: false });
  assert.equal(none.calls.length, 0, 'the compiler is not run');
});

test('the profile file is part of LocAI Senses and stands alone, so it can be typechecked by itself', () => {
  const file = join(nativeDirFor(ROOT), TURN_PROFILES_SOURCE);
  assert.ok(existsSync(file));
  assert.ok(APPS.senses.sources(nativeDirFor(ROOT)).includes(TURN_PROFILES_SOURCE), 'compiled into LocAI Senses with the rest');
  const swift = readFileSync(file, 'utf8');
  assert.deepEqual(swift.match(/^import \w+$/gm), ['import Foundation', 'import FoundationModels'], 'only the system frameworks');
  // Nothing defined elsewhere in LocAI Senses is named in it (the module's own types, the broker, the session maker).
  const code = swift.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  for (const other of ['AppleDynamicTool', 'AppleConversation', 'AppleToolBroker', 'BrokerCall', 'appleMakeSession', 'appleOptions', 'brokerNowMs']) assert.ok(!code.includes(other), other);
  // The profiles are compiled only under the flag; the state and the two helpers the module calls are always there.
  assert.match(code, /#if LOCAI_TURN_PROFILES\n[\s\S]*struct AppleTurnProfiles<T: Tool>: LanguageModelSession\.DynamicProfile[\s\S]*#endif/);
  const outside = code.replace(/#if LOCAI_TURN_PROFILES[\s\S]*?#endif/g, '');
  for (const always of ['final class AppleTurnProfileState', 'func appleTurnProfilesCompiled() -> Bool', 'func appleTurnProfileSession<T: Tool>', 'struct AppleProfileToolRefusal: Error']) assert.ok(outside.includes(always), always);
  assert.doesNotMatch(outside, /DynamicProfile \{|\.historyTransform|\.onToolCall/, 'no unproven spelling outside the flag');
});
