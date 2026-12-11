// v6.8.8.6 session 5A (Gate F3) — Apple Vision's table reading, the parts that run without a Mac:
//   · build.mjs visionTablesFlags with a stub compiler (the flag only when VisionTables.swift typechecks by itself),
//   · buildNative passing -D LOCAI_VISION_TABLES to LocAI Senses only when it compiled, and the report saying why not,
//   · consent.mjs: recognizeTable is governed with the same grants as recognizeText,
//   · fixture-senses.mjs: the vision twin answers recognizeTable (made-up tables) and keeps recognizeText as it was,
//   · the Swift file's own shape (it stands alone, the table reader sits behind the flag).
// Swift itself and Vision run only on a Mac. No clock, no network, nothing real is compiled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { visionTablesFlags, VISION_TABLES_SOURCE, nativeDirFor, APPS, buildNative, sourceHash } from './build.mjs';
import { capabilityFor, createConsentLedger, CONSENT_CAPABILITIES } from './consent.mjs';
import { createSensesTwins } from './fixture-senses.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TARGET = 'arm64-apple-macosx26.0';
const fake = (answer) => { const calls = []; return { calls, run: async (cmd, args, opts) => { calls.push({ cmd, args, opts }); return answer; } }; };

/* ── build.mjs visionTablesFlags ── */
test('the flag is passed only when VisionTables.swift typechecks by itself', async () => {
  const ok = fake({ code: 0, stdout: '', stderr: '' });
  const r = await visionTablesFlags(ROOT, 'senses', TARGET, ok.run);
  assert.deepEqual(r, { flags: ['-D', 'LOCAI_VISION_TABLES'], checked: true, compiled: true });
  assert.equal(ok.calls.length, 1, 'one typecheck');
  const { cmd, args, opts } = ok.calls[0];
  assert.equal(cmd, 'xcrun'); assert.equal(args[0], 'swiftc'); assert.ok(args.includes('-typecheck'), 'a typecheck, nothing is built');
  assert.deepEqual(args.filter((a) => a.endsWith('.swift')), [join(nativeDirFor(ROOT), VISION_TABLES_SOURCE)], 'that file alone, nothing else of LocAI Senses');
  assert.equal(args[args.indexOf('LOCAI_VISION_TABLES') - 1], '-D'); assert.equal(args[args.indexOf('-target') + 1], TARGET, 'for the target LocAI Senses is built for');
  assert.ok(args.includes('-parse-as-library'), 'the file has no main'); assert.equal(opts.timeout, 120000);
  assert.equal(VISION_TABLES_SOURCE, 'Senses/VisionTables.swift');
});
test('a file that does not typecheck gives no flag and the compiler\'s first error, with the home folder shortened', async () => {
  const file = join(nativeDirFor(ROOT), VISION_TABLES_SOURCE);
  const bad = fake({ code: 1, stdout: '', stderr: `${file}:27:29: error: cannot find 'RecognizeDocumentsRequest' in scope\n${file}:28:9: error: another one\n${homedir()}/x.swift:1:1: note: elsewhere\n` });
  const r = await visionTablesFlags(ROOT, 'senses', TARGET, bad.run);
  assert.deepEqual(r.flags, [], 'LocAI Senses is then compiled without the table reader, and still builds'); assert.equal(r.checked, true); assert.equal(r.compiled, false);
  assert.match(r.firstError, /:27:29: error: cannot find 'RecognizeDocumentsRequest' in scope/); assert.doesNotMatch(r.firstError, /another one/); assert.ok(r.firstError.length <= 300);
  const home = fake({ code: 1, stdout: '', stderr: `${homedir()}/proj/VisionTables.swift:3:3: error: bad\n` });
  const h = await visionTablesFlags(ROOT, 'senses', TARGET, home.run); assert.ok(h.firstError.startsWith('~/proj/') && !h.firstError.includes(homedir() + '/'), 'the home folder is shortened to ~');
  const silent = await visionTablesFlags(ROOT, 'senses', TARGET, fake({ code: 1, stdout: '', stderr: '' }).run);
  assert.deepEqual([silent.flags, silent.compiled, silent.firstError], [[], false, null], 'a failure with no error line is still a failure');
  const viaStdout = await visionTablesFlags(ROOT, 'senses', TARGET, fake({ code: 1, stdout: 'x.swift:1:1: error: from stdout\n', stderr: '' }).run); assert.match(viaStdout.firstError, /from stdout/, 'an error on stdout counts too');
});
test('nothing is checked for another app, or when the file is not there', async () => {
  const none = fake({ code: 0, stdout: '', stderr: '' });
  for (const app of ['voice', 'browser', 'shape']) assert.deepEqual(await visionTablesFlags(ROOT, app, TARGET, none.run), { flags: [], checked: false }, app);
  const empty = mkdtempSync(join(tmpdir(), 'locai-vt-')); mkdirSync(join(empty, 'scripts', 'tai-native', 'Senses'), { recursive: true });
  assert.deepEqual(await visionTablesFlags(empty, 'senses', TARGET, none.run), { flags: [], checked: false }, 'no file: nothing to check');
  assert.equal(none.calls.length, 0, 'the compiler is not run');
});

