// v6.8.8.10 session 2, Gate A: the Desktop Bridge's one set of rules (scripts/tai-native/desktop-bridge.mjs), its three standing
// consents (consent.mjs), the one list of operations, the stand-in (fixture-senses.mjs, which obeys the ledger) and the build's
// pasteboard typecheck (build.mjs pasteboardAccessFlags). The Swift twin (Senses/DesktopBridgeRules.swift) is held equal by source
// text here and by running it in tests/live-session/v68810-s2-gate-a-swift.ts (NOT RUN without swiftc). Made-up text only; no Mac.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DESKTOP_BRIDGE_OPS, DESKTOP_CONSENT_OF, DESKTOP_FINDER_MAX_ITEMS, DESKTOP_CLIPBOARD_MAX_CHARS, DESKTOP_SCRIPT_DEADLINE_MS, DESKTOP_NAME_MAX_CHARS,
  DESKTOP_BROWSERS, DESKTOP_SECRET_PATTERNS, desktopClipboardRefusal, desktopWebUrl, desktopLine,
  DESKTOP_PAGE_DEADLINE_MS, DESKTOP_EVENT_TIMEOUT_S, DESKTOP_FIRST_GRANT_EVENT_TIMEOUT_S, DESKTOP_FIRST_GRANT_SCRIPT_DEADLINE_MS,
  DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS, DESKTOP_FINDER_ID, desktopReadBudget, desktopConfirmedAfter,
  DESKTOP_WINDOWS_MAX, DESKTOP_OWN_TAB_REASON, desktopIsOwnTab, desktopFindPage, DESKTOP_TABS_EACH_SIDE, DESKTOP_FOUND,
} from './desktop-bridge.mjs';
import { STANDING_READS, CONSENT_CAPABILITIES, capabilityFor, createConsentLedger } from './consent.mjs';
import { NATIVE_OPERATIONS, operationsOf } from './native-operations.mjs';
import { createSensesTwins } from './fixture-senses.mjs';
import { pasteboardAccessFlags, PASTEBOARD_ACCESS_SOURCE } from './build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const KINDS = ['desktop-finder', 'desktop-browser', 'desktop-clipboard'];

test('clipboard text: a card number, a code, a secret is refused; plain text is not', () => {
  assert.equal(desktopClipboardRefusal('4111 1111 1111 1111'), 'card-number');
  assert.equal(desktopClipboardRefusal('482913'), 'one-time-code');
  assert.equal(desktopClipboardRefusal('1234'), 'one-time-code');
  assert.equal(desktopClipboardRefusal('12345678'), 'one-time-code');
  assert.equal(desktopClipboardRefusal('your code is 482913'), 'one-time-code');
  assert.equal(desktopClipboardRefusal('Verification: 5521'), 'one-time-code');
  for (const s of ['sk-proj-abcdefghijklmnopqrstuv', 'token ghp_abcdefghijklmnopqrstuvwx', 'github_pat_abcdefghijklmnopqrstuvwxyz', 'xoxb-1234567890-abcdef',
    'id AKIAABCDEFGHIJKLMNOP here', 'AIzaSyA-abcdefghijklmnopqrstuvwxyz0123456', '-----BEGIN RSA PRIVATE KEY-----\nabc', 'password: hunter2x', 'Secret = abcd1234'])
    assert.equal(desktopClipboardRefusal(s), 'secret', s);
  for (const s of ['The meeting moved to Thursday at three.', 'the task-runner', 'meeting at 1530 in room 12', 'Remember to buy 3 apples', '', null, undefined, 'skeleton-key-of-the-tower is a skit'])
    assert.equal(desktopClipboardRefusal(s), null, String(s));
  // a long text with a code word and digits is not "short", so not refused as a code
  assert.equal(desktopClipboardRefusal(`The postal code is 12345. ${'Plain words here. '.repeat(10)}`), null);
});

