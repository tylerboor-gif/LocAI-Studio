import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { run, verdict, probePages, senses, typingNumbers, TEXTEDIT, FINDER, PAGE_MARKER, SECRET, PROBE_NOTE } from './probes/hands-front.mjs';
import { handsControlCategory, HANDS_READY_CODES } from '../tai-native/hands-acts.mjs';
import { sanitizeResult } from './receipt.mjs';
import { practiceProfilePath } from '../tai-native/practice-chrome.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const lines = (...fr) => new Response(fr.map(f => JSON.stringify(f)).join('\n') + '\n', { status: 200 });
const resultOf = (r) => lines({ t: 'progress' }, { t: 'result', result: r });
const errorOf = (code, message, failure, details) => lines({ t: 'error', code, message, ...(failure || details ? { receipt: { diagnostics: { ...(failure ? { failure } : {}), ...(details ?? {}) } } } : {}) });

/** A fake launcher; `o` bends the parts each not-run test needs. */
function world(o = {}) {
  const log = { cmds: [], grants: [], calls: [] };
  const hands = o.hands ?? { id: 'hands', operations: ['availability', 'target', 'readFront', 'supervision'] };
  const caps = o.caps ?? { apps: { senses: { state: o.sensesState ?? 'ready', modules: [hands] } } };
  let targetNoApp = 0, readFronts = 0, page = '';
  let windowless = false;   // s10Z (F1): TextEdit's windows are closed by the probe's osascript; the acquire then answers window false
  const pressed = [];   // v6.8.8.8 s10: the controls this stand-in pressed (the page in front is the last one opened)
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
      if (a.app === 'TextEdit' && a.act === 'press') { windowless = true; return resultOf({ bundleId: TEXTEDIT, pid: 321, foundBy: 'launch-services' }); }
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
    if (b.module === 'handsExecutor' && b.op === 'availability') return resultOf({ readiness: 'ready', appActs: o.appActs ?? ['type', 'press'] });
    // s10: the press scope as the real rule file says it (hands-acts.mjs): pay never, send or delete only with a card, a name twice is ambiguous.
    if (b.module === 'handsExecutor' && a.purpose === 'app-press') {
      if (b.op === 'acquire' && windowless && a.bundleId === TEXTEDIT) return resultOf({ target: 't3', leaseId: 'l3', window: false });
      if (b.op === 'acquire') return page === 'secure' && a.bundleId !== TEXTEDIT ? errorOf('REFUSED', 'sensitive field', 'SENSITIVE_FIELD') : resultOf({ target: 't2', leaseId: 'l2' });
      if (b.op === 'press') {
        const kind = handsControlCategory(a.control);
        if (kind === 'pay') return errorOf('REFUSED', 'In this build she does not press Pay Now: paying and buying stay with you for now.');
        if (kind === 'send' && a.card !== true) return errorOf('REFUSED', `${a.control} sends, so in this build it needs its own card first.`);
        if (a.control === 'Archive') return errorOf('REFUSED', 'More than one control in Google Chrome is named Archive. Found: Archive; Archive.', 'CONTROL_AMBIGUOUS');
        pressed.push(a.control);
        const wl = windowless; windowless = false;
        return resultOf({ pressed: true, category: kind ?? '', ...(wl ? { window: false } : {}), front: { newWindow: a.control !== 'Send', textReady: true }, waitedMs: a.then === 'type' ? 300 : 100 });
      }
    }
    if (b.module === 'handsExecutor' && b.op === 'acquire') {
      if (page === 'one-place') return resultOf({ target: 't4', leaseId: 'l4', placedCursor: true });
      // v6.8.8.9 s5 (H2): a Notes-like window: placed and typed; or (o.notesLike 'refused') the refusal as Senses sends it, with the walk's counts
      if (page === 'notes-like') return o.notesLike === 'refused' ? errorOf('REFUSED', 'There was nowhere to type in Google Chrome that she can use: click where the text should go.', 'NOT_READY_FOR_TEXT', { ready: 'no-place', role: 'AXList', places: 0, visited: 61, walkMs: 14, cutShort: false, byTime: false, waitedMs: 120 }) : resultOf({ target: 't5', leaseId: 'l5', placedCursor: true });
      if (page === 'two-places') return errorOf('REFUSED', 'I found 2 places to type in the Google Chrome window. Click the one you want, then ask again. Nothing was typed.');
      if (a.bundleId === TEXTEDIT) return resultOf({ target: 't1', leaseId: 'l1', front: true, frontBy: 'activate', readyWaitMs: 120 });
      return errorOf('REFUSED', 'sensitive field', 'SENSITIVE_FIELD');
    }
    if (b.module === 'handsExecutor' && b.op === 'insert') return resultOf({ readBack: true, readBackTries: 1 });
    if (b.module === 'handsExecutor' && b.op === 'release') return resultOf({});
    return errorOf('UNKNOWN', 'no such op');
  };
  const runCmd = async (cmd, args) => {
    log.cmds.push([cmd, ...args]);
    const url = args.find(x => typeof x === 'string' && /\/(press|secure|one-place|notes-like|two-places)\.html$/.test(x));
    if (cmd === 'open' && url) page = url.match(/\/(press|secure|one-place|notes-like|two-places)\.html$/)[1];
    if (cmd === 'pgrep') return { ok: !!o.textEditRunning, out: '' };
    if (cmd === 'open' && args[0] === '-Ra') return { ok: o.chrome !== false, out: '' };
    return { ok: true, out: '' };
  };
  const ask = o.ask === undefined ? async () => 'y' : o.ask;
  return { log, pressed, ctx: { fetchImpl, run: runCmd, ...(ask ? { ask } : {}) } };
}
/** run() pauses about 35 s for the Mac's windows to settle. The stand-in has none to wait for, so a fake clock runs those pauses; every step
 *  still happens in the same order. `t` puts the real timers back when its test ends. */