/* ── buildNative: the flag only on LocAI Senses and only when it compiled ── */
function fakeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'locai-native-vt-'));
  mkdirSync(join(root, 'scripts'), { recursive: true }); cpSync(join(ROOT, 'scripts', 'tai-native'), join(root, 'scripts', 'tai-native'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '6.8.5' }));
  return root;
}
function fakeToolchain({ tablesError } = {}) {
  const calls = [];
  const run = async (cmd, args) => {
    calls.push({ cmd, args });
    if (cmd === 'swiftc' && args[0] === '--version') return { code: 0, stdout: 'swift-driver version: 1.127 Apple Swift version 6.3.3\n', stderr: '' };
    if (cmd === 'swiftc') { writeFileSync(args[args.indexOf('-o') + 1], 'binary'); return { code: 0, stdout: '', stderr: '' }; }
    if (cmd === 'xcrun' && tablesError && args.includes('-typecheck') && String(args.at(-1)).endsWith('VisionTables.swift')) return { code: 1, stdout: '', stderr: `${tablesError}\nnote: elsewhere\n` };
    if (cmd === 'xcrun') return { code: 0, stdout: args[0] === '--show-sdk-version' ? '26.5\n' : `${homedir()}/sdk\n`, stderr: '' };
    if (cmd === 'sw_vers') return { code: 0, stdout: args[0] === '-productVersion' ? '26.5.2\n' : '25F84\n', stderr: '' };
    if (cmd === 'security') return { code: 0, stdout: '0 valid identities found\n', stderr: '' };
    if (cmd === 'codesign') return { code: 0, stdout: '', stderr: args[0] === '-dv' ? 'Identifier=x\n' : '' };
    return { code: 1, stdout: '', stderr: 'unexpected' };
  };
  return { calls, run };
}
const hasTablesFlag = (args) => args.some((a, i) => a === '-D' && args[i + 1] === 'LOCAI_VISION_TABLES');
const compiles = (calls) => calls.filter((c) => c.cmd === 'swiftc' && c.args[0] === '-O');
const moduleOf = (args) => args[args.indexOf('-module-name') + 1];

