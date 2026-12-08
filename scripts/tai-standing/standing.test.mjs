// v6.8.7.4 Gate 5 (D5) — TAI knows his Mac: the read-only Mac sense, the memory governor, and quitting an app as a Commit.
// Real modules with scripted command output. No Mac, no app is quit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { appNameOf, parsePsApps, groupApps, parseSwap, parsePower, readMacSense, macSenseText, PROTECTED_APPS } from './macSense.mjs';
import { createGovernor } from './governor.mjs';
import { createQuitApp, QUIT_APPROVAL_MS } from './quitApp.mjs';
import { createStandingService, sanitizeStandingPrefs, DEFAULT_STANDING_PREFS } from './service.mjs';

const PS = [
  '  101 2097152  35.5 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '  102 1048576  20.0 /Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Framework.framework/Versions/1/Helpers/Google Chrome Helper (Renderer).app/Contents/MacOS/Google Chrome Helper (Renderer)',
  '  200  524288   1.5 /Applications/Safari.app/Contents/MacOS/Safari',
  '  300  204800   0.4 /System/Library/CoreServices/Finder.app/Contents/MacOS/Finder',
  '  400 4194304  60.0 /opt/locai/python3.12',
  '  500   65536   2.0 /Users/ty/LocAI/LocAI Voice.app/Contents/MacOS/LocAI Voice',
  '  600   10240   0.1 /usr/libexec/trustd',
].join('\n');
const SWAP = 'vm.swapusage: total = 2048.00M  used = 1124.25M  free = 923.75M  (encrypted)';
const BATT = "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1234)\t63%; discharging; 4:12 remaining present: true";
const execOf = (map, calls = []) => (cmd, args, _o, cb) => { calls.push([cmd, ...args]); const k = Object.keys(map).find((x) => `${cmd} ${args.join(' ')}`.startsWith(x)); setImmediate(() => cb(null, k ? (typeof map[k] === 'function' ? map[k]() : map[k]) : '', '')); };
const health = { sample: async () => ({ memoryPressure: 'warning', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 16 * 1024 ** 3, availableMemBytes: 2 * 1024 ** 3 }) };
const statfs = (_p, cb) => cb(null, { bavail: 10 * 1024 ** 2, bsize: 4096 });

test('the app a program belongs to, from its path', () => {
  assert.equal(appNameOf('/Applications/Google Chrome.app/Contents/Frameworks/x/Google Chrome Helper (Renderer).app/Contents/MacOS/y'), 'Google Chrome', 'helpers count as their app');
  assert.equal(appNameOf('/usr/libexec/trustd'), 'trustd');
  const g = groupApps(parsePsApps(PS), { ownPids: [400] });
  const chrome = g.find((a) => a.name === 'Google Chrome');
  assert.deepEqual([chrome.bytes, chrome.cpu, chrome.processes, chrome.protected], [3 * 1024 ** 3, 55.5, 2, false]);
  assert.equal(g.find((a) => a.name === 'LocAI').ours, true, "Qwen's process is LocAI's own");
  assert.equal(g.find((a) => a.name === 'LocAI Voice').protected, true);
  assert.equal(g.find((a) => a.name === 'Finder').protected, true);
  assert.ok(PROTECTED_APPS.includes('Finder'));
});

test('swap, power and battery from their public commands', () => {
  assert.deepEqual(parseSwap(SWAP), { totalBytes: 2048 * 1024 ** 2, usedBytes: Math.round(1124.25 * 1024 ** 2) });
  assert.deepEqual(parsePower(BATT), { source: 'battery', batteryPercent: 63, charging: false });
  assert.deepEqual(parsePower("Now drawing from 'AC Power'"), { source: 'ac', batteryPercent: null, charging: null }, 'a Mac without a battery');
  assert.equal(parseSwap('nonsense'), null);
});

