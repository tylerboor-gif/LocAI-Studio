// v6.8.8.6 Gate V (V3) — probe stage `notify-0`: LocAI Senses asks for notification permission and posts one local notification.
// $0, no Mac, no launcher: notifyResult for every code path; run() against a fake launcher answering NDJSON frames and a scripted
// owner; the probe-list entry and stage; PROBE_KIT.md names every code the probe can return; the Linux twin (fixture-senses.mjs
// `notify`) in its three behaviours. The Swift module (NotifyModule.swift) is not built here (the stage's Mac run is its test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as notify from './probes/notify.mjs';
import { notifyResult, seenAnswer, run, NOTIFY_STATE, NOTIFY_ASK, NOTIFY_SEEN } from './probes/notify.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from './kit.mjs';
import { createSensesTwins } from '../tai-native/fixture-senses.mjs';

const granted = { before: 'not-determined', granted: true, after: 'granted', posted: true };
const r = (post, seen, status = { permission: 'not-determined' }) => notifyResult(status, post, seen);

test('notifyResult: posted and Ty saw it, did not, or was not sure', () => {
  assert.deepEqual(r(granted, true), { status: 'pass', code: 'NOTIFY_POSTED_AND_SHOWN', metrics: { permissionBefore: 1, permissionAfter: 2, granted: true, posted: true, shown: true } });
  assert.deepEqual(r(granted, false), { status: 'fail', code: 'NOTIFY_POSTED_NOT_SHOWN', metrics: { permissionBefore: 1, permissionAfter: 2, granted: true, posted: true, shown: false } });
  for (const unsure of [null, undefined]) { const x = r(granted, unsure); assert.deepEqual([x.status, x.code], ['pass', 'NOTIFY_POSTED_NOT_CONFIRMED']); assert.equal('shown' in x.metrics, false, 'no answer, no "shown"'); }
});

test('notifyResult: not posted, by why', () => {
  const x = r({ before: 'not-determined', granted: false, after: 'denied', posted: false, askError: 1 }, null);
  assert.deepEqual([x.status, x.code], ['fail', 'NOTIFY_PERMISSION_DENIED']); assert.equal(x.metrics.askError, 1); assert.equal(x.metrics.permissionAfter, 3);
  const already = r({ before: 'denied', granted: false, after: 'denied', posted: false }, null, { permission: 'denied' });
  assert.equal(already.code, 'NOTIFY_PERMISSION_DENIED'); assert.equal(already.metrics.permissionBefore, 3);
  const notAllowed = r({ before: 'not-determined', granted: false, after: 'not-determined', posted: false }, true);
  assert.deepEqual([notAllowed.status, notAllowed.code], ['fail', 'NOTIFY_NOT_ALLOWED']);
  const refused = r({ before: 'granted', granted: true, after: 'granted', posted: false, postError: 4 }, true);
  assert.deepEqual([refused.status, refused.code], ['fail', 'NOTIFY_POST_REFUSED']); assert.equal(refused.metrics.postError, 4); assert.equal('askError' in refused.metrics, false);
  assert.equal(refused.metrics.shown, undefined, 'Ty\'s answer is not used when nothing was posted');
});

