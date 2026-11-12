// v6.8.7.1 Gate 1: LocAI Browser, Read tier. The address rules, the consent rule, the bundle's own rules (no privacy
// permissions, a normal windowed app), and every browser-sim step against the Linux twin, which runs the very same page
// scripts as the app. $0; fixture pages on 127.0.0.1 only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkBrowserUrl, addressFromWords, HTTP_REFUSAL } from './browser-policy.mjs';
import { capabilityFor, CONSENT_CAPABILITIES, STANDING_READS } from './consent.mjs';
import { APPS, sourceHash } from './build.mjs';
import { runBrowserSim } from './browser-sim.mjs';

const root = process.cwd();

test('addresses: https only; http refused with its reason; loopback only for fixtures; no credentials or other schemes', () => {
  assert.deepEqual(checkBrowserUrl('https://www.apple.com/'), { ok: true, url: 'https://www.apple.com/' });
  assert.deepEqual(checkBrowserUrl('http://www.apple.com/'), { ok: false, code: 'http-refused', reason: HTTP_REFUSAL });
  assert.equal(checkBrowserUrl('http://127.0.0.1:5173/x.html').code, 'http-refused', 'loopback is refused outside the fixtures');
  assert.equal(checkBrowserUrl('http://127.0.0.1:5173/x.html', { allowLoopback: true }).ok, true);
  assert.equal(checkBrowserUrl('http://example.com/', { allowLoopback: true }).code, 'http-refused');
  assert.equal(checkBrowserUrl('https://user:pw@example.com/').code, 'credentials-in-url');
  for (const bad of ['file:///etc/passwd', 'javascript:alert(1)', 'ftp://example.com/', 'data:text/html,hi']) assert.equal(checkBrowserUrl(bad).code, 'scheme-refused', bad);
  assert.equal(addressFromWords('apple.com'), 'https://apple.com');
  assert.equal(addressFromWords('bbc.co.uk/news.'), 'https://bbc.co.uk/news');
  assert.equal(addressFromWords('the weather'), null);
});

test('consent: Read tier needs browser-read (standing, off until armed); act needs the task\'s browser-interact approval', () => {
  assert.equal(CONSENT_CAPABILITIES['browser-read'].kind, 'standing');
  assert.notEqual(CONSENT_CAPABILITIES['browser-read'].defaultArmed, true, 'off until Ty arms it');
  assert.ok(STANDING_READS.includes('browser-read'));
  for (const op of ['open', 'navigate', 'back', 'observe', 'extract', 'snapshot', 'highlight']) assert.equal(capabilityFor('browser', op), 'browser-read', op);
  for (const op of ['status', 'close', 'stale', 'show']) assert.equal(capabilityFor('browser', op), null, op);
  // v6.8.7.1 Gate 5: type/press/select need the per-task, per-origin Interact approval; a scroll is a read.
  for (const kind of ['type', 'press', 'select']) assert.equal(capabilityFor('browser', 'act', { kind }), 'browser-interact', kind);
  assert.equal(capabilityFor('browser', 'act', { kind: 'scroll' }), 'browser-read');
  assert.equal(CONSENT_CAPABILITIES['browser-interact'].kind, 'per-use'); assert.equal(CONSENT_CAPABILITIES['browser-interact'].perTask, true);
  assert.ok(capabilityFor('browser', 'fixture-owner-input').refuse, 'the twin test seam is never reachable through the launcher');
});

test('bundle: LocAI Browser holds no macOS privacy permissions and is a normal windowed app; page scripts are part of its hash', () => {
  assert.deepEqual({ bundle: APPS.browser.bundle, exe: APPS.browser.exe, id: APPS.browser.id, plist: APPS.browser.plist }, { bundle: 'LocAI Browser.app', exe: 'LocAIBrowser', id: 'local.locai.browser', plist: 'Browser/Info.plist' });
  const plist = readFileSync(join(root, 'scripts/tai-native/Browser/Info.plist'), 'utf8');
  assert.doesNotMatch(plist, /UsageDescription/, 'no usage-description keys');
  assert.doesNotMatch(plist, /LSUIElement|LSBackgroundOnly/, 'not a background agent');
  assert.doesNotMatch(plist, /NSAppTransportSecurity/, 'App Transport Security stays at its default');
  const sources = APPS.browser.sources(join(root, 'scripts/tai-native'));
  assert.equal(sources[0], 'Shared/BrokerCore.swift');
  assert.ok(sources.every(f => f === 'Shared/BrokerCore.swift' || f.startsWith('Browser/')), 'Browser sources only (no Senses modules)');
  assert.deepEqual(APPS.browser.resources(join(root, 'scripts/tai-native')), ['Browser/page/act.js', 'Browser/page/extract.js', 'Browser/page/highlight.js', 'Browser/page/observe.js', 'Browser/page/results.js', 'Browser/page/setup.js']);
  assert.match(sourceHash(root, 'browser'), /^[0-9a-f]{64}$/);
  const swift = readFileSync(join(root, 'scripts/tai-native/Browser/BrowserModule.swift'), 'utf8');
  assert.match(swift, /WKWebsiteDataStore\.nonPersistent\(\)/);
  assert.match(swift, /WKContentWorld\.world\(name: "locai"\)/);
  assert.match(swift, /orderFront\(nil\)/);
  const outsideShow = swift.replace(/func showWindow\(\) \{[\s\S]*?\n    \}/, '');
  assert.doesNotMatch(outsideShow, /makeKeyAndOrderFront|activate\(/, 'never takes focus, except when the owner clicks the thumbnail (showWindow)');
  assert.doesNotMatch(swift, /CGEvent|postEvent|mouseDown\(with|NSEvent\.mouseEvent/, 'no synthesized mouse or key events');
});

test('browser-sim against the twin: every step passes with its own code', async () => {
  const lines = [];
  const out = await runBrowserSim({ twin: true, root, log: (l) => lines.push(l) });
  const failing = out.steps.filter(s => s.status !== 'pass');
  assert.deepEqual(failing, [], lines.join('\n'));
  const ids = out.steps.map(s => s.id);
  for (const id of ['launch', 'window', 'excluded-fields', 'extract-article', 'http-only-refused', 'download-refused', 'redirect-to-http-refused', 'dialogs-refused', 'injection-inert', 'mutating-stale', 'live-frame', 'evidence-frame', 'back', 'close']) assert.ok(ids.includes(id), id);
});