test('one reading: names with the setting on, none with it off; public commands only, no sudo', async () => {
  const calls = [];
  const exec = execOf({ 'ps -A': PS, 'sysctl vm.swapusage': SWAP, 'pmset -g batt': BATT }, calls);
  const on = await readMacSense({ seeApps: true, health, execFile: exec, statfs, platform: 'darwin', ownPids: [400] });
  assert.equal(on.memoryPressure, 'warning'); assert.equal(on.thermalState, 'nominal'); assert.equal(on.freeDiskBytes, 40 * 1024 ** 3);
  assert.deepEqual(on.topByMemory.map((a) => a.name), ['LocAI', 'Google Chrome', 'Safari', 'Finder', 'LocAI Voice']);
  assert.equal(on.topByCpu[0].name, 'LocAI');
  assert.ok(on.topByMemory.length <= 5);
  assert.ok(calls.every(([c]) => ['ps', 'sysctl', 'pmset'].includes(c)), 'only public read commands');
  assert.ok(!calls.flat().some((x) => /sudo|kill/.test(x)));
  const off = await readMacSense({ seeApps: false, health, execFile: exec, statfs, platform: 'darwin' });
  assert.ok(off.topByMemory.every((a) => !('name' in a)), 'no app is named');
  assert.match(off.appsHidden, /off/);
  assert.doesNotMatch(JSON.stringify(off), /Chrome|Safari|Finder/);
  assert.doesNotMatch(macSenseText(off), /Chrome|Safari/); assert.match(macSenseText(off), /hidden/);
  assert.match(macSenseText(on), /using the most memory: LocAI \(part of LocAI\)/);
});

test('the governor: warning holds idle work, critical also releases idle parts and says so once', async () => {
  let pressure = 'normal', t = 0; const released = [], notices = [];
  const gov = createGovernor({ readPressure: async () => pressure, now: () => t, release: async () => { released.push(t); return ['voice model']; }, largestApps: async () => ['Google Chrome', 'Safari', 'Xcode', 'Mail'], notify: (n) => notices.push(n) });
  assert.equal((await gov.mayRunHeavyIdle()).ok, true);
  pressure = 'warning'; t += 20_000;
  const w = await gov.mayRunHeavyIdle(); assert.equal(w.ok, false); assert.match(w.why, /warning/);
  assert.equal(gov.heldNow('checkup'), true);
  pressure = 'critical'; t += 20_000; await gov.refresh();
  t += 20_000; await gov.refresh(); t += 20_000; await gov.refresh();
  assert.equal(released.length, 1, 'released once on entering critical');
  assert.equal(notices.length, 1, 'said once per critical spell'); assert.deepEqual(notices[0].apps, ['Google Chrome', 'Safari', 'Xcode'], 'the largest apps, named');
  pressure = 'normal'; t += 20_000; assert.equal((await gov.mayRunHeavyIdle()).ok, true);
  pressure = 'critical'; t += 20_000; await gov.refresh(); assert.equal(notices.length, 2, 'a new spell is said again');
  const a = gov.state().acts;
  assert.deepEqual([a.warning, a.critical, a.idleHeld, a.checkupsHeld, a.released, a.notices, a.turnsHeld, a.warmReadsHeld], [1, 2, 1, 1, 2, 2, 0, 0], 'every act counted; turns and warm reads are never held');
  // Not measured (no LocAI app running): nothing is held back.
  pressure = 'mystery'; t += 20_000; assert.equal((await gov.mayRunHeavyIdle()).ok, true);
});

