// v6.8.8.9 session 7, Gate H1 (rule 22): the place walk goes level by level, and "no document" is said only after a whole walk met no text area. The
// stand-in LocAI Senses (fixture-senses.mjs, behave notes-rows, notes-empty, notes-huge) walks a made-up window with the same function and bounds as
// HandsFront.swift (held equal below). Made-up windows, no clock, no Mac, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSensesTwins } from './fixture-senses.mjs';
import { PLACES_WALK, placesWalk, walkReadiness, madeUpWindow } from './hands-walk.mjs';
import { handsNotReadyLine } from './hands-acts.mjs';

const run = (twin, op, args = {}) => new Promise(resolve => twin.invoke({ op, args, finish: v => resolve({ ok: true, value: v }), fail: (code, message, cls, details) => resolve({ ok: false, code, message, cls, details }) }));
const twins = (...behave) => createSensesTwins({ behave: new Set(behave), now: () => Date.UTC(2031, 0, 6, 9) });
const acq = { purpose: 'app-typing', target: '', taskId: 't', taskRevision: 0 };
const ins = (lease, n, value) => ({ purpose: 'app-typing', target: lease.target, taskId: 't', taskRevision: 0, leaseId: lease.leaseId, actionId: `action-${n}`, intentRef: `action-${n}`, value });
/** The old walk's order (depth first, the same bounds), only to show what it would have missed. */
function depthFirst(root) {
  const out = { places: 0, textAreas: 0, visited: 0, cutShort: false };
  (function walk(e, depth) {
    if (out.visited >= PLACES_WALK.maxElements) { out.cutShort = true; return; }
    if (depth >= PLACES_WALK.maxDepth) return;
    out.visited++;
    if (e.role === 'AXTextArea') { out.textAreas++; out.places++; return; }
    for (const c of (e.children ?? []).slice(0, PLACES_WALK.maxChildren)) walk(c, depth + 1);
  })(root, 0);
  return out;
}
const read = f => readFileSync(new URL(`./Senses/${f}`, import.meta.url), 'utf8');

