// v6.8.8.10 s1 Gate 0 (0.4) — the document worker reads the other names a small model gives a change's fields (Ty's 12-20 Gemma edit
// said BAD_CHANGE twice). The real scripts/locai-doc-worker.py clean_changes, run by python3 (no document is made: the function reads
// no file). NOT RUN (a printed reason, no fail) when python3 is missing. No Mac, no model, no network.
// Proves: part_id, partId, id read as part and new_text, newText read as text only when the field itself is absent (the own field wins);
// a JSON text list is a list; one change given alone is a one-item list; replace and delete read as text and remove; junk text is refused;
// a refusal names the change's number and its field names, never the document's text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const selfRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const pythonPath = (process.env.PATH ?? '').split(delimiter).map((d) => join(d, 'python3')).find((p) => existsSync(p));
if (!pythonPath) console.log('NOT RUN: python3 is not on this machine; the worker reads the aliases where it is (the CI Mac).');

const SCRIPT = `
import importlib.util, sys, json
spec = importlib.util.spec_from_file_location("d", sys.argv[1]); d = importlib.util.module_from_spec(spec); spec.loader.exec_module(d)
cases = json.loads(sys.stdin.read())
out = []
for c in cases:
    try:
        out.append({"ok": d.clean_changes(c["changes"], c.get("kind", "word"))})
    except d.DocError as e:
        out.append({"code": e.code, "message": str(e)})
print(json.dumps({"results": out, "aliases": {k: list(v) for k, v in d.CHANGE_ALIASES.items()}}))
`;
const run = (cases) => {
  const r = spawnSync(pythonPath, ['-I', '-c', SCRIPT, join(selfRoot, 'scripts/locai-doc-worker.py')], { input: JSON.stringify(cases), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim().split('\n').at(-1));
};
const one = (changes, kind) => run([{ changes, kind }]).results[0];

test('aliases are read as the schema\'s own names, and the own field wins', { skip: !pythonPath }, () => {
  assert.deepEqual(one([{ part_id: 3, new_text: 'Made-up words.' }]).ok, [{ op: 'text', part: 3, text: 'Made-up words.' }]);
  assert.deepEqual(one([{ partId: '4', newText: 'Other.' }]).ok, [{ op: 'text', part: 4, text: 'Other.' }]);
  assert.deepEqual(one([{ id: 2, content: 'By content.' }]).ok, [{ op: 'text', part: 2, text: 'By content.' }]);
  assert.deepEqual(one([{ part: 1, part_id: 9, text: 'Own.', new_text: 'Alias.' }]).ok, [{ op: 'text', part: 1, text: 'Own.' }], 'the own field is used when it is present');
});

test('a JSON text list is a list and one change alone is a one-item list', { skip: !pythonPath }, () => {
  assert.deepEqual(one('[{"part": 1, "text": "From text."}, {"part": 2, "op": "remove"}]').ok, [{ op: 'text', part: 1, text: 'From text.' }, { op: 'remove', part: 2 }]);
  assert.deepEqual(one({ part: 5, text: 'Alone.' }).ok, [{ op: 'text', part: 5, text: 'Alone.' }]);
  assert.deepEqual(one('{"part": 5, "text": "Alone as text."}').ok, [{ op: 'text', part: 5, text: 'Alone as text.' }]);
});

test('replace and delete read as text and remove; an unknown op is still refused', { skip: !pythonPath }, () => {
  assert.deepEqual(one([{ op: 'replace', part: 1, text: 'R.' }, { op: 'delete', part: 2 }, { op: 'Replace', part: 3, text: 'Cap.' }]).ok, [{ op: 'text', part: 1, text: 'R.' }, { op: 'remove', part: 2 }, { op: 'text', part: 3, text: 'Cap.' }]);
  const bad = one([{ op: 'shred', part: 1, text: 'x' }]); assert.equal(bad.code, 'BAD_CHANGE'); assert.match(bad.message, /Change 1/);
});

test('junk is refused with BAD_CHANGE, and a refusal names the change and its field names', { skip: !pythonPath }, () => {
  for (const junk of ['not a list at all', 7, null, [], '[]', '{"part": ']) { const r = one(junk); assert.equal(r.code, 'BAD_CHANGE', JSON.stringify(junk)); }
  const noPart = one([{ part: 1, text: 'fine' }, { position: 'second', replacement_words: 'Secret body text.' }]);
  assert.equal(noPart.code, 'BAD_CHANGE'); assert.match(noPart.message, /Change 2/); assert.match(noPart.message, /position/); assert.match(noPart.message, /replacement_words/); assert.doesNotMatch(noPart.message, /Secret body text/, 'a field\'s value is never in the refusal');
  const noText = one([{ part: 4 }]); assert.equal(noText.code, 'BAD_CHANGE'); assert.match(noText.message, /Change 1/); assert.match(noText.message, /part 4/);
  const notObject = one([{ part: 1, text: 'a' }, 'oops']); assert.match(notObject.message, /Change 2/);
});

test('the worker names its alias lists, part and text', { skip: !pythonPath }, () => {
  const aliases = run([{ changes: [{ part: 1, text: 'x' }] }]).aliases;
  assert.deepEqual(Object.keys(aliases).sort(), ['part', 'text']); for (const v of Object.values(aliases)) assert.ok(v.length >= 3);
});

// v6.8.8.10 s2 (0.3): call_changes reads a whole `document` call: `changes`, else another list name, else one flat edit (Ty's 12-20 Gemma
// edit gave no `changes` list at all). The same reading is on the page (turn/tools.ts documentCallChanges; parity is tested in
// tests/live-session/v68810-s2-gate-0-docs.ts).
const CALL_SCRIPT = `
import importlib.util, sys, json
spec = importlib.util.spec_from_file_location("d", sys.argv[1]); d = importlib.util.module_from_spec(spec); spec.loader.exec_module(d)
out = []
for c in json.loads(sys.stdin.read()):
    try: out.append({"ok": d.clean_changes(d.call_changes(c), "word")})
    except d.DocError as e: out.append({"code": e.code, "message": str(e)})
print(json.dumps(out))
`;
const call = (bodies) => {
  const r = spawnSync(pythonPath, ['-I', '-c', CALL_SCRIPT, join(selfRoot, 'scripts/locai-doc-worker.py')], { input: JSON.stringify(bodies), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim().split('\n').at(-1));
};

test('call_changes: `changes` wins, then the other list names, then one flat edit', { skip: !pythonPath }, () => {
  const [own, named, flat, aliased, both] = call([
    { changes: [{ part: 1, text: 'Own.' }], edits: [{ part: 9, text: 'Other.' }] }, { updates: [{ part: 3, text: 'Via updates.' }] },
    { part: 2, text: 'Flat.' }, { part_id: 4, new_text: 'Flat aliases.' }, { changes: [], modifications: [{ part: 5, text: 'Next name.' }] },
  ]);
  assert.deepEqual(own.ok, [{ op: 'text', part: 1, text: 'Own.' }]); assert.deepEqual(named.ok, [{ op: 'text', part: 3, text: 'Via updates.' }]);
  assert.deepEqual(flat.ok, [{ op: 'text', part: 2, text: 'Flat.' }]); assert.deepEqual(aliased.ok, [{ op: 'text', part: 4, text: 'Flat aliases.' }]);
  assert.deepEqual(both.ok, [{ op: 'text', part: 5, text: 'Next name.' }], 'an empty `changes` gives way to the next list name');
});

test('call_changes: the call\'s own fields are never part of a flat edit, and a call naming no change is refused', { skip: !pythonPath }, () => {
  const [own, none, nopart, junk] = call([{ kind: 'edit', path: '/made/up.docx', name: 'N', from: 2, format: 'word', target: 'x', part: 7, text: 'Only these.' }, { kind: 'edit' }, { kind: 'edit', text: 'no part' }, { kind: 'edit', changes: 'oops' }]);
  assert.deepEqual(own.ok, [{ op: 'text', part: 7, text: 'Only these.' }]);
  for (const r of [none, nopart]) { assert.equal(r.code, 'BAD_CHANGE'); assert.match(r.message, /list of 1 to \d+ changes/); }
  assert.equal(junk.code, 'BAD_CHANGE');
});
