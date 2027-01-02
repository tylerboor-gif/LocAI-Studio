// v6.8.8.10 session 1, Gate 0 (0.4): a small model's document edit is read as it was meant, and a refused one says why. The real
// turn/tools.ts (documentChangesOf, spineTools, DOCUMENT_CHANGE_ALIASES), the real turn/deepTools.ts runDeepTool (the document tool, docWhy)
// over a stand-in document service, and the real scripts/locai-doc-worker.py clean_changes run by python3 for rule 22's parity (the page's alias
// list is the worker's). Made-up files and lines, no Mac, no model, no network. $0. (The worker's own cases: scripts/locai-doc-aliases.test.mjs.)
// Proves: a JSON-text list is parsed; new_text, newText, part_id, id are read as text and part only when the own field is absent; replace and
// delete read as text and remove; a single object is a one-item list; junk is []; the files tool's change items require `part` and describe
// every field; a failed edit puts the service's own sentence (at most 160 characters) on route.document.why and says it to him; an edit sent as
// aliases reaches the service with the schema's own field names; the page's alias lists and its reading of every alias equal the worker's.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { documentChangesOf, DOCUMENT_CHANGE_ALIASES, spineTools } from '../../src/utils/tai/turn/tools';
import { runDeepTool, docWhy } from '../../src/utils/tai/turn/deepTools';
import type { DocumentInPlay, DocumentResult } from '../../src/utils/tai/documents/inPlay';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
// v6.9.1 s1 (rule 19): the document tool is now the files tool's doc_read, doc_edit, doc_create and doc_export actions.
const DOCUMENT_TOOL = spineTools({ document: true }).find(t => t.function.name === 'files')!;
type Body = Record<string, any>;

proves({ ...C, id: 'v68810.s1.0_4.documentChangesOf_reads_json_text_aliases_op_words_one_object_and_junk', sourceRef: 'turn/tools.ts documentChangesOf' }, () => {
  assert.deepEqual(documentChangesOf('[{"part": 1, "text": "From text."}]'), [{ part: 1, text: 'From text.' }], 'a JSON-string list is parsed');
  assert.deepEqual(documentChangesOf([{ new_text: 'A.', part_id: 3 }]), [{ new_text: 'A.', part_id: 3, text: 'A.', part: 3 }], 'aliases are read as the schema\'s own');
  assert.deepEqual(documentChangesOf([{ newText: 'B.', id: 4 }]).map(c => [c.part, c.text]), [[4, 'B.']]);
  assert.deepEqual(documentChangesOf([{ part: 1, part_id: 9, text: 'Own.', new_text: 'Alias.' }]).map(c => [c.part, c.text]), [[1, 'Own.']], 'the own field wins');
  assert.deepEqual(documentChangesOf([{ part: 0, part_id: 9, text: '', new_text: 'Alias.' }]).map(c => [c.part, c.text]), [[0, '']], 'a present field, even 0 or empty, is not replaced');
  assert.deepEqual(documentChangesOf([{ op: 'replace', part: 1, text: 'x' }, { op: 'delete', part: 2 }, { op: 'text', part: 3, text: 'y' }]).map(c => c.op), ['text', 'remove', 'text']);
  assert.deepEqual(documentChangesOf({ part: 2, text: 'Alone.' }), [{ part: 2, text: 'Alone.' }], 'one object is a one-item list');
  assert.deepEqual(documentChangesOf('{"part": 2, "text": "Alone as text."}'), [{ part: 2, text: 'Alone as text.' }]);
  for (const junk of ['not json', 7, null, undefined, true, '', '"words"', '7']) assert.deepEqual(documentChangesOf(junk), [], `junk ${JSON.stringify(junk)}`);
  assert.deepEqual(documentChangesOf([{ part: 1, text: 'a' }, 'oops', null, [1]]), [{ part: 1, text: 'a' }, {}, {}, {}], 'a change that is no object stays in its place, empty (the service names it)');
  assert.equal(documentChangesOf(Array.from({ length: 300 }, (_, i) => ({ part: i + 1, text: 'x' }))).length, 200, 'at most 200');
});

