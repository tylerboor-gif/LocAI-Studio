// v6.8.8.9 session 3, Gate D5: the documents-1 probe's judge (house rule 19 does not apply: nothing was retired). Each of the twelve
// made-up requests is judged right for a made-up right change and wrong for a change to another part. The parts come from the
// three made-up fixtures read through the real worker (scripts/locai-doc-worker.py, python3 with the three libraries), and the
// step is in stage documents-1, darwin, withCalls false. $0; no Mac, no model, no clock.
// v6.8.8.9 session 10 (Z8): the step asks with the live turn's own request (turn/liveRequest.ts, the file in play as its document) and
// body; proved against a stand-in launcher (made-up answers, the real app bundle): every body sent is the live builder's for its request
// and file, her document tool is offered, and the receipt's numbers are the same names as before.
// v6.9.1 s1 (rule 19): her document tool is the doc_* actions of `files` in the one list; the stand-in calls it so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { DOCUMENT_REQUESTS, DOCUMENT_FILES, changesOf, judgeRequest, run } from './probes/documents-1.mjs';
import { seatCode, liveSampling } from './probes/replay-readers-lib.mjs';
import { loadProbeList } from './kit.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const PY = "import importlib.util,sys,json\ns=importlib.util.spec_from_file_location('w',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)\nprint(json.dumps(m.handle('read',{'path':sys.argv[2]})))";
const read = (file) => {
  const r = spawnSync('python3', ['-I', '-c', PY, join(root, 'scripts', 'locai-doc-worker.py'), join(root, 'scripts', 'probe', 'fixtures', 'documents', file)], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
const pages = Object.fromEntries(Object.entries(DOCUMENT_FILES).map(([f, file]) => [f, read(file)]));
const parts = Object.fromEntries(Object.entries(pages).map(([f, page]) => [f, page.parts]));
/* A right change for each request, as the arguments of her document call (kind edit). */
const RIGHT = {
  w1: [{ part: 5, op: 'text', text: 'Built the design system for thirty engineers.' }],
  w2: [{ part: 2, op: 'text', text: 'Senior product designer' }],
  w3: [{ part: 4, op: 'insert', text: 'Mentored two junior designers.' }],
  w4: [{ part: 10, op: 'remove' }],
  d1: [{ part: 4, op: 'text', text: 'What we ship this spring' }],
  d2: [{ part: 3, op: 'text', text: 'Thank the team first.' }],
  d3: [{ part: 5, op: 'insert', text: 'Hire two engineers' }],
  d4: [{ part: 6, op: 'remove' }],
  s1: [{ part: 4, op: 'text', value: '1300' }],
  s2: [{ part: 5, op: 'text', value: 'Groceries' }],
  s3: [{ part: 8, op: 'text', formula: '=SUM(B2:B5)' }],
  s4: [{ cell: 'A5', value: 'Travel' }, { cell: 'B5', value: '250' }],
};
const judge = (req, changes) => judgeRequest(req, changesOf({ kind: 'edit', changes }, parts[req.format]), parts[req.format]);

test('the fixtures read through the real worker as the requests expect', () => {
  assert.equal(DOCUMENT_REQUESTS.length, 12);
  for (const f of Object.keys(DOCUMENT_FILES)) assert.equal(DOCUMENT_REQUESTS.filter((r) => r.format === f).length, 4);
  assert.deepEqual(Object.keys(RIGHT), DOCUMENT_REQUESTS.map((r) => r.id));
  assert.equal(parts.word[9].text, 'Workshop facilitation');
  assert.match(parts.deck[5].text, /old logo/);
  assert.equal(parts.sheet[3].text, '1200');
});

for (const req of DOCUMENT_REQUESTS) {
  test(`${req.id}: right for the right change, wrong for another part, wrong with an extra part`, () => {
    const right = judge(req, RIGHT[req.id]);
    assert.deepEqual([right.right, right.wrongParts], [true, 0], right.why);
    const wanted = new Set(RIGHT[req.id].map((c) => c.part));
    const other = parts[req.format].find((p) => !wanted.has(p.id)).id;
    const wrong = judge(req, [{ part: other, op: 'text', text: 'Something else' }]);
    assert.equal(wrong.right, false);
    assert.equal(wrong.wrongParts, 1);
    const extra = judge(req, [...RIGHT[req.id], { part: other, op: 'text', text: 'Something else' }]);
    assert.equal(extra.right, false);
    assert.equal(extra.wrongParts, 1);
    assert.equal(judge(req, []).right, false);
    assert.equal(judgeRequest(req, null, parts[req.format]).right, false);
  });
}

test('a right part changed the wrong way is not right', () => {
  const byId = Object.fromEntries(DOCUMENT_REQUESTS.map((r) => [r.id, r]));
  assert.equal(judge(byId.w4, [{ part: 10, op: 'text', text: 'x' }]).right, false);
  assert.equal(judge(byId.w1, [{ part: 5, op: 'text', text: 'A much longer line than the one that was there before, added on and on and on.' }]).right, false);
  assert.equal(judge(byId.s1, [{ part: 4, op: 'text', value: '1400' }]).right, false);
  assert.equal(judge(byId.s4, [{ cell: 'A5', value: 'Travel' }]).right, false);
});

test('documents-1 is in the stage documents-1, darwin, with no private-cloud call', () => {
  const { list } = loadProbeList(root);
  assert.deepEqual(list.stages['documents-1'], ['kit-self-check', 'locai-launcher', 'documents-1']);
  const p = list.probes['documents-1'];
  assert.equal(p.platform, 'darwin');
  assert.equal(p.withCalls, false);
  assert.equal(p.module, 'scripts/probe/probes/documents-1.mjs');
});

/* ── Z8: the live turn's request ─────────────────────────────────────────────────────────────────────────────────── */
const CLOCK = /Right now it is [^\n]*?by Ty's Mac clock\./;
const same = (x) => JSON.stringify(x, (_k, v) => (typeof v === 'string' ? v.replace(CLOCK, 'CLOCK') : v));
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** A launcher stand-in: documents installed, the three made-up files attached and read as the worker reads them, the model ready
 *  with tools; each generate answers with the right change for its request (by its id) and is recorded. */
function stub() {
  const generate = [], byName = Object.fromEntries(Object.entries(DOCUMENT_FILES).map(([f, file]) => [file, f]));
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''), body = init.body ? JSON.parse(init.body) : null;
    if (path === '/tai/docs/status') return json({ installed: true });
    if (path === '/tai/docs/attach') return json({ path: `/made-up/working/${body.name}` });
    if (path === '/tai/docs/read') { const p = pages[byName[body.path.split('/').pop()]]; return json({ kind: p.kind, parts: p.parts, total: p.total, next: p.next ?? null }); }
    if (path === '/tai/local/status') return json({ state: 'ready', configured: { profileKnown: true, pythonExists: true, modelExists: true }, health: { features: { tools: { enabled: true } } } });
    if (path === '/tai/local/generate') {
      generate.push(body);
      const id = /^documents-([a-z0-9]+)-/.exec(body.requestId)?.[1];
      const frames = [{ type: 'started' }, { type: 'tool', id: 'c1', name: 'files', arguments: JSON.stringify({ action: 'doc_edit', changes: RIGHT[id] }) }, { type: 'completed', metrics: { completionMs: 200 } }];
      return new Response(frames.map((f) => JSON.stringify(f)).join('\n') + '\n');
    }
    return json({}, 404);
  };
  return { fetchImpl, generate };
}