test('buildNative gives -D LOCAI_VISION_TABLES to LocAI Senses alone, only when the file typechecked, and reports it', async () => {
  const ok = fakeToolchain();
  const r1 = await buildNative({ selfRoot: fakeRoot(), run: ok.run, platform: 'darwin' });
  const c1 = compiles(ok.calls); assert.equal(c1.length, Object.keys(APPS).length);
  const senses = c1.find((c) => c.args.some((a) => a.endsWith('Senses/VisionModule.swift'))); assert.ok(senses, 'LocAI Senses is compiled');
  assert.ok(senses.args.some((a) => a.endsWith('Senses/VisionTables.swift')), 'the table file is one of its sources'); assert.ok(hasTablesFlag(senses.args), 'LocAI Senses compiles with the flag');
  for (const c of c1.filter((x) => x !== senses)) assert.ok(!hasTablesFlag(c.args), `${moduleOf(c.args)} does not get the flag`);
  assert.ok(ok.calls.some((c) => c.cmd === 'xcrun' && c.args.includes('-typecheck') && String(c.args.at(-1)).endsWith('VisionTables.swift')), 'the file was typechecked first');
  assert.deepEqual(r1.apps.senses.visionTables, { compiled: true });
  for (const app of ['voice', 'browser', 'shape']) assert.equal(r1.apps[app].visionTables, undefined, `${app} reports no table reader`);
  // it does not typecheck: LocAI Senses still builds, without the flag, and the report keeps the first error
  const bad = fakeToolchain({ tablesError: `${homedir()}/x/VisionTables.swift:27:29: error: cannot find 'RecognizeDocumentsRequest' in scope` });
  const r2 = await buildNative({ selfRoot: fakeRoot(), run: bad.run, platform: 'darwin' });
  assert.equal(r2.ok, true, 'the build still succeeds'); const c2 = compiles(bad.calls); assert.equal(c2.length, Object.keys(APPS).length);
  for (const c of c2) assert.ok(!hasTablesFlag(c.args), 'no compile carries the flag');
  assert.equal(r2.apps.senses.built, true, 'LocAI Senses was built without the table reader'); assert.equal(r2.apps.senses.visionTables.compiled, false);
  assert.match(r2.apps.senses.visionTables.firstError, /error: cannot find 'RecognizeDocumentsRequest' in scope/); assert.ok(r2.apps.senses.visionTables.firstError.includes('~/x/') && !r2.apps.senses.visionTables.firstError.includes(homedir() + '/'));
  assert.ok(!r2.apps.senses.visionTables.firstError.includes('note: elsewhere'));
});
test('the table file is part of LocAI Senses and its source hash', () => {
  assert.ok(APPS.senses.sources(nativeDirFor(ROOT)).includes(VISION_TABLES_SOURCE), 'compiled into LocAI Senses with the rest');
  for (const app of ['voice', 'browser', 'shape']) assert.ok(!APPS[app].sources(nativeDirFor(ROOT)).includes(VISION_TABLES_SOURCE), `${app} does not carry it`);
  const root = fakeRoot(), before = sourceHash(root, 'senses'), voice = sourceHash(root, 'voice');
  writeFileSync(join(root, 'scripts', 'tai-native', VISION_TABLES_SOURCE), readFileSync(join(root, 'scripts', 'tai-native', VISION_TABLES_SOURCE), 'utf8') + '\n// changed\n');
  assert.notEqual(sourceHash(root, 'senses'), before, 'a change to the table file rebuilds LocAI Senses'); assert.equal(sourceHash(root, 'voice'), voice, 'and only it');
});
test('VisionTables.swift stands alone and the table reader is only behind the flag; the module asks for it before taking an image', () => {
  const file = join(nativeDirFor(ROOT), VISION_TABLES_SOURCE); assert.ok(existsSync(file));
  const swift = readFileSync(file, 'utf8'), code = swift.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.deepEqual(swift.match(/^import \w+$/gm), ['import Foundation', 'import CoreGraphics', 'import Vision'], 'only system frameworks');
  assert.match(code, /#if LOCAI_VISION_TABLES\nimport Vision\n#endif/, 'Vision itself is imported only under the flag');
  for (const other of ['BrokerCall', 'BrokerModule', 'VisionModule', 'ImageSource', 'imageSource', 'brokerNowMs', 'recognizeTextLines']) assert.ok(!code.includes(other), `${other} is not named in it`);
  const outside = code.replace(/#if LOCAI_VISION_TABLES[\s\S]*?#endif/g, '');
  assert.ok(outside.includes('func visionTablesCompiled() -> Bool') && outside.includes('func visionReadTables'), 'the two functions the module calls are always there');
  assert.doesNotMatch(outside, /RecognizeDocumentsRequest|\.tables|\.transcript/, 'no unproven spelling outside the flag');
  for (const [what, n] of [['20 tables', 20], ['200 rows', 200], ['30 cells', 30], ['500 characters', 500]]) assert.ok(code.includes(`${n}`), `bounded: ${what}`);
  const mod = readFileSync(join(nativeDirFor(ROOT), 'Senses/VisionModule.swift'), 'utf8');
  assert.ok(mod.indexOf('tables-not-compiled') < mod.indexOf('imageSource(sourceId)'), 'a build without the reader refuses before any image is taken');
});

/* ── consent.mjs ── */
test('recognizeTable needs the same grants as recognizeText, and nothing else on vision is governed', () => {
  for (const source of ['drop', 'screen', 'camera', 'fixture', 'elsewhere']) {
    const text = capabilityFor('vision', 'recognizeText', { source }), table = capabilityFor('vision', 'recognizeTable', { source });
    assert.deepEqual(table, text, `${source}: the same answer for tables as for text`);
  }
  assert.equal(capabilityFor('vision', 'recognizeTable', { source: 'drop' }), 'vision-text'); assert.equal(capabilityFor('vision', 'recognizeTable', { source: 'screen' }), 'screen-capture');
  assert.equal(capabilityFor('vision', 'recognizeTable', { source: 'camera' }), 'camera-smoke'); assert.equal(capabilityFor('vision', 'recognizeTable', { source: 'fixture' }), null, 'the built-in fixture image needs none');
  assert.match(capabilityFor('vision', 'recognizeTable', { source: 'elsewhere' }).refuse, /Unknown image source/); assert.match(capabilityFor('vision', 'recognizeTable', {}).refuse, /Unknown image source/, 'no source: refused, not guessed');
  for (const op of ['recognizeTables', 'recognize', 'tables', '']) assert.match(capabilityFor('vision', op, { source: 'drop' }).refuse, /no governed operation/, `"${op}" is not an operation`);
  assert.ok(CONSENT_CAPABILITIES['vision-text'], 'the grant the table reading asks for exists');
});
test('a table read of a dropped image is refused without a grant, and a grant is used up by one table read', () => {
  const ledger = createConsentLedger({ selfRoot: mkdtempSync(join(tmpdir(), 'locai-vt-consent-')), write: false, now: () => 1_700_000_000_000 });
  const refused = ledger.authorize('vision', 'recognizeTable', { source: 'drop', path: '/x/a.png' }, undefined);
  assert.equal(refused.ok, false); assert.match(String(refused.reason ?? refused.error ?? JSON.stringify(refused)), /go-ahead each time/, 'no grant: refused, naming the per-use go-ahead');
  const g = ledger.grant('vision-text');
  const first = ledger.authorize('vision', 'recognizeTable', { source: 'drop', path: '/x/a.png' }, g.consentRef);
  assert.equal(first.ok, true, 'one grant, one table read'); assert.equal(first.capability, 'vision-text');
  first.consume();   // the launcher consumes it when the call is actually sent
  assert.equal(ledger.authorize('vision', 'recognizeTable', { source: 'drop', path: '/x/a.png' }, g.consentRef).ok, false, 'the grant is consumed');
  const g2 = ledger.grant('vision-text');
  assert.equal(ledger.authorize('vision', 'recognizeText', { source: 'drop', path: '/x/a.png' }, g2.consentRef).ok, true, 'a text grant also serves a text read: unchanged');
});

/* ── fixture-senses.mjs: the vision twin ── */
const run = (twin, op, args = {}) => new Promise((resolve) => twin.invoke({ op, args, finish: (v) => resolve({ ok: true, value: v }), fail: (code, message, cls) => resolve({ ok: false, code, message, cls }) }));
test('the vision twin lists recognizeTable and answers it with the image\'s lines as one made-up table', async () => {
  const { vision } = createSensesTwins({ behave: new Set(), now: () => 1_700_000_000_000 });
  const m = vision.manifest(); assert.deepEqual(m.operations, ['recognizeText', 'recognizeTable']); assert.equal(m.version, '2'); assert.equal(m.tables, 'compiled');
  const t = await run(vision, 'recognizeTable', { source: 'fixture' });
  assert.equal(t.ok, true); assert.deepEqual(t.value.tables, [{ rows: [['LOCAI VISION SMOKE']] }], 'one line, one cell'); assert.equal(t.value.kept, false); assert.equal(t.value.source, 'fixture'); assert.equal(t.value.fixture, true);
  assert.equal('text' in t.value, false, 'a table read carries tables, not the text reading');
  const text = await run(vision, 'recognizeText', { source: 'fixture' });
  assert.equal(text.value.text, 'LOCAI VISION SMOKE'); assert.equal('tables' in text.value, false, 'a text read is as it was');
  assert.equal((await run(vision, 'recognizeTables', { source: 'fixture' })).ok, false, 'an unknown operation is refused'); assert.equal((await run(vision, 'recognizeTables', {})).cls, 'refused', 'v6.8.8.8 s4 W2: the twin asks the launcher\'s ledger first, which refuses an operation the module lacks (was invalid)');
  assert.equal((await run(vision, 'recognizeTable', { source: 'elsewhere' })).ok, false, 'an unknown source is refused by the twin as for text');
});
