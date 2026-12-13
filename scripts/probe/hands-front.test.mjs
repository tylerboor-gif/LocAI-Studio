import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { run, verdict, probePages, senses, TEXTEDIT, FINDER, PAGE_MARKER, SECRET, PROBE_NOTE } from './probes/hands-front.mjs';
import { sanitizeResult } from './receipt.mjs';
import { practiceProfilePath } from '../tai-native/practice-chrome.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const lines = (...fr) => new Response(fr.map(f => JSON.stringify(f)).join('\n') + '\n', { status: 200 });
const resultOf = (r) => lines({ t: 'progress' }, { t: 'result', result: r });
const errorOf = (code, message, failure) => lines({ t: 'error', code, message, ...(failure ? { receipt: { diagnostics: { failure } } } : {}) });

/** A fake launcher; `o` bends the parts each not-run test needs. */
function world(o = {}) {
  const log = { cmds: [], grants: [], calls: [] };
  const hands = o.hands ?? { id: 'hands', operations: ['availability', 'target', 'readFront', 'supervision'] };
  const caps = o.caps ?? { apps: { senses: { state: o.sensesState ?? 'ready', modules: [hands] } } };
  let targetNoApp = 0, readFronts = 0;
  const fetchImpl = async (url, init) => {
    if (o.down) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
    const path = new URL(url).pathname, b = init?.body ? JSON.parse(init.body) : {};
    if (path === '/tai/native/capabilities') return Response.json(caps);
    if (path === '/tai/native/consent/grant') { log.grants.push(b); return Response.json({ consentRef: `ref-${log.grants.length}` }); }
    assert.equal(path, '/tai/native/invoke');
    log.calls.push(`${b.module}.${b.op}`);
    const a = b.args ?? {};
    if (b.module === 'hands' && b.op === 'availability') return resultOf({ permission: o.permission ?? 'granted', inputWatcher: true });
    if (b.module === 'hands' && b.op === 'target') {
      if (a.app === 'TextEdit') return resultOf({ bundleId: TEXTEDIT, pid: 321, foundBy: 'launch-services' });
      targetNoApp += 1;
      return resultOf(targetNoApp === 1 ? { bundleId: TEXTEDIT, pid: 321 } : targetNoApp === 2 ? { bundleId: FINDER, pid: 99 } : { bundleId: 'com.google.Chrome', pid: 555 });
    }
    if (b.module === 'hands' && b.op === 'readFront') {
      readFronts += 1;
      if (readFronts === 1) return resultOf({ skippedOwn: true, bundleId: TEXTEDIT, text: PROBE_NOTE });
      if (readFronts === 2) return resultOf({ browser: true, text: `Harbour Lights ${PAGE_MARKER}.`, pageChars: 500, chromeChars: 80, chars: 300 });
      return resultOf({ browser: true, sensitiveOmitted: true, text: 'Sign in Password', pageChars: 20, chromeChars: 80, chars: 16 });
    }
    if (b.module === 'hands' && b.op === 'supervision') return resultOf({ monitorInstalled: true, ownerInputObserved: true });
    if (b.module === 'handsExecutor' && b.op === 'acquire') {
      if (a.bundleId === TEXTEDIT) return resultOf({ target: 't1', leaseId: 'l1', front: true, frontBy: 'activate', readyWaitMs: 120 });
      return errorOf('REFUSED', 'sensitive field', 'SENSITIVE_FIELD');
    }
    if (b.module === 'handsExecutor' && b.op === 'insert') return resultOf({ readBack: true });
    if (b.module === 'handsExecutor' && b.op === 'release') return resultOf({});
    return errorOf('UNKNOWN', 'no such op');
  };
  const runCmd = async (cmd, args) => {
    log.cmds.push([cmd, ...args]);
    if (cmd === 'pgrep') return { ok: !!o.textEditRunning, out: '' };
    if (cmd === 'open' && args[0] === '-Ra') return { ok: o.chrome !== false, out: '' };
    return { ok: true, out: '' };
  };
  const ask = o.ask === undefined ? async () => 'y' : o.ask;
  return { log, ctx: { fetchImpl, run: runCmd, ...(ask ? { ask } : {}) } };
}
const nothingOpened = (w) => {
  assert.equal(w.log.cmds.some(c => c[0] === 'open' && c[1] === '-a'), false);
  assert.equal(w.log.cmds.some(c => c[0] === 'open' && c[1] !== '-Ra' && c[1] !== '-a'), false);
  assert.equal(w.log.grants.length, 0);
  assert.equal(w.log.calls.some(c => c.startsWith('handsExecutor')), false);
};

