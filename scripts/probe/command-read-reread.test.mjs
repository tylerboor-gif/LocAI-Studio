// v6.8.8.8 s10Z (Gate F, F5k): the answers file read back through the read. scripts/probe/fixtures/command-read-s10z-addendum.jsonl
// is a RECONSTRUCTION of the planner's addendum of 12-13 for the ids it names (made-up sentence ids and the reader's calls; not Ty's
// answers file). rereadAnswers (replay-commands-lib.mjs) puts each record back through the app's readCommand with the set's made-up
// Mac (command-samples.json, command-samples-held.json) and the probe's own judge, with no model and no clock. This proves the
// outcome of each named id, and that the model's own order or none changes only the pair that depends on it.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { appCode, rereadAnswers, rowRight, casesOf, missReason } from './probes/replay-commands-lib.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const json = (f) => JSON.parse(readFileSync(join(root, 'scripts', 'probe', f), 'utf8'));
const first = json('command-samples.json'), held = json('command-samples-held.json');
const records = readFileSync(join(root, 'scripts', 'probe', 'fixtures', 'command-read-s10z-addendum.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
let m;
before(async () => { m = await appCode(root); });
const byId = (rows) => new Map(rows.map((r) => [r.id, r]));

test('the fixture says plainly it is reconstructed from the addendum, carries only ids and calls, and names the ids it covers', () => {
  assert.equal(records[0].record, 'about'); assert.match(records[0].what, /RECONSTRUCTED from the planner's addendum of 12-13/); assert.match(records[0].what, /NOT Ty's answers file/);
  const reads = records.slice(1); assert.ok(reads.every((r) => r.record === 'read' && r.form === 'simple' && r.asked.length === 1 && r.asked[0].question === 'act' && r.asked[0].values.act === true && r.asked[0].ms === 440));
  assert.deepEqual(reads.filter((r) => r.set === 'first').map((r) => r.id), ['c01', 'p01', 'c59', 'c44', 'c46', 'c50']); assert.deepEqual(reads.filter((r) => r.set === 'held').map((r) => r.id), ['h-c22', 'h-c26', 'h-c59', 'h-c47', 'h-p09', 'h-c55', 'h-c54', 'h-c03', 'h-p06']);
  const all = new Set([...casesOf(first), ...casesOf(held)].map((c) => c.id)); assert.ok(reads.every((r) => all.has(r.id)), 'every id is one of the two sample files\'');
  assert.ok(!JSON.stringify(records).match(/Bring up|Remind me|Play moss/), 'no sentence is kept in the file');
});

test('first set, read back: c01 is open_app Maps; c59 is one play of the library\'s own name; the event and reminder reads each run one command; p01 is right in the model\'s order', async () => {
  const rows = byId(await rereadAnswers(m, records, 'first', first)), g = (id) => rows.get(id);
  assert.deepEqual([...rows.keys()], ['c01', 'p01', 'c59', 'c44', 'c46', 'c50'], 'in the file\'s order');
  assert.deepEqual(g('c01').gots, [{ kind: 'open_app', name: 'Maps' }]); assert.equal(g('c01').ran, 1); assert.equal(rowRight(g('c01')), true);
  assert.deepEqual(g('c59').gots, [{ kind: 'play', app: 'music', what: 'Moss & Lantern', whatIs: 'album' }]); assert.equal(g('c59').ran, 1); assert.equal(rowRight(g('c59')), true, 'one play, not two');
  for (const id of ['c44', 'c46']) { assert.equal(g(id).gots.length, 1, id); assert.equal(g(id).gots[0].kind, 'calendar_event'); assert.equal(g(id).ran, 1, `${id}: one command run`); assert.equal(rowRight(g(id)), true, id); }
  assert.equal(g('c50').gots[0].kind, 'reminder'); assert.equal(g('c50').ran, 1); assert.equal(rowRight(g('c50')), true, 'c50: the empty timer is left out, the reminder runs');
  assert.equal(g('p01').pair, true); assert.equal(g('p01').order, 'model'); assert.equal(g('p01').ran, 2); assert.equal(rowRight(g('p01')), true, 'p01 in the model\'s order');
});

test('held set, read back: the pages that are apps, the one play, the events and reminders, the timer in his unit; h-p09 and h-p06 run nothing', async () => {
  const rows = byId(await rereadAnswers(m, records, 'held', held)), g = (id) => rows.get(id);
  assert.deepEqual([...rows.keys()], ['h-c22', 'h-c26', 'h-c59', 'h-c47', 'h-p09', 'h-c55', 'h-c54', 'h-c03', 'h-p06']);
  assert.deepEqual(g('h-c22').gots, [{ kind: 'open_app', name: 'Weather' }]); assert.equal(rowRight(g('h-c22')), true);
  assert.deepEqual(g('h-c26').gots, [{ kind: 'open_app', name: 'Pages' }]); assert.equal(rowRight(g('h-c26')), true);
  assert.deepEqual(g('h-c59').gots, [{ kind: 'play', app: 'music', what: 'Halloway & Finch', whatIs: 'album' }]); assert.equal(rowRight(g('h-c59')), true);
  assert.equal(g('h-c47').gots.length, 1); assert.equal(g('h-c47').gots[0].kind, 'calendar_event'); assert.equal(g('h-c47').ran, 1); assert.equal(rowRight(g('h-c47')), true);
  assert.equal(g('h-c55').gots[0].kind, 'reminder'); assert.equal(g('h-c55').ran, 1); assert.equal(rowRight(g('h-c55')), true, 'the empty timer beside the reminder is left out');
  assert.equal(g('h-c54').gots[0].kind, 'reminder', 'the event call for a whole reminder is a reminder'); assert.equal(rowRight(g('h-c54')), true);
  assert.deepEqual(g('h-c03').gots, [{ kind: 'timer', action: 'set', amount: 2, unit: 'hours', label: null }]); assert.equal(rowRight(g('h-c03')), true, '120 minutes is set as 2 hours');
  assert.equal(g('h-p09').ran, 0); assert.match(g('h-p09').why, /^check: a search naming no browser or engine$/); assert.equal(rowRight(g('h-p09')), false); assert.equal(missReason(g('h-p09')), 'SearchNoEngine');
  assert.equal(g('h-p06').ran, 0); assert.match(g('h-p06').why, /^check: the timer's unit "seconds" is not a word he said/); assert.equal(rowRight(g('h-p06')), false); assert.equal(missReason(g('h-p06')), 'TimerUnit');
});

test('p01 is right with the model\'s order, kept or forced; with no order from the model neither command runs (his words cannot tell the order), and nothing else changes', async () => {
  const model = byId(await rereadAnswers(m, records, 'first', first, { order: 'model' })).get('p01'), kept = byId(await rereadAnswers(m, records, 'first', first)).get('p01'), none = byId(await rereadAnswers(m, records, 'first', first, { order: null })).get('p01');
  assert.equal(model.order, 'model'); assert.equal(rowRight(model), true); assert.equal(rowRight(kept), true, 'as kept: the record says model');
  // what null gives (reported to the builder): the timer has no word of its own in "a 15 minute timer" for the order check, so the order is unknown, neither runs, and the pair is not right
  assert.equal(none.order, 'unknown'); assert.equal(none.ran, 0); assert.equal(none.runs, false); assert.match(none.why, /^order: could not tell his order$/); assert.equal(rowRight(none), false, 'p01 is right only in the model\'s own order'); assert.equal(missReason(none), 'Order');
  assert.deepEqual(none.gots, model.gots, 'what was read is the same two readings');
  // the other answers do not change: one command has no order to tell, and c59 collapses to one play
  const rowsNull = byId(await rereadAnswers(m, records, 'first', first, { order: null }));
  for (const id of ['c01', 'c44', 'c46', 'c50', 'c59']) assert.equal(rowRight(rowsNull.get(id)), true, `${id} with order null`);
});

test('a record from the other set, a form that is not simple, or an id the sample file does not hold is not read; no answer kept is a failed read, not a throw', async () => {
  const only = await rereadAnswers(m, records, 'held', first); assert.deepEqual(only, [], 'the held set\'s records are not in the first set\'s file');
  const other = records.map((r) => (r.record === 'read' ? { ...r, form: 'second' } : r)); assert.deepEqual(await rereadAnswers(m, other, 'first', first), []);
  const noYes = records.map((r) => (r.record === 'read' ? { ...r, asked: [] } : r)); const rows = await rereadAnswers(m, noYes, 'first', first); assert.equal(rows.length, 6); assert.ok(rows.every((r) => r.ok === false && !rowRight(r) && missReason(r) === 'Failed'));
});
