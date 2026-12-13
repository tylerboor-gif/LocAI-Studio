// v6.8.8.8 session 9 (Gates H1, H2; rule 22): the stand-in twins `hands` (readFront) and `handsExecutor` (app-typing scope) answer as
// HandsFront.swift and HandsExecutor.swift do, on a made-up desktop, and obey the ledger and hands-acts.mjs. No Mac, no clock, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSensesTwins } from './fixture-senses.mjs';
import { NATIVE_OPERATIONS } from './native-operations.mjs';
import { HANDS_TYPE_STEP_MAX_CHARS } from './hands-acts.mjs';

const run = (twin, op, args = {}) => new Promise(resolve => twin.invoke({ op, args, finish: v => resolve({ ok: true, value: v }), fail: (code, message, cls, details) => resolve({ ok: false, code, message, cls, details }) }));
const twins = (...behave) => createSensesTwins({ behave: new Set(behave), now: () => Date.UTC(2031, 0, 6, 9) });
const acq = { purpose: 'app-typing', target: '', taskId: 't', taskRevision: 0 };
const ins = (lease, n, value, extra = {}) => ({ purpose: 'app-typing', target: lease.target, taskId: 't', taskRevision: 0, leaseId: lease.leaseId, actionId: `action-${n}`, intentRef: `action-${n}`, value, ...extra });

