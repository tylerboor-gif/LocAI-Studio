// v6.8.7.5 Gate 6b — the code map (A1) and the remote lane taking a pack (A3). Fixtures only; nothing leaves the machine.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import AdmZip from 'adm-zip';
import { buildCodeMap, buildPack, purposeLine, excludedPrefixes, insidePack, PACK_CAP, TOOL_ENTRIES } from './codeMap.mjs';
import { enrollRemoteLane, buildSourceTransfer, ingestRemoteCheckpoint, savePackChoice, packView, SOURCE_TRANSFER_LIMITS, transferredFor } from './remote-lane.mjs';
import { codeWorkspace, stage } from './session.mjs';

const dirs = [];
const temp = name => { const d = mkdtempSync(join(tmpdir(), name)); dirs.push(d); return d; };
const put = (root, rel, text) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); };
process.on('exit', () => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

test('A1: the code map gives each file its purpose line, exports, imports and the tests that reach it', () => {
  const root = temp('codemap-');
  put(root, 'src/a.ts', "// ── a.ts — adds two numbers for the fixture ──\nimport { b } from './b';\nimport data from '../scripts/data.json';\nexport function add(x: number) { return x + b + data.n; }\nexport const NAME = 'a';\n");
  put(root, 'src/b.ts', '/* The constant b. */\nexport const b = 1;\n');
  put(root, 'scripts/data.json', '{"n":2}');
  put(root, 'tests/unit/a.ts', "import { add } from '../../src/a';\nif (add(1) !== 4) throw new Error('add');\n");
  put(root, 'tests/support/helper.ts', "export const h = 1;\n");
  const m = buildCodeMap(root);
  assert.equal(m.files['src/a.ts'].purpose, 'a.ts — adds two numbers for the fixture');
  assert.deepEqual(m.files['src/a.ts'].exports, ['add', 'NAME']);
  assert.deepEqual(m.files['src/a.ts'].imports.sort(), ['scripts/data.json', 'src/b.ts'], 'imports resolve through the quick lane graph, JSON included');
  assert.deepEqual(m.files['src/a.ts'].directTests, ['tests/unit/a.ts']);
  assert.deepEqual(m.files['src/b.ts'].directTests, [], 'b is not imported by a test directly');
  assert.deepEqual(m.files['src/b.ts'].tests, ['tests/unit/a.ts'], 'but a test reaches it');
  assert.equal(m.files['src/b.ts'].purpose, 'The constant b.');
  assert.equal(m.files['tests/support/helper.ts'].test, false, 'a support helper is not a test');
  assert.equal(purposeLine("import x from 'y';\n// later comment"), null, 'the purpose line comes before the code');
});

test('A2: a task pack holds the touched file, what it imports, its tests and the top-level files; one format', () => {
  const root = temp('codemap-pack-');
  put(root, 'package.json', '{"name":"f"}');
  put(root, 'src/a.ts', "// A.\nimport { b } from './b';\nexport const a = b;\n");
  put(root, 'src/b.ts', '// B.\nexport const b = 1;\n');
  put(root, 'src/other.ts', '// Other.\nexport const o = 1;\n');
  put(root, 'src/vite-env.d.ts', '/// <reference types="vite/client" />\n');
  put(root, 'tests/unit/a.ts', "import { a } from '../../src/a';\nvoid a;\n");
  put(root, 'docs/notes.md', 'notes');
  const pack = buildPack(root, { touches: ['src/a.ts'] });
  assert.equal(pack.kind, 'task');
  assert.deepEqual(pack.entries.map(e => e.path), ['package.json', 'src/a.ts', 'src/b.ts', 'src/vite-env.d.ts', 'tests/unit/a.ts']);
  assert.deepEqual(pack.tests, ['tests/unit/a.ts']);
  assert.equal(pack.count, pack.entries.length + TOOL_ENTRIES);
  assert.ok(pack.entries.every(e => typeof e.hash === 'string' && e.bytes > 0 && 'purpose' in e), 'every entry carries path, bytes, hash, purpose');
  assert.deepEqual(pack.excluded, ['docs/', 'src/other.ts'], 'the smallest prefix list that leaves the rest out');
  assert.equal(pack.folders.find(f => f.path === 'src').partial, true);
  assert.equal(pack.folders.find(f => f.path === 'docs').ticked, false);
  const omitted = buildPack(root, { touches: ['src/a.ts'], omit: ['tests/unit'] });
  assert.ok(!omitted.entries.some(e => e.path.startsWith('tests/')), 'an unticked folder leaves');
  assert.deepEqual(excludedPrefixes(['a/x', 'a/y', 'b/z'], new Set(['a/x'])), ['a/y', 'b/']);
  assert.equal(insidePack(pack, 'src/new.ts', new Set()), true, 'a new file in a pack folder is inside');
  assert.equal(insidePack(pack, 'docs/new.md', new Set()), false, 'a new file in a left-out folder is not');
});

/** A staged code job whose whole tree is over the cap because of scripts/probe/. */
function overCapJob() {
  const root = temp('codemap-lane-src-'), base = temp('codemap-lane-ws-');
  put(root, 'package.json', JSON.stringify({ name: 'fixture', version: '1.0.0', scripts: { check: 'node --check src/app.mjs' } }));
  put(root, 'package-lock.json', JSON.stringify({ name: 'fixture', version: '1.0.0', lockfileVersion: 3, packages: { '': { name: 'fixture', version: '1.0.0' } } }));
  put(root, 'src/app.mjs', "// The app.\nimport { label } from '../scripts/probe/shared.mjs';\nexport const app = label;\n");
  put(root, 'src/util.mjs', '// A helper.\nexport const util = 1;\n');
  put(root, 'scripts/probe/shared.mjs', "export const label = 'shared';\n");
  put(root, 'scripts/tai-native/tool.mjs', 'export const t = 1;\n');
  for (let i = 0; i < SOURCE_TRANSFER_LIMITS.maxEntries; i++) put(root, `scripts/probe/data/${i}.txt`, 'x');
  const ws = codeWorkspace(base, 'pack-job');
  assert.equal(stage(ws, { kind: 'root', path: root, rootId: 'fixture', label: 'fixture' }).ok, true);
  enrollRemoteLane(ws, { environmentId: 'openai-shell' });
  return ws;
}
/** What a provider replica returns: the extracted transfer, edited, checked by LocAI's own verify helper. */
function checkpoint(transfer, edits) {
  const dir = temp('codemap-replica-'), out = temp('codemap-out-');
  new AdmZip(Buffer.from(transfer.base64, 'base64')).extractAllTo(dir, true);
  for (const [rel, text] of Object.entries(edits)) put(dir, rel, text);
  const r = spawnSync(process.execPath, [join(dir, '.locai/remote-verify/verify.mjs'), 'checkpoint', '--out', out], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return readFileSync(join(out, transfer.output)).toString('base64');
}

test('A3: over the cap, the lane sends the default pack under the cap; checkpoints write only inside it', () => {
  assert.deepEqual({ maxEntries: SOURCE_TRANSFER_LIMITS.maxEntries, maxTotalBytes: SOURCE_TRANSFER_LIMITS.maxTotalBytes }, { ...PACK_CAP }, 'the pack cap is the lane cap');
  const ws = overCapJob();
  const view = packView(ws);
  assert.equal(view.pack.kind, 'default');
  assert.ok(view.pack.whole.entries > SOURCE_TRANSFER_LIMITS.maxEntries, 'the whole tree is over the cap');
  const t = buildSourceTransfer(ws, { gate: 'g1', scripts: ['check'] });
  assert.ok(t.measurement.entries <= SOURCE_TRANSFER_LIMITS.maxEntries, `transferred ${t.measurement.entries}`);
  assert.equal(t.measurement.pack.kind, 'default');
  assert.ok(t.measurement.excludedByPack >= SOURCE_TRANSFER_LIMITS.maxEntries);
  const names = new AdmZip(Buffer.from(t.base64, 'base64')).getEntries().map(e => e.entryName);
  assert.ok(names.includes('scripts/probe/shared.mjs'), 'kept code imports it, so it comes back');
  assert.ok(!names.some(n => n.startsWith('scripts/probe/data/') || n.startsWith('scripts/tai-native/')), 'the left-out folders stay on the Mac');
  const sent = JSON.parse(new AdmZip(Buffer.from(t.base64, 'base64')).getEntry('.locai/remote-verify/transfer.json').getData().toString('utf8'));
  assert.ok(sent.excludedPrefixes.includes('scripts/tai-native/'), 'the remote verifier leaves out the same folders');

  // Inside the pack: applied and passed.
  const ok = ingestRemoteCheckpoint(ws, { gate: 'g1', base64: checkpoint(t, { 'src/app.mjs': "// The app.\nimport { label } from '../scripts/probe/shared.mjs';\nexport const app = label + '!';\n", 'src/new.mjs': 'export const n = 1;\n' }) });
  assert.equal(ok.applied, true, JSON.stringify(ok.reasons));
  assert.equal(ok.passed, true);
  // A left-out folder: refused.
  const t2 = buildSourceTransfer(ws, { gate: 'g2', scripts: ['check'] });
  assert.throws(() => ingestRemoteCheckpoint(ws, { gate: 'g2', base64: checkpoint(t2, { 'scripts/tai-native/tool.mjs': 'export const t = 2;\n' }) }), e => e.code === 'CHECKPOINT_OUTSIDE_PACK', 'the checks ran with a left-out file LocAI would not receive');
  // A new folder the pack does not hold: refused.
  const t3 = buildSourceTransfer(ws, { gate: 'g3', scripts: ['check'] });
  assert.throws(() => ingestRemoteCheckpoint(ws, { gate: 'g3', base64: checkpoint(t3, { 'elsewhere/new.mjs': 'export const e = 1;\n' }) }), e => e.code === 'CHECKPOINT_OUTSIDE_PACK');
});

test('A3: a pack built for a fixture change transfers under the cap and writes only inside it', () => {
  const ws = overCapJob();
  savePackChoice(ws, { touches: ['src/app.mjs'] });
  const t = buildSourceTransfer(ws, { gate: 'task-1', scripts: ['check'] });
  const names = new AdmZip(Buffer.from(t.base64, 'base64')).getEntries().map(e => e.entryName).filter(n => !n.startsWith('.locai/')).sort();
  assert.deepEqual(names, ['package-lock.json', 'package.json', 'scripts/probe/shared.mjs', 'src/app.mjs']);
  assert.equal(t.measurement.entries, names.length + TOOL_ENTRIES);
  const ok = ingestRemoteCheckpoint(ws, { gate: 'task-1', base64: checkpoint(t, { 'src/app.mjs': "import { label } from '../scripts/probe/shared.mjs';\nexport const app = label + '?';\n" }) });
  assert.equal(ok.applied, true, JSON.stringify(ok.reasons));
  const t2 = buildSourceTransfer(ws, { gate: 'task-2', scripts: ['check'] });
  assert.throws(() => ingestRemoteCheckpoint(ws, { gate: 'task-2', base64: checkpoint(t2, { 'src/util.mjs': 'export const util = 2;\n' }) }), e => e.code === 'CHECKPOINT_OUTSIDE_PACK', 'a file outside the task pack cannot be written');
  assert.equal(transferredFor(null, ['src/util.mjs'])('src/util.mjs'), false);
});

test('A3: a tree under the cap with no saved choice still sends everything, as before', () => {
  const root = temp('codemap-small-'), base = temp('codemap-small-ws-');
  put(root, 'package.json', JSON.stringify({ name: 'f', version: '1.0.0', scripts: { check: 'node -e 0' } }));
  put(root, 'package-lock.json', JSON.stringify({ name: 'f', version: '1.0.0', lockfileVersion: 3, packages: { '': { name: 'f', version: '1.0.0' } } }));
  put(root, 'scripts/probe/x.mjs', 'export const x = 1;\n');
  const ws = codeWorkspace(base, 'small-job');
  assert.equal(stage(ws, { kind: 'root', path: root, rootId: 'f', label: 'f' }).ok, true);
  enrollRemoteLane(ws, { environmentId: 'openai-shell' });
  const t = buildSourceTransfer(ws, { gate: 'g', scripts: ['check'] });
  assert.equal(t.measurement.pack, null);
  assert.ok(new AdmZip(Buffer.from(t.base64, 'base64')).getEntries().some(e => e.entryName === 'scripts/probe/x.mjs'));
  assert.equal(packView(ws).pack.kind, 'whole');
});

/* v6.8.7.5 Gate 7 corrective 3 — Ty's ticket quotes the message with an ellipsis; plan-check said it was not found. */
test('C3: a quoted string with an ellipsis that is not found whole is searched part by part; the first match is shown', async () => {
  const { planExcerpts } = await import('./codeMap.mjs');
  const root = temp('locai-c3-');
  mkdirSync(join(root, 'src/utils'), { recursive: true });
  writeFileSync(join(root, 'package.json'), '{"name":"w","version":"1.0.0"}');
  writeFileSync(join(root, 'src/utils/api.js'), `// api.js: the video polling path\n${Array.from({ length: 30 }, (_, i) => `// filler ${i + 2}`).join('\n')}\nexport const stopped = n => \`Auto-cancelled — status could not be checked \${n} times in a row. Generation stopped to protect credits.\`;\n${Array.from({ length: 30 }, (_, i) => `// tail ${i + 33}`).join('\n')}\n`);
  /* Ty's exact string, joined here so this file does not itself contain it whole. */
  const quoted = ['Auto-cancelled — …', 'Generation stopped to protect credits.'].join(' ');
  assert.equal(quoted.length, 57);
  const r = planExcerpts(root, `The thread says "${quoted}" and "short … bits … only" and "nowhere at all ... still nowhere".`);
  assert.deepEqual(r.found, [quoted], 'found by its parts');
  assert.deepEqual(r.missing, ['short … bits … only', 'nowhere at all ... still nowhere'], 'parts under eight characters are not searched; parts that match nothing stay missing');
  assert.equal(r.excerpts.length, 1, 'the lines around the first match only');
  assert.deepEqual([r.excerpts[0].path, r.excerpts[0].from, r.excerpts[0].to], ['src/utils/api.js', 20, 44], '12 lines before and after line 32');
  assert.equal(r.excerpts[0].why, `contains "Auto-cancelled —", part of ${JSON.stringify(quoted)}`);
  assert.match(r.excerpts[0].text, /Generation stopped to protect credits\./);
  /* A string found whole is still searched whole. */
  const whole = planExcerpts(root, 'See `Generation stopped to protect credits.` here.');
  assert.equal(whole.excerpts[0].why, 'contains "Generation stopped to protect credits."');
});