proves({ ...C, id: 'v68810.s1.0_4.the_document_tools_change_items_require_part_and_describe_every_field', sourceRef: 'turn/tools.ts spineTools (files)' }, () => {
  const items = (DOCUMENT_TOOL.function.parameters as any).properties.changes.items;
  assert.deepEqual(items.required, ['part']); assert.deepEqual((DOCUMENT_TOOL.function.parameters as any).required, ['action']); assert.ok((DOCUMENT_TOOL.function.parameters as any).properties.action.enum.includes('doc_edit'));
  for (const k of ['part', 'op', 'text', 'sheet', 'cell', 'value', 'formula']) assert.ok(String(items.properties[k]?.description ?? '').length > 5, `${k} is described`);
  assert.deepEqual(items.properties.op.enum, ['text', 'insert', 'remove']); assert.equal((DOCUMENT_TOOL.function.parameters as any).properties.changes.type, 'array');
});

proves({ ...C, id: 'v68810.s1.0_4.docWhy_keeps_the_services_sentence_on_one_line_to_160_characters_and_nothing_else', sourceRef: 'turn/deepTools.ts docWhy' }, () => {
  assert.deepEqual(docWhy('Change 2 names   no part\nby number.'), { why: 'Change 2 names no part by number.' }); assert.equal(docWhy('w'.repeat(400)).why!.length, 160);
  for (const none of [undefined, null, '', '   ', 5, {}]) assert.deepEqual(docWhy(none), {});
});