test('verdict: first failed check names the code, all true passes', () => {
  const order = [['textEditFoundFresh', 'TEXTEDIT_NOT_FOUND_FRESH'], ['frontSwitchSeen', 'FRONT_SWITCH_NOT_SEEN'], ['ownPagePassedOver', 'OWN_PAGE_NOT_PASSED_OVER'],
    ['pageReadFromWebArea', 'PAGE_NOT_READ_FROM_ITS_WEB_AREA'], ['watcherAtStart', 'WATCHER_NOT_STARTED_WITH_SENSES'], ['typedAndReadBack', 'TYPING_NOT_READ_BACK'],
    ['secureFieldRefused', 'SECURE_FIELD_NOT_REFUSED']];
  const all = Object.fromEntries(order.map(([k]) => [k, true]));
  assert.deepEqual(verdict(all), { status: 'pass', code: 'HANDS_FRONT_PROVEN' });
  for (const [k, code] of order) assert.deepEqual(verdict({ ...all, [k]: false }), { status: 'fail', code });
  assert.equal(verdict({ ...all, textEditFoundFresh: undefined }).code, 'TEXTEDIT_NOT_FOUND_FRESH');
  assert.equal(verdict({ ...all, pageReadFromWebArea: false, secureFieldRefused: false }).code, 'PAGE_NOT_READ_FROM_ITS_WEB_AREA');
  assert.equal(verdict({ ...all, frontSwitchSeen: false, watcherAtStart: false }).code, 'FRONT_SWITCH_NOT_SEEN');
  assert.equal(verdict({}).code, 'TEXTEDIT_NOT_FOUND_FRESH');
});

