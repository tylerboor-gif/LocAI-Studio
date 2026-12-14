// v6.8.8.8 session 8 (Gate V5), session 9 (Y3, Y5) — the words LocAI Voice's recognizer should expect, and his Music library's names, the parts that run without a Mac:
//   · build.mjs speechVocabularyFlags with a stub compiler: Voice/SpeechVocabulary.swift (LOCAI_SPEECH_VOCABULARY) is LocAI Voice's alone;
//     Senses/MusicLibrary.swift (LOCAI_MUSIC_LIBRARY) is LocAI Senses' alone (macOS asks him about his Music library once, for Senses);
//     each is typechecked by itself; only a file that compiles gets its flag; a wrong spelling never stops the build;
//     the report says which file compiled (Voice: `speechVocabulary`; Senses: `musicLibrary`);
//   · each file is its app's source (and in its source hash), of no other app; Voice no longer lists the music file;
//   · each file's shape: it stands alone, and every unproven spelling is behind its flag; Senses/Info.plist carries
//     NSAppleMusicUsageDescription and Voice/Info.plist no longer does.
// Swift itself runs only on a Mac. No clock, no model, nothing real is compiled.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { speechVocabularyFlags, SPEECH_VOCABULARY_SOURCES, MUSIC_LIBRARY_SOURCES, nativeDirFor, APPS, buildNative, sourceHash } from './build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SDK27 = ['-D', 'LOCAI_SDK_27'], TARGET = 'arm64-apple-macosx26.0';
const fake = (answer) => { const calls = []; return { calls, run: async (cmd, args, opts) => { calls.push({ cmd, args, opts }); return typeof answer === 'function' ? answer(args) : answer; } }; };
const tmps = [];
after(() => { for (const d of tmps) rmSync(d, { recursive: true, force: true }); });
const FILES = { vocabulary: 'Voice/SpeechVocabulary.swift', music: 'Senses/MusicLibrary.swift' };
const FLAGS = { voice: 'LOCAI_SPEECH_VOCABULARY', senses: 'LOCAI_MUSIC_LIBRARY' };
const OK = { code: 0, stdout: '', stderr: '' };

test('the sources: Voice has only the vocabulary file (voice only); Senses has only the library file (senses only)', () => {
  assert.deepEqual(SPEECH_VOCABULARY_SOURCES.map(([f, flag]) => [f, flag]), [[FILES.vocabulary, 'LOCAI_SPEECH_VOCABULARY']]);
  assert.deepEqual(MUSIC_LIBRARY_SOURCES.map(([f, flag]) => [f, flag]), [[FILES.music, 'LOCAI_MUSIC_LIBRARY']]);
});

test('each app\'s one file is typechecked by itself with its own flag, for the build\'s target and SDK flags; it compiles: its flag', async () => {
  for (const [app, [file, flag]] of [['voice', [FILES.vocabulary, FLAGS.voice]], ['senses', [FILES.music, FLAGS.senses]]]) {
    for (const sdk of [SDK27, []]) {
      const ok = fake(OK), r = await speechVocabularyFlags(ROOT, app, sdk, TARGET, ok.run);
      assert.deepEqual(r, { flags: ['-D', flag], checked: true, files: { [flag]: { compiled: true } } }, app);
      assert.equal(ok.calls.length, 1, 'one typecheck, one file');
      const { cmd, args } = ok.calls[0];
      assert.equal(cmd, 'xcrun'); assert.equal(args[0], 'swiftc'); assert.ok(args.includes('-typecheck') && args.includes('-parse-as-library'));
      assert.deepEqual(args.filter((a) => a.endsWith('.swift')), [join(nativeDirFor(ROOT), file)], `${file} alone`);
      assert.equal(args[args.indexOf(flag) - 1], '-D'); assert.equal(args.filter((a) => /^LOCAI_(SPEECH_VOCABULARY|MUSIC_LIBRARY)$/.test(a)).length, 1, 'its own flag only');
      assert.equal(args[args.indexOf('-target') + 1], TARGET); for (const f of sdk) assert.ok(args.includes(f));
    }
  }
});