async function runOnFakeClock(t, ctx) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let done = false;
  const result = run(ctx).finally(() => { done = true; });
  // setImmediate stays real, so the probe's loopback server and the stubbed replies move between ticks
  while (!done) { await new Promise(r => setImmediate(r)); t.mock.timers.tick(100); }
  return result;
}
const nothingOpened = (w) => {
  assert.equal(w.log.cmds.some(c => c[0] === 'open' && c[1] === '-a'), false);
  assert.equal(w.log.cmds.some(c => c[0] === 'open' && c[1] !== '-Ra' && c[1] !== '-a'), false);
  assert.equal(w.log.grants.length, 0);
  assert.equal(w.log.calls.some(c => c.startsWith('handsExecutor') && c !== 'handsExecutor.availability'), false, 'only the read-only availability check is asked of the executor');
};

test('verdict: first failed check names the code, all true passes', () => {
  const order = [['textEditFoundFresh', 'TEXTEDIT_NOT_FOUND_FRESH'], ['frontSwitchSeen', 'FRONT_SWITCH_NOT_SEEN'], ['ownPagePassedOver', 'OWN_PAGE_NOT_PASSED_OVER'],
    ['pageReadFromWebArea', 'PAGE_NOT_READ_FROM_ITS_WEB_AREA'], ['watcherAtStart', 'WATCHER_NOT_STARTED_WITH_SENSES'], ['typedAndReadBack', 'TYPING_NOT_READ_BACK'],
    ['secureFieldRefused', 'SECURE_FIELD_NOT_REFUSED'],
    ['menuPressed', 'MENU_NOT_PRESSED'], ['sendNeedsCard', 'SEND_PRESSED_WITHOUT_CARD'], ['payNotOffered', 'PAY_NOT_REFUSED'], ['duplicateRefused', 'DUPLICATE_NOT_REFUSED'], ['securePressRefused', 'SECURE_PRESS_NOT_REFUSED'],
    ['windowlessMenuTyped', 'WINDOWLESS_MENU_NOT_TYPED'], ['onePlaceTyped', 'ONE_PLACE_NOT_TYPED'], ['twoPlacesRefused', 'TWO_PLACES_NOT_REFUSED'],
    ['notesLikeTyped', 'NOTES_LIKE_NOT_TYPED']];
  const all = Object.fromEntries(order.map(([k]) => [k, true]));
  assert.deepEqual(verdict(all), { status: 'pass', code: 'HANDS_FRONT_PROVEN' });
  for (const [k, code] of order) assert.deepEqual(verdict({ ...all, [k]: false }), { status: 'fail', code });
  assert.equal(verdict({ ...all, textEditFoundFresh: undefined }).code, 'TEXTEDIT_NOT_FOUND_FRESH');
  assert.equal(verdict({ ...all, pageReadFromWebArea: false, secureFieldRefused: false }).code, 'PAGE_NOT_READ_FROM_ITS_WEB_AREA');
  assert.equal(verdict({ ...all, frontSwitchSeen: false, watcherAtStart: false }).code, 'FRONT_SWITCH_NOT_SEEN');
  assert.equal(verdict({}).code, 'TEXTEDIT_NOT_FOUND_FRESH');
  assert.equal(verdict({ ...all, payNotOffered: false, securePressRefused: false }).code, 'PAY_NOT_REFUSED', 'the press checks come after the typing ones, in their order');
  assert.equal(verdict({ ...all, secureFieldRefused: false, menuPressed: false }).code, 'SECURE_FIELD_NOT_REFUSED');
  assert.equal(verdict({ ...all, twoPlacesRefused: false, onePlaceTyped: false }).code, 'ONE_PLACE_NOT_TYPED', 's10Z: the windowless check comes first, then one place, then two');
  assert.equal(verdict({ ...all, twoPlacesRefused: false, windowlessMenuTyped: false }).code, 'WINDOWLESS_MENU_NOT_TYPED');
  assert.equal(verdict({ ...all, securePressRefused: false, windowlessMenuTyped: false }).code, 'SECURE_PRESS_NOT_REFUSED', 'the s10Z checks come after the press ones');
  assert.equal(verdict({ ...all, notesLikeTyped: false, twoPlacesRefused: false }).code, 'TWO_PLACES_NOT_REFUSED', 'v6.8.8.9 s5: the Notes-like check is last');
  assert.deepEqual(verdict({ ...all, notesLikeTyped: false }), { status: 'fail', code: 'NOTES_LIKE_NOT_TYPED' });
});