test('notifyResult: permission words map to numbers; permissionBefore falls back to the status read; garbage is harmless', () => {
  assert.deepEqual(NOTIFY_STATE.provisional, 8); assert.deepEqual(NOTIFY_STATE.ephemeral, 9);
  assert.equal(r({ ...granted, before: undefined, after: 'provisional' }, true, { permission: 'granted' }).metrics.permissionBefore, 2);
  assert.equal(r({ ...granted, after: 'provisional' }, true).metrics.permissionAfter, 8); assert.equal(r({ ...granted, after: 'ephemeral' }, true).metrics.permissionAfter, 9);
  assert.equal(r({ ...granted, after: 'martian' }, true).metrics.permissionAfter, 0, 'an unknown word is unknown');
  const none = notifyResult(undefined, undefined, undefined);
  assert.deepEqual([none.status, none.code], ['fail', 'NOTIFY_NOT_ALLOWED']);
  assert.equal(r({ ...granted, askError: 'x', postError: NaN }, true).metrics.askError, undefined, 'only finite numbers are posted');
  for (const [, v] of Object.entries(r({ ...granted, askError: 2 }, true).metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean', 'numbers and booleans only');
});

/** A fake launcher: each call to /tai/native/invoke is answered, in order, with NDJSON frames. */
function launcher(answers) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body); calls.push({ url: String(url), op: body.op, module: body.module, app: body.app, deadlineMs: body.deadlineMs });
    const a = answers.shift();
    if (a instanceof Error) throw a;
    return { ok: a?.ok ?? true, text: async () => a.text };
  };
  return { fetchImpl, calls };
}
const frames = (...fs) => fs.map(f => JSON.stringify(f)).join('\n') + '\n';
const result = r => frames({ t: 'progress', note: 'working' }, { t: 'result', result: r });
const scripted = (...replies) => { const asked = []; return { ask: async q => { asked.push(q); return replies.shift(); }, asked }; };