test('web address: http and https only, at most 2000 characters, one token', () => {
  assert.equal(desktopWebUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(desktopWebUrl('  HTTP://example.com  '), 'HTTP://example.com');
  for (const u of ['file:///Users/x/a.txt', 'chrome://settings', 'javascript:alert(1)', 'data:text/html,hi', 'about:blank', 'https://a b.com', '', null, 'https://' + 'a'.repeat(2000)])
    assert.equal(desktopWebUrl(u), null, String(u).slice(0, 30));
  assert.equal(desktopWebUrl('https://example.com/' + 'a'.repeat(1900)) !== null, true);
});

test('desktopLine: one line, control characters gone, at most 300 characters', () => {
  assert.equal(desktopLine('a\n\tb   c\u0000d'), 'a b c d');
  assert.equal(desktopLine('x'.repeat(500)).length, DESKTOP_NAME_MAX_CHARS);
  assert.equal(desktopLine(null), '');
});

test('the three consents are standing, off by default, may stay on, and the capability maps to them', () => {
  assert.deepEqual(Object.values(DESKTOP_CONSENT_OF).sort(), [...KINDS].sort());
  for (const id of KINDS) {
    assert.equal(CONSENT_CAPABILITIES[id].kind, 'standing', id);
    assert.ok(!CONSENT_CAPABILITIES[id].defaultArmed, `${id} is never armed by default`);
    assert.ok(STANDING_READS.includes(id), `${id} may stay on`);
  }
  for (const op of DESKTOP_BRIDGE_OPS) assert.equal(capabilityFor('desktopBridge', op), DESKTOP_CONSENT_OF[op]);
  const refused = capabilityFor('desktopBridge', 'writeClipboard');
  assert.equal(typeof refused, 'object'); assert.match(refused.refuse, /no governed operation/);
});

test('the real ledger: an unarmed read is refused, an armed one authorized, standing allowed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-desktop-ledger-'));
  try {
    let t = 1_800_000_000_000;
    const ledger = createConsentLedger({ selfRoot: dir, now: () => t, write: false, persist: false });
    for (const op of DESKTOP_BRIDGE_OPS) {
      const off = ledger.authorize('desktopBridge', op, {}, undefined);
      assert.equal(off.ok, false, `${op} unarmed`); assert.equal(off.code, 'consent');
    }
    const armed = ledger.arm('desktop-clipboard', { standing: true });
    assert.equal(armed.ok, true); assert.equal(armed.standing, true);
    assert.equal(ledger.authorize('desktopBridge', 'clipboard', {}, undefined).ok, true);
    assert.equal(ledger.authorize('desktopBridge', 'finderSelection', {}, undefined).ok, false, 'only the one armed');
    assert.equal(ledger.authorize('desktopBridge', 'nope', {}, undefined).ok, false, 'an unknown op');
    const st = ledger.state().find((c) => c.id === 'desktop-clipboard');
    assert.equal(st.canStand, true); assert.equal(st.armed, true); assert.equal(st.standing, true);
    for (const id of ['desktop-finder', 'desktop-browser']) { const s = ledger.state().find((c) => c.id === id); assert.equal(s.armed, false, id); assert.equal(s.canStand, true); }
    ledger.disarm('desktop-clipboard');
    assert.equal(ledger.authorize('desktopBridge', 'clipboard', {}, undefined).ok, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the one list of operations has desktopBridge exactly as the module says; the page row holds the same standing reads', () => {
  assert.deepEqual([...NATIVE_OPERATIONS.desktopBridge], [...DESKTOP_BRIDGE_OPS]);
  assert.deepEqual([...operationsOf('desktopBridge')], ['finderSelection', 'browserTab', 'clipboard']);
  const row = read('src/components/TaiCapabilityRow.tsx');
  const list = /export const STANDING_READS = Object\.freeze\(\[([^\]]*)\] as const\)/.exec(row)?.[1] ?? '';
  const names = [...list.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
  assert.deepEqual(names, [...STANDING_READS], 'TaiCapabilityRow STANDING_READS equals consent.mjs');
  const swift = read('scripts/tai-native/Senses/DesktopBridgeModule.swift');
  assert.match(swift, /let id = "desktopBridge"/);
  assert.deepEqual([...(/"operations":\s*\[([^\]]*)\]/.exec(swift)?.[1] ?? '').matchAll(/"(\w+)"/g)].map((m) => m[1]), [...DESKTOP_BRIDGE_OPS], 'the Swift manifest');
});

/* ── the stand-in ── */
const twinOf = (...behave) => createSensesTwins({ behave: new Set(behave) }).desktopBridge;
const ask = (twin, op, args = {}) => { const seen = []; twin.invoke({ op, args, finish: (v) => seen.push(['finished', v]), fail: (code, message, cls, extra) => seen.push(['failed', code, message, cls, extra]) }); return seen[0]; };

test('the stand-in: its manifest is the list, an operation it lacks is refused and never finished', () => {
  const t = twinOf();
  assert.deepEqual([...t.manifest().operations], [...DESKTOP_BRIDGE_OPS]);
  assert.equal(t.manifest().id, 'desktopBridge');
  const r = ask(t, 'setClipboard'); assert.equal(r[0], 'failed'); assert.notEqual(r[0], 'finished');
});