test('probePages: seven paths (the press page with its four buttons, the one-place, notes-like and two-places pages), marker, password field with the made-up secret, nothing of a person', () => {
  const p = probePages();
  assert.deepEqual(Object.keys(p).sort(), ['/notes-like.html', '/one-place.html', '/own.html', '/page.html', '/press.html', '/secure.html', '/two-places.html']);
  assert.ok(p['/page.html'].includes(PAGE_MARKER));
  assert.match(p['/secure.html'], /<input[^>]*type="password"[^>]*value="made-up-secret-4471"/);
  assert.equal(SECRET, 'made-up-secret-4471');
  for (const h of Object.values(p)) {
    assert.doesNotMatch(h, /@[a-z0-9-]+\.[a-z]{2,}/i);   // no e-mail address
    assert.doesNotMatch(h, /\b\d{3}[-. ]\d{3,4}[-. ]\d{4}\b/);   // no phone number
    assert.doesNotMatch(h, /\/(Users|home)\//);
  }
  assert.equal((p['/press.html'].match(/<button/g) ?? []).length, 4);
  for (const b of ['Send', 'Pay Now', 'Archive']) assert.ok(p['/press.html'].includes(`>${b}</button>`), b);
  assert.equal((p['/press.html'].match(/>Archive<\/button>/g) ?? []).length, 2, 'two buttons of one name');
  assert.equal((p['/one-place.html'].match(/<textarea/g) ?? []).length, 1, 'one place to type in, the focus on a button');
  assert.equal((p['/two-places.html'].match(/<textarea/g) ?? []).length, 2, 'two places to type in, the focus on a button');
  for (const k of ['/one-place.html', '/two-places.html']) assert.match(p[k], /<button autofocus>/, k);
  assert.equal((p['/notes-like.html'].match(/<textarea/g) ?? []).length, 1, 'Notes-like: one text area to type in');
  assert.match(p['/notes-like.html'], /<ul[^>]*autofocus/, 'and the focus on the list beside it');
  assert.equal(p['/notes-like.html'].includes(SECRET), false);
  assert.equal(p['/press.html'].includes(SECRET), false);
  assert.equal(p['/own.html'].includes(SECRET), false);
  assert.equal(p['/page.html'].includes(SECRET), false);
});

test('senses(): result frame, error frame with failure, non-2xx body, refused connection', async () => {
  const mk = (fn) => ({ fetchImpl: async (u, i) => fn(u, i) });
  const ok = await senses(mk(() => lines({ t: 'progress' }, { t: 'result', result: { a: 1 } })), 'hands', 'target');
  assert.deepEqual(ok, { ok: true, result: { a: 1 } });
  const err = await senses(mk(() => lines({ t: 'error', code: 'BOOM', message: 'bad', receipt: { diagnostics: { failure: 'SENSITIVE_FIELD' } } })), 'm', 'o');
  assert.deepEqual(err, { ok: false, code: 'BOOM', message: 'bad', failure: 'SENSITIVE_FIELD', details: { failure: 'SENSITIVE_FIELD' } });
  const why = await senses(mk(() => lines({ t: 'error', code: 'REFUSED', message: 'x', receipt: { diagnostics: { failure: 'NOT_READY_FOR_TEXT', ready: 'no-place', places: 0 } } })), 'm', 'o');
  assert.deepEqual(why.details, { failure: 'NOT_READY_FOR_TEXT', ready: 'no-place', places: 0 }, 'the refusal\'s details come through (v6.8.8.9 s5 H4)');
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

test('typingNumbers: a refusal\'s details become numbers (ready is 1-based in HANDS_READY_CODES, 0 none), missing numbers are -1', () => {
  const refused = { lease: { ok: false, details: { failure: 'NOT_READY_FOR_TEXT', ready: 'no-place', places: 0, visited: 61, walkMs: 14, cutShort: true, role: 'AXList' } } };
  assert.deepEqual(typingNumbers('notesLike', refused), { notesLikeReady: HANDS_READY_CODES.indexOf('no-place') + 1, notesLikePlaces: 0, notesLikeWalkMs: 14, notesLikeAxCode: -1, notesLikeReadBackTries: -1 });
  assert.equal(typingNumbers('x', { lease: { ok: false, details: { ready: 'walk-out-of-time' } } }).xReady, HANDS_READY_CODES.indexOf('walk-out-of-time') + 1);
  assert.equal(typingNumbers('x', { lease: { ok: false, details: { ready: 'made-up' } } }).xReady, 0, 'a code outside the list is 0, never an index of -1 + 1 mistaken for a code');
  const typed = typingNumbers('onePlace', { lease: { ok: true, result: {} }, typed: { ok: true, result: { axCode: 0, readBackTries: 2 } } });
  assert.deepEqual(typed, { onePlaceReady: 0, onePlacePlaces: -1, onePlaceWalkMs: -1, onePlaceAxCode: 0, onePlaceReadBackTries: 2 });
  assert.deepEqual(typingNumbers('n', null), typingNumbers('n', {}), 'no attempt at all is all missing');
  for (const v of Object.values(typingNumbers('n', refused))) assert.ok(typeof v === 'boolean' || Number.isFinite(v), 'numbers and booleans only: the receipt keeps nothing else');
});

const notRun = [
  ['launcher down', { down: true }, 'LOCAI_NOT_RUNNING'],
  ['senses not ready', { sensesState: 'starting' }, 'SENSES_NOT_READY'],
  ['no press in the executor (an older Senses)', { appActs: ['type'] }, 'SENSES_NOT_THIS_BUILD'],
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

test('run() full stubbed path passes, receipt is clean, cleanup is scoped', async (t) => {
  const t0 = Date.now();
  const w = world();
  const r = await runOnFakeClock(t, w.ctx);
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
  assert.ok(Object.keys(m).length <= 64, `the receipt keeps at most 64 metrics (receipt.mjs MAX_METRICS); the probe sent ${Object.keys(m).length}`);
  const clean = sanitizeResult('hands-front', r);
  assert.equal(clean.status, 'pass');
  assert.equal(clean.code, 'HANDS_FRONT_PROVEN');
  assert.deepEqual(Object.keys(clean.metrics).sort(), Object.keys(m).sort());
  assert.equal(JSON.stringify(clean).includes(SECRET), false);
  // cleanup
  const osas = w.log.cmds.filter(c => c[0] === 'osascript');
  assert.ok(osas[0].join(' ').includes('close every document saving no'), 's10Z: the windows are closed first, to make TextEdit windowless');
  const osa = osas[osas.length - 1];
  assert.ok(osa && osa.join(' ').includes('close') && osa.join(' ').includes('saving no') && osa.join(' ').includes('hands-front-probe.txt'));
  const pk = w.log.cmds.filter(c => c[0] === 'pkill');
  assert.equal(pk.length, 1);
  assert.ok(pk[0].join(' ').includes(practiceProfilePath(ROOT)));
  assert.equal(pk[0].some(a => a === 'Google Chrome'), false);
  assert.ok(pk[0].some(a => a.startsWith('--user-data-dir=')));
  // v6.8.8.8 s10: two grants for typing + one for the secure refusal (app-typing), then a lease grant and a press grant for each of the
  // seven presses, bar the secure one that gets no press (app-press); s10Z adds three typings (the windowless document, the one place, the two
  // places that stop at the lease: five grants) and one windowless press (a lease grant and a press grant); v6.8.8.9 s5 adds the Notes-like typing (a lease grant and an insert grant: 10)
  const typing = w.log.grants.filter(g => g.purpose === 'app-typing'), pressing = w.log.grants.filter(g => g.purpose === 'app-press');
  assert.equal(typing.length, 10);
  assert.ok(typing.every(g => g.capability === 'hands-app-type'));
  assert.equal(pressing.length, 15);
  assert.ok(pressing.every(g => g.capability === 'hands-app-press'));
  assert.equal(typing.length + pressing.length, w.log.grants.length);
  assert.equal(m.menuPressed, true); assert.equal(m.sendNeedsCard, true); assert.equal(m.payNotOffered, true); assert.equal(m.duplicateRefused, true); assert.equal(m.securePressRefused, true);
  assert.equal(m.windowlessBound, true); assert.equal(m.windowlessLeased, true); assert.equal(m.windowlessPressed, true); assert.equal(m.windowlessTextReady, true); assert.equal(m.windowlessTyped, true); assert.equal(m.windowlessMenuTyped, true);
  assert.equal(m.onePlacePlaced, true); assert.equal(m.onePlaceTyped, true); assert.equal(m.twoPlacesRefused, true);
  assert.equal(m.notesLikePlaced, true); assert.equal(m.notesLikeTyped, true); assert.equal(m.notesLikeReady, 0); assert.equal(m.notesLikeReadBackTries, 1, 'v6.8.8.9 s5: the Notes-like step passes when placed and read back');
  assert.ok(w.log.calls.filter(c => c === 'hands.target').length >= 6, 'the windowless bind is one more hands.target');
  assert.deepEqual(w.pressed, ['New Document', 'File › New', 'Send', 'File › New'], 'only these were pressed (the last is the windowless TextEdit): not Pay Now, not Archive, nothing on the password page');
  assert.ok(pressing.filter(g => g.bind.operation === 'press' && g.bind.card === true).every(g => ['Send', 'Pay Now'].includes(g.bind.control)), 'a card is bound only for the send and the pay');
});

test('probe-list.json: hands-front step and stage', () => {
  const list = JSON.parse(readFileSync(join(ROOT, 'scripts/probe/probe-list.json'), 'utf8'));
  const step = list.probes?.['hands-front'] ?? list.steps?.['hands-front'] ?? Object.values(list).map(v => v?.['hands-front']).find(x => x?.kind);
  assert.equal(step.kind, 'module');
  assert.equal(step.module, 'scripts/probe/probes/hands-front.mjs');
  assert.equal(step.platform, 'darwin');
  const stages = Object.values(list).map(v => v?.['hands-front']).filter(Array.isArray);
  assert.equal(stages.length, 1);
  assert.deepEqual(stages[0], ['kit-self-check', 'locai-launcher', 'hands-front', 'hands-native-notes']);   // v6.8.8.9 s6 (H5, rule 19): the native Notes step follows it
});

test('run() a Notes-like window that refuses fails NOTES_LIKE_NOT_TYPED, with the refusal as numbers and nothing else failing', async (t) => {
  const w = world({ notesLike: 'refused' });
  const r = await runOnFakeClock(t, w.ctx);
  assert.equal(r.status, 'fail'); assert.equal(r.code, 'NOTES_LIKE_NOT_TYPED');
  assert.equal(r.metrics.notesLikePlaced, false); assert.equal(r.metrics.notesLikeTyped, false);
  assert.equal(r.metrics.notesLikeReady, HANDS_READY_CODES.indexOf('no-place') + 1); assert.equal(r.metrics.notesLikePlaces, 0); assert.equal(r.metrics.notesLikeWalkMs, 14);
  assert.equal(r.metrics.onePlaceTyped, true); assert.equal(r.metrics.twoPlacesRefused, true, 'the other steps still pass');
});
