// v6.8.8.10 session 2, Gate 0 (0.3): a document edit that carries no `changes` list is read as meant, one that names nothing is never sent,
// and a refused one says how it was shaped. Ty's 12-20 Gemma edit (tai-mxw7ucne) made three `document` calls, each BAD_CHANGE "An edit is a
// list of 1 to 200 changes.", each heard as the same sentence. The real turn/tools.ts (documentCallChanges, documentArgKeys,
// DOCUMENT_CHANGES_KEYS), turn/deepTools.ts runDeepTool (the document tool) over a stand-in document service, documents/inPlay.ts
// (documentSaidLine, documentLinesFor) and the real scripts/locai-doc-worker.py call_changes run by python3 for rule 22's parity.
// Made-up files and lines, no Mac, no model, no network. $0.
// Proves: `changes` wins; else edits, change, updates or modifications; else one flat edit of the call's part and text fields (aliases too,
// the call's own fields never part of it); nothing found is []; an edit with no change is never sent to the service and the record says
// BAD_CHANGE "no changes (args keys: ...)" with key names only, never a value; a worker BAD_CHANGE keeps its sentence and gains the keys
// (at most 160 characters); LocAI's BAD_CHANGE line is never the same twice running and every one says nothing was changed; the page's
// reading of a whole call equals the worker's.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { documentCallChanges, documentArgKeys, DOCUMENT_CHANGES_KEYS } from '../../src/utils/tai/turn/tools';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
import { documentSaidLine, documentLinesFor, setDocumentLinePickForTests, type DocumentInPlay, type DocumentResult } from '../../src/utils/tai/documents/inPlay';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Body = Record<string, any>;

proves({ ...C, id: 'v68810.s2.0_3.documentCallChanges_reads_changes_then_the_other_list_names_then_one_flat_edit', sourceRef: 'turn/tools.ts documentCallChanges, DOCUMENT_CHANGES_KEYS' }, () => {
  assert.deepEqual([...DOCUMENT_CHANGES_KEYS], ['edits', 'change', 'updates', 'modifications']);
  assert.deepEqual(documentCallChanges({ kind: 'edit', changes: [{ part: 1, text: 'Own.' }], edits: [{ part: 9, text: 'Other.' }] }).map(c => [c.part, c.text]), [[1, 'Own.']], '`changes` wins');
  for (const k of DOCUMENT_CHANGES_KEYS) assert.deepEqual(documentCallChanges({ kind: 'edit', [k]: [{ part: 3, text: 'Via list name.' }] }).map(c => [c.part, c.text]), [[3, 'Via list name.']], `${k} is read as the list`);
  assert.deepEqual(documentCallChanges({ kind: 'edit', changes: [], edits: [{ part: 4, text: 'Next name.' }] }).map(c => c.part), [4], 'an empty `changes` gives way to the next list name');
  assert.deepEqual(documentCallChanges({ kind: 'edit', change: { part: 5, text: 'One object.' } }).map(c => [c.part, c.text]), [[5, 'One object.']], 'one change under `change`');
  assert.deepEqual(documentCallChanges({ kind: 'edit', part: 2, text: 'x' }), [{ part: 2, text: 'x' }], 'a flat edit is one change, without `kind`');
  assert.deepEqual(documentCallChanges({ kind: 'edit', part_id: 2, new_text: 'x' }), [{ part_id: 2, new_text: 'x', part: 2, text: 'x' }], 'a flat edit by aliases is read as the schema\'s names');
  assert.deepEqual(documentCallChanges({ kind: 'edit', part: 2, text: 'x', op: 'remove', name: 'Ignored', from: 3, format: 'word' }).map(c => ['kind' in c, 'name' in c, 'from' in c, 'format' in c]), [[false, false, false, false]], 'the call\'s own fields are never part of the change');
  assert.deepEqual(documentCallChanges({ kind: 'edit', part: 2, text: 'x', changes: 'oops' }).map(c => c.part), [2], 'junk `changes` and a flat edit: the flat edit');
  for (const none of [{ kind: 'edit' }, { kind: 'edit', foo: 'bar' }, { kind: 'edit', text: 'no part' }, { kind: 'edit', changes: [] }, {}, null, undefined, { kind: 'edit', changes: 'not json' }]) assert.deepEqual(documentCallChanges(none as never), [], `nothing: ${JSON.stringify(none)}`);
});

