// v6.8.8.9 s9 Gate 0 (0.5) — a Word file's header, footer and text boxes are parts the worker reads and edits (Ty's 12-19 file: the date he
// meant was in its header and the parts were the body's only). The real document service over the real worker (scripts/locai-doc-worker.py),
// the real consent ledger armed with the test's own folder, and a made-up .docx built here with python-docx (as scripts/locai-doc-service.test.mjs
// does). NOT RUN (a printed reason, no fail) when python3 or python-docx is missing. No Mac, no model, no network.
// Proves: the parts are the header's, then the body's, then the footer's, then the text boxes', each marked by where it sits (`where`, with `section`
// and `which` for a first-page header); a text box Word keeps twice (under mc:Fallback) is one part; an edit of the header's part is written back
// to the header and nothing else changes; an edit of the text box and the footer likewise; the original file is unchanged; a header that holds its
// only paragraph is emptied, never removed, when a remove is asked; a file with no header or footer reads as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDocService } from './locai-doc-service.mjs';
import { createConsentLedger } from './tai-native/consent.mjs';

const selfRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const pythonPath = (process.env.PATH ?? '').split(delimiter).map((d) => join(d, 'python3')).find((p) => existsSync(p));
const hasDocx = !!pythonPath && spawnSync(pythonPath, ['-I', '-c', 'import docx'], { encoding: 'utf8' }).status === 0;
if (!hasDocx) console.log('NOT RUN: python3 with python-docx is not on this machine; the header, footer and text box parts are proved where it is (the CI Mac\'s Python step installs it).');

const root = realpathSync(mkdtempSync(join(tmpdir(), 'locai-docs-headers-')));
const folder = join(root, 'Documents'), work = join(root, 'work');
mkdirSync(folder); mkdirSync(work);
const scriptFile = join(root, 'author.py');
writeFileSync(scriptFile, `
import sys, json
kind, out = sys.argv[1], sys.argv[2]
import docx
from docx.oxml import parse_xml
NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"'
def box(text):
    p = '<w:p><w:r><w:t>' + text + '</w:t></w:r></w:p>'
    return parse_xml('<w:r ' + NS + '><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wps:wsp><wps:txbx><w:txbxContent>' + p + '</w:txbxContent></wps:txbx></wps:wsp></w:drawing></mc:Choice><mc:Fallback><w:pict><v:shape><v:textbox><w:txbxContent>' + p + '</w:txbxContent></v:textbox></v:shape></w:pict></mc:Fallback></mc:AlternateContent></w:r>')
if kind == 'make':
    d = docx.Document()
    d.sections[0].header.paragraphs[0].text = 'Dated 12 December 2026'
    d.sections[0].footer.paragraphs[0].text = 'Confidential footer line'
    d.add_paragraph('Body one')
    p = d.add_paragraph('Body two ')
    p._p.append(box('Boxed words'))
    d.save(out)
elif kind == 'plain':
    d = docx.Document(); d.add_paragraph('Only body'); d.save(out)
elif kind == 'dump':
    d = docx.Document(out); s = d.sections[0]
    print(json.dumps({'header': [p.text for p in s.header.paragraphs], 'footer': [p.text for p in s.footer.paragraphs], 'body': [p.text for p in d.paragraphs], 'boxes': [t.text for t in d.element.body.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t')]}))
`);
const py = (...args) => execFileSync(pythonPath, ['-I', scriptFile, ...args], { encoding: 'utf8' });
const opts = { skip: hasDocx ? false : 'python-docx not installed (NOT RUN, not a pass)' };