test('a file that does not typecheck gives no flag and its first error (scrubbed, at most 300 characters)', async () => {
  const music = join(nativeDirFor(ROOT), FILES.music);
  const bad = fake({ code: 1, stdout: '', stderr: `${homedir()}/x/MusicLibrary.swift:41:27: error: cannot find 'ITLibrary' in scope\n${music}:44:1: error: another\n` });
  const r = await speechVocabularyFlags(ROOT, 'senses', SDK27, TARGET, bad.run);
  assert.deepEqual(r.flags, [], 'no flag: the library then reads as not compiled');
  assert.equal(r.files.LOCAI_MUSIC_LIBRARY.compiled, false); assert.match(r.files.LOCAI_MUSIC_LIBRARY.firstError, /error: cannot find 'ITLibrary' in scope/); assert.doesNotMatch(r.files.LOCAI_MUSIC_LIBRARY.firstError, /another/);
  assert.ok(r.files.LOCAI_MUSIC_LIBRARY.firstError.includes('~/x/') && !r.files.LOCAI_MUSIC_LIBRARY.firstError.includes(homedir() + '/'), 'the home folder is scrubbed');
  const long = await speechVocabularyFlags(ROOT, 'voice', SDK27, TARGET, fake({ code: 1, stdout: '', stderr: `error: ${'x'.repeat(900)}\n` }).run);
  assert.deepEqual(long.flags, []); for (const f of Object.values(long.files)) assert.ok(f.firstError.length <= 300);
  const silent = await speechVocabularyFlags(ROOT, 'voice', SDK27, TARGET, fake({ code: 1, stdout: '', stderr: '' }).run);
  assert.deepEqual(silent.files.LOCAI_SPEECH_VOCABULARY, { compiled: false, firstError: null });
});

test('never for the other apps (the compiler is not run), and nothing checked when the app\'s file is not there', async () => {
  const none = fake(OK);
  for (const app of ['browser', 'shape']) assert.deepEqual(await speechVocabularyFlags(ROOT, app, SDK27, TARGET, none.run), { flags: [], checked: false }, app);
  const empty = mkdtempSync(join(tmpdir(), 'locai-no-vocab-')); tmps.push(empty); mkdirSync(join(empty, 'scripts', 'tai-native', 'Voice'), { recursive: true }); mkdirSync(join(empty, 'scripts', 'tai-native', 'Senses'), { recursive: true });
  for (const app of ['voice', 'senses']) assert.deepEqual(await speechVocabularyFlags(empty, app, SDK27, TARGET, none.run), { flags: [], checked: false }, app);
  assert.equal(none.calls.length, 0);
});

/* ── buildNative ── */
function fakeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'locai-native-vocab-')); tmps.push(root);
  mkdirSync(join(root, 'scripts'), { recursive: true }); cpSync(join(ROOT, 'scripts', 'tai-native'), join(root, 'scripts', 'tai-native'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '6.8.5' }));
  return root;
}
function fakeToolchain({ failing } = {}) {
  const calls = [];
  const run = async (cmd, args) => {
    calls.push({ cmd, args });
    if (cmd === 'swiftc' && args[0] === '--version') return { code: 0, stdout: 'Apple Swift version 6.3.3\n', stderr: '' };
    if (cmd === 'swiftc') { writeFileSync(args[args.indexOf('-o') + 1], 'binary'); return { code: 0, stdout: '', stderr: '' }; }
    if (cmd === 'xcrun' && failing && args.includes('-typecheck') && String(args.at(-1)).endsWith(failing)) return { code: 1, stdout: '', stderr: 'x.swift:1:1: error: unproven\n' };
    if (cmd === 'xcrun') return { code: 0, stdout: args[0] === '--show-sdk-version' ? '27.2\n' : `${homedir()}/sdk\n`, stderr: '' };
    if (cmd === 'sw_vers') return { code: 0, stdout: args[0] === '-productVersion' ? '27.0.1\n' : '26A1\n', stderr: '' };
    if (cmd === 'security') return { code: 0, stdout: '0 valid identities found\n', stderr: '' };
    if (cmd === 'codesign') return { code: 0, stdout: '', stderr: args[0] === '-dv' ? 'Identifier=x\n' : '' };
    return { code: 1, stdout: '', stderr: 'unexpected' };
  };
  return { calls, run };
}
const hasFlag = (args, flag) => args.some((a, i) => a === '-D' && args[i + 1] === flag);
const compiles = (calls) => calls.filter((c) => c.cmd === 'swiftc' && c.args[0] === '-O');
const voiceCompile = (calls) => compiles(calls).find((c) => c.args.some((a) => a.endsWith('Voice/VoiceModule.swift')));