test('quitting asks first, is bound to one app, is graceful, and is reported only when really gone', async () => {
  let running = PS, t = 0; const calls = [];
  const exec = (cmd, args, _o, cb) => { calls.push([cmd, ...args]); if (cmd === 'osascript') running = running.split('\n').filter((l) => !l.includes('Safari')).join('\n'); setImmediate(() => cb(null, cmd === 'ps' ? running : '', '')); };
  const q = createQuitApp({ execFile: exec, now: () => t, sleep: async () => { t += 500; } });
  assert.deepEqual(await q.ask('Finder'), { ok: false, code: 'protected', app: 'Finder' });
  assert.equal((await q.ask('LocAI Voice')).code, 'protected', "LocAI's own parts are never offered");
  assert.equal((await q.ask('Pages')).code, 'not-running');
  const a = await q.ask('safari');
  assert.equal(a.ok, true); assert.equal(a.app, 'Safari'); assert.equal(a.expiresAt, QUIT_APPROVAL_MS);
  assert.equal(calls.filter(([c]) => c === 'osascript').length, 0, 'asking quits nothing');
  assert.equal((await q.confirm(a.approvalId, 'Google Chrome')).code, 'approval-mismatch', 'the approval is for the app shown, no other');
  const b = await q.ask('Safari');
  const r = await q.confirm(b.approvalId, 'Safari');
  assert.deepEqual([r.ok, r.app, r.quit], [true, 'Safari', true]);
  const osa = calls.find(([c]) => c === 'osascript');
  assert.deepEqual(osa.slice(-1), ['Safari'], 'the name is an argument, never spliced into the script');
  assert.match(osa.join(' '), /tell application \(item 1 of argv\) to quit/);
  assert.ok(!calls.some(([c]) => c === 'kill' || c === 'pkill' || c === 'killall'), 'never by force');
  assert.equal((await q.confirm(b.approvalId, 'Safari')).code, 'no-approval', 'one use');
  // An app that does not go (it asks to save): still open, never "quit".
  running = PS; const stubborn = createQuitApp({ execFile: (cmd, args, _o, cb) => setImmediate(() => cb(null, cmd === 'ps' ? PS : '', '')), now: () => t, sleep: async () => { t += 1000; } });
  const c = await stubborn.ask('Safari'); const s = await stubborn.confirm(c.approvalId, 'Safari');
  assert.deepEqual([s.quit, s.stillOpen], [false, true]);
  // Expired, and declined.
  const d = await stubborn.ask('Safari'); t += QUIT_APPROVAL_MS + 1; assert.equal((await stubborn.confirm(d.approvalId, 'Safari')).code, 'approval-expired');
  const e = await stubborn.ask('Safari'); assert.equal(stubborn.decline(e.approvalId), true); assert.equal((await stubborn.confirm(e.approvalId)).code, 'no-approval');
  // Ambiguous.
  const two = createQuitApp({ execFile: (cmd, args, _o, cb) => setImmediate(() => cb(null, `1 1 1 /A/Notes.app/x\n2 1 1 /A/Notes Helper.app/y`, '')) });
  assert.equal((await two.ask('note')).code, 'which-app', 'two apps fit a partial name: TAI asks which'); assert.equal((await two.ask('notes')).app, 'Notes', 'an exact name wins');
});

test('the preferences, the routes and the setting that hides app names', async () => {
  assert.deepEqual(sanitizeStandingPrefs({ seeApps: 'yes', speakUp: 'loud' }), DEFAULT_STANDING_PREFS);
  assert.deepEqual(DEFAULT_STANDING_PREFS, { seeApps: true, speakUp: 'important', quietHours: { start: '22:00', end: '08:00' }, quietSet: false, idleWork: true, keepSignedIn: [] }, 'seeing running apps is on by default; speaking up is Important only; quiet hours are 10 pm to 8 am until Ty sets his own');
  const dir = mkdtempSync(join(tmpdir(), 'standing-'));
  const exec = execOf({ 'ps -A': PS, 'sysctl vm.swapusage': SWAP, 'pmset -g batt': BATT });
  const svc = createStandingService({ prefsDir: dir, health, guardRequest: (req) => (req.headers?.['x-locai-client'] === 'locai-app' ? { ok: true } : { ok: false, code: 403, error: 'no' }), readBoundedJson: async (req) => ({ body: req.body }), execFile: exec, statfs, platform: 'darwin' });
  const call = async (method, path, body) => { let out; await svc.handle(new URL(`http://x/tai/standing/${path}`), { method, headers: { 'x-locai-client': 'locai-app' }, body }, (code, b) => { out = { code, body: b }; }); return out; };
  assert.equal((await svc.handle(new URL('http://x/tai/standing/mac'), { method: 'GET', headers: {} }, (code) => assert.equal(code, 403))), true, 'guarded');
  const mac = await call('GET', 'mac');
  assert.equal(mac.code, 200); assert.match(mac.body.text, /Google Chrome/);
  assert.deepEqual((await call('POST', 'prefs', { seeApps: false })).body, { seeApps: false, speakUp: 'important', quietHours: { start: '22:00', end: '08:00' }, quietSet: false, idleWork: true, keepSignedIn: [] });
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'standing.json'), 'utf8')).prefs, { seeApps: false, speakUp: 'important', quietHours: { start: '22:00', end: '08:00' }, quietSet: false, idleWork: true, keepSignedIn: [] }, 'kept on this Mac');
  assert.doesNotMatch(JSON.stringify((await call('GET', 'mac')).body), /Chrome/, 'off: no names, also in the text');
  assert.equal((await call('POST', 'quit/ask', { app: 'Safari' })).body.code, 'apps-hidden', 'off: TAI cannot offer to quit what he cannot see');
  assert.equal((await call('GET', 'governor')).body.level, 'warning');
});

