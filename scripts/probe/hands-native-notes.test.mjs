// v6.8.8.9 session 6, Gate H5: the native Notes step of stage hands-front, run against a stand-in launcher (fetchImpl) and a stand-in shell (run).
// Not run when he answers n (nothing is made); the practice note is named as LocAI's; the probe never deletes; the metrics are numbers and booleans
// only and fewer than 64 (receipt.mjs MAX_METRICS). No Mac, no network, no model. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run, makeNoteScript, PRACTICE_NOTE, NATIVE_LINE, NOTES } from './probes/hands-native-notes.mjs';
import { sanitizeResult } from './receipt.mjs';

const resultOf = r => new Response(JSON.stringify({ t: 'result', result: r }) + '\n', { status: 200 });
const errorOf = (code, message) => new Response(JSON.stringify({ t: 'error', code, message }) + '\n', { status: 200 });
function world(o = {}) {
  const log = { calls: [], cmds: [], inserted: [], grants: [] };
  const fetchImpl = async (url, init) => {
    if (o.down) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
    const path = new URL(url).pathname, b = init?.body ? JSON.parse(init.body) : {};
    if (path === '/tai/native/capabilities') return Response.json({ apps: { senses: { state: 'ready', modules: [] } } });
    if (path === '/tai/native/consent/grant') { log.grants.push(b); return Response.json({ consentRef: `ref-${log.grants.length}` }); }
    log.calls.push(`${b.module}.${b.op}`);
    if (b.module === 'hands' && b.op === 'availability') return resultOf({ permission: o.permission ?? 'granted' });
    if (b.module === 'hands' && b.op === 'target') return resultOf({ bundleId: NOTES, pid: 777 });
    if (b.module === 'handsExecutor' && b.op === 'acquire') return resultOf({ target: 't', leaseId: 'l', placedCursor: true, role: 'AXTextArea' });
    if (b.module === 'handsExecutor' && b.op === 'insert') { log.inserted.push(b.args.value); return resultOf({ attempted: true, readBack: o.readBack ?? true, readBackTries: 1, axCode: 0 }); }
    if (b.module === 'handsExecutor' && b.op === 'release') return resultOf({ released: true });
    return errorOf('UNKNOWN', `${b.module}.${b.op}`);
  };
  const out = []; let asked = 0;
  const ctx = { fetchImpl, out: { write: t => out.push(String(t)) }, run: async (cmd, args) => { log.cmds.push([cmd, ...args]); return { ok: o.noteMade ?? true, out: '' }; },
    ...(o.answer === undefined ? {} : { ask: async () => { asked += 1; return o.answer; } }) };
  return { ctx, log, out, asked: () => asked };
}