test('run: status then post then Ty says it appeared', async () => {
  const L = launcher([{ text: result({ permission: 'not-determined' }) }, { text: result(granted) }]), o = scripted('y', 'yes');
  const out = await run({ fetchImpl: L.fetchImpl, ask: o.ask });
  assert.deepEqual([out.status, out.code], ['pass', 'NOTIFY_POSTED_AND_SHOWN']); assert.equal(out.metrics.permissionBefore, 1); assert.equal(out.metrics.permissionAfter, 2);
  assert.deepEqual(L.calls.map(c => [c.app, c.module, c.op]), [['senses', 'notify', 'status'], ['senses', 'notify', 'post']]);
  assert.equal(L.calls[1].deadlineMs, 60_000, 'the Allow prompt gets a minute');
  assert.deepEqual(o.asked, [NOTIFY_ASK, NOTIFY_SEEN]);
});
test('seenAnswer: y/yes true, n/no false, anything else unsure', () => {
  for (const a of ['y', 'Y', 'yes', ' YES ', 'Yes\n']) assert.equal(seenAnswer(a), true, a);
  for (const a of ['n', 'N', 'no', ' No ']) assert.equal(seenAnswer(a), false, a);
  for (const a of ['not sure', 'nope', 'yeah', 'yes please', 'maybe', '', '  ', null, undefined, 42]) assert.equal(seenAnswer(a), null, String(a));
});
test('run: Ty answers no / unclear / skips', async () => {
  let L = launcher([{ text: result({ permission: 'granted' }) }, { text: result({ ...granted, before: 'granted' }) }]);
  assert.equal((await run({ fetchImpl: L.fetchImpl, ask: scripted('Y', 'No').ask })).code, 'NOTIFY_POSTED_NOT_SHOWN');
  L = launcher([{ text: result({ permission: 'granted' }) }, { text: result(granted) }]);
  assert.equal((await run({ fetchImpl: L.fetchImpl, ask: scripted('y', 'maybe').ask })).code, 'NOTIFY_POSTED_NOT_CONFIRMED');
  L = launcher([{ text: result({ permission: 'granted' }) }, { text: result(granted) }]);
  assert.equal((await run({ fetchImpl: L.fetchImpl, ask: scripted('y', 'not sure').ask })).code, 'NOTIFY_POSTED_NOT_CONFIRMED', 'a hedged "not sure" is unsure, not a no');
  L = launcher([{ text: result({ permission: 'granted' }) }, { text: result(granted) }]);
  assert.equal((await run({ fetchImpl: L.fetchImpl, ask: scripted('y', undefined).ask })).code, 'NOTIFY_POSTED_NOT_CONFIRMED');
  L = launcher([{ text: result({ permission: 'denied' }) }]); const skip = scripted('n');
  const out = await run({ fetchImpl: L.fetchImpl, ask: skip.ask });
  assert.deepEqual([out.status, out.code], ['not-run', 'OWNER_SKIPPED']); assert.equal(out.metrics.permissionBefore, 3); assert.equal(L.calls.length, 1, 'declining posts nothing');
  L = launcher([{ text: result({ permission: 'denied' }) }]);
  assert.equal((await run({ fetchImpl: L.fetchImpl, ask: scripted(null).ask })).code, 'OWNER_SKIPPED');
});
test('run: denied and refused posts are not asked whether a banner appeared', async () => {
  let L = launcher([{ text: result({ permission: 'not-determined' }) }, { text: result({ before: 'not-determined', granted: false, after: 'denied', posted: false, askError: 1 }) }]);
  const o = scripted('y', 'y'); const out = await run({ fetchImpl: L.fetchImpl, ask: o.ask });
  assert.equal(out.code, 'NOTIFY_PERMISSION_DENIED'); assert.deepEqual(o.asked, [NOTIFY_ASK], 'only the first question');
  L = launcher([{ text: result({ permission: 'granted' }) }, { text: result({ before: 'granted', granted: true, after: 'granted', posted: false, postError: 3 }) }]);
  assert.equal((await run({ fetchImpl: L.fetchImpl, ask: scripted('y').ask })).code, 'NOTIFY_POST_REFUSED');
});
test('run: no owner, no launcher, no module, a failed post call', async () => {
  const L0 = launcher([]); assert.deepEqual(await run({ fetchImpl: L0.fetchImpl }), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' }); assert.equal(L0.calls.length, 0, 'nothing asked of the launcher');
  const down = Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
  assert.deepEqual(await run({ fetchImpl: launcher([down]).fetchImpl, ask: scripted('y').ask }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  assert.deepEqual(await run({ fetchImpl: launcher([{ text: result({ permission: 'granted' }) }, down]).fetchImpl, ask: scripted('y').ask }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' }, 'it went down between the two calls');
  const missing = await run({ fetchImpl: launcher([{ text: frames({ t: 'error', code: 'unknown-module', message: 'x'.repeat(5) }) }]).fetchImpl, ask: scripted('y').ask });
  assert.deepEqual([missing.status, missing.code, missing.detail], ['fail', 'NOTIFY_MODULE_MISSING', { code: 'unknown-module' }]);
  const noAnswer = await run({ fetchImpl: launcher([{ ok: false, text: '' }]).fetchImpl, ask: scripted('y').ask });
  assert.equal(noAnswer.code, 'NOTIFY_MODULE_MISSING'); assert.equal(noAnswer.detail.code, 'no-answer');
  const failedPost = await run({ fetchImpl: launcher([{ text: result({ permission: 'granted' }) }, { text: frames({ t: 'error', code: 'x'.repeat(100) }) }]).fetchImpl, ask: scripted('y').ask });
  assert.deepEqual([failedPost.status, failedPost.code], ['fail', 'NOTIFY_CALL_FAILED']); assert.equal(failedPost.detail.code.length, 40, 'the code is clipped to 40');
});

test('every code the probe returns is in the stage section of PROBE_KIT.md, and no other', () => {
  const src = readFileSync(join(KIT_ROOT, 'scripts/probe/probes/notify.mjs'), 'utf8');
  const codes = [...new Set([...src.matchAll(/'((?:NOTIFY|OWNER|LOCAI)_[A-Z_]+)'/g)].map(m => m[1]))].sort();
  assert.ok(codes.length === 11, `found the probe's codes (${codes.join(', ')})`);
  const doc = readFileSync(join(KIT_ROOT, 'docs/PROBE_KIT.md'), 'utf8'), from = doc.indexOf('## Stage `notify-0`'); assert.ok(from > 0, 'the stage has a section');
  const rest = doc.slice(from + 10), end = rest.search(/\n## /), section = end < 0 ? rest : rest.slice(0, end);
  for (const c of codes) assert.ok(section.includes('`' + c + '`'), `${c} is named in the section`);
  const named = [...section.matchAll(/`((?:NOTIFY|OWNER|LOCAI)_[A-Z_]+)`/g)].map(m => m[1]);
  for (const c of named) assert.ok(codes.includes(c), `${c} in the doc is a code the probe can return`);
  for (const w of ['probes/notify.mjs', 'NotifyModule.swift', 'notify-0.test.mjs', 'kit-self-check', 'native-apps-build']) assert.ok(section.includes(w), `the section names ${w}`);
});

test('notify is a listed probe in the stage notify-0, a darwin module with detail, and the stage resolves to listed probes', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), []);
  assert.deepEqual(list.stages['notify-0'], ['kit-self-check', 'locai-launcher', 'native-apps-build', 'notify']);
  for (const id of list.stages['notify-0']) assert.ok(list.probes[id], `${id} is a listed probe`);
  const def = list.probes.notify; assert.equal(def.kind, 'module'); assert.equal(def.module, 'scripts/probe/probes/notify.mjs'); assert.equal(def.platform, 'darwin'); assert.equal(def.detail, true);
  assert.ok(def.timeoutSec >= 120 && def.timeoutSec <= 600, 'long enough for Ty\'s two answers and the Allow prompt, not open-ended');
  assert.equal(typeof notify.run, 'function');
  assert.ok(readFileSync(join(KIT_ROOT, 'scripts/tai-native/Senses/NotifyModule.swift'), 'utf8').includes('"notify"'), 'the Swift module registers the id the probe calls');
});

/* the Linux twin */
const call = (op) => { const out = {}; return { op, out, finish: v => { out.finished = v; return out; }, fail: (...a) => { out.failed = a; return out; } }; };
const twin = (...behave) => createSensesTwins({ behave: new Set(behave) }).notify;
test('twin: manifest, status, and a first post that asks, allows and posts', () => {
  const t = twin(), m = t.manifest();
  assert.equal(m.id, 'notify'); assert.deepEqual(m.operations, ['status', 'post', 'show', 'cancel', 'pending'], 'v6.8.8.6 B2: the module also shows and cancels TIA reminders (was [status, post]); session 3 Gate N adds pending (ids and times of the ones waiting)'); assert.equal(m.version, '3', 'v6.8.8.6 s3 Gate N: version 3 (was 2): pending, and a click is a broker event'); assert.equal(m.probeOnly, false, 'v6.8.8.6 B2: show is real use, no longer probe-only (was true)'); assert.equal(m.readiness, 'ready');
  let c = call('status'); t.invoke(c); assert.equal(c.out.finished.permission, 'not-determined');
  c = call('post'); t.invoke(c); assert.deepEqual(c.out.finished, { before: 'not-determined', granted: true, after: 'granted', posted: true, fixture: true });
  c = call('status'); t.invoke(c); assert.equal(c.out.finished.permission, 'granted', 'the answer is remembered, as macOS does');
  c = call('post'); t.invoke(c); assert.equal(c.out.finished.before, 'granted'); assert.equal(c.out.finished.posted, true);
  c = call('delete'); t.invoke(c); assert.equal(c.out.failed[0], 'policy', 'v6.8.8.8 s4 W2: the twin asks the launcher\'s ledger first, which refuses an operation the module lacks (was unsupported)');
  assert.equal(notifyResult({ permission: 'not-determined' }, { before: 'not-determined', granted: true, after: 'granted', posted: true }, true).code, 'NOTIFY_POSTED_AND_SHOWN');
});
test('twin: notify-denied never posts and the probe says the permission was denied', () => {
  const t = twin('notify-denied');
  let c = call('status'); t.invoke(c); assert.equal(c.out.finished.permission, 'denied');
  c = call('post'); t.invoke(c); const f = c.out.finished; assert.deepEqual([f.granted, f.after, f.posted, f.askError], [false, 'denied', false, 1]);
  assert.equal(notifyResult({ permission: 'denied' }, f, null).code, 'NOTIFY_PERMISSION_DENIED');
});
test('twin: notify-post-fails is allowed but macOS refuses the post', () => {
  const t = twin('notify-post-fails'); const c = call('post'); t.invoke(c); const f = c.out.finished;
  assert.deepEqual([f.granted, f.posted, f.postError], [true, false, 1]);
  assert.equal(notifyResult({ permission: 'not-determined' }, f, null).code, 'NOTIFY_POST_REFUSED');
});
