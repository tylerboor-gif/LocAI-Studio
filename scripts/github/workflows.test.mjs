// v6.8.8.12 session 2B (Gate B): the reader of .github/workflows/*.yml behind Test Bench › GitHub Actions, and the check of a start's
// inputs. Every real workflow of this repository parses; the YAML shapes it claims to know; files it cannot read; nothing runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { WORKFLOW_FILE, parseWorkflow, listWorkflows, checkInputs } from './workflows.mjs';

const REAL = fileURLToPath(new URL('../../.github/workflows', import.meta.url));
const parse = text => parseWorkflow(text, 'f.yml');

test('every workflow file of this repository parses with its own title', () => {
  const files = readdirSync(REAL).filter(f => WORKFLOW_FILE.test(f)), list = listWorkflows(REAL);
  assert.ok(files.length >= 10);
  assert.equal(list.length, files.length);
  for (const w of list) {
    const text = readFileSync(join(REAL, w.file), 'utf8'), name = /^name:\s*(.+)$/m.exec(text)[1].trim().replace(/^["']|["']$/g, '');
    assert.equal(w.title, name, w.file);
    assert.equal(w.dispatch, /^\s{2}workflow_dispatch:/m.test(text), w.file);
  }
  assert.deepEqual(list.map(w => w.title), [...list.map(w => w.title)].sort((a, b) => a.localeCompare(b)), 'by title');
});

test('the real inputs: the full grid, sandbox CI and the quick lane', () => {
  const by = Object.fromEntries(listWorkflows(REAL).map(w => [w.file, w]));
  const grid = by['milestone-full-grid.yml'].inputs;
  assert.deepEqual(grid.map(i => [i.name, i.required, i.type]), [['sha', true, 'string'], ['authorization', true, 'string'], ['runner', false, 'choice']]);
  assert.equal(grid[2].default, 'ubuntu-24.04');
  assert.deepEqual(grid[2].options, ['ubuntu-24.04', 'locai-sandbox']);
  assert.match(grid[2].description, /self-hosted/);
  assert.deepEqual(by['sandbox-ci.yml'].inputs.map(i => [i.name, i.required, i.default]), [['focus', false, '']]);
  assert.equal(by['lightweight-qualification.yml'].inputs[0].name, 'sha');
});

test('the shapes of `on:`', () => {
  assert.equal(parse('name: a\non: workflow_dispatch\n').dispatch, true);
  assert.equal(parse('name: a\non: push\n').dispatch, false);
  assert.equal(parse('name: a\non: [push, workflow_dispatch]\n').dispatch, true);
  assert.equal(parse('name: a\non: ["workflow_dispatch"]\n').dispatch, true);
  assert.equal(parse('name: a\n"on":\n  workflow_dispatch:\n').dispatch, true);
  assert.equal(parse("name: a\n'on':\n  workflow_dispatch: {}\n").dispatch, true);
  assert.equal(parse('name: a\non:\n  - push\n  - workflow_dispatch\n').dispatch, true);
  assert.equal(parse('name: a\non:\n  push:\n    branches: [main]\n').dispatch, false);
  assert.equal(parse('name: a\njobs:\n  x:\n    runs-on: workflow_dispatch\n').dispatch, false);
  assert.equal(parse('name: a\non:\n  push:\njobs:\n  workflow_dispatch:\n').dispatch, false, 'only the on: block counts');
});

test('titles, comments, quotes, folded descriptions, types and tabs', () => {
  const w = parse(`# a comment\nname: "Quoted \\"title\\"" # trailing\non:\n  # another\n  workflow_dispatch:\n    inputs:\n      a:\n        description: >\n          one line\n          and another\n        required: true\n      b:\n        description: 'it''s' # c\n        type: boolean\n        default: false\n      c:\n        type: nonsense\n      "bad name!":\n        type: string\n\tz:\n`);
  assert.equal(w.title, 'Quoted "title"');
  assert.deepEqual(w.inputs.map(i => [i.name, i.type, i.required, i.default, i.description]), [['a', 'string', true, '', 'one line and another'], ['b', 'boolean', false, 'false', "it's"], ['c', 'string', false, '', '']]);
  assert.equal(parse('on: push\n').title, 'f.yml', 'no name: its file name');
  assert.equal(parseWorkflow(undefined, 'e.yml').title, 'e.yml');
  assert.deepEqual(parse('name: a\r\non:\r\n  workflow_dispatch:\r\n').dispatch, true);
});

test('an unreadable or oversized file is listed by name and cannot be started; a missing folder is empty; nothing runs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wf-'));
  try {
    writeFileSync(join(dir, 'big.yml'), `name: Big\non: workflow_dispatch\n#${'x'.repeat(600 * 1024)}\n`);
    mkdirSync(join(dir, 'folder.yml'));
    writeFileSync(join(dir, 'notes.txt'), 'name: no\n');
    writeFileSync(join(dir, '.hidden.yml'), 'name: no\n');
    const mark = join(dir, 'ran');
    writeFileSync(join(dir, 'evil.yaml'), `name: !!js/function "function(){require('fs').writeFileSync('${mark}','1')}"\non:\n  workflow_dispatch:\n    inputs:\n      a: &x\n        default: \${{ x }}\n`);
    const list = listWorkflows(dir);
    assert.deepEqual(list.map(w => w.file).sort(), ['big.yml', 'evil.yaml', 'folder.yml']);
    for (const file of ['big.yml', 'folder.yml']) assert.deepEqual(list.find(w => w.file === file), { file, title: file, dispatch: false, inputs: [] });
    assert.equal(existsSync(mark), false);
    assert.deepEqual(listWorkflows(join(dir, 'gone')), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('checkInputs: only declared names, a choice from its list, required ones filled, no control characters', () => {
  const wf = { inputs: [{ name: 's', required: true, type: 'string', default: '' }, { name: 'c', required: false, type: 'choice', default: '', options: ['x', 'y'] }, { name: 'b', required: false, type: 'boolean', default: '' }, { name: 'n', required: false, type: 'number', default: '' }, { name: 'd', required: true, type: 'string', default: 'here' }] };
  assert.deepEqual(checkInputs(wf, { s: 'v', c: 'y', b: true, n: 3 }), { ok: true, inputs: { s: 'v', c: 'y', b: 'true', n: '3' } });
  assert.deepEqual(checkInputs(wf, { s: 'two\nlines\ttab' }).ok, true);
  for (const bad of [{ s: 'v', z: '1' }, { s: 'v', c: 'z' }, { s: 'v', b: 'yes' }, { s: 'v', n: 'many' }, {}, { s: '  ' }, { s: 'a\u0007' }, { s: 'a\rb\u001b' }, { s: ['a'] }, { s: 'a'.repeat(4001) }]) {
    const r = checkInputs(wf, bad);
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.equal(typeof r.why, 'string');
    assert.equal('inputs' in r, false);
  }
  for (const bad of [null, 'x', 3, []]) assert.equal(checkInputs(wf, bad).ok, false);
  assert.deepEqual(checkInputs({ inputs: [] }, undefined), { ok: true, inputs: {} });
});
