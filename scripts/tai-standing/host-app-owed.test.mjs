// v6.8.8.6 session 2B (Gate A2 items 5 and 6, launcher side): the app LocAI's own page runs in is marked host and protected
// (OLD: "Quit Google Chrome to free some memory?" was offered while LocAI ran in Chrome), and a loop outcome 'not-owed' is kept
// by the standing state (OLD: it would have read back as 'unknown'). Scripted ps output; no Mac; no app is quit. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { groupApps, parsePsApps, cleanHostApps, readMacSense, macSenseText } from './macSense.mjs';
import { createStandingService } from './service.mjs';
import { sanitizeLoop, mergeLoops, LOOP_OUTCOMES } from './state.mjs';

const GB = 1024 ** 2;   // ps reports KB
const PS = [
  `  101 ${4 * GB}  35.5 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
  `  102 ${1 * GB}  20.0 /Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Framework.framework/Versions/1/Helpers/Google Chrome Helper (Renderer).app/Contents/MacOS/Google Chrome Helper (Renderer)`,
  `  200 ${3 * GB}   1.5 /Applications/Photoshopper.app/Contents/MacOS/Photoshopper`,
  `  300  204800   0.4 /System/Library/CoreServices/Finder.app/Contents/MacOS/Finder`,
].join('\n');
const SWAP = 'vm.swapusage: total = 2048.00M  used = 1124.25M  free = 923.75M  (encrypted)';
const BATT = "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1234)\t63%; discharging; 4:12 remaining present: true";
const execOf = (map) => (cmd, args, _o, cb) => { const k = Object.keys(map).find((x) => `${cmd} ${args.join(' ')}`.startsWith(x)); setImmediate(() => cb(null, k ? map[k] : '', '')); };
const health = { sample: async () => ({ memoryPressure: 'warning', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 16 * 1024 ** 3, availableMemBytes: 2 * 1024 ** 3 }) };
const statfs = (_p, cb) => cb(null, { bavail: 10 * 1024 ** 2, bsize: 4096 });
const exec = execOf({ 'ps -A': PS, 'sysctl vm.swapusage': SWAP, 'pmset -g batt': BATT });

test('v6886.s2b.a2.groupApps_marks_the_host_app_host_and_protected (OLD: Chrome was an ordinary app to quit)', () => {
  const rows = parsePsApps(PS);
  const before = groupApps(rows).find((a) => a.name === 'Google Chrome');
  assert.deepEqual([before.protected, before.host], [false, undefined], 'with no host named, Chrome is an ordinary app (unchanged)');
  const g = groupApps(rows, { hostApps: ['Google Chrome'] });
  const chrome = g.find((a) => a.name === 'Google Chrome');
  assert.equal(chrome.host, true, 'the page\'s browser is marked host'); assert.equal(chrome.protected, true, 'and protected, so it is never offered');
  assert.equal(chrome.bytes, 5 * GB * 1024, 'its helpers still count into its total');
  const ps = g.find((a) => a.name === 'Photoshopper');
  assert.deepEqual([ps.protected, ps.host], [false, undefined], 'another app is untouched');
});

test('v6886.s2b.a2.cleanHostApps_keeps_only_short_plain_names_at_most_eight', () => {
  assert.deepEqual(cleanHostApps(['Google Chrome', ' Brave Browser ', 'Google Chrome']), ['Google Chrome', 'Brave Browser'], 'trimmed, no repeats');
  assert.deepEqual(cleanHostApps(['rm -rf /; x', 'a'.repeat(41), '', null, 'Arc']), ['Arc'], 'shell-looking, too long, empty or missing names are dropped');
  assert.deepEqual(cleanHostApps(Array.from({ length: 12 }, (_, i) => `App ${i}`)).length, 8, 'at most eight');
  assert.deepEqual(cleanHostApps(undefined), []); assert.deepEqual(cleanHostApps('Google Chrome'), [], 'not a list: none');
});

test('v6886.s2b.a2.readMacSense_names_the_host_in_the_top_lists_and_the_text', async () => {
  const r = await readMacSense({ seeApps: true, health, execFile: exec, statfs, platform: 'darwin', hostApps: ['Google Chrome'] });
  const top = r.topByMemory[0];
  assert.equal(top.name, 'Google Chrome', 'Chrome is the biggest');
  assert.deepEqual([top.host, top.protected], [true, true], 'and is host and protected');
  assert.equal(r.topByMemory.find((a) => a.name === 'Photoshopper').host, undefined);
  assert.match(macSenseText(r), /Google Chrome \(LocAI runs in it\)/, 'the text says LocAI runs in it');
  const plain = await readMacSense({ seeApps: true, health, execFile: exec, statfs, platform: 'darwin' });
  assert.doesNotMatch(macSenseText(plain), /LocAI runs in it/, 'no host named: no such note');
  const hidden = await readMacSense({ seeApps: false, health, execFile: exec, statfs, platform: 'darwin', hostApps: ['Google Chrome'] });
  assert.doesNotMatch(JSON.stringify(hidden) + macSenseText(hidden), /Chrome/, 'app names off: the host is not named either');
});

test('v6886.s2b.a2.service_mac_route_passes_the_page_host_through', async () => {
  const svc = createStandingService({ prefsDir: mkdtempSync(join(tmpdir(), 'standing-host-')), health, guardRequest: () => ({ ok: true }), readBoundedJson: async (req) => ({ body: req.body }), execFile: exec, statfs, platform: 'darwin' });
  const get = async (q) => { let out; await svc.handle(new URL(`http://x/tai/standing/mac${q}`), { method: 'GET', headers: {} }, (code, b) => { out = { code, body: b }; }); return out; };
  const withHost = (await get('?host=Google%20Chrome&host=Microsoft%20Edge')).body;
  assert.equal(withHost.topByMemory.find((a) => a.name === 'Google Chrome').host, true, '?host= reaches readMacSense');
  assert.match(withHost.text, /\(LocAI runs in it\)/);
  const none = (await get('')).body;
  assert.equal(none.topByMemory.find((a) => a.name === 'Google Chrome').protected, false, 'no ?host: as before');
  const junk = (await get('?host=' + encodeURIComponent('x;rm -rf /'))).body;
  assert.equal(junk.topByMemory.some((a) => a.host), false, 'a name that is not plain text is ignored');
});

test('v6886.s2b.a2.standing_state_keeps_the_not_owed_outcome (OLD: not in LOOP_OUTCOMES, so it read back unknown)', () => {
  assert.ok(LOOP_OUTCOMES.includes('not-owed'));
  const l = sanitizeLoop({ id: 'noticed:m1', what: 'Ty is in a long term commitment.', from: 'noticed', state: 'closed', outcome: 'not-owed', closedAt: 5, closedBy: 'tia', createdAt: 1 });
  assert.deepEqual([l.state, l.outcome, l.closedBy], ['closed', 'not-owed', 'tia']);
  assert.equal(sanitizeLoop({ id: 'a', what: 'x', state: 'closed', outcome: 'bogus' }).outcome, 'unknown', 'an invented outcome still reads unknown');
  const merged = mergeLoops([sanitizeLoop({ id: 'noticed:m1', what: 'x', from: 'noticed', createdAt: 1 })], [l]);
  assert.deepEqual([merged[0].state, merged[0].outcome], ['closed', 'not-owed'], 'the merge keeps the close');
});
