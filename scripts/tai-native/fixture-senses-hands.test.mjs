// v6.8.8.8 session 9 (Gates H1, H2; rule 22): the stand-in twins `hands` (readFront) and `handsExecutor` (app-typing scope) answer as
// HandsFront.swift and HandsExecutor.swift do, on a made-up desktop, and obey the ledger and hands-acts.mjs. No Mac, no clock, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSensesTwins } from './fixture-senses.mjs';
import { NATIVE_OPERATIONS } from './native-operations.mjs';
import { HANDS_TYPE_STEP_MAX_CHARS, HANDS_READ_MAX_CHARS, HANDS_READ_CONTROLS_MAX, handsPlacesLine, HANDS_CURABLE_CODES } from './hands-acts.mjs';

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
test('H2 no-insertion refuses the lease with NOT_READY_FOR_TEXT (was AX_ACTION_REFUSED before v6.8.8.9 s5)', async () => {
  const t = twins('no-insertion');
  const a = await run(t.handsExecutor, 'acquire', { ...acq });
  assert.equal(a.ok, false); assert.equal(a.details.failure, 'NOT_READY_FOR_TEXT'); assert.equal(t.handsExecutor.lease, null);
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

// v6.8.8.8 session 9A (B1 to B7): hands.target, the read's new fields, LocAI's own page passed over, and acquire bound to a pid.
const OWN = { origin: 'http://localhost:5173', title: 'LocAI Studio' };
test('S9A B6 hands.target: answers pid (desktop index + 100), bundleId, name, skippedOwn false, foundBy', async () => {
  const t = twins();
  const r = await run(t.hands, 'target', { own: {}, neverTouch: [], pausedSeeds: [] });
  assert.equal(r.ok, true); assert.equal(r.value.name, 'TextEdit'); assert.equal(r.value.bundleId, 'com.apple.TextEdit'); assert.equal(r.value.pid, 100);
  assert.equal(r.value.skippedOwn, false); assert.equal(typeof r.value.foundBy, 'string');
  assert.equal((await run(t.hands, 'target', { app: 'Notes' })).value.pid, 101);
});
test('S9A B6 hands.target names an app by the one name rule ("text edit" is TextEdit) and refuses an unknown one', async () => {
  const t = twins();
  assert.equal((await run(t.hands, 'target', { app: 'text edit' })).value.name, 'TextEdit');
  assert.equal((await run(t.hands, 'target', { app: 'chrome' })).value.name, 'Google Chrome');
  const none = await run(t.hands, 'target', { app: 'No Such App' });
  assert.equal(none.ok, false); assert.equal(none.code, 'no-app');
});
test('S9A B7 hands.target: never-touch by bundle id; a paused seed no longer holds', async () => {
  const t = twins();
  assert.equal((await run(t.hands, 'target', { app: 'Terminal' })).code, 'never-touch');
  assert.equal((await run(t.hands, 'target', { app: 'Notes', neverTouch: ['com.apple.Notes'] })).code, 'never-touch');
  const paused = await run(t.hands, 'target', { app: 'Terminal', pausedSeeds: ['com.apple.Terminal'] });
  assert.equal(paused.ok, true); assert.equal(paused.value.bundleId, 'com.apple.Terminal');
});
test('S9A B7 readFront: Terminal with pausedSeeds [com.apple.Terminal] is read; without it, refused', async () => {
  const t = twins('front-terminal');
  assert.equal((await run(t.hands, 'readFront', {})).code, 'never-touch');
  const r = await run(t.hands, 'readFront', { pausedSeeds: ['com.apple.Terminal'] });
  assert.equal(r.ok, true); assert.equal(r.value.app, 'Terminal'); assert.equal(r.value.text, 'made-up shell text');
});
test('S9A B1 front-locai-page: LocAI\'s page is passed over only when the call says what it is; target and readFront agree', async () => {
  const t = twins('front-locai-page');
  for (const own of [{ origin: OWN.origin }, { title: OWN.title }, OWN]) {
    const tg = await run(t.hands, 'target', { own });
    assert.equal(tg.ok, true); assert.equal(tg.value.name, 'TextEdit'); assert.equal(tg.value.skippedOwn, true);
    const rd = await run(t.hands, 'readFront', { own });
    assert.equal(rd.value.app, 'TextEdit'); assert.equal(rd.value.skippedOwn, true);
  }
  for (const own of [undefined, {}, { origin: '', title: '' }]) {
    const rd = await run(t.hands, 'readFront', own === undefined ? {} : { own });
    assert.equal(rd.value.app, 'Google Chrome', 'LocAI\'s page is read when the call does not say what it is'); assert.equal(rd.value.skippedOwn, false);
  }
});
test('S9A B1 front-locai-only: with nothing behind LocAI\'s page the read fails own-only; with no own named it is read', async () => {
  const t = twins('front-locai-only');
  const r = await run(t.hands, 'readFront', { own: OWN });
  assert.equal(r.ok, false); assert.equal(r.code, 'own-only'); assert.equal(r.message, 'Switch to the window you want me to read.');
  assert.equal((await run(t.hands, 'target', { own: OWN })).code, 'own-only');
  assert.equal((await run(t.hands, 'readFront', {})).ok, true);
  assert.equal((await run(t.hands, 'readFront', { app: 'Notes', own: OWN })).value.app, 'Notes', 'a named app is still found');
});
test('S9A B3 readFront in Chrome: a made-up title line then the page, with the browser, pageChars, chromeChars and readMaxChars', async () => {
  const t = twins('front-chrome');
  const r = await run(t.hands, 'readFront', {});
  assert.equal(r.ok, true); assert.equal(r.value.app, 'Google Chrome'); assert.equal(r.value.browser, true);
  const [title, ...rest] = r.value.text.split('\n'), page = rest.join('\n');
  assert.equal(title, 'Harbour Lights (made-up title)');
  assert.match(page, /^Made-up page: Harbour Lights ferry times/);
  assert.equal(r.value.pageChars, page.length); assert.equal(r.value.chromeChars, 64); assert.equal(r.value.chars, r.value.text.length);
  assert.equal(r.value.readMaxChars, HANDS_READ_MAX_CHARS); assert.equal(r.value.foundBy, 'launch-services'); assert.equal(r.value.skippedOwn, false);
});
test('S9A B3 readFront in a non-browser app: no title line, browser false, pageChars and chromeChars 0', async () => {
  const r = await run(twins().hands, 'readFront', {});
  assert.equal(r.value.browser, false); assert.equal(r.value.pageChars, 0); assert.equal(r.value.chromeChars, 0); assert.ok(r.value.text.startsWith('Made-up note'));
  assert.equal(r.value.readMaxChars, HANDS_READ_MAX_CHARS);
});
test('S9A B6 acquire by pid: the lease is the app the pid names, and its target is app-<pid>', async () => {
  const t = twins();
  const tg = (await run(t.hands, 'target', { app: 'Notes' })).value;
  const l = await run(t.handsExecutor, 'acquire', { ...acq, pid: tg.pid, bundleId: tg.bundleId });
  assert.equal(l.ok, true); assert.equal(l.value.app, 'Notes'); assert.equal(l.value.target, `app-${tg.pid}`);
});
test('S9A B6 acquire with a different bundleId than the pid\'s app: stale-observation STALE_OBSERVATION, no lease', async () => {
  const t = twins();
  const l = await run(t.handsExecutor, 'acquire', { ...acq, pid: 100, bundleId: 'com.apple.Notes' });
  assert.equal(l.ok, false); assert.equal(l.code, 'stale-observation'); assert.equal(l.details.failure, 'STALE_OBSERVATION'); assert.equal(t.handsExecutor.lease, null);
});
test('S9A B6 acquire with a pid that is not running is refused', async () => {
  const t = twins();
  const l = await run(t.handsExecutor, 'acquire', { ...acq, pid: 999 });
  assert.equal(l.ok, false); assert.equal(t.handsExecutor.lease, null);
});
test('S9A B7 acquire: Terminal by pid is refused unless its seed is paused', async () => {
  const t = twins();
  assert.equal((await run(t.handsExecutor, 'acquire', { ...acq, pid: 103 })).ok, false);
  const p = await run(t.handsExecutor, 'acquire', { ...acq, pid: 103, pausedSeeds: ['com.apple.Terminal'] });
  assert.equal(p.ok, true); assert.equal(p.value.app, 'Terminal');
});
test('S9A B6 acquire answers front, frontBy, and readyWaitMs 120, or 300 after an open', async () => {
  const t = twins();
  const a = (await run(t.handsExecutor, 'acquire', { ...acq })).value;
  assert.equal(a.front, true); assert.equal(typeof a.frontBy, 'string'); assert.equal(a.readyWaitMs, 120);
  await run(t.handsExecutor, 'release', { leaseId: a.leaseId });
  const b = (await run(t.handsExecutor, 'acquire', { ...acq, afterOpen: true })).value;
  assert.equal(b.readyWaitMs, 300);
});
test('S9A B6 acquire with no pid reads the window she would read; a skipped LocAI page needs own to be said', async () => {
  const t = twins('front-locai-page');
  const l = await run(t.handsExecutor, 'acquire', { ...acq, own: OWN });
  assert.equal(l.ok, true); assert.equal(l.value.app, 'TextEdit');
});
test('S9A B4 behave no-document: acquire is refused with the one rule\'s line for no-document (v6.8.8.9 s6 H2: it no longer tells him to make one)', async () => {
  const t = twins('no-document');
  const a = await run(t.handsExecutor, 'acquire', { ...acq });
  assert.equal(a.ok, false); assert.equal(a.message, handsNotReadyLine('no-document', 'TextEdit')); assert.equal(a.message, 'TextEdit has no document open.'); assert.doesNotMatch(a.message, /make a new one|ask again/i); assert.equal(t.handsExecutor.lease, null);
  // v6.8.8.8 s10: the panel is TextEdit's own (File › New or New Document makes a document), so another app is not refused for it.
  assert.equal((await run(t.handsExecutor, 'acquire', { ...acq, pid: 101 })).ok, true, 'Notes has its own note');
});

// v6.8.8.8 session 10 (Gates H2 to H4; rule 22): the stand-in's app-press scope obeys hands-acts.mjs and answers as HandsExecutor.swift does.
const pacq = { purpose: 'app-press', target: '', taskId: 't', taskRevision: 0 };
const press = (lease, n, control, extra = {}) => ({ purpose: 'app-press', target: lease.target, taskId: 't', taskRevision: 0, leaseId: lease.leaseId, actionId: `press-${n}`, intentRef: `press-${n}`, control, ...extra });
const pressed = async (t, control, n = 1, extra = {}, acquire = {}) => { const a = await run(t.handsExecutor, 'acquire', { ...pacq, ...acquire }); assert.equal(a.ok, true, a.message); return run(t.handsExecutor, 'press', press(a.value, n, control, extra)); };

test('S10 manifest and availability say the app acts: type and press', async () => {
  const t = twins();
  assert.deepEqual(t.handsExecutor.manifest().appActs, ['type', 'press']);
  assert.ok(NATIVE_OPERATIONS.handsExecutor.includes('press'));
  assert.deepEqual((await run(t.handsExecutor, 'availability', {})).value.appActs, ['type', 'press']);
});
test('S10 H2 no-document: "File › New" is pressed, opens a document, and typing in TextEdit then succeeds', async () => {
  const t = twins('no-document');
  assert.equal((await run(t.handsExecutor, 'acquire', { ...acq })).ok, false, 'typing is refused while no document is open');
  const r = await pressed(t, 'File › New');
  assert.equal(r.ok, true, r.message);
  assert.equal(r.value.pressed, true); assert.equal(r.value.front.newWindow, true); assert.equal(r.value.front.textReady, true); assert.equal(r.value.app, 'TextEdit');
  await run(t.handsExecutor, 'release', {});
  const typing = await run(t.handsExecutor, 'acquire', { ...acq });
  assert.equal(typing.ok, true, 'a document is open now');
  assert.equal((await run(t.handsExecutor, 'insert', ins(typing.value, 1, 'a made-up line'))).value.readBack, true);
});
test('S10 H2 no-document: "New Document" (a panel button) is pressed; "File > New" with another separator is the same path', async () => {
  const r = await pressed(twins('no-document'), 'New Document');
  assert.equal(r.ok, true, r.message); assert.equal(r.value.pressed, true); assert.equal(r.value.role, 'AXButton'); assert.equal(r.value.front.newWindow, true);
  const m = await pressed(twins(), 'File -> New');
  assert.equal(m.ok, true, m.message); assert.equal(m.value.path, 'File › New'); assert.equal(m.value.role, 'AXMenuItem');
});
test('S10 H4 Chrome: "Send" is refused without its own card, and pressed with it (category send)', async () => {
  const t = twins('front-chrome');
  const no = await pressed(t, 'Send');
  assert.equal(no.ok, false); assert.match(no.message, /own card/);
  await run(t.handsExecutor, 'release', {});
  const yes = await pressed(t, 'Send', 2, { card: true });
  assert.equal(yes.ok, true, yes.message); assert.equal(yes.value.pressed, true); assert.equal(yes.value.category, 'send');
});
test('S10 H4 Chrome: "Pay Now" is refused even with a card: paying and buying stay with him', async () => {
  const r = await pressed(twins('front-chrome'), 'Pay Now', 1, { card: true });
  assert.equal(r.ok, false); assert.match(r.message, /paying and buying/);
});
test('S10 H2 Chrome: two buttons of one name are CONTROL_AMBIGUOUS, both named in her line and not in the diagnostics', async () => {
  const r = await pressed(twins('front-chrome'), 'Archive');
  assert.equal(r.ok, false); assert.equal(r.details.failure, 'CONTROL_AMBIGUOUS');
  assert.match(r.message, /Archive; Archive/);
  assert.deepEqual(Object.keys(r.details).sort(), ['failure', 'matches', 'named']);
  assert.ok(!JSON.stringify(r.details).includes('Archive'), 'the diagnostics hold no name');
});
test('S10 H2 a name that matches nothing is CONTROL_NOT_FOUND and names what is there', async () => {
  const r = await pressed(twins('front-chrome'), 'Teleport');
  assert.equal(r.ok, false); assert.equal(r.details.failure, 'CONTROL_NOT_FOUND'); assert.match(r.message, /Found: /);
  assert.ok(!JSON.stringify(r.details).includes('Next'));
});
test('S10 H4 front-sensitive: an app-press acquire is refused SENSITIVE_FIELD and no lease is held', async () => {
  const t = twins('front-sensitive');
  const a = await run(t.handsExecutor, 'acquire', { ...pacq });
  assert.equal(a.ok, false); assert.equal(a.details.failure, 'SENSITIVE_FIELD'); assert.equal(t.handsExecutor.lease, null);
});
test('S10 H2 a press lease cannot insert, a typing lease cannot press, a used action id is refused, owner input pauses', async () => {
  const t = twins();
  const p = await run(t.handsExecutor, 'acquire', { ...pacq });
  assert.equal((await run(t.handsExecutor, 'insert', ins(p.value, 1, 'text'))).ok, false, 'a press lease cannot insert');
  const first = await run(t.handsExecutor, 'press', press(p.value, 1, 'File › Close'));
  assert.equal(first.ok, true, first.message);
  const again = await run(t.handsExecutor, 'press', press(p.value, 1, 'File › Close'));
  assert.equal(again.ok, false, 'a used action id'); assert.equal(again.details.failure, 'AX_ACTION_REFUSED');
  await run(t.handsExecutor, 'release', {});
  const ty = await run(t.handsExecutor, 'acquire', { ...acq });
  assert.equal((await run(t.handsExecutor, 'press', press(ty.value, 2, 'File › Close'))).ok, false, 'a typing lease cannot press');
  const owner = await pressed(twins('owner-input'), 'File › Close');
  assert.equal(owner.ok, false); assert.equal(owner.details.failure, 'OWNER_INPUT_PAUSE');
});
test('S10 H3 readFront returns controls (at most HANDS_READ_CONTROLS_MAX), and target returns the window', async () => {
  const t = twins('front-chrome');
  const f = await run(t.hands, 'readFront', {});
  assert.ok(Array.isArray(f.value.controls) && f.value.controls.length <= HANDS_READ_CONTROLS_MAX);
  assert.deepEqual(f.value.controls, ['Send', 'Pay Now', 'Archive', 'Next'], 'a name once');
  assert.equal(f.value.controlsMax, HANDS_READ_CONTROLS_MAX);
  const tg = await run(t.hands, 'target', {});
  assert.equal(tg.ok, true); assert.equal(typeof tg.value.window, 'string'); assert.ok(tg.value.window.length > 0);
  assert.deepEqual((await run(twins().hands, 'readFront', {})).value.controls, [], 'TextEdit with a document shows no buttons');
});

// v6.8.8.8 session 10Z (F1, F2): behave no-window, focus-elsewhere and two-places answer as HandsFront.swift and HandsExecutor.swift do now.
test('S10Z F1 no-window: hands.target binds TextEdit only for a press; typing, reading and a typing lease are refused "has no window open"', async () => {
  const t = twins('no-window');
  const bare = await run(t.hands, 'target', { app: 'TextEdit' });
  assert.equal(bare.ok, false); assert.equal(bare.code, 'no-window'); assert.match(bare.message, /TextEdit has no window open\./);
  const press = await run(t.hands, 'target', { app: 'TextEdit', act: 'press' });
  assert.equal(press.ok, true, press.message); assert.equal(press.value.bundleId, 'com.apple.TextEdit');
  assert.equal((await run(t.hands, 'readFront', { app: 'TextEdit' })).ok, false, 'a read is not a press');
  const typing = await run(t.handsExecutor, 'acquire', { ...acq, app: 'TextEdit' });
  assert.equal(typing.ok, false); assert.match(typing.message, /TextEdit has no window open\./); assert.equal(t.handsExecutor.lease, null);
});
test('S10Z F1 no-window: a press lease is granted with window false; only menus match; File › New opens a window and a document, then typing is leased', async () => {
  const t = twins('no-window');
  const l = await run(t.handsExecutor, 'acquire', { ...pacq, app: 'TextEdit' });
  assert.equal(l.ok, true, l.message); assert.equal(l.value.window, false); assert.equal(l.value.placedCursor, false);
  const button = await run(t.handsExecutor, 'press', press(l.value, 1, 'New Document'));
  assert.equal(button.ok, false, 'a button is not found with no window'); assert.equal(button.details.failure, 'CONTROL_NOT_FOUND');
  const menu = await run(t.handsExecutor, 'press', press(l.value, 2, 'File › New'));
  assert.equal(menu.ok, true, menu.message); assert.equal(menu.value.front.newWindow, true);
  await run(t.handsExecutor, 'release', {});
  const after = await run(t.handsExecutor, 'acquire', { ...acq, app: 'TextEdit' });
  assert.equal(after.ok, true, after.message); assert.equal(after.value.window, true);
});
test('S10Z F2 focus-elsewhere: one place, the acquire is granted with placedCursor true; two-places: refused with handsPlacesLine(2, app), nothing leased', async () => {
  const one = await run(twins('focus-elsewhere').handsExecutor, 'acquire', { ...acq, app: 'TextEdit' });
  assert.equal(one.ok, true, one.message); assert.equal(one.value.placedCursor, true);
  assert.equal((await run(twins().handsExecutor, 'acquire', { ...acq, app: 'TextEdit' })).value.placedCursor, false, 'the focus already in a field: no cursor placed');
  const t = twins('two-places');
  const two = await run(t.handsExecutor, 'acquire', { ...acq, app: 'TextEdit' });
  assert.equal(two.ok, false); assert.equal(two.message, handsPlacesLine(2, 'TextEdit')); assert.equal(t.handsExecutor.lease, null);
  assert.equal(two.message.match(/Nothing was typed\./g).length, 1);
  const pressing = await run(twins('two-places').handsExecutor, 'acquire', { ...pacq, app: 'TextEdit' });
  assert.equal(pressing.ok, true, 'places are for typing: a press lease is not refused for them');
});

// v6.8.8.9 s5 (Gate H, rule 22): the typing refusal carries the readiness code and the walk's counts, as the executor does.
import { HANDS_READY_CODES, handsNotReadyLine } from './hands-acts.mjs';
test('H5 no-insertion: NOT_READY_FOR_TEXT, ready no-place, her line says there was nowhere to type', async () => {
  const t = twins('no-insertion');
  const a = await run(t.handsExecutor, 'acquire', { ...acq, app: 'Notes' });
  assert.equal(a.ok, false); assert.equal(t.handsExecutor.lease, null);
  assert.equal(a.details.failure, 'NOT_READY_FOR_TEXT'); assert.equal(a.details.ready, 'no-place'); assert.equal(a.details.places, 0);
  assert.equal(a.message, handsNotReadyLine('no-place', 'Notes')); assert.match(a.message, /nowhere to type/);
  assert.ok(HANDS_READY_CODES.includes(a.details.ready));
});
test('H5 walk-out-of-time: ready walk-out-of-time, cut short by time, and the ran-out-of-time line', async () => {
  const t = twins('walk-out-of-time');
  const a = await run(t.handsExecutor, 'acquire', { ...acq, app: 'Notes' });
  assert.equal(a.ok, false);
  assert.equal(a.details.failure, 'NOT_READY_FOR_TEXT'); assert.equal(a.details.ready, 'walk-out-of-time'); assert.equal(a.details.cutShort, true); assert.equal(a.details.byTime, true);
  assert.equal(a.message, 'I ran out of time looking for where to type in Notes.');
});
test('H5 two places: ready places-many, with the count, and her places line', async () => {
  const t = twins('two-places');
  const a = await run(t.handsExecutor, 'acquire', { ...acq, app: 'Notes' });
  assert.equal(a.ok, false); assert.equal(a.details.ready, 'places-many'); assert.equal(a.details.places, 2); assert.equal(a.details.failure, 'NOT_READY_FOR_TEXT');
  assert.match(a.message, /2 places to type/);
});
test('H5 every ready code the stand-in sends is one of HANDS_READY_CODES, and the details carry numbers only', async () => {
  for (const b of ['no-insertion', 'walk-out-of-time', 'two-places']) {
    const a = await run(twins(b).handsExecutor, 'acquire', { ...acq, app: 'Notes' });
    assert.ok(HANDS_READY_CODES.includes(a.details.ready), b);
    for (const k of ['places', 'visited', 'walkMs', 'waitedMs']) assert.equal(typeof a.details[k], 'number', `${b} ${k}`);
    for (const k of ['cutShort', 'byTime']) assert.equal(typeof a.details[k], 'boolean', `${b} ${k}`);
  }
});

// v6.8.8.9 session 6, Gate H (rule 22): the stand-in refuses as the executor does, with the code and the line from hands-acts.mjs, and obeys the one value write.
test('H2 (s6) no-document and no-window refuse with NOT_READY_FOR_TEXT, a ready code the page may hand back, and the one rule\'s line', async () => {
  for (const behave of ['no-document', 'no-window']) {
    const t = twins(behave), a = await run(t.handsExecutor, 'acquire', { ...acq }), code = a.details?.ready;   // no-window also has no document, and the stand-in's TextEdit answers for the document first
    assert.equal(a.ok, false, behave); assert.equal(a.details.failure, 'NOT_READY_FOR_TEXT', behave); assert.equal(a.details.ready, code, behave);
    assert.ok(HANDS_READY_CODES.includes(a.details.ready) && HANDS_CURABLE_CODES.includes(a.details.ready), `${code} is a ready code she can cure`);
    assert.equal(a.message, handsNotReadyLine(code, 'TextEdit'), `${behave}: its line is the rule's, equal`);
    assert.equal(typeof a.details.places, 'number', 'the walk\'s counts are numbers');
  }
  for (const code of ['sensitive-field', 'dialog', 'places-many']) assert.ok(!HANDS_CURABLE_CODES.includes(code), `${code} is never sent back`);
});
test('H4 (s6) behave page-discards-insert: the insertion is discarded, ONE value write is made, and the read-back decides (it holds)', async () => {
  const t = twins('page-discards-insert');
  const l = (await run(t.handsExecutor, 'acquire', { ...acq })).value;
  const before = (await run(t.hands, 'readFront', {})).value.text;
  const r = await run(t.handsExecutor, 'insert', ins(l, 1, ' made-up words'));
  assert.equal(r.ok, true); assert.equal(r.value.valueWrite, true); assert.equal(r.value.valueWriteAxCode, 0); assert.equal(r.value.valueWriteReadBack, true);
  assert.equal(r.value.readBack, true); assert.equal(r.value.outcome, 'done');
  const after = (await run(t.hands, 'readFront', {})).value.text;
  assert.equal(after, `${before} made-up words`, 'the text is in the page once, not twice');
});
test('H4 (s6) behave page-refuses-text: it takes neither the insertion nor the one value write: not read back, uncertain, nothing in the page', async () => {
  const t = twins('page-refuses-text');
  const l = (await run(t.handsExecutor, 'acquire', { ...acq })).value;
  const before = (await run(t.hands, 'readFront', {})).value.text;
  const r = await run(t.handsExecutor, 'insert', ins(l, 1, ' made-up words'));
  assert.equal(r.ok, true); assert.equal(r.value.valueWrite, true); assert.equal(r.value.valueWriteReadBack, false);
  assert.equal(r.value.readBack, false); assert.equal(r.value.outcome, 'uncertain');
  assert.equal((await run(t.hands, 'readFront', {})).value.text, before);
});
test('H4 (s6) an insertion that holds makes no value write at all', async () => {
  const t = twins(), l = (await run(t.handsExecutor, 'acquire', { ...acq })).value, r = await run(t.handsExecutor, 'insert', ins(l, 1, ' plain'));
  assert.equal(r.value.readBack, true); for (const k of ['valueWrite', 'valueWriteAxCode', 'valueWriteReadBack']) assert.equal(k in r.value, false, k);
});