test('probePages: three paths, marker, password field with the made-up secret, nothing of a person', () => {
  const p = probePages();
  assert.deepEqual(Object.keys(p).sort(), ['/own.html', '/page.html', '/secure.html']);
  assert.ok(p['/page.html'].includes(PAGE_MARKER));
  assert.match(p['/secure.html'], /<input[^>]*type="password"[^>]*value="made-up-secret-4471"/);
  assert.equal(SECRET, 'made-up-secret-4471');
  for (const h of Object.values(p)) {
    assert.doesNotMatch(h, /@[a-z0-9-]+\.[a-z]{2,}/i);   // no e-mail address
    assert.doesNotMatch(h, /\b\d{3}[-. ]\d{3,4}[-. ]\d{4}\b/);   // no phone number
    assert.doesNotMatch(h, /\/(Users|home)\//);
  }
  assert.equal(p['/own.html'].includes(SECRET), false);
  assert.equal(p['/page.html'].includes(SECRET), false);
});

test('senses(): result frame, error frame with failure, non-2xx body, refused connection', async () => {
  const mk = (fn) => ({ fetchImpl: async (u, i) => fn(u, i) });
  const ok = await senses(mk(() => lines({ t: 'progress' }, { t: 'result', result: { a: 1 } })), 'hands', 'target');
  assert.deepEqual(ok, { ok: true, result: { a: 1 } });
  const err = await senses(mk(() => lines({ t: 'error', code: 'BOOM', message: 'bad', receipt: { diagnostics: { failure: 'SENSITIVE_FIELD' } } })), 'm', 'o');
  assert.deepEqual(err, { ok: false, code: 'BOOM', message: 'bad', failure: 'SENSITIVE_FIELD' });
  const bad = await senses(mk(() => new Response(JSON.stringify({ code: 'NOPE', error: 'denied' }), { status: 403 })), 'm', 'o');
  assert.deepEqual(bad, { ok: false, code: 'NOPE', message: 'denied' });
  const plain = await senses(mk(() => new Response('x', { status: 500 })), 'm', 'o');
  assert.equal(plain.code, 'http-500');
  const none = await senses(mk(() => new Response('', { status: 200 })), 'm', 'o');
  assert.equal(none.code, 'no-result');
  const down = await senses(mk(() => { throw Object.assign(new TypeError('x'), { cause: { code: 'ECONNREFUSED' } }); }), 'm', 'o');
  assert.equal(down.code, 'not-running');
  const other = await senses(mk(() => { throw new Error('x'); }), 'm', 'o');
  assert.equal(other.code, 'call-failed');
});

const notRun = [
  ['launcher down', { down: true }, 'LOCAI_NOT_RUNNING'],
  ['senses not ready', { sensesState: 'starting' }, 'SENSES_NOT_READY'],
  ['no target op', { hands: { id: 'hands', operations: ['availability'] } }, 'SENSES_NOT_THIS_BUILD'],
  ['permission not granted', { permission: 'denied' }, 'ACCESSIBILITY_NOT_GRANTED'],
  ['TextEdit running', { textEditRunning: true }, 'TEXTEDIT_ALREADY_RUNNING'],
  ['Chrome missing', { chrome: false }, 'CHROME_NOT_INSTALLED'],
  ['no ask', { ask: null }, 'OWNER_CHECK_NEEDED'],
  ['answer n', { ask: async () => 'n' }, 'OWNER_SKIPPED'],
];
for (const [name, o, code] of notRun) {
  test(`run() not-run: ${name} -> ${code}`, async () => {
    const w = world(o);
    const r = await run(w.ctx);
    assert.deepEqual(r, { status: 'not-run', code });
    nothingOpened(w);
    assert.equal(w.log.cmds.some(c => c[0] === 'pkill' || c[0] === 'osascript'), false);
  });
}

test('run() full stubbed path passes, receipt is clean, cleanup is scoped', async () => {
  const t0 = Date.now();
  const w = world();
  const r = await run(w.ctx);
  console.log(`full path took ${Date.now() - t0} ms`);
  assert.equal(r.status, 'pass');
  assert.equal(r.code, 'HANDS_FRONT_PROVEN');
  const m = r.metrics;
  assert.equal(m.textEditFoundFresh, true); assert.equal(m.foundByLaunchServices, true);
  assert.equal(m.frontSwitchSeen, true); assert.equal(m.ownPagePassedOver, true); assert.equal(m.ownReadNoteFound, true);
  assert.equal(m.pageReadFromWebArea, true); assert.equal(m.pageChars, 500); assert.equal(m.chromeChars, 80);
  assert.equal(m.watcherAtStart, true); assert.equal(m.typingFront, true); assert.equal(m.frontByActivate, true);
  assert.equal(m.typedAndReadBack, true); assert.equal(m.secureReadOmitted, true); assert.equal(m.secureTypeRefused, true);
  for (const [k, v] of Object.entries(m)) {
    assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/);
    assert.ok(typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)), k);
  }
  const clean = sanitizeResult('hands-front', r);
  assert.equal(clean.status, 'pass');
  assert.equal(clean.code, 'HANDS_FRONT_PROVEN');
  assert.deepEqual(Object.keys(clean.metrics).sort(), Object.keys(m).sort());
  assert.equal(JSON.stringify(clean).includes(SECRET), false);
  // cleanup
  const osa = w.log.cmds.find(c => c[0] === 'osascript');
  assert.ok(osa && osa.join(' ').includes('close') && osa.join(' ').includes('saving no') && osa.join(' ').includes('hands-front-probe.txt'));
  const pk = w.log.cmds.filter(c => c[0] === 'pkill');
  assert.equal(pk.length, 1);
  assert.ok(pk[0].join(' ').includes(practiceProfilePath(ROOT)));
  assert.equal(pk[0].some(a => a === 'Google Chrome'), false);
  assert.ok(pk[0].some(a => a.startsWith('--user-data-dir=')));
  // two grants for typing + one for the secure refusal, all app-typing
  assert.equal(w.log.grants.length, 3);
  assert.ok(w.log.grants.every(g => g.capability === 'hands-app-type' && g.purpose === 'app-typing'));
});

test('probe-list.json: hands-front step and stage', () => {
  const list = JSON.parse(readFileSync(join(ROOT, 'scripts/probe/probe-list.json'), 'utf8'));
  const step = list.probes?.['hands-front'] ?? list.steps?.['hands-front'] ?? Object.values(list).map(v => v?.['hands-front']).find(x => x?.kind);
  assert.equal(step.kind, 'module');
  assert.equal(step.module, 'scripts/probe/probes/hands-front.mjs');
  assert.equal(step.platform, 'darwin');
  const stages = Object.values(list).map(v => v?.['hands-front']).filter(Array.isArray);
  assert.equal(stages.length, 1);
  assert.deepEqual(stages[0], ['kit-self-check', 'locai-launcher', 'hands-front']);
});