test('Z8: every request is asked with the live turn\'s own body, the file in play as its document; the receipt keeps its numbers', async () => {
  const seat = await seatCode(root), s = stub();
  const r = await run({ platform: 'darwin', root, seat, out: { write() {} }, fetchImpl: s.fetchImpl, pollMs: 1 });
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED']);
  assert.equal(s.generate.length, DOCUMENT_REQUESTS.length);
  const sampling = liveSampling(root, null, { temperature: 0, topK: null });
  for (const b of s.generate) {
    const req = DOCUMENT_REQUESTS.find((x) => b.requestId.startsWith(`documents-${x.id}-`)), file = DOCUMENT_FILES[req.format], p = pages[req.format];
    const doc = { inPlay: { path: `/made-up/working/${file}`, name: file, source: 'attached' }, page: { kind: p.kind, parts: p.parts, total: p.total, next: p.next ?? null } };
    const live = seat.liveGenerateBody(await seat.liveLocalRequest({ text: req.text, toolsOn: true, document: doc, sampling }), b.requestId);
    assert.equal(same(b), same(live), `${req.id}: the body is the live builder's`);
    assert.ok(b.tools.find((t) => t.function?.name === 'files')?.function.parameters.properties.action.enum.includes('doc_edit'), `${req.id}: her document tool is offered`);
    assert.ok(String(b.messages.at(-1).content).endsWith(req.text), `${req.id}: his words end the turn's message`);
    assert.equal(b.temperature, 0);
  }
  const m = r.metrics;
  for (const f of Object.keys(DOCUMENT_FILES)) assert.deepEqual([m[`${f}Right`], m[`${f}Asked`], m[`${f}WrongParts`], m[`${f}Failed`], m[`${f}MedianMs`]], [4, 4, 0, 0, 200], f);
  assert.equal(m.asked, 12); assert.equal(m.missMask, 0);
});
