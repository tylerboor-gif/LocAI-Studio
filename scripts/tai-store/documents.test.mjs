// v6.8.8.9 session 3, Gate D2: two edits in two turns make v2 and v3 of one record (the real service, the real worker).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDocService } from '../locai-doc-service.mjs';
import { createConsentLedger } from '../tai-native/consent.mjs';
import { createDocumentStore } from './documents.mjs';

const python = execFileSync('sh', ['-c', 'command -v python3']).toString().trim();
const SELF = new URL('../..', import.meta.url).pathname;

test('two edits in two turns make v2 and v3 of one record', async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'locai-d2-')));
  t.after(() => { svc.stop(); rmSync(root, { recursive: true, force: true }); });
  const docs = join(root, 'docs'), workDir = join(root, 'work'), selfRoot = join(root, 'self');
  for (const d of [docs, workDir, selfRoot]) mkdirSync(d, { recursive: true });
  const original = join(docs, 'Plan.docx');
  execFileSync(python, ['-I', '-c', 'import sys, docx\nd = docx.Document()\nd.add_paragraph("Title line")\nd.add_paragraph("Second line")\nd.save(sys.argv[1])', original]);
  const consent = createConsentLedger({ selfRoot, write: false, persist: false });
  assert.equal(consent.arm('documents-write', { scopes: [docs] }).ok, true);
  const svc = createDocService({ selfRoot: SELF, envValue: (k) => (k === 'LOCAI_DOCS_PYTHON' ? python : undefined), consent, workDir });
  const textOf = async (path) => (await svc.run('read', { path })).body.parts.map((p) => p.text);

  // Turn 1: read it, edit it, in conversation c1.
  assert.equal((await svc.run('read', { path: original, conversation: 'c1' })).body.ok, true);
  const e1 = await svc.run('edit', { path: original, conversation: 'c1', changes: [{ op: 'text', part: 1, text: 'Turn one title' }] });
  assert.equal(e1.body.ok, true, JSON.stringify(e1.body));
  const v2 = join(docs, 'Plan v2.docx');
  assert.equal(e1.body.path, v2);
  assert.equal(e1.body.from, original);
  assert.equal(e1.body.document.versions, 1);
  assert.equal(e1.body.document.original, original);

  // Turn 2: names the ORIGINAL again; the edit lands on v2.
  const e2 = await svc.run('edit', { path: original, conversation: 'c1', changes: [{ op: 'text', part: 2, text: 'Turn two second' }] });
  assert.equal(e2.body.ok, true, JSON.stringify(e2.body));
  const v3 = join(docs, 'Plan v3.docx');
  assert.equal(e2.body.from, v2);
  assert.equal(e2.body.path, v3);
  assert.equal(e2.body.document.id, e1.body.document.id);
  assert.equal(e2.body.document.versions, 2);
  assert.deepEqual(await textOf(v3), ['Turn one title', 'Turn two second']);
  assert.deepEqual(await textOf(original), ['Title line', 'Second line']);

  // One record, two versions in order; the draft names v3.
  const list = svc.store.list();
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].versions.map((v) => v.path), [v2, v3]);
  assert.equal(svc.store.draft('c1').newest, v3);
  assert.equal(svc.store.newestOf(original), v3);
  assert.equal(svc.store.draft('other'), null);

  // A restart (a new store over the same folder), in another conversation, still holds the record.
  const again = createDocumentStore({ dir: workDir });
  assert.equal(again.list().length, 1);
  assert.deepEqual(again.list()[0].versions.map((v) => v.path), [v2, v3]);
  assert.equal(again.newestOf(original), v3);
  assert.equal(again.draft('c1').id, e1.body.document.id);
  assert.ok(existsSync(join(workDir, 'records.json')));
});