const sensesCompile = (calls) => compiles(calls).find((c) => c.args.some((a) => a.endsWith('Senses/main.swift') || a.endsWith('Senses/MusicLibrary.swift')));

test('LocAI Voice gets the vocabulary flag only, LocAI Senses the library flag only; the report says which compiled (speechVocabulary / musicLibrary); a failure never stops the build', async () => {
  const ok = fakeToolchain(), r1 = await buildNative({ selfRoot: fakeRoot(), run: ok.run, platform: 'darwin', force: true });
  const voice = voiceCompile(ok.calls), senses = sensesCompile(ok.calls); assert.ok(voice, 'LocAI Voice is compiled'); assert.ok(senses, 'LocAI Senses is compiled');
  assert.ok(voice.args.some((a) => a.endsWith(FILES.vocabulary)), 'the vocabulary file is a Voice source'); assert.ok(!voice.args.some((a) => a.endsWith(FILES.music)), 'the music file is not a Voice source');
  assert.ok(senses.args.some((a) => a.endsWith(FILES.music)), 'the music file is a Senses source');
  assert.ok(hasFlag(voice.args, 'LOCAI_SPEECH_VOCABULARY') && !hasFlag(voice.args, 'LOCAI_MUSIC_LIBRARY'));
  assert.ok(hasFlag(senses.args, 'LOCAI_MUSIC_LIBRARY') && !hasFlag(senses.args, 'LOCAI_SPEECH_VOCABULARY'));
  for (const c of compiles(ok.calls).filter((x) => x !== voice && x !== senses)) assert.ok(!hasFlag(c.args, 'LOCAI_SPEECH_VOCABULARY') && !hasFlag(c.args, 'LOCAI_MUSIC_LIBRARY'), 'no other app gets them');
  assert.deepEqual(r1.apps.voice.speechVocabulary, { LOCAI_SPEECH_VOCABULARY: { compiled: true } }); assert.equal(r1.apps.voice.musicLibrary, undefined);
  assert.deepEqual(r1.apps.senses.musicLibrary, { LOCAI_MUSIC_LIBRARY: { compiled: true } }); assert.equal(r1.apps.senses.speechVocabulary, undefined, 'the senses result carries musicLibrary, not speechVocabulary');
  for (const app of ['browser', 'shape']) { assert.equal(r1.apps[app].speechVocabulary, undefined); assert.equal(r1.apps[app].musicLibrary, undefined); }
  const badV = fakeToolchain({ failing: 'SpeechVocabulary.swift' }), r2 = await buildNative({ selfRoot: fakeRoot(), run: badV.run, platform: 'darwin', force: true });
  assert.equal(r2.ok, true, 'the build still succeeds'); assert.equal(r2.apps.voice.built, true);
  assert.ok(!hasFlag(voiceCompile(badV.calls).args, 'LOCAI_SPEECH_VOCABULARY')); assert.equal(r2.apps.voice.speechVocabulary.LOCAI_SPEECH_VOCABULARY.compiled, false);
  assert.ok(hasFlag(sensesCompile(badV.calls).args, 'LOCAI_MUSIC_LIBRARY'), 'the other app is unaffected');
  const badM = fakeToolchain({ failing: 'MusicLibrary.swift' }), r3 = await buildNative({ selfRoot: fakeRoot(), run: badM.run, platform: 'darwin', force: true });
  assert.equal(r3.ok, true); assert.equal(r3.apps.senses.built, true);
  assert.ok(!hasFlag(sensesCompile(badM.calls).args, 'LOCAI_MUSIC_LIBRARY')); assert.equal(r3.apps.senses.musicLibrary.LOCAI_MUSIC_LIBRARY.compiled, false);
});