test('H1 manifests list exactly NATIVE_OPERATIONS for both twins', () => {
  const t = twins();
  assert.deepEqual(t.hands.manifest().operations, [...NATIVE_OPERATIONS.hands]);
  assert.deepEqual(t.handsExecutor.manifest().operations, [...NATIVE_OPERATIONS.handsExecutor]);
  assert.ok(NATIVE_OPERATIONS.hands.includes('readFront') && NATIVE_OPERATIONS.handsExecutor.includes('insert'));
});
test('H1 readFront reads the front app, and a named app', async () => {
  const t = twins();
  const f = await run(t.hands, 'readFront', {});
  assert.equal(f.ok, true); assert.equal(f.value.app, 'TextEdit'); assert.equal(f.value.bundleId, 'com.apple.TextEdit');
  assert.ok(f.value.text.length > 0 && f.value.chars === f.value.text.length); assert.equal(f.value.sensitiveOmitted, false); assert.equal(f.value.pixelsRetained, false); assert.equal(f.value.sourceDataTrusted, false);
  const n = await run(t.hands, 'readFront', { app: 'Notes' });
  assert.equal(n.value.app, 'Notes');
  const missing = await run(t.hands, 'readFront', { app: 'No Such App' });
  assert.equal(missing.ok, false); assert.equal(missing.code, 'no-app');
});
test('H1 Terminal in front is never touched by default; an added bundle id is refused too', async () => {
  const term = twins('front-terminal');
  const r = await run(term.hands, 'readFront', {});
  assert.equal(r.ok, false); assert.equal(r.code, 'never-touch');
  assert.equal((await run(term.hands, 'readFront', { app: 'Terminal' })).code, 'never-touch');
  const t = twins();
  const added = await run(t.hands, 'readFront', { app: 'Notes', neverTouch: ['COM.APPLE.NOTES'] });
  assert.equal(added.ok, false); assert.equal(added.code, 'never-touch');
  assert.equal((await run(t.hands, 'readFront', { app: 'Notes', neverTouch: ['com.example.other'] })).ok, true);
  const lease = await run(t.handsExecutor, 'acquire', { ...acq, app: 'Notes', neverTouch: ['com.apple.notes'] });
  assert.equal(lease.ok, false); assert.equal(t.handsExecutor.lease, null);
  assert.equal((await run(term.handsExecutor, 'acquire', { ...acq })).ok, false, 'no lease on Terminal');
});
test('H1 front-sensitive: sensitiveOmitted true, no picture read, and typing is refused with SENSITIVE_FIELD', async () => {
  const t = twins('front-sensitive');
  const r = await run(t.hands, 'readFront', {});
  assert.equal(r.ok, true); assert.equal(r.value.sensitiveOmitted, true); assert.equal(r.value.pictureRead, false);
  const a = await run(t.handsExecutor, 'acquire', { ...acq });
  assert.equal(a.ok, false); assert.equal(a.details.failure, 'SENSITIVE_FIELD'); assert.equal(t.handsExecutor.lease, null);
  const other = await run(t.hands, 'readFront', { app: 'Notes' });
  assert.equal(other.value.sensitiveOmitted, false, 'only the front window holds the password field');
});
test('H1 no-accessibility: reading and typing are refused', async () => {
  const t = twins('no-accessibility');
  const r = await run(t.hands, 'readFront', {});
  assert.equal(r.ok, false); assert.equal(r.code, 'accessibility'); assert.equal(r.cls, 'denied');
  const a = await run(t.handsExecutor, 'acquire', { ...acq });
  assert.equal(a.ok, false); assert.match(a.message, /Accessibility/);
});
test('H1 no-screen-recording: the text is read and the picture is not (pictureWhy screen-recording)', async () => {
  const r = await run(twins('no-screen-recording').hands, 'readFront', { app: 'Notes' });
  assert.equal(r.ok, true); assert.equal(r.value.pictureWhy, 'screen-recording'); assert.equal(r.value.pictureRead, false); assert.ok(r.value.text.length > 0);
  assert.equal((await run(twins().hands, 'readFront', { app: 'Notes' })).value.pictureWhy, 'read');
});
test('H2 acquire and two inserts: each is read back, and the text is in the app', async () => {
  const t = twins();
  const l = await run(t.handsExecutor, 'acquire', { ...acq, app: 'TextEdit' });
  assert.equal(l.ok, true); assert.equal(l.value.scope, 'app-window'); assert.equal(l.value.app, 'TextEdit'); assert.match(l.value.target, /^app-[0-9]+$/);
  const one = await run(t.handsExecutor, 'insert', ins(l.value, 1, ' First made-up line.'));
  assert.equal(one.ok, true); assert.equal(one.value.readBack, true); assert.equal(one.value.verified, true); assert.equal(one.value.outcome, 'done'); assert.equal(one.value.stepsLeft, 7);
  const two = await run(t.handsExecutor, 'insert', ins(l.value, 2, ' Second made-up line.'));
  assert.equal(two.ok, true); assert.equal(two.value.readBack, true); assert.equal(two.value.stepsLeft, 6);
  const back = await run(t.hands, 'readFront', {});
  assert.ok(back.value.text.endsWith(' First made-up line. Second made-up line.'));
});
test('H2 a reused actionId, a stale lease, a wrong intentRef and an over-long step are refused and type nothing', async () => {
  const t = twins();
  const l = (await run(t.handsExecutor, 'acquire', { ...acq })).value;
  assert.equal((await run(t.handsExecutor, 'insert', ins(l, 1, ' one'))).ok, true);
  const before = (await run(t.hands, 'readFront', {})).value.text;
  const reuse = await run(t.handsExecutor, 'insert', ins(l, 1, ' two'));
  assert.equal(reuse.ok, false); assert.equal(reuse.details.failure, 'AX_ACTION_REFUSED');
  assert.equal((await run(t.handsExecutor, 'insert', ins({ ...l, leaseId: 'lease-stale' }, 2, ' x'))).ok, false);
  assert.equal((await run(t.handsExecutor, 'insert', ins(l, 3, ' x', { intentRef: 'action-other' }))).code, 'policy', 'the ledger refuses it first');
  assert.equal((await run(t.handsExecutor, 'insert', ins(l, 4, 'x'.repeat(HANDS_TYPE_STEP_MAX_CHARS + 1)))).code, 'policy');
  assert.equal((await run(t.hands, 'readFront', {})).value.text, before);
});
test('H2 a card number is refused, wherever it sits in the text; a code on its own and an empty text are not typed', async () => {
  const t = twins();
  const l = (await run(t.handsExecutor, 'acquire', { ...acq })).value;
  const before = (await run(t.hands, 'readFront', {})).value.text;
  const card = await run(t.handsExecutor, 'insert', ins(l, 1, 'Pay with 4242 4242 4242 4242 today'));
  assert.equal(card.ok, false); assert.equal(card.details.failure, 'AX_ACTION_REFUSED'); assert.match(card.message, /card number/);
  const code = await run(t.handsExecutor, 'insert', ins(l, 2, '123456'));
  assert.equal(code.ok, false); assert.match(code.message, /one-time code/);
  assert.equal((await run(t.handsExecutor, 'insert', ins(l, 3, ''))).code, 'policy');
  assert.equal((await run(t.hands, 'readFront', {})).value.text, before);
  assert.equal((await run(t.handsExecutor, 'insert', ins(l, 4, ' fine'))).ok, true, 'a refused step does not spend the lease');
});
test('H2 owner-input: the first insert goes, the second fails OWNER_INPUT_PAUSE and ends the lease', async () => {
  const t = twins('owner-input');
  const l = (await run(t.handsExecutor, 'acquire', { ...acq })).value;
  assert.equal((await run(t.handsExecutor, 'insert', ins(l, 1, ' one'))).ok, true);
  const two = await run(t.handsExecutor, 'insert', ins(l, 2, ' two'));
  assert.equal(two.ok, false); assert.equal(two.details.failure, 'OWNER_INPUT_PAUSE'); assert.equal(t.handsExecutor.lease, null);
  assert.equal((await run(t.handsExecutor, 'insert', ins(l, 3, ' three'))).ok, false, 'nothing more is typed');
});
test('H2 no-insertion refuses the lease with AX_ACTION_REFUSED', async () => {
  const t = twins('no-insertion');
  const a = await run(t.handsExecutor, 'acquire', { ...acq });
  assert.equal(a.ok, false); assert.equal(a.details.failure, 'AX_ACTION_REFUSED'); assert.equal(t.handsExecutor.lease, null);
});
test('H2 read-back-misses: the step is attempted, readBack false, outcome uncertain, and the text is not in the app', async () => {
  const t = twins('read-back-misses');
  const l = (await run(t.handsExecutor, 'acquire', { ...acq })).value;
  const before = (await run(t.hands, 'readFront', {})).value.text;
  const r = await run(t.handsExecutor, 'insert', ins(l, 1, ' lost words'));
  assert.equal(r.ok, true); assert.equal(r.value.attempted, true); assert.equal(r.value.readBack, false); assert.equal(r.value.verified, false); assert.equal(r.value.outcome, 'uncertain');
  assert.equal((await run(t.hands, 'readFront', {})).value.text, before);
});
test('H2 release ends the lease; a second acquire needs the first released; an insert after release is refused', async () => {
  const t = twins();
  const l = (await run(t.handsExecutor, 'acquire', { ...acq })).value;
  assert.ok(t.handsExecutor.lease);
  assert.equal((await run(t.handsExecutor, 'acquire', { ...acq })).ok, false, 'one lease at a time');
  const rel = await run(t.handsExecutor, 'release', { leaseId: l.leaseId });
  assert.equal(rel.ok, true); assert.equal(t.handsExecutor.lease, null);
  assert.equal((await run(t.handsExecutor, 'insert', ins(l, 1, ' late'))).ok, false);
  assert.equal((await run(t.handsExecutor, 'acquire', { ...acq })).ok, true);
});
test('H2 the practice scope is not run here: a call without purpose app-typing is refused', async () => {
  const t = twins();
  const r = await run(t.handsExecutor, 'acquire', { target: 'window-42', taskId: 't', taskRevision: 0, document: 'http://127.0.0.1:5173/hands-native-simulation.html' });
  assert.equal(r.ok, false);
  assert.equal((await run(t.hands, 'inspect', { target: 'window-42' })).ok, false);
});