test('H5 the practice note is named as LocAI\'s and the AppleScript makes and shows it and deletes nothing', () => {
  const lines = makeNoteScript(), whole = lines.join('\n');
  assert.match(PRACTICE_NOTE, /LocAI/); assert.ok(whole.includes(JSON.stringify(PRACTICE_NOTE)), 'the note carries the practice name');
  assert.doesNotMatch(whole, /delete|remove|quit/i, 'the probe never deletes');
  assert.match(makeNoteScript('Another name').join('\n'), /Another name/);
});
test('H5 a step needs his word: no ask is not run, and n makes nothing and types nothing', async () => {
  const none = world({}); assert.deepEqual(await run(none.ctx), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
  const no = world({ answer: 'n' }); const r = await run(no.ctx);
  assert.equal(r.status, 'not-run'); assert.equal(r.code, 'OWNER_SKIPPED_OR_NEVER_TOUCH'); assert.equal(no.asked(), 1);
  assert.deepEqual(no.log.cmds, [], 'nothing was made in Notes'); assert.ok(!no.log.calls.some(c => c.startsWith('handsExecutor')), 'no lease, no typing'); assert.equal(no.log.grants.length, 0);
});
test('H5 not run when LocAI is not running or Accessibility is not granted', async () => {
  assert.deepEqual(await run(world({ down: true }).ctx), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  assert.deepEqual(await run(world({ permission: 'denied', answer: 'y' }).ctx), { status: 'not-run', code: 'ACCESSIBILITY_NOT_GRANTED' });
});
test('H5 a note that could not be made is not run and types nothing', async () => {
  const w = world({ answer: 'y', noteMade: false }), r = await run(w.ctx);
  assert.equal(r.status, 'not-run'); assert.equal(r.code, 'NOTES_NOTE_NOT_MADE'); assert.ok(!w.log.calls.some(c => c.startsWith('handsExecutor')));
});
test('H5 y: the note is made by the probe, she types one made-up line, it reads back; numbers and booleans only, fewer than 64, and the delete is left to him', async () => {
  const w = world({ answer: 'y' }), r = await run(w.ctx);
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'NOTES_NATIVE_TYPED');
  assert.equal(w.log.cmds.length, 1, 'one shell command: making the note'); assert.equal(w.log.cmds[0][0], 'osascript'); assert.ok(w.log.cmds[0].join(' ').includes(PRACTICE_NOTE));
  assert.deepEqual(w.log.inserted, [NATIVE_LINE], 'exactly one made-up line went in');
  assert.ok(w.log.calls.includes('handsExecutor.release'), 'the lease was released');
  assert.ok(w.log.grants.every(g => g.capability === 'hands-app-type'), 'only the typing grant; nothing for a delete or a press');
  const m = r.metrics; assert.equal(m.notesNativeMade, true); assert.equal(m.notesNativeBound, true); assert.equal(m.notesNativePlaced, true); assert.equal(m.notesNativeTyped, true);
  for (const [k, v] of Object.entries(m)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/); assert.ok(typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)), k); }
  assert.ok(Object.keys(m).length < 64, `${Object.keys(m).length} metrics`);
  assert.deepEqual(Object.keys(sanitizeResult('hands-native-notes', r).metrics).sort(), Object.keys(m).sort());
  assert.ok(w.out.join('').includes(PRACTICE_NOTE) && /delete it yourself/.test(w.out.join('')), 'it names the note for him to delete');
  assert.ok(!JSON.stringify(r).includes(NATIVE_LINE), 'the typed line is not in the receipt');
});
test('H5 a read-back that never shows the text is a fail with its own code', async () => {
  const r = await run(world({ answer: 'yes', readBack: false }).ctx);
  assert.equal(r.status, 'fail'); assert.equal(r.code, 'NOTES_NATIVE_NOT_TYPED'); assert.equal(r.metrics.notesNativeTyped, false);
});
test('H5 the step is in stage hands-front, native in its name, and its title says no model and no private cloud', () => {
  const list = JSON.parse(readFileSync(new URL('./probe-list.json', import.meta.url), 'utf8'));
  const step = list.steps?.['hands-native-notes'] ?? Object.values(list).find(v => v && typeof v === 'object' && v['hands-native-notes'])?.['hands-native-notes'];
  assert.ok(step, 'the step is listed'); assert.equal(step.module, 'scripts/probe/probes/hands-native-notes.mjs'); assert.equal(step.platform, 'darwin');
  assert.match(step.title, /native/i); assert.match(step.title, /no model call/);
  const stages = JSON.stringify(list.stages ?? list); assert.match(stages, /"hands-front":\s*\[[^\]]*"hands-native-notes"/);
});

// v6.8.8.9 session 7, Gate H2: the step's own work is bounded at 60 s (it was 120), and the time its question waited for him is its own number.
test('H2 the step is bounded at 60 s and reports notesNativeTyWaitMs from the context when it has one (a number, not in the receipt otherwise)', async () => {
  const list = JSON.parse(readFileSync(new URL('./probe-list.json', import.meta.url), 'utf8'));
  const step = list.steps?.['hands-native-notes'] ?? Object.values(list).find(v => v && typeof v === 'object' && v['hands-native-notes'])?.['hands-native-notes'];
  assert.equal(step.timeoutSec, 60);
  const w = world({ answer: 'y' }); w.ctx.waitedForTyMs = () => 41234.4;
  const r = await run(w.ctx);
  assert.equal(r.status, 'pass'); assert.equal(r.metrics.notesNativeTyWaitMs, 41234); assert.equal(typeof r.metrics.notesNativeTyWaitMs, 'number');
  assert.equal(sanitizeResult('hands-native-notes', r).metrics.notesNativeTyWaitMs, 41234, 'it survives the receipt\'s sanitizer');
  assert.ok(Object.keys(r.metrics).length < 64);
  const none = await run(world({ answer: 'y' }).ctx);
  assert.equal('notesNativeTyWaitMs' in none.metrics, false, 'with no wait to read nothing is invented');
});