test('H5 (v6.8.8.6 session 6): keepSignedIn is off for every site; only https origins are kept, deduplicated, at most 20; the route keeps and reads them', async () => {
  assert.deepEqual(sanitizeStandingPrefs({}).keepSignedIn, [], 'off by default');
  assert.deepEqual(sanitizeStandingPrefs({ keepSignedIn: 'https://parkrdu.com' }).keepSignedIn, [], 'not a list is nothing');
  const mixed = sanitizeStandingPrefs({ keepSignedIn: ['https://parkrdu.com', 'http://parkrdu.com', 'https://parkrdu.com/RaleighDurhamBooking/', 'https://parkrdu.com', 'ftp://example.com', 'not a url', 42, null, 'https://example.com:8443', 'https://test.example.com'] }).keepSignedIn;
  assert.deepEqual(mixed, ['https://parkrdu.com', 'https://example.com:8443', 'https://test.example.com'], 'https origins only: no http, no path, no other scheme, no repeats');
  const many = Array.from({ length: 30 }, (_, i) => `https://site${i}.example.com`);
  assert.equal(sanitizeStandingPrefs({ keepSignedIn: many }).keepSignedIn.length, 20, 'at most 20 sites');
  assert.deepEqual(sanitizeStandingPrefs({ keepSignedIn: many }).keepSignedIn, many.slice(0, 20), 'the first 20 are kept');
  const dir = mkdtempSync(join(tmpdir(), 'standing-keep-'));
  const svc = createStandingService({ prefsDir: dir, health, guardRequest: (req) => (req.headers?.['x-locai-client'] === 'locai-app' ? { ok: true } : { ok: false, code: 403, error: 'no' }), readBoundedJson: async (req) => ({ body: req.body }), platform: 'darwin' });
  const call = async (method, path, body) => { let out; await svc.handle(new URL(`http://x/tai/standing/${path}`), { method, headers: { 'x-locai-client': 'locai-app' }, body }, (code, b) => { out = { code, body: b }; }); return out; };
  assert.deepEqual((await call('GET', 'prefs')).body.keepSignedIn, []);
  assert.deepEqual((await call('POST', 'prefs', { keepSignedIn: ['https://parkrdu.com', 'http://insecure.example.com'] })).body.keepSignedIn, ['https://parkrdu.com']);
  assert.deepEqual((await call('POST', 'prefs', { seeApps: false })).body.keepSignedIn, ['https://parkrdu.com'], 'another setting leaves it');
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'standing.json'), 'utf8')).prefs.keepSignedIn, ['https://parkrdu.com'], 'kept on this Mac');
  assert.deepEqual((await call('POST', 'prefs', { keepSignedIn: [] })).body.keepSignedIn, [], 'turned off again');
});