test('the stand-in, Finder: two items, none, and many (twenty named, truncated, total 23)', () => {
  const two = ask(twinOf(), 'finderSelection')[1]; assert.equal(two.items.length, 2); assert.equal(two.total, 2); assert.equal(two.truncated, false); assert.equal(two.running, true);
  const none = ask(twinOf('desktop-finder-none'), 'finderSelection')[1]; assert.deepEqual(none.items, []); assert.equal(none.total, 0);
  const many = ask(twinOf('desktop-finder-many'), 'finderSelection')[1];
  assert.equal(many.items.length, DESKTOP_FINDER_MAX_ITEMS); assert.equal(DESKTOP_FINDER_MAX_ITEMS, 20); assert.equal(many.total, 23); assert.equal(many.truncated, true);
});

test('the stand-in, browser: the tab, none, private, internal, never-touch (behave flag and the args list)', () => {
  const tab = ask(twinOf(), 'browserTab')[1]; assert.equal(tab.browser, 'Google Chrome'); assert.match(tab.url, /^https:\/\//); assert.ok(tab.title);
  assert.equal(ask(twinOf('desktop-browser-none'), 'browserTab')[1].browser, null);
  const priv = ask(twinOf('desktop-browser-private'), 'browserTab')[1]; assert.equal(priv.private, true); assert.equal(priv.url, undefined);
  const internal = ask(twinOf('desktop-browser-internal'), 'browserTab')[1]; assert.equal(internal.reason, 'not-a-web-page'); assert.equal(internal.url, undefined);
  const flagged = ask(twinOf('desktop-browser-never-touch'), 'browserTab'); assert.deepEqual(flagged.slice(0, 2), ['failed', 'NEVER_TOUCH']);
  const listed = ask(twinOf(), 'browserTab', { neverTouch: ['com.google.Chrome'] }); assert.deepEqual(listed.slice(0, 2), ['failed', 'NEVER_TOUCH']);
});

test('the stand-in, clipboard: text, empty, a code, a secret, denied, long (4000 characters, truncated)', () => {
  const ok = ask(twinOf(), 'clipboard')[1]; assert.equal(ok.kind, 'text'); assert.equal(ok.truncated, false); assert.equal(ok.chars, ok.text.length);
  assert.equal(ask(twinOf('desktop-clipboard-empty'), 'clipboard')[1].empty, true);
  const otp = ask(twinOf('desktop-clipboard-otp'), 'clipboard'); assert.deepEqual(otp.slice(0, 2), ['failed', 'SENSITIVE_CLIPBOARD']); assert.match(otp[2], /one-time code/); assert.equal(otp[4].why, 'one-time-code');
  const secret = ask(twinOf('desktop-clipboard-secret'), 'clipboard'); assert.deepEqual(secret.slice(0, 2), ['failed', 'SENSITIVE_CLIPBOARD']); assert.match(secret[2], /password or a key/);
  assert.doesNotMatch(JSON.stringify(secret), /sk-proj/, 'the refusal never repeats the secret');
  assert.deepEqual(ask(twinOf('desktop-clipboard-denied'), 'clipboard').slice(0, 2), ['failed', 'CLIPBOARD_DENIED']);
  const long = ask(twinOf('desktop-clipboard-long'), 'clipboard')[1]; assert.equal(long.text.length, DESKTOP_CLIPBOARD_MAX_CHARS); assert.equal(long.chars, 7000); assert.equal(long.truncated, true);
});

/* ── Swift parity by source text (the functions themselves run in v68810-s2-gate-a-swift.ts) ── */
test('DesktopBridgeRules.swift holds the same constants, browsers and secret marks as desktop-bridge.mjs', () => {
  const swift = read('scripts/tai-native/Senses/DesktopBridgeRules.swift');
  const num = (name) => Number(new RegExp(`let ${name} = (\\d+)`).exec(swift)?.[1]);
  assert.equal(num('DESKTOP_FINDER_MAX_ITEMS'), DESKTOP_FINDER_MAX_ITEMS);
  assert.equal(num('DESKTOP_CLIPBOARD_MAX_CHARS'), DESKTOP_CLIPBOARD_MAX_CHARS);
  assert.equal(num('DESKTOP_SCRIPT_DEADLINE_MS'), DESKTOP_SCRIPT_DEADLINE_MS);
  assert.equal(num('DESKTOP_NAME_MAX_CHARS'), DESKTOP_NAME_MAX_CHARS);
  // v6.8.8.11 s2 (Gate C): the first-grant budget's
  assert.equal(num('DESKTOP_EVENT_TIMEOUT_S'), DESKTOP_EVENT_TIMEOUT_S);
  assert.equal(num('DESKTOP_FIRST_GRANT_EVENT_TIMEOUT_S'), DESKTOP_FIRST_GRANT_EVENT_TIMEOUT_S);
  assert.equal(num('DESKTOP_FIRST_GRANT_SCRIPT_DEADLINE_MS'), DESKTOP_FIRST_GRANT_SCRIPT_DEADLINE_MS);
  assert.equal(/let DESKTOP_FINDER_ID = "([^"]+)"/.exec(swift)?.[1], DESKTOP_FINDER_ID);
  const browsers = Object.fromEntries([...(/DESKTOP_BROWSERS: \[String: String\] = \[([^\]]*)\]/.exec(swift)?.[1] ?? '').matchAll(/"([^"]+)":\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual(browsers, { ...DESKTOP_BROWSERS });
  // each secret pattern: the JS source string, with each backslash doubled for a Swift string literal, appears in order
  const block = /DESKTOP_SECRET_PATTERNS: \[\(String, Bool\)\] = \[([\s\S]*?)\n\]/.exec(swift)?.[1] ?? '';
  const swiftPatterns = [...block.matchAll(/\("((?:[^"\\]|\\.)*)",\s*(true|false)\)/g)].map((m) => ({ src: m[1].replace(/\\\\/g, '\\'), caseless: m[2] === 'true' }));
  assert.equal(swiftPatterns.length, DESKTOP_SECRET_PATTERNS.length);
  DESKTOP_SECRET_PATTERNS.forEach((p, i) => { assert.equal(swiftPatterns[i].src, p.source.replace(/\\\//g, '/'), `pattern ${i}`); assert.equal(swiftPatterns[i].caseless, p.flags.includes('i'), `pattern ${i} case`); });
  // the module's script reads the browsers it names
  const module = read('scripts/tai-native/Senses/DesktopBridgeModule.swift');
  for (const id of Object.keys(DESKTOP_BROWSERS)) assert.ok(module.includes(`"${id}"`) || module.includes(`application id "${id}"`), id);
});

/* ── v6.8.8.11 s2 (Gate C): the first macOS Automation question is waited for ── */
test('the budgets: each event gives up before its script does, and the script before the page', () => {
  assert.ok(DESKTOP_EVENT_TIMEOUT_S * 1000 < DESKTOP_SCRIPT_DEADLINE_MS);
  assert.ok(DESKTOP_FIRST_GRANT_EVENT_TIMEOUT_S * 1000 < DESKTOP_FIRST_GRANT_SCRIPT_DEADLINE_MS);
  assert.ok(DESKTOP_SCRIPT_DEADLINE_MS < DESKTOP_PAGE_DEADLINE_MS);
  assert.ok(DESKTOP_FIRST_GRANT_SCRIPT_DEADLINE_MS < DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS);
});

const LIVE = { first: false, eventSeconds: 4, deadlineMs: 5000 }, FIRST = { first: true, eventSeconds: 28, deadlineMs: 30000 };
const CHROME = 'com.google.Chrome';

test('desktopReadBudget: first until the app has answered, and first when he asked to test it', () => {
  assert.deepEqual(desktopReadBudget(DESKTOP_FINDER_ID, []), FIRST);
  assert.deepEqual(desktopReadBudget(DESKTOP_FINDER_ID, [CHROME]), FIRST, 'another app answering says nothing of this one');
  assert.deepEqual(desktopReadBudget(DESKTOP_FINDER_ID, [DESKTOP_FINDER_ID]), LIVE);
  assert.deepEqual(desktopReadBudget(DESKTOP_FINDER_ID, new Set([DESKTOP_FINDER_ID])), LIVE);
  assert.deepEqual(desktopReadBudget(DESKTOP_FINDER_ID, [DESKTOP_FINDER_ID], true), FIRST);
  assert.deepEqual(desktopReadBudget(DESKTOP_FINDER_ID, [DESKTOP_FINDER_ID], 'true'), LIVE, 'only true itself');
});

test('desktopConfirmedAfter: an answer adds, a refusal takes out, nothing known leaves it', () => {
  const F = DESKTOP_FINDER_ID, after = (before, what) => desktopConfirmedAfter(before, F, what);
  assert.deepEqual(after([], { answered: true }), [F]);
  assert.deepEqual(after([CHROME], { answered: true }), [F, CHROME].sort());
  assert.deepEqual(after([F], { answered: true }), [F], 'never twice');
  assert.deepEqual(after([], { errorNumber: -1728 }), [F], "the app's own error: macOS let the question through");
  for (const errorNumber of [-1743, -1744]) assert.deepEqual(after([F, CHROME], { errorNumber }), [CHROME], String(errorNumber));
  assert.deepEqual(after([F], { answered: true, errorNumber: -1743 }), [], 'a refusal wins');
  for (const what of [{}, { answered: false }, { errorNumber: -1712 }, { errorNumber: -600 }, { errorNumber: 0 }, undefined]) {
    assert.deepEqual(desktopConfirmedAfter([], F, what), [], JSON.stringify(what));
    assert.deepEqual(desktopConfirmedAfter([F], F, what), [F], JSON.stringify(what));
  }
});

test('DesktopBridgeModule.swift: no fixed event limit left, a stopped read starts no script', () => {
  const module = read('scripts/tai-native/Senses/DesktopBridgeModule.swift');
  assert.doesNotMatch(module, /with timeout of \d/, 'every limit comes from the budget');
  assert.equal([...module.matchAll(/with timeout of \\\(seconds\) seconds/g)].length, 5, 'test, Finder, Chrome, Chrome\'s windows, Safari');
  const tab = module.slice(module.indexOf('private func browserTab('), module.indexOf('// ── the clipboard'));
  const main = tab.slice(tab.indexOf('DispatchQueue.main.async'));
  const stopped = main.indexOf('guard !call.finished else { return }'), script = main.indexOf('self.run(call');
  assert.ok(stopped >= 0 && script > stopped, 'looked at before any script');
});

test('AutomationGrants.swift keeps the answered apps per build, owner-only; the Desktop Bridge and Media both use it, each in its own file', () => {
  const grants = read('scripts/tai-native/Senses/AutomationGrants.swift');
  assert.match(grants, /o\["build"\] as\? String == mark/, 'another build\'s answers are not read');
  assert.match(grants, /withJSONObject: \["build": mark, "apps": next\]/);
  assert.match(grants, /apps\.filter \{ known\.contains\(\$0\) \}/);
  assert.match(grants, /\.posixPermissions: 0o600/);
  assert.match(grants, /desktopConfirmedAfter\(confirmed, app: app,/, 'the one rule');
  const bridge = read('scripts/tai-native/Senses/DesktopBridgeModule.swift'), media = read('scripts/tai-native/Senses/MediaModule.swift');
  assert.match(bridge, /AutomationGrants\(file: "desktop-automation\.json"/); assert.match(media, /AutomationGrants\(file: "media-automation\.json"/);
  for (const [name, src] of [['bridge', bridge], ['media', media]]) { assert.match(src, /grants\.confirmed/, name); assert.match(src, /grants\.note\(/, name); assert.doesNotMatch(src, /loadConfirmed|"build": mark/, `${name} keeps no copy of its own`); }
});

test('desktopIsOwnTab: this Mac by its loopback names on any port, and nothing that only looks like it', () => {
  for (const u of ['http://localhost', 'http://localhost/', 'http://localhost:5173/tai', 'https://127.0.0.1:8443/x', 'http://[::1]:5173', 'HTTP://LOCALHOST:5173/', '  http://localhost?x=1  ', 'http://localhost#a'])
    assert.equal(desktopIsOwnTab(u), true, u);
  for (const u of ['http://localhost.evil.com', 'http://127.0.0.1.evil.com', 'http://evil.com/localhost', 'http://localhost@evil.com', 'https://example.com/?u=http://localhost', 'chrome://settings', 'about:blank', '', null, undefined])
    assert.equal(desktopIsOwnTab(u), false, String(u));
});

/* ── v6.9 S1 (A2): the page behind LocAI's own, or beside it ── */
/** One tab's line: window front to back, 1 when minimized, steps from the active tab, address, title. */
const tab = (window, minimized, steps, address, title = '') => [window, minimized, steps, address, title].join('\t');
const found = (rows, port) => desktopFindPage(rows.join('\n'), port);
const OWN = 'http://localhost:5173/';

test('desktopFindPage: the next window first, then the nearest other tab (right side first), then a minimized window', () => {
  assert.deepEqual([...DESKTOP_FOUND], ['next-window', 'other-tab', 'minimized-window']);
  const mini = tab(1, 1, 0, 'https://mini.example/', 'Mini'), left = tab(1, 0, -1, 'https://left.example/', 'Left'), right = tab(1, 0, 1, 'https://right.example/', 'Right');
  const near = tab(3, 0, 0, 'https://third.example/', 'Third'), second = tab(2, 0, 0, 'https://second.example/', 'Second');
  // whatever order the lines come in
  for (const rows of [[mini, left, right, near, second], [second, near, right, left, mini]])
    assert.deepEqual(found(rows), { url: 'https://second.example/', title: 'Second', reason: 'next-window', others: 1 });
  assert.deepEqual(found([mini, left, right]), { url: 'https://right.example/', title: 'Right', reason: 'other-tab', others: 1 });
  assert.equal(found([tab(1, 0, 2, 'https://two.example/'), left]).url, 'https://left.example/', 'nearer beats the right side');
  assert.equal(found([tab(2, 0, 1, 'https://w2.example/'), tab(1, 0, -3, 'https://w1.example/')]).url, 'https://w1.example/', 'the front window\'s tabs before the next one\'s');
  assert.deepEqual(found([mini, tab(2, 1, 0, 'https://mini2.example/')]), { url: 'https://mini.example/', title: 'Mini', reason: 'minimized-window', others: 1 });
});

test('desktopFindPage: own and non-web pages passed over, bad lines ignored, a title with tabs, others, the port', () => {
  const real = tab(3, 0, 0, 'https://example.com/a', 'Tide\ttimes');
  const rows = [tab(1, 0, 0, OWN, 'LocAI'), tab(1, 0, 1, 'http://127.0.0.1:5173/tia'), tab(2, 0, 0, 'chrome://newtab/', 'New Tab'), tab(2, 0, 1, 'devtools://x'), real];
  assert.deepEqual(found(rows), { url: 'https://example.com/a', title: 'Tide times', reason: 'next-window', others: 0 });
  for (const lines of ['', null, undefined, rows.slice(0, 4).join('\n')]) assert.equal(desktopFindPage(lines), null, String(lines));
  const bad = ['https://bare.example/', 'x\t0\t0\thttps://a.example/\tA', '1\t\t0\thttps://b.example/', '1\t0\t1.5\thttps://c.example/', '1\t0\thttps://d.example/', '1234567\t0\t0\thttps://e.example/', '1\t0\t0', ''];
  assert.equal(found(bad), null);
  assert.deepEqual(found([...bad, '2\t0\t0\thttps://example.org']), { url: 'https://example.org', title: '', reason: 'next-window', others: 0 });
  // others counts only the pages as near as the one taken
  assert.equal(found([tab(1, 1, 0, 'https://m.example/'), tab(1, 0, 1, 'https://t.example/'), tab(2, 0, 0, 'https://w.example/'), tab(3, 0, 0, 'https://x.example/'), tab(4, 0, 0, 'https://y.example/')]).others, 2);
  // a page of his own on another port is a page like any other; with no port said, any port is LocAI's
  const two = [tab(1, 0, 0, 'http://localhost:3000/', 'Mine'), real];
  assert.equal(found(two, '5173').url, 'http://localhost:3000/');
  assert.equal(found(two).url, 'https://example.com/a');
});

test('the page-elsewhere rule in Swift: the same constants and pattern, and the module asks it when the front window has no page', () => {
  const rules = read('scripts/tai-native/Senses/DesktopBridgeRules.swift'), module = read('scripts/tai-native/Senses/DesktopBridgeModule.swift');
  assert.equal(Number(/let DESKTOP_WINDOWS_MAX = (\d+)/.exec(rules)?.[1]), DESKTOP_WINDOWS_MAX);
  assert.equal(Number(/let DESKTOP_TABS_EACH_SIDE = (\d+)/.exec(rules)?.[1]), DESKTOP_TABS_EACH_SIDE);
  assert.equal(/let DESKTOP_OWN_TAB_REASON = "([^"]+)"/.exec(rules)?.[1], DESKTOP_OWN_TAB_REASON);
  assert.deepEqual([...(/let DESKTOP_FOUND = \[([^\]]*)\]/.exec(rules)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1]), [...DESKTOP_FOUND]);
  // the two readings themselves are run side by side, on every port, in tests/live-session/v68810-s2-gate-a-swift.ts
  for (const src of [rules, read('scripts/tai-native/desktop-bridge.mjs')]) assert.ok(src.includes('(?:localhost|127\\\\.0\\\\.0\\\\.1|'), 'the same loopback names');
  assert.match(module, /if lines\.first == "no-page" \{ self\.pageElsewhere\(/, 'a minimized or utility window');
  assert.match(module, /guard let url, !desktopIsOwnTab\(url, port: port\) else \{ self\.pageElsewhere\(/, 'LocAI, or not a web page');
  assert.match(module, /guard bundleId == "com\.google\.Chrome" else \{ call\.finish\(none\)/, 'no other window of Safari is read');
  assert.match(module, /desktopFindPage\(o\.text, port: port\)/);
  for (const src of [module, read('scripts/tai-native/fixture-senses.mjs')]) assert.ok(!src.includes('Abilities › This Mac'));
  assert.ok(module.includes('press Test permission in Abilities › Permissions & Sources.'));
});

test('the Chrome scripts: the mode is looked at before any address, incognito skipped, a minimized window gives its active tab only', () => {
  const module = read('scripts/tai-native/Senses/DesktopBridgeModule.swift');
  const windows = /static func windowsScript[\s\S]*?""" \}/.exec(module)?.[0] ?? '';
  assert.match(windows, /tell application id "com\.google\.Chrome"/);
  assert.match(windows, /if mode of w is not "incognito" then/);
  assert.ok(windows.indexOf('mode of w') >= 0 && windows.indexOf('mode of w') < windows.indexOf('URL of'), 'looked at before any address is read');
  assert.match(windows, /if k > \\\(DESKTOP_WINDOWS_MAX\) then exit repeat/);
  assert.match(windows, /stepsAway >= -\\\(DESKTOP_TABS_EACH_SIDE\) and stepsAway <= \\\(DESKTOP_TABS_EACH_SIDE\)/);
  const minimized = windows.slice(windows.indexOf('if isMinimized is true then'), windows.indexOf('else', windows.indexOf('if isMinimized is true then')));
  assert.match(minimized, /active tab of w/); assert.doesNotMatch(minimized, /tabs of w/);
  assert.match(windows, /set sep to \(character id 9\)/);
  assert.doesNotMatch(windows, /&\s*tab\b|\btab\s*&/, 'in Chrome\'s own words `tab` is a browser tab');
  // the first script, for the window in front: a minimized one is passed over, and incognito is said before any address
  const start = module.indexOf('if (count of windows) is 0 then return "no-window"');
  const front = module.slice(start, module.indexOf('end timeout', start));
  assert.ok(start >= 0);
  assert.match(front, /if isMinimized is not true then/);
  assert.ok(front.indexOf('if mode of w is "incognito" then return "private"') < front.indexOf('URL of t'));
  assert.match(front, /return "no-page"/);
});

test('the stand-in: each arrangement of windows and tabs gives the real rule\'s answer; with none, no address', () => {
  const answer = (...b) => { const { fixture, browser, bundleId, ...said } = ask(twinOf(...b), 'browserTab')[1]; assert.equal(browser, 'Google Chrome'); return said; };
  const page = { url: 'https://example.com/tides?day=1', title: 'Tide times for the week' };
  assert.deepEqual(answer('desktop-browser-locai'), { ...page, reason: 'next-window', others: 0, behindLocAI: true });
  assert.deepEqual(answer('desktop-browser-only-locai'), { reason: DESKTOP_OWN_TAB_REASON });
  assert.deepEqual(answer('desktop-browser-locai-tabs'), { ...page, reason: 'other-tab', others: 2, behindLocAI: true });
  assert.deepEqual(answer('desktop-browser-utility'), { ...page, reason: 'next-window', others: 0 });
  assert.deepEqual(answer('desktop-browser-minimized'), { ...page, reason: 'minimized-window', others: 0, behindLocAI: true });
  assert.deepEqual(answer('desktop-browser-internal'), { reason: 'not-a-web-page' });
  assert.deepEqual(answer(), page, 'a page in front has no reason');
});

/** One stand-in kept across reads, its behaviour changed as he changes it in macOS; `last` is the script's budget. */
const running = () => {
  const behave = new Set(), twin = createSensesTwins({ behave }).desktopBridge;
  const last = () => { const r = twin.automation.reads.at(-1); return r && [r.app, r.deadlineMs, r.eventSeconds]; };
  return { behave, twin, last, ask: (op, args) => ask(twin, op, args) };
};

test('the stand-in: the first read of each app is waited for, the next is not; a refusal starts it over', () => {
  const s = running(), F = DESKTOP_FINDER_ID;
  assert.equal(s.ask('finderSelection')[0], 'finished'); assert.deepEqual(s.last(), [F, 30000, 28]);
  assert.equal(s.ask('finderSelection')[0], 'finished'); assert.deepEqual(s.last(), [F, 5000, 4]);
  s.ask('browserTab'); assert.deepEqual(s.last(), [CHROME, 30000, 28], 'Finder answering says nothing of Chrome');
  s.ask('browserTab'); assert.deepEqual(s.last(), [CHROME, 5000, 4]);
  s.behave.add('desktop-automation-denied');
  assert.deepEqual(s.ask('finderSelection').slice(0, 2), ['failed', 'AUTOMATION_DENIED']);
  assert.deepEqual(s.twin.automation.confirmed, [CHROME]);
  s.behave.delete('desktop-automation-denied');
  s.ask('finderSelection'); assert.deepEqual(s.last(), [F, 30000, 28], 'first again');
});

test('the stand-in: an unanswered question is AUTOMATION_PENDING and stays unconfirmed; a slow confirmed app is TIMEOUT and stays confirmed', () => {
  const s = running(), F = DESKTOP_FINDER_ID;
  s.behave.add('desktop-automation-pending');
  for (let i = 0; i < 2; i++) { const r = s.ask('finderSelection'); assert.deepEqual(r.slice(0, 2), ['failed', 'AUTOMATION_PENDING']); assert.match(r[2], /Test permission in Abilities › Permissions & Sources\./); assert.equal(r[3], 'denied'); assert.deepEqual(s.last(), [F, 30000, 28]); }
  assert.deepEqual(s.twin.automation.confirmed, []);
  s.behave.delete('desktop-automation-pending'); s.ask('finderSelection');
  s.behave.add('desktop-app-slow');
  const slow = s.ask('finderSelection'); assert.deepEqual(slow.slice(0, 2), ['failed', 'TIMEOUT']); assert.equal(slow[3], 'deadline'); assert.deepEqual(s.last(), [F, 5000, 4]);
  assert.deepEqual(s.twin.automation.confirmed, [F]);
});

test('the stand-in, Test permission: the app and what it answered only, always the long budget; closed, never-touch and unknown browsers', () => {
  const s = running(), F = DESKTOP_FINDER_ID;
  s.ask('finderSelection'); s.ask('finderSelection');
  for (const [op, args, app, bundleId] of [['finderSelection', { firstGrant: true }, 'Finder', F], ['browserTab', { firstGrant: true, browser: CHROME }, 'Google Chrome', CHROME], ['browserTab', { firstGrant: true, browser: 'com.apple.Safari' }, 'Safari', 'com.apple.Safari']]) {
    const [kind, value] = s.ask(op, args); assert.equal(kind, 'finished');
    const { fixture, ...said } = value; assert.equal(fixture, true); assert.deepEqual(said, { app, bundleId, automation: 'answered' }, 'no path, address or title');
    assert.deepEqual(s.last(), [bundleId, 30000, 28], `${app}: even once confirmed`);
  }
  const scripts = s.twin.automation.reads.length, confirmed = [...s.twin.automation.confirmed];
  assert.deepEqual(s.ask('browserTab', { firstGrant: true, browser: 'com.apple.Safari', neverTouch: ['com.apple.Safari'] }).slice(0, 2), ['failed', 'NEVER_TOUCH']);
  for (const browser of ['org.mozilla.firefox', undefined, F]) assert.deepEqual(s.ask('browserTab', { firstGrant: true, browser }).slice(0, 2), ['failed', 'invalid'], String(browser));
  s.behave.add('desktop-app-closed');
  const shut = s.ask('finderSelection', { firstGrant: true })[1]; assert.equal(shut.automation, 'not-running');
  assert.equal(s.twin.automation.reads.length, scripts, 'no script for a refusal or a closed app'); assert.deepEqual(s.twin.automation.confirmed, confirmed);
});

/* ── the build's pasteboard typecheck ── */
const fake = (answer) => { const calls = []; return { calls, run: async (cmd, args, opts) => { calls.push({ cmd, args, opts }); return answer; } }; };
test('pasteboardAccessFlags: compiles gives the flag; a compile error gives none and its first error; other apps are not checked', async () => {
  const ok = fake({ code: 0, stdout: '', stderr: '' });
  const r = await pasteboardAccessFlags(ROOT, 'senses', ['-D', 'LOCAI_SDK_27'], 'arm64-apple-macosx26.0', ok.run);
  assert.deepEqual(r, { flags: ['-D', 'LOCAI_PASTEBOARD_ACCESS'], checked: true, compiled: true });
  const { cmd, args } = ok.calls[0];
  assert.equal(cmd, 'xcrun'); assert.ok(args.includes('-typecheck')); assert.deepEqual(args.filter((a) => a.endsWith('.swift')), [join(ROOT, 'scripts/tai-native', PASTEBOARD_ACCESS_SOURCE)], 'that file alone');
  const bad = await pasteboardAccessFlags(ROOT, 'senses', [], 'arm64-apple-macosx26.0', fake({ code: 1, stdout: '', stderr: "x.swift:1:2: error: type 'NSPasteboard' has no member 'accessBehavior'\nx.swift:3: error: other\n" }).run);
  assert.deepEqual(bad.flags, []); assert.equal(bad.checked, true); assert.equal(bad.compiled, false);
  assert.match(bad.firstError, /accessBehavior/); assert.doesNotMatch(bad.firstError, /other/);
  const silent = await pasteboardAccessFlags(ROOT, 'senses', [], 't', fake({ code: 1, stdout: '', stderr: '' }).run);
  assert.equal(silent.compiled, false); assert.equal(silent.firstError, null);
  for (const app of ['voice', 'browser']) { const f = fake({ code: 0, stdout: '', stderr: '' }); assert.deepEqual(await pasteboardAccessFlags(ROOT, app, [], 't', f.run), { flags: [], checked: false }); assert.equal(f.calls.length, 0, `${app}: the compiler is not run`); }
});