test('each file is its own app\'s source and in its source hash, of no other app\'s; the voice app\'s sources no longer list the music file', () => {
  const dir = nativeDirFor(ROOT);
  assert.ok(APPS.voice.sources(dir).includes(FILES.vocabulary)); assert.ok(!APPS.voice.sources(dir).includes(FILES.music), 'Voice does not list Senses/MusicLibrary.swift');
  assert.ok(!APPS.voice.sources(dir).includes('Voice/MusicLibraryNames.swift'), 'the old Voice/MusicLibraryNames.swift is not listed');
  assert.ok(!existsSync(join(dir, 'Voice', 'MusicLibraryNames.swift')), 'and is gone');
  assert.ok(APPS.senses.sources(dir).includes(FILES.music));
  for (const app of ['senses', 'browser', 'shape']) assert.ok(!APPS[app].sources(dir).includes(FILES.vocabulary), `${app} does not compile the vocabulary file`);
  for (const app of ['voice', 'browser', 'shape']) assert.ok(!APPS[app].sources(dir).includes(FILES.music), `${app} does not compile the music file`);
  for (const [f, owner] of [[FILES.vocabulary, 'voice'], [FILES.music, 'senses']]) {
    const root = fakeRoot(), others = ['voice', 'senses'].filter((a) => a !== owner), before = sourceHash(root, owner), other = Object.fromEntries(others.map((a) => [a, sourceHash(root, a)]));
    writeFileSync(join(root, 'scripts', 'tai-native', f), readFileSync(join(root, 'scripts', 'tai-native', f), 'utf8') + '\n// changed\n');
    assert.notEqual(sourceHash(root, owner), before, `a change to ${f} rebuilds ${owner}`);
    for (const a of others) assert.equal(sourceHash(root, a), other[a], `and only it (${a} unchanged)`);
  }
});

/* ── the files' shape ── */
const codeOf = (rel) => readFileSync(join(nativeDirFor(ROOT), rel), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
test('each file stands alone and keeps its unproven spellings behind its own flag', () => {
  const v = codeOf(FILES.vocabulary), m = codeOf(FILES.music);
  assert.deepEqual(v.match(/^import \w+$/gm), ['import Foundation', 'import Speech'], 'the vocabulary file: system frameworks only');
  assert.deepEqual(m.match(/^import \w+$/gm), ['import Foundation', 'import iTunesLibrary'], 'the library file: system frameworks only');
  assert.match(m, /#if LOCAI_MUSIC_LIBRARY\nimport iTunesLibrary\n#endif/, 'iTunesLibrary is imported only behind its flag in the Senses file');
  assert.doesNotMatch(v, /iTunesLibrary/, 'the vocabulary file never names iTunesLibrary');
  for (const [code, flag, unproven] of [[v, 'LOCAI_SPEECH_VOCABULARY', /AnalysisContext|setContext|contextualStrings/], [m, 'LOCAI_MUSIC_LIBRARY', /ITLib|allMediaItems|allPlaylists|playCount|distinguishedKind/]]) {
    assert.doesNotMatch(code, new RegExp(`#if (?!${flag}\\b)`), `${flag} is the only condition`);
    assert.doesNotMatch(code.replace(new RegExp(`#if ${flag}[\\s\\S]*?#endif`, 'g'), ''), unproven, `no unproven spelling outside ${flag}`);
  }
  for (const other of ['Listener', 'VoiceTurnEngine', 'emit(', 'BrokerCall', 'nowMs(']) assert.ok(!v.includes(other), `the vocabulary file uses nothing of LocAI Voice (${other})`);
  assert.match(v, /return \(0, "not-compiled"\)/, 'without its flag the vocabulary is not given, and says so'); assert.match(m, /return MusicNames\(error: "not-compiled"\)/, 'without its flag the library gives no names, and says so');
});

test('Senses/Info.plist has NSAppleMusicUsageDescription; Voice/Info.plist no longer does', () => {
  const senses = readFileSync(join(nativeDirFor(ROOT), 'Senses', 'Info.plist'), 'utf8'), voice = readFileSync(join(nativeDirFor(ROOT), 'Voice', 'Info.plist'), 'utf8');
  assert.match(senses, /<key>NSAppleMusicUsageDescription<\/key><string>[^<]+<\/string>/);
  assert.doesNotMatch(voice, /NSAppleMusicUsageDescription/);
});