test('Gate 6: the standing state keeps a Mail line only as a count, a marker only as a date, and counts', async () => {
  const { createStandingState, MAIL_COUNT_LINE } = await import('./state.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'standing-state-'));
  const st = createStandingState({ dir, now: () => 5000 });
  assert.equal(st.note({ kind: 'mail', text: 'From Sam: lunch moved to Friday' }), null, 'Mail text is refused');
  assert.ok(st.note({ kind: 'mail', text: '3 new emails since 2:14 PM.' }), 'a count is kept');
  assert.ok(MAIL_COUNT_LINE.test('1 new email since 9:05 AM.'));
  st.patch({ mailMarker: '2026-11-17T14:00:00.000Z', loops: [{ id: 'job:1', what: 'Train times', owner: 'tai', from: 'job', state: 'open', createdAt: 1 }], board: [{ kind: 'notice', text: 'sneaked in' }] });
  const s = st.load();
  assert.equal(s.mailMarker, '2026-11-17T14:00:00.000Z'); assert.equal(s.loops.length, 1);
  assert.deepEqual(s.board.map((b) => b.text), ['3 new emails since 2:14 PM.'], 'the board is written only through note()');
  assert.equal(st.count('beatsWake').beatsWake, 1); assert.equal(st.count('made-up'), null);
  assert.equal(st.patch({ mailMarker: 'From Sam' }).mailMarker, null, 'a marker that is not a date is dropped');
  const raw = readFileSync(join(dir, 'standing-state.json'), 'utf8');
  assert.doesNotMatch(raw, /Sam|lunch/);
});

/* ── v6.8.7.4 the close: Ty's answer 5 (the governor) and answer 2 (the quit window) ── */
import { holds, WORK_KINDS } from './governor.mjs';
import { createNoticeQueue } from '../tai-store/noticer.mjs';

test('answer 5: work on Apple\'s on-device model (the note, noticing) runs under warning and waits only under critical; Qwen\'s work and check-ups nobody asked for wait under warning', async () => {
  assert.deepEqual(WORK_KINDS, ['idle', 'checkup', 'apple']);
  for (const [level, apple, idle] of [['normal', false, false], ['unknown', false, false], ['warning', false, true], ['critical', true, true]]) {
    assert.equal(holds(level, 'apple'), apple, `apple at ${level}`); assert.equal(holds(level, 'idle'), idle, `idle at ${level}`); assert.equal(holds(level, 'checkup'), idle, `checkup at ${level}`);
  }
  let p = 'warning';
  const g = createGovernor({ readPressure: async () => p });
  assert.equal((await g.mayRunHeavyIdle('apple')).ok, true); assert.equal((await g.mayRunHeavyIdle('idle')).ok, false); assert.equal((await g.mayRunHeavyIdle('checkup')).ok, false);
  assert.equal(g.heldNow('apple'), false);
  const a = g.state().acts; assert.deepEqual([a.appleRanUnderWarning, a.appleHeld, a.idleHeld, a.checkupsHeld], [2, 0, 1, 1]);
  p = 'critical'; await g.refresh(true);
  assert.equal(g.heldNow('apple'), true); assert.equal(g.state().acts.appleHeld, 1);
  // The launcher's idle answer for each kind (the page's note job asks with kind=apple).
  let level = 'warning';
  const svc = createStandingService({ prefsDir: mkdtempSync(join(tmpdir(), 'locai-close-')), health: { sample: async () => ({ memoryPressure: level }) }, platform: 'linux', guardRequest: () => ({ ok: true }), readBoundedJson: async () => ({ body: {} }) });
  assert.doesNotMatch((await svc.idleCheck('apple')).why ?? '', /memory pressure/, 'warning: the note may run (it still waits for an idle Mac)');
  assert.match((await svc.idleCheck('idle')).why ?? '', /memory pressure is warning/);
  level = 'critical'; await svc.governor.refresh(true);
  assert.match((await svc.idleCheck('apple')).why ?? '', /memory pressure is critical/);
});

test('answer 5: noticing waits while the governor holds Apple\'s on-device work, and runs once it does not', async () => {
  let held = true; const timers = []; const decided = [];
  const q = createNoticeQueue({ decide: async () => { decided.push(1); return { values: {} }; }, store: { put: async () => ({}), list: async () => [] }, idleMs: 1, held: () => held, heldRecheckMs: 5,
    schedule: (fn, ms) => { const t = { fn, ms, unref() {} }; timers.push(t); return t; } });
  q.enqueue({ sessionId: 's1', mode: 'qwen-apple', startedAt: 1, turns: [{ id: 'u1', role: 'user', text: 'I will send the invoice on Friday.' }] });
  timers.shift().fn(); await new Promise((r) => setImmediate(r));
  assert.equal(decided.length, 0, 'held: nothing read'); assert.equal(timers.at(-1)?.ms, 5, 'looked at again later');
  held = false; timers.shift().fn(); await q.idle();
  assert.ok(decided.length >= 1, 'released: it runs');
});

test('answer 2: the launcher\'s approval for a quit lasts about 15 seconds', async () => {
  assert.equal(QUIT_APPROVAL_MS, 15_000);
});

/* ── v6.8.8.6 session 2, Gate A: loops merge by id, Mail "At least", the Today time, per-account markers ── */
const L = (o) => ({ id: 'job:1', what: 'Look up train times', owner: 'tai', due: null, from: 'job', ref: '1', state: 'open', createdAt: 100, ...o });

test('A3 mergeLoops: merged by id, never a swap; a loop absent from a patch is kept', async () => {
  const { mergeLoops } = await import('./state.mjs');
  const cur = [L({ id: 'job:1' }), L({ id: 'job:2', what: 'Second', createdAt: 200 })];
  const out = mergeLoops(cur, [L({ id: 'job:3', what: 'Third', createdAt: 300 })]);
  assert.deepEqual(out.map((l) => l.id), ['job:1', 'job:2', 'job:3'], 'old behaviour: the patch replaced the whole list, so a beat built from nothing wiped it');
  assert.deepEqual(mergeLoops(cur, []).map((l) => l.id), ['job:1', 'job:2'], 'an empty patch changes nothing');
});

test('A3 mergeLoops: a closed loop never reopens, in either order of two windows', async () => {
  const { mergeLoops } = await import('./state.mjs');
  const open = L(), closed = L({ state: 'closed', outcome: 'done', closedAt: 500, closedBy: 'tia' });
  const a = mergeLoops(mergeLoops([open], [closed]), [open]);          // window 1 closes it, window 2 still holds the stale open copy
  const b = mergeLoops(mergeLoops([open], [open]), [closed]);          // the other order
  for (const out of [a, b]) { assert.equal(out.length, 1); assert.equal(out[0].state, 'closed', 'old behaviour: the later write won, so a stale open copy reopened it'); assert.equal(out[0].outcome, 'done'); }
});

test('A3 mergeLoops: Ty\'s close wins over any later write; a known outcome replaces unknown; drop removes only closed', async () => {
  const { mergeLoops } = await import('./state.mjs');
  const ty = L({ state: 'closed', outcome: 'done', closedAt: 500, closedBy: 'ty' });
  assert.equal(mergeLoops([ty], [L({ state: 'closed', outcome: 'failed', closedAt: 600, closedBy: 'tia' })])[0].closedBy, 'ty', 'a later close by TIA does not replace Ty\'s');
  assert.equal(mergeLoops([ty], [L()])[0].state, 'closed', 'nor does an open copy');
  const tia = L({ state: 'closed', outcome: 'done', closedAt: 500, closedBy: 'tia' });
  assert.equal(mergeLoops([tia], [L({ state: 'closed', outcome: 'failed', closedAt: 600, closedBy: 'tia' })])[0].outcome, 'done', 'between two of TIA\'s closes the first stands');
  assert.equal(mergeLoops([tia], [ty])[0].closedBy, 'ty', 'Ty closing it after TIA did replaces it');
  const unk = L({ state: 'closed', outcome: 'unknown', closedAt: 500, closedBy: 'tia' });
  assert.equal(mergeLoops([unk], [L({ state: 'closed', outcome: 'failed', closedAt: 600, closedBy: 'tia' })])[0].outcome, 'failed', 'a recorded outcome replaces unknown');
  const open = L({ id: 'job:9', what: 'Still going' });
  assert.deepEqual(mergeLoops([tia, open], [], ['job:1', 'job:9']).map((l) => l.id), ['job:9'], 'drop removes the closed one and never an open one');
});

test('A3 mergeLoops: over the cap the oldest closed go first, an open loop is never dropped for room', async () => {
  const { mergeLoops, LOOPS_MAX } = await import('./state.mjs');
  assert.equal(LOOPS_MAX, 300);
  const many = Array.from({ length: LOOPS_MAX + 5 }, (_, i) => L({ id: `job:${i}`, what: `n${i}`, createdAt: i, ...(i < LOOPS_MAX ? { state: 'closed', outcome: 'done', closedAt: 1000 + i, closedBy: 'tia' } : {}) }));
  const out = mergeLoops([], many);
  assert.equal(out.length, LOOPS_MAX);
  assert.deepEqual(out.filter((l) => l.state === 'open').length, 5, 'all five open loops stay');
  assert.ok(!out.some((l) => l.id === 'job:0'), 'the oldest closed one went first');
});

test('A1 sanitizeLoop: a legacy done loop is closed with outcome unknown; outcome and closedBy are checked', async () => {
  const { sanitizeLoop } = await import('./state.mjs');
  const legacy = sanitizeLoop({ id: 'job:1', what: 'x', state: 'done', closedAt: 5 });
  assert.equal(legacy.state, 'closed'); assert.equal(legacy.outcome, 'unknown', 'nothing recorded how it ended');
  const bad = sanitizeLoop({ id: 'job:2', what: 'x', state: 'closed', outcome: 'exploded', closedBy: 'Sam' });
  assert.equal(bad.outcome, 'unknown'); assert.ok(!('closedBy' in bad));
  const open = sanitizeLoop({ id: 'job:3', what: 'x', state: 'open', outcome: 'done', closedBy: 'ty', closedAt: 9 });
  assert.equal(open.state, 'open'); assert.ok(!('outcome' in open) && !('closedBy' in open) && !('closedAt' in open), 'an open loop carries no close fields');
});

test('A4 MAIL_COUNT_LINE accepts "At least N new emails since …" and nothing that names a sender', async () => {
  const { MAIL_COUNT_LINE } = await import('./state.mjs');
  assert.ok(MAIL_COUNT_LINE.test('At least 3 new emails since 2:14 pm.'));
  assert.ok(MAIL_COUNT_LINE.test('3 new emails since 2:14 pm.'));
  assert.ok(!MAIL_COUNT_LINE.test('At least 3 new emails from Sam since 2:14 pm.'), 'a sender is never a count');
  assert.ok(!MAIL_COUNT_LINE.test('At least many new emails since 2:14 pm.'));
});

test('A4/A8 the state keeps todaySeenAt as a number and mailMarkers as account id and date only; patch merges loops', async () => {
  const { createStandingState } = await import('./state.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'standing-gate-a-'));
  const st = createStandingState({ dir, now: () => 5000 });
  assert.equal(st.patch({ todaySeenAt: 1_700_000_000_000 }).todaySeenAt, 1_700_000_000_000);
  assert.equal(st.patch({ todaySeenAt: 'yesterday' }).todaySeenAt, null, 'not a number: dropped');
  const m = st.patch({ mailMarkers: { 'acct:abc-1': '2026-11-17T14:00:00Z', 'acct:bad': 'Sam wrote', 'sam@example.test': '2026-11-17T14:00:00Z', 'acct:x y': '2026-11-17T14:00:00Z' } }).mailMarkers;
  assert.deepEqual(m, { 'acct:abc-1': '2026-11-17T14:00:00.000Z' }, 'only acct:<id> keys with a date survive');
  st.patch({ loops: [L({ id: 'job:1' }), L({ id: 'job:2', what: 'Two', createdAt: 200 })] });
  const s = st.patch({ loops: [L({ id: 'job:1', state: 'closed', outcome: 'failed', closedAt: 700, closedBy: 'tia' })] });
  assert.deepEqual(s.loops.map((l) => [l.id, l.state, l.outcome ?? null]), [['job:1', 'closed', 'failed'], ['job:2', 'open', null]], 'old behaviour: a patch with one loop swapped the list and lost job:2');
  const t = st.patch({ loops: [L({ id: 'job:1' })] });
  assert.equal(t.loops.find((l) => l.id === 'job:1').state, 'closed', 'a stale open copy does not reopen it');
  assert.deepEqual(st.patch({ dropLoops: ['job:1', 'job:2'] }).loops.map((l) => l.id), ['job:2'], 'dropLoops removes closed only');
});