/* ───────────── at the seam ───────────── */
const DOC: DocumentInPlay = { path: '/Users/made-up/Documents/Tide notes.docx', name: 'Tide notes.docx', source: 'attached' };
const quietSeat = (): TaiResponder => ({ source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, async availability() { return { available: true, state: 'ready' }; }, async prepare() {}, async close() {}, async respond() { return ''; } }) as unknown as TaiResponder;
async function edit(args: Record<string, unknown>, docs: (body: Body) => any) {
  const ops: Array<{ op: string; body: Body }> = [], routes: Array<Record<string, any>> = []; let spoken = '';
  const out = await runDeepTool({ text: 'Change part two.', words: '', calls: [{ id: 'call_1', name: 'document', arguments: JSON.stringify(args) }], seat: quietSeat(),
    context: { turnIndex: 1, origin: 'typed', currentTurnId: 'd-1', sessionId: 's-d', history: [], signal: new AbortController().signal, document: { inPlay: DOC, page: null }, onText: (t: string) => { spoken += t; }, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext,
    deps: { replay: () => false, docCall: (async (op: string, body: Body) => { ops.push({ op, body }); return docs(body); }) as never } });
  return { out, spoken, ops, routes, doc: routes.filter(r => r.document).at(-1)?.document as Record<string, any> | undefined };
}
const done = (): DocumentResult => ({ ok: true, path: '/Users/made-up/Documents/Tide notes (edited).docx', name: 'Tide notes (edited).docx', kind: 'word', partsChanged: 1 });
await provesAsync({ ...C, id: 'v68810.s1.0_4.an_edit_sent_as_aliases_or_json_text_reaches_the_service_with_the_schemas_names', sourceRef: 'turn/deepTools.ts runDeepTool (op edit: documentChangesOf)' }, async () => {
  const a = await edit({ kind: 'edit', changes: [{ part_id: 2, new_text: 'Tea follows the tide table.' }, { id: 3, op: 'delete' }] }, () => done());
  assert.deepEqual(a.ops.map(o => o.op), ['edit']); const sent = a.ops[0]!.body.changes as Array<Body>;
  assert.deepEqual(sent.map(c => [c.part, c.text, c.op]), [[2, 'Tea follows the tide table.', undefined], [3, undefined, 'remove']]); assert.equal(a.ops[0]!.body.path, DOC.path);
  const t = await edit({ kind: 'edit', changes: '[{"part": 1, "text": "From JSON text."}]' }, () => done());
  assert.deepEqual((t.ops[0]!.body.changes as Body[]).map(c => [c.part, c.text]), [[1, 'From JSON text.']]);
  const junk = await edit({ kind: 'edit', changes: 'oops' }, () => done()); assert.equal(junk.ops.length, 0, 'junk is no change: it is not sent, and LocAI refuses it by name (v6.8.8.10 s2 0.3; Rule 19)'); assert.equal(junk.doc!.code, 'BAD_CHANGE');
});
await provesAsync({ ...C, id: 'v68810.s1.0_4.a_failed_edit_puts_the_workers_sentence_on_the_route_and_says_it_to_him', sourceRef: 'turn/deepTools.ts runDeepTool (docWhy on route.document)' }, async () => {
  const WHY = 'Change 2 names no part by number (its fields: position, replacement_words).';
  const f = await edit({ kind: 'edit', changes: [{ position: 2, replacement_words: 'x' }] }, () => ({ ok: false, code: 'BAD_CHANGE', error: WHY }));
  assert.equal(f.doc!.ok, false); assert.equal(f.doc!.code, 'BAD_CHANGE'); assert.equal(f.doc!.why, `${WHY.replace(/[.\s]+$/, "")} (args keys: kind, changes)`, 'the worker\'s sentence is kept, with the call\'s key names (v6.8.8.10 s2 0.3; Rule 19)'); assert.ok(f.out.length > 0, 'something was said to him');
  const long = await edit({ kind: 'edit', changes: [{ part: 1, text: 'x' }] }, () => ({ ok: false, code: 'BAD_CHANGE', error: 'e'.repeat(500) })); assert.ok(long.doc!.why.length <= 160 && long.doc!.why.endsWith('(args keys: kind, changes)'), 'at most 160 characters, the keys kept (s2 0.3; Rule 19)');
  const bare = await edit({ kind: 'edit', changes: [{ part: 1, text: 'x' }] }, () => ({ ok: false, code: 'BAD_CHANGE' })); assert.equal(bare.doc!.why, '(args keys: kind, changes)', 'no sentence: the key names alone (s2 0.3; Rule 19)');
  const ok = await edit({ kind: 'edit', changes: [{ part: 1, text: 'x' }] }, () => done()); assert.equal(ok.doc!.ok, true); assert.ok(!('why' in ok.doc!));
});

/* ───────────── rule 22: the page's alias reading is the worker's ───────────── */
proves({ ...C, id: 'v68810.s1.0_4.the_pages_alias_lists_and_its_reading_of_changes_equal_the_workers', sourceRef: 'turn/tools.ts DOCUMENT_CHANGE_ALIASES, documentChangesOf; scripts/locai-doc-worker.py CHANGE_ALIASES, clean_changes (rule 22)' }, () => {
  const battery: unknown[] = [
    [{ part_id: 3, new_text: 'A.' }], [{ partId: 4, newText: 'B.' }], [{ id: 5, content: 'C.' }], [{ number: 6, replacement: 'D.' }], [{ index: 7, text: 'E.', content: 'ignored' }],
    [{ part: 1, part_id: 9, text: 'Own.', new_text: 'Alias.' }], [{ op: 'replace', part: 1, text: 'F.' }], [{ op: 'edit', part: 1, text: 'G.' }], [{ op: 'update', part: 1, text: 'H.' }], [{ op: 'change', part: 1, text: 'I.' }],
    [{ op: 'delete', part: 2 }], [{ op: 'add', part: 2, text: 'J.' }], [{ op: 'insert', part: 2, text: 'K.' }], [{ op: 'remove', part_id: 2 }], '[{"part": 1, "text": "L."}]', { part: 2, text: 'M.' },
  ];
  const script = String.raw`
import importlib.util, sys, json
spec = importlib.util.spec_from_file_location("d", sys.argv[1]); d = importlib.util.module_from_spec(spec); spec.loader.exec_module(d)
cases = json.loads(sys.stdin.read()); out = []
for c in cases:
    try: out.append(d.clean_changes(c, "word"))
    except d.DocError as e: out.append(e.code)
print(json.dumps({"aliases": {k: list(v) for k, v in d.CHANGE_ALIASES.items()}, "cleaned": out}))`;
  const py = spawnSync('python3', ['-I', '-c', script, join(process.cwd(), 'scripts/locai-doc-worker.py')], { input: JSON.stringify(battery), encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } });
  assert.equal(py.status, 0, py.stderr); const w = JSON.parse(py.stdout.trim().split('\n').at(-1)!) as { aliases: Record<string, string[]>; cleaned: unknown[] };
  assert.deepEqual(Object.fromEntries(Object.entries(DOCUMENT_CHANGE_ALIASES).map(([k, v]) => [k, [...v]])), w.aliases, 'the same alias names in the same order');
  battery.forEach((b, i) => {
    const mine = documentChangesOf(b).map(c => ({ op: String(c.op ?? 'text'), part: Math.round(Number(c.part)), ...(typeof c.text === 'string' && c.op !== 'remove' ? { text: c.text } : {}) }));
    assert.deepEqual(mine, w.cleaned[i], `case ${i} ${JSON.stringify(b)}: the page and the worker read it alike`);
  });
});

finishEvidenceSuite('v68810-s1-gate-0-docs');
