// v6.8.8.9 session 3, Gate D1: the document service over the real worker (scripts/locai-doc-worker.py), the real consent
// ledger (documents-write armed with the test's own folder) and made-up files built here with python-docx, python-pptx and
// openpyxl. Needs python3 with the three libraries (the CI Mac's Python step installs them).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDocService } from './locai-doc-service.mjs';
import { createConsentLedger, CONSENT_CAPABILITIES, capabilityFor } from './tai-native/consent.mjs';
import { nativeOperationProblem } from './tai-native/native-operations.mjs';

const selfRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const pythonPath = (process.env.PATH ?? '').split(delimiter).map((d) => join(d, 'python3')).find((p) => existsSync(p));
const root = realpathSync(mkdtempSync(join(tmpdir(), 'locai-docs-test-')));
const folder = join(root, 'Documents'), outside = join(root, 'Elsewhere'), work = join(root, 'work');
mkdirSync(folder); mkdirSync(outside); mkdirSync(work);
const scriptFile = join(root, 'author.py');
writeFileSync(scriptFile, `
import sys
kind, out = sys.argv[1], sys.argv[2]
if kind == 'docx':
    import docx
    d = docx.Document()
    d.add_paragraph('Title line')
    p = d.add_paragraph(); r = p.add_run('Bold lead'); r.bold = True; p.add_run(' and plain tail')
    d.add_paragraph('Third paragraph')
    d.add_paragraph('Fourth paragraph')
    d.save(out)
elif kind == 'pptx':
    from pptx import Presentation
    prs = Presentation()
    for t, b in (('First slide', 'First body'), ('Second slide', 'Second body')):
        s = prs.slides.add_slide(prs.slide_layouts[1]); s.shapes.title.text = t; s.placeholders[1].text_frame.text = b
    prs.save(out)
elif kind == 'xlsx':
    from openpyxl import Workbook
    wb = Workbook(); ws = wb.active; ws.title = 'Budget'
    ws['A1'] = 'Item'; ws['B1'] = 'Cost'; ws['A2'] = 'Pens'; ws['B2'] = 3; ws['A3'] = 'Ink'; ws['B3'] = 4; ws['A4'] = 'Total'
    wb.save(out)
elif kind == 'macro':
    import docx, zipfile
    docx.Document().save(out)
    with zipfile.ZipFile(out, 'a') as z: z.writestr('word/vbaProject.bin', b'not really a macro')
elif kind == 'dump':
    import json
    if out.endswith('.xlsx'):
        from openpyxl import load_workbook
        ws = load_workbook(out).active
        print(json.dumps({c.coordinate: c.value for row in ws.iter_rows() for c in row if c.value is not None}))
    else:
        import docx
        d = docx.Document(out)
        print(json.dumps([[(r.text, bool(r.bold)) for r in p.runs] for p in d.paragraphs]))
`);
const py = (...args) => execFileSync(pythonPath, ['-I', scriptFile, ...args], { encoding: 'utf8' });

const ledger = createConsentLedger({ selfRoot: join(root, 'self'), write: false, persist: false });
const armed = ledger.arm('documents-write', { scopes: [folder], standing: true });
const svc = createDocService({ selfRoot, envValue: (k) => (k === 'LOCAI_DOCS_PYTHON' ? pythonPath : undefined), consent: ledger, workDir: work });
test.after(() => { svc.stop(); rmSync(root, { recursive: true, force: true }); });