test('H1 600 list rows before one text area: the level-by-level walk finds the area inside the budget; a depth-first walk of the same tree does not', () => {
  const w = madeUpWindow('notes-rows');
  const level = placesWalk(w);
  assert.equal(level.places, 1); assert.equal(level.textAreas, 1); assert.equal(level.hasDocument, true);
  /* the walk goes on to its element bound (it keeps looking for more places), so it may be cut short: it still met the area, and a walk that met one is never a refusal */
  assert.equal(walkReadiness(level), null, 'somewhere to type, though the walk was cut short');
  const found = placesWalk({ role: 'AXWindow', children: [{ role: 'AXSplitGroup', children: [{ role: 'AXScrollArea', children: [{ role: 'AXTextArea' }] }, ...madeUpWindow('notes-rows').children[0].children.slice(0, 1)] }] });
  assert.equal(found.textAreas, 1);
  const old = depthFirst(w);
  assert.equal(old.textAreas, 0, 'the depth-first walk used up its elements in the list'); assert.equal(old.cutShort, true); assert.equal(old.visited, PLACES_WALK.maxElements);
});
test('H1 a window with no text area: a whole walk says no-document with its numbers; a walk cut short says walk-out-of-time', () => {
  const empty = placesWalk(madeUpWindow('notes-empty'));
  assert.equal(empty.textAreas, 0); assert.equal(empty.places, 0); assert.equal(empty.cutShort, false); assert.ok(empty.visited > 0); assert.equal(walkReadiness(empty), 'no-document');
  const huge = placesWalk(madeUpWindow('notes-huge'));
  assert.equal(huge.hasDocument, false, 'the note is deeper than the budget'); assert.equal(huge.cutShort, true); assert.equal(huge.visited, PLACES_WALK.maxElements); assert.equal(walkReadiness(huge), 'walk-out-of-time');
});
test('H1 the walk leaves a secure field and its subtree out, counts a text area that is not usable, and stops at the time bound', () => {
  const secure = { role: 'AXWindow', children: [{ role: 'AXGroup', subrole: 'AXSecureTextField', children: [{ role: 'AXTextArea' }] }] };
  assert.equal(placesWalk(secure).textAreas, 0, 'the subtree of a secure element is never walked');
  const unusable = { role: 'AXWindow', children: [{ role: 'AXTextArea', usable: false }] };
  const u = placesWalk(unusable); assert.equal(u.textAreas, 1); assert.equal(u.places, 0); assert.equal(u.hasDocument, true, 'a text area that is met is a document');
  const slow = placesWalk({ role: 'AXWindow', children: Array.from({ length: 10 }, () => ({ role: 'AXGroup' })) }, { cost: 400 });
  assert.equal(slow.cutShort, true); assert.equal(slow.byTime, true); assert.ok(slow.ms >= PLACES_WALK.maxMs);
});
test('H1 notes-rows: acquire places the cursor in the one text area and the insert reads back', async () => {
  const t = twins('notes-rows');
  const lease = await run(t.handsExecutor, 'acquire', { ...acq });
  assert.equal(lease.ok, true, JSON.stringify(lease)); assert.equal(lease.value.placedCursor, true);
  const ok = await run(t.handsExecutor, 'insert', ins(lease.value, 1, 'milk and eggs'));
  assert.equal(ok.ok, true); assert.equal(ok.value.readBack, true);
});
test('H1 notes-empty: the refusal is no-document after a whole walk, with its numbers and the shared line (rule 22)', async () => {
  const t = twins('notes-empty');
  const r = await run(t.handsExecutor, 'acquire', { ...acq });
  assert.equal(r.ok, false); assert.equal(r.details.ready, 'no-document'); assert.equal(r.details.cutShort, false); assert.ok(r.details.visited > 0); assert.equal(r.details.textAreas, 0); assert.equal(r.details.places, 0);
  assert.equal(r.message, handsNotReadyLine('no-document', 'TextEdit')); assert.equal(t.handsExecutor.lease, null);
});
test('H1 notes-huge: the refusal is walk-out-of-time with its numbers, never no-document', async () => {
  const t = twins('notes-huge');
  const r = await run(t.handsExecutor, 'acquire', { ...acq });
  assert.equal(r.ok, false); assert.equal(r.details.ready, 'walk-out-of-time'); assert.equal(r.details.cutShort, true); assert.equal(r.details.visited, PLACES_WALK.maxElements); assert.equal(r.details.textAreas, 0);
  assert.equal(r.message, handsNotReadyLine('walk-out-of-time', 'TextEdit'));
});
test('H1 the Swift walk\'s bounds equal PLACES_WALK, it goes level by level, and the quick look is gone', () => {
  const front = read('HandsFront.swift'), exec = read('HandsExecutor.swift'), rules = read('HandsRules.swift');
  assert.equal(PLACES_WALK.maxElements, 1500); assert.ok(Object.isFrozen(PLACES_WALK));
  assert.match(front, new RegExp(`brokerNowMs\\(\\) - started >= ${String(PLACES_WALK.maxMs).replace(/(\d)(?=(\d{3})$)/, '$1_')} \\{ cut = true; byTime = true; break walking \\}`));
  assert.match(front, new RegExp(`if seen >= ${String(PLACES_WALK.maxElements).replace(/(\d)(?=(\d{3})$)/, '$1_')} \\{ cut = true; break walking \\}`));
  assert.match(front, new RegExp(`while !level\\.isEmpty && depth < ${PLACES_WALK.maxDepth}\\b`));
  assert.match(front, new RegExp(`\\.prefix\\(${PLACES_WALK.maxChildren}\\)`));
  assert.match(rules, new RegExp(`let handsTypingPlacesMax = ${PLACES_WALK.placesMax}\\b`));
  assert.match(front, /if out\.count > handsTypingPlacesMax \{ break walking \}/);
  assert.match(front, /if role == "AXTextArea" \{ areas \+= 1 \}/); assert.match(front, /var hasDocument: Bool \{ textAreas > 0 \|\| !places\.isEmpty \}/);
  assert.ok(!front.includes('handsHasDocument') && !exec.includes('handsHasDocument'), 'the 400-element quick look is removed');
  assert.match(front, /ready\.why = walk\.cutShort \? "walk-out-of-time" : "no-document"/, 'no-document only from a whole walk');
  assert.match(front, /brokerNowMs\(\) - lastWalkAt >= 500/, 'the early end reads the walk at most twice a second');
  assert.match(front, /if !walk\.cutShort && !walk\.hasDocument \{ ready\.role = f\.role; ready\.why = f\.why; break \}/);
  assert.match(exec, /"textAreas"|walk\.numbers|\.numbers/, 'the executor\'s refusal numbers carry the walk\'s');
});