const ledger = createConsentLedger({ selfRoot: join(root, 'self'), write: false, persist: false });
ledger.arm('documents-write', { scopes: [folder], standing: true });
const svc = createDocService({ selfRoot, envValue: (k) => (k === 'LOCAI_DOCS_PYTHON' ? pythonPath : undefined), consent: ledger, workDir: work });
test.after(() => { svc.stop(); rmSync(root, { recursive: true, force: true }); });
const ok = async (op, body) => { const r = await svc.run(op, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const readAll = async (path) => { const out = []; let from = 1; for (;;) { const b = await ok('read', { path, from }); out.push(...b.parts); if (!b.next) return out; from = b.next; } };

test('the header, the body, the footer and the text box are parts, each marked by where it sits; a text box Word keeps twice is one part', opts, async () => {
  const src = join(folder, 'Dated.docx'); py('make', src);
  const parts = await readAll(src);
  assert.deepEqual(parts.map((p) => p.text), ['Dated 12 December 2026', 'Body one', 'Body two ', 'Confidential footer line', 'Boxed words'], JSON.stringify(parts.map((p) => [p.where, p.text])));
  const at = (t) => parts.find((p) => p.text === t);
  assert.equal(at('Dated 12 December 2026').where, 'header', 'the date he meant is a part, and it is a header: ' + JSON.stringify(parts));
  assert.equal(at('Confidential footer line').where, 'footer');
  assert.equal(at('Boxed words').where, 'text box'); assert.equal(at('Boxed words').in, 'body');
  assert.ok(!at('Body one').where && !at('Body two ').where, 'the body\'s own parts carry no mark');
  assert.equal(parts.filter((p) => p.text === 'Boxed words').length, 1, 'the box is read once, not once for each copy Word keeps');
  assert.ok(at('Dated 12 December 2026').id < at('Body one').id && at('Body one').id < at('Confidential footer line').id && at('Confidential footer line').id < at('Boxed words').id, 'order: header, body, footer, text boxes');
  assert.equal(at('Dated 12 December 2026').section, 1);
});

test('an edit of the header\'s part is written back to the header; the body, footer and box stay; the original is unchanged', opts, async () => {
  const src = join(folder, 'Dated2.docx'); py('make', src);
  const before = readFileSync(src);
  const parts = await readAll(src);
  const date = parts.find((p) => p.text === 'Dated 12 December 2026').id;
  const out = await ok('edit', { path: src, changes: [{ op: 'text', part: date, text: 'Dated 19 December 2026' }] });
  assert.equal(out.name, 'Dated2 v2.docx'); assert.ok(readFileSync(src).equals(before), 'original bytes unchanged');
  const d = JSON.parse(py('dump', out.path));
  assert.deepEqual(d.header, ['Dated 19 December 2026'], 'the header holds the new date');
  assert.deepEqual(d.footer, ['Confidential footer line']); assert.ok(d.body.includes('Body one') && !d.body.some((t) => t.includes('19 December')), 'the new date is not in the body');
  const after = await readAll(out.path);
  assert.deepEqual(after.map((p) => p.text), parts.map((p) => (p.id === date ? 'Dated 19 December 2026' : p.text)), 'every other part reads as it did');
  // the footer and the text box can be edited the same way
  const foot = after.find((p) => p.text === 'Confidential footer line').id, boxed = after.find((p) => p.text === 'Boxed words').id;
  const out2 = await ok('edit', { path: out.path, changes: [{ op: 'text', part: foot, text: 'Public footer line' }, { op: 'text', part: boxed, text: 'Changed box' }] });
  const final = await readAll(out2.path);
  assert.ok(final.some((p) => p.text === 'Public footer line' && p.where === 'footer')); assert.ok(final.some((p) => p.text === 'Changed box' && p.where === 'text box'));
  assert.ok(!final.some((p) => p.text === 'Boxed words'), 'and the box is changed in place');
});

test('a remove of a header\'s only paragraph empties it and leaves it there; a file with no header reads as before', opts, async () => {
  const src = join(folder, 'Dated3.docx'); py('make', src);
  const parts = await readAll(src), date = parts.find((p) => p.text === 'Dated 12 December 2026').id;
  const out = await ok('edit', { path: src, changes: [{ op: 'remove', part: date }] });
  assert.deepEqual(JSON.parse(py('dump', out.path)).header, [''], 'the header keeps its one (empty) paragraph');
  const plain = join(folder, 'Plain.docx'); py('plain', plain);
  const pp = await readAll(plain);
  assert.deepEqual(pp.map((p) => [p.text, p.where ?? null]), [['Only body', null]], 'no header, no footer, no box: one body part, no mark');
});