proves({ ...C, id: 'v68810.s2.0_3.documentArgKeys_names_keys_only_bounded_and_clean', sourceRef: 'turn/tools.ts documentArgKeys' }, () => {
  assert.deepEqual(documentArgKeys({ kind: 'edit', foo: 'a secret value', changes: [] }), ['kind', 'foo', 'changes']);
  assert.deepEqual(documentArgKeys({ 'bad key!': 1, ok_key: 2, ['x'.repeat(31)]: 3, 'a-b': 4 }), ['ok_key', 'a-b'], 'letters, digits, _ and - only, at most 30');
  assert.equal(documentArgKeys(Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`k${i}`, i]))).length, 10, 'at most 10');
  assert.deepEqual(documentArgKeys(null as never), []); assert.deepEqual(documentArgKeys({}), []);
});

/* ───────────── at the seam ───────────── */
const DOC: DocumentInPlay = { path: '/Users/made-up/Documents/Tide notes.docx', name: 'Tide notes.docx', source: 'attached' };
const quietSeat = (): TaiResponder => ({ source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, async availability() { return { available: true, state: 'ready' }; }, async prepare() {}, async close() {}, async respond() { return ''; } }) as unknown as TaiResponder;
async function edit(args: Record<string, unknown>, docs: (body: Body) => any) {
  const ops: Array<{ op: string; body: Body }> = [], routes: Array<Record<string, any>> = []; let spoken = '';
  const out = await runDeepTool({ text: 'Change part two.', words: '', calls: [{ id: 'call_1', name: 'document', arguments: JSON.stringify(args) }], seat: quietSeat(),
    context: { turnIndex: 1, origin: 'typed', currentTurnId: 'd-s2-1', sessionId: 's-d2', history: [], signal: new AbortController().signal, document: { inPlay: DOC, page: null }, onText: (t: string) => { spoken += t; }, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext,
    deps: { replay: () => false, docCall: (async (op: string, body: Body) => { ops.push({ op, body }); return docs(body); }) as never } });
  return { out, spoken, ops, routes, doc: routes.filter(r => r.document).at(-1)?.document as Record<string, any> | undefined, deepTool: routes.filter(r => r.deepTool).at(-1)?.deepTool as Record<string, any> | undefined };
}
const done = (): DocumentResult => ({ ok: true, path: '/Users/made-up/Documents/Tide notes (edited).docx', name: 'Tide notes (edited).docx', kind: 'word', partsChanged: 1 });
const SAYS_NOTHING_CHANGED = /nothing|unchanged|as it was/i;

await provesAsync({ ...C, id: 'v68810.s2.0_3.a_flat_or_aliased_edit_reaches_the_service_as_one_change', sourceRef: 'turn/deepTools.ts runDeepTool (op edit: documentCallChanges)' }, async () => {
  const flat = await edit({ kind: 'edit', part: 2, text: 'Tea follows the tide table.' }, () => done());
  assert.deepEqual(flat.ops.map(o => o.op), ['edit']); assert.deepEqual((flat.ops[0]!.body.changes as Body[]).map(c => [c.part, c.text]), [[2, 'Tea follows the tide table.']]); assert.equal(flat.ops[0]!.body.path, DOC.path);
  assert.equal(flat.doc!.ok, true);
  const alias = await edit({ kind: 'edit', part_id: 3, new_text: 'By aliases.' }, () => done()); assert.deepEqual((alias.ops[0]!.body.changes as Body[]).map(c => [c.part, c.text]), [[3, 'By aliases.']]);
  const named = await edit({ kind: 'edit', edits: [{ part: 1, text: 'Under edits.' }] }, () => done()); assert.deepEqual((named.ops[0]!.body.changes as Body[]).map(c => [c.part, c.text]), [[1, 'Under edits.']]);
});

await provesAsync({ ...C, id: 'v68810.s2.0_3.an_edit_naming_no_change_is_never_sent_and_the_record_names_the_keys_not_the_values', sourceRef: 'turn/deepTools.ts runDeepTool (no changes: BAD_CHANGE, args keys)' }, async () => {
  setDocumentLinePickForTests(() => 0);
  const a = await edit({ kind: 'edit', foo: 'a secret value' }, () => done());
  assert.equal(a.ops.length, 0, 'the service is never asked'); assert.deepEqual(a.doc, { op: 'edit', ok: false, code: 'BAD_CHANGE', why: 'no changes (args keys: kind, foo)' });
  assert.ok(!JSON.stringify(a.routes).includes('a secret value'), 'no value anywhere on the record'); assert.equal(a.deepTool!.outcome, 'failed-BAD_CHANGE');
  assert.ok(a.out.length > 0 && SAYS_NOTHING_CHANGED.test(a.out), `LocAI says nothing was changed: ${a.out}`); assert.ok(documentLinesFor('BAD_CHANGE').includes(a.out.trim()), 'in one of its own lines');
  const bare = await edit({ kind: 'edit' }, () => done()); assert.equal(bare.ops.length, 0); assert.equal(bare.doc!.why, 'no changes (args keys: kind)');
  const empty = await edit({ kind: 'edit', changes: [] }, () => done()); assert.equal(empty.ops.length, 0); assert.equal(empty.doc!.why, 'no changes (args keys: kind, changes)');
  const junk = await edit({ kind: 'edit', changes: 'oops' }, () => done()); assert.equal(junk.ops.length, 0, 'junk text is no change either'); assert.equal(junk.doc!.code, 'BAD_CHANGE');
  const odd = await edit({ kind: 'edit', 'weird key!': 1, text: 'no part given' }, () => done()); assert.equal(odd.doc!.why, 'no changes (args keys: kind, text)', 'only clean key names');
  setDocumentLinePickForTests(null);
});

await provesAsync({ ...C, id: 'v68810.s2.0_3.a_worker_refused_change_keeps_its_sentence_and_gains_the_call_keys_to_160_characters', sourceRef: 'turn/deepTools.ts runDeepTool (BAD_CHANGE why with args keys)' }, async () => {
  const WHY = 'Change 2 names no part by number (its fields: position, replacement_words).';
  const f = await edit({ kind: 'edit', changes: [{ position: 2, replacement_words: 'Secret body text.' }] }, () => ({ ok: false, code: 'BAD_CHANGE', error: WHY }));
  assert.equal(f.ops.length, 1, 'a call with a change is sent'); assert.equal(f.doc!.ok, false); assert.equal(f.doc!.code, 'BAD_CHANGE');
  assert.equal(f.doc!.why, `${WHY.replace(/[.\s]+$/, "")} (args keys: kind, changes)`, 'the worker\'s sentence, then the keys'); assert.ok(!JSON.stringify(f.routes).includes('Secret body text'), 'never a value');
  const long = await edit({ kind: 'edit', changes: [{ part: 1, text: 'x' }] }, () => ({ ok: false, code: 'BAD_CHANGE', error: 'e'.repeat(500) }));
  assert.ok(long.doc!.why.length <= 160, `at most 160 characters (${long.doc!.why.length})`); assert.ok(long.doc!.why.endsWith('(args keys: kind, changes)'), 'the keys survive a long sentence');
  const bare = await edit({ kind: 'edit', changes: [{ part: 1, text: 'x' }] }, () => ({ ok: false, code: 'BAD_CHANGE' })); assert.equal(bare.doc!.why, '(args keys: kind, changes)', 'no sentence: the keys alone');
  const other = await edit({ kind: 'edit', changes: [{ part: 1, text: 'x' }] }, () => ({ ok: false, code: 'NO_SUCH_PART', error: 'There is no part 9.' })); assert.equal(other.doc!.why, 'There is no part 9.', 'another code: its sentence as before, no keys');
  const ok = await edit({ kind: 'edit', changes: [{ part: 1, text: 'x' }] }, () => done()); assert.equal(ok.doc!.ok, true); assert.ok(!('why' in ok.doc!));
});

proves({ ...C, id: 'v68810.s2.0_3.the_bad_change_line_is_never_the_same_twice_running_and_every_line_says_nothing_changed', sourceRef: 'documents/inPlay.ts documentSaidLine, documentLinesFor, setDocumentLinePickForTests' }, () => {
  for (const code of ['BAD_CHANGE', 'NO_SUCH_PART']) {
    const lines = documentLinesFor(code); assert.ok(lines.length >= 3, `${code} has several lines`); assert.equal(new Set(lines).size, lines.length);
    for (const l of lines) assert.match(l, SAYS_NOTHING_CHANGED, `${code}: "${l}" says nothing was changed`);
    let calls = 0; const picks: Array<[string, (n: number) => number]> = [['first', () => 0], ['last', n => n - 1], ['spread', n => (calls++ * 5) % n], ['out of range', () => 999], ['negative', () => -4]];
    for (const [name, pick] of picks) {
      setDocumentLinePickForTests(pick); const said: string[] = [];
      for (let i = 0; i < 30; i++) { const l = documentSaidLine(code); assert.ok(lines.includes(l), `${name}: one of its lines`); if (i) assert.notEqual(l, said[i - 1], `${name}: ${code} said "${l}" twice running (at ${i})`); said.push(l); }
      if (name === 'spread' || name === 'first') assert.ok(new Set(said).size >= 2, `${name}: more than one line used`);
    }
  }
  setDocumentLinePickForTests(null); const rnd: string[] = []; for (let i = 0; i < 40; i++) { const l = documentSaidLine('BAD_CHANGE'); if (i) assert.notEqual(l, rnd[i - 1]); rnd.push(l); }
  assert.ok(new Set(rnd).size >= 3, 'random: the lines vary');
  // A code with one line is said as before; an unknown code says nothing was changed.
  const one = documentLinesFor('BAD_PATH'); assert.equal(one.length, 1); assert.equal(documentSaidLine('BAD_PATH'), one[0]); assert.equal(documentSaidLine('BAD_PATH'), one[0]);
  assert.match(documentSaidLine('NOT_A_CODE'), /Nothing was changed/); assert.deepEqual(documentLinesFor('NOT_A_CODE'), []);
  setDocumentLinePickForTests(null);
});

/* ───────────── rule 22: the page's reading of a call is the worker's ───────────── */
proves({ ...C, id: 'v68810.s2.0_3.the_pages_reading_of_a_whole_call_equals_the_workers_call_changes', sourceRef: 'turn/tools.ts documentCallChanges; scripts/locai-doc-worker.py call_changes, clean_changes (rule 22)' }, () => {
  const battery: Array<Record<string, unknown>> = [
    { kind: 'edit', changes: [{ part: 1, text: 'A.' }] }, { kind: 'edit', part: 2, text: 'B.' }, { kind: 'edit', part_id: 3, new_text: 'C.' }, { kind: 'edit', edits: [{ part: 4, text: 'D.' }] },
    { kind: 'edit', change: { part: 5, text: 'E.' } }, { kind: 'edit', updates: '[{"part": 6, "text": "F."}]' }, { kind: 'edit', modifications: [{ id: 7, content: 'G.' }] },
    { kind: 'edit', changes: [], edits: [{ part: 8, text: 'H.' }] }, { kind: 'edit', changes: [{ part: 1, text: 'own' }], edits: [{ part: 9, text: 'other' }] },
    { kind: 'edit', part: 10, op: 'remove' }, { kind: 'edit', part: 11, text: 'I.', name: 'ignored', from: 2, format: 'word' }, { kind: 'edit', changes: 'not json', part: 12, text: 'J.' },
    { kind: 'edit' }, { kind: 'edit', foo: 'bar' }, { kind: 'edit', text: 'no part' }, { kind: 'edit', changes: [] }, { kind: 'edit', changes: 'oops' },
  ];
  const script = String.raw`
import importlib.util, sys, json
spec = importlib.util.spec_from_file_location("d", sys.argv[1]); d = importlib.util.module_from_spec(spec); spec.loader.exec_module(d)
cases = json.loads(sys.stdin.read()); out = []
for c in cases:
    try: out.append(d.clean_changes(d.call_changes(c), "word"))
    except d.DocError as e: out.append(e.code)
print(json.dumps(out))`;
  const py = spawnSync('python3', ['-I', '-c', script, join(process.cwd(), 'scripts/locai-doc-worker.py')], { input: JSON.stringify(battery), encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } });
  assert.equal(py.status, 0, py.stderr); const w = JSON.parse(py.stdout.trim().split('\n').at(-1)!) as unknown[];
  battery.forEach((b, i) => {
    const mine = documentCallChanges(b);
    const page = mine.length ? mine.map(c => ({ op: String(c.op ?? 'text') === 'remove' ? 'remove' : String(c.op ?? 'text'), part: Math.round(Number(c.part)), ...(typeof c.text === 'string' && c.op !== 'remove' ? { text: c.text } : {}) })) : 'BAD_CHANGE';
    assert.deepEqual(page, w[i], `case ${i} ${JSON.stringify(b)}: the page and the worker read the call alike`);
  });
});

finishEvidenceSuite('v68810-s2-gate-0-docs');