const ok = async (op, body) => { const r = await svc.run(op, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const readAll = async (path) => { const out = []; let from = 1; for (;;) { const b = await ok('read', { path, from }); out.push(...b.parts); if (!b.next) return out; from = b.next; } };
const texts = (parts) => parts.map((p) => p.text);

test('setup: python3 is found and documents-write arms with the folder', () => {
  assert.ok(pythonPath, 'python3 on PATH');
  assert.equal(armed.error, undefined);
  assert.ok('documents-write' in CONSENT_CAPABILITIES);
});

test('Word: three edits, untouched parts equal, bold survives, the original unchanged', async () => {
  const src = join(folder, 'Letter.docx'); py('docx', src);
  const before = readFileSync(src);
  const orig = await readAll(src);
  assert.equal(orig.length, 4);
  const out = await ok('edit', { path: src, changes: [{ op: 'text', part: 2, text: 'Bold lead changed tail' }, { op: 'text', part: 3, text: 'Third rewritten' }, { op: 'insert', part: 4, text: 'Fifth added' }] });
  assert.equal(out.name, 'Letter v2.docx');
  assert.ok(readFileSync(src).equals(before), 'original bytes unchanged');
  const edited = await readAll(out.path);
  assert.deepEqual(texts(edited), ['Title line', 'Bold lead changed tail', 'Third rewritten', 'Fourth paragraph', 'Fifth added']);
  assert.equal(edited[0].text, orig[0].text);
  assert.equal(edited[3].text, orig[3].text);
  const runs = JSON.parse(py('dump', out.path));
  assert.deepEqual(runs[1][0], ['Bold lead changed tail', true], 'the first run keeps its bold');
});

test('deck: three edits, untouched parts equal', async () => {
  const src = join(folder, 'Talk.pptx'); py('pptx', src);
  const before = readFileSync(src);
  const orig = await readAll(src);
  const find = (t) => orig.find((p) => p.text === t).id;
  const out = await ok('edit', { path: src, changes: [{ op: 'text', part: find('First slide'), text: 'Opening' }, { op: 'text', part: find('Second body'), text: 'Closing body' }, { op: 'insert', part: find('First body'), text: 'Extra point' }] });
  assert.equal(out.name, 'Talk v2.pptx');
  assert.ok(readFileSync(src).equals(before));
  const after = texts(await readAll(out.path)).filter(Boolean);
  assert.deepEqual(after, ['Opening', 'First body', 'Extra point', 'Second slide', 'Closing body']);
});

test('sheet: three edits, one a formula that stays a formula, untouched cells equal', async () => {
  const src = join(folder, 'Budget.xlsx'); py('xlsx', src);
  const before = readFileSync(src);
  const orig = await readAll(src);
  assert.equal(orig.length, 7);
  const out = await ok('edit', { path: src, changes: [{ op: 'text', sheet: 'Budget', cell: 'A2', value: 'Pencils' }, { op: 'text', sheet: 'Budget', cell: 'B3', value: 9 }, { op: 'text', sheet: 'Budget', cell: 'B4', formula: '=SUM(B2:B3)' }] });
  assert.equal(out.name, 'Budget v2.xlsx');
  assert.ok(readFileSync(src).equals(before));
  const cells = JSON.parse(py('dump', out.path));
  assert.equal(cells.B4, '=SUM(B2:B3)', 'the cell holds the formula string');
  assert.equal(cells.A2, 'Pencils'); assert.equal(cells.B3, 9);
  const after = await readAll(out.path);
  const byCell = (ps) => Object.fromEntries(ps.map((p) => [p.cell, p.text]));
  for (const c of ['A1', 'B1', 'B2', 'A3', 'A4']) assert.equal(byCell(after)[c], byCell(orig)[c], `${c} untouched`);
  assert.equal(after.find((p) => p.cell === 'B4').formula, true);
});

test('Markdown: three edits, untouched parts equal', async () => {
  const src = join(folder, 'Notes.md');
  writeFileSync(src, '# Plan\n\nFirst point.\n\nSecond point.\n\nThird point.\n');
  const before = readFileSync(src);
  const orig = await readAll(src);
  assert.equal(orig.length, 4);
  const out = await ok('edit', { path: src, changes: [{ op: 'text', part: 2, text: 'First changed.' }, { op: 'text', part: 4, text: 'Third changed.' }, { op: 'insert', part: 3, text: 'Inserted point.' }] });
  assert.equal(out.name, 'Notes v2.md');
  assert.ok(readFileSync(src).equals(before));
  assert.deepEqual(texts(await readAll(out.path)), ['# Plan', 'First changed.', 'Second point.', 'Inserted point.', 'Third changed.']);
});

test('create makes a new file in the approved folder, never over one', async () => {
  const b = await ok('create', { kind: 'word', name: 'Fresh', parts: [{ kind: 'heading', text: 'Hello' }, { text: 'Body' }] });
  assert.equal(b.path, join(folder, 'Fresh.docx'));
  const again = await svc.run('create', { kind: 'word', name: 'Fresh', parts: [{ text: 'Other' }] });
  assert.equal(again.body.code, 'TARGET_EXISTS');
});

test('refusals: macros, outside the folder, existing target', async () => {
  const docm = join(folder, 'Macro.docm'); writeFileSync(docm, 'x');
  assert.equal((await svc.run('read', { path: docm })).body.code, 'MACRO_REFUSED');
  const hidden = join(folder, 'Hidden.docx'); py('macro', hidden);
  for (const op of ['inspect', 'read']) assert.equal((await svc.run(op, { path: hidden })).body.code, 'MACRO_REFUSED');
  const e = await svc.run('edit', { path: hidden, changes: [{ op: 'text', part: 1, text: 'x' }] });
  assert.equal(e.body.code, 'MACRO_REFUSED');
  assert.equal(existsSync(join(folder, 'Hidden v2.docx')), false);

  const far = join(outside, 'Far.docx'); py('docx', far);
  const r = await svc.run('read', { path: far });
  assert.equal(r.body.code, 'OUTSIDE_APPROVED_FOLDER'); assert.equal(r.status, 403);
  assert.equal((await svc.run('edit', { path: join(folder, 'Letter.docx'), target: join(outside, 'Out v2.docx'), changes: [{ op: 'text', part: 1, text: 'x' }] })).body.code, 'OUTSIDE_APPROVED_FOLDER');
  assert.equal(existsSync(join(outside, 'Out v2.docx')), false);

  const src = join(folder, 'Letter.docx'), target = join(folder, 'Taken.docx'); py('docx', target);
  const taken = readFileSync(target);
  const t = await svc.run('edit', { path: src, target, changes: [{ op: 'text', part: 1, text: 'changed' }] });
  assert.equal(t.body.code, 'TARGET_EXISTS');
  assert.ok(readFileSync(target).equals(taken), 'the existing file is unchanged');
});

test('consent: off refuses with DOCUMENTS_WRITE_OFF, standing keeps, the folder scope holds', async () => {
  assert.equal(nativeOperationProblem('documents', 'write'), null);
  assert.equal(capabilityFor('documents', 'write'), 'documents-write');
  assert.ok(typeof nativeOperationProblem('documents', 'delete') === 'string');
  const l = createConsentLedger({ selfRoot: join(root, 'self2'), write: false, persist: false });
  assert.ok(l.arm('documents-write', {}).error, 'a folder is required');
  const keep = l.arm('documents-write', { scopes: [folder], standing: true });
  assert.equal(keep.error, undefined, 'documents-write can stay on');
  const guarded = createDocService({ selfRoot, envValue: (k) => (k === 'LOCAI_DOCS_PYTHON' ? pythonPath : undefined), consent: l, workDir: work });
  try {
    assert.equal((await guarded.run('read', { path: join(outside, 'Far.docx') })).body.code, 'OUTSIDE_APPROVED_FOLDER');
    assert.equal((await guarded.run('read', { path: join(folder, 'Letter.docx') })).status, 200);
    l.disarm('documents-write');
    const off = await guarded.run('read', { path: join(folder, 'Letter.docx') });
    assert.equal(off.body.code, 'DOCUMENTS_WRITE_OFF'); assert.equal(off.status, 403);
    assert.equal((await guarded.run('create', { kind: 'text', name: 'x', parts: [{ text: 'y' }] })).body.code, 'DOCUMENTS_WRITE_OFF');
  } finally { guarded.stop(); }
});

test('a Python missing at the configured path: DOCS_NOT_INSTALLED with its one line', async () => {
  const missing = join(root, 'no-such', 'bin', 'python3');
  const s = createDocService({ selfRoot, envValue: (k) => (k === 'LOCAI_DOCS_PYTHON' ? missing : undefined), consent: ledger, workDir: work });
  const st = await s.status();
  assert.equal(st.code, 'DOCS_NOT_INSTALLED'); assert.equal(st.installed, false); assert.equal(st.python, false);
  assert.match(st.line, /not installed/);
  await assert.rejects(s.run('read', { path: join(folder, 'Letter.docx') }), (e) => e.code === 'DOCS_NOT_INSTALLED');
});
