// v6.8.8.10 session 2, Gate A: LocAI Senses' Desktop Bridge rules (Senses/DesktopBridgeRules.swift, with HandsRules.swift) give the
// same answers as scripts/tai-native/desktop-bridge.mjs for the same made-up inputs (rule 22: one set of rules, two languages).
// Compiled with swiftc where there is one (the CI Mac); NOT RUN without a toolchain. Made-up strings only. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findSwiftc, swiftcMissingReason } from '../../scripts/tai-native/bargein-sim.mjs';
import { desktopClipboardRefusal, desktopWebUrl, desktopLine, desktopReadBudget, desktopConfirmedAfter, desktopIsOwnTab, desktopFindPage, DESKTOP_BROWSERS, DESKTOP_FINDER_ID } from '../../scripts/tai-native/desktop-bridge.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

const INPUTS = ['4111 1111 1111 1111', '482913', '1234', '123', '123456789', 'your code is 482913', 'Verification: 5521', 'sk-proj-abcdefghijklmnopqrstuv', 'ghp_abcdefghijklmnopqrstuvwx',
  'github_pat_abcdefghijklmnopqrstuvwxyz', 'xoxb-1234567890-abcdef', 'id AKIAABCDEFGHIJKLMNOP here', 'AIzaSyA-abcdefghijklmnopqrstuvwxyz0123456', '-----BEGIN RSA PRIVATE KEY-----\nabc',
  'password: hunter2x', 'Secret = abcd1234', 'The meeting moved to Thursday at three.', 'the task-runner', 'meeting at 1530 in room 12', '', '   ', 'skeleton-key-of-the-tower',
  `The postal code is 12345. ${'Plain words here. '.repeat(10)}`, 'https://example.com/a?b=1', '  HTTP://example.com  ', 'file:///Users/x/a.txt', 'chrome://settings', 'javascript:alert(1)',
  'data:text/html,hi', 'https://a b.com', `https://${'a'.repeat(2000)}`, `a\n\tb   c${'x'.repeat(400)}`, 'tab\tseparated\nlines'];
// v6.8.8.13 s1 (A2): LocAI's own page, and the page behind it
const PORTS = ['', '5173', '3000', 'x.*'];
const ADDRESSES = ['http://localhost', 'http://localhost/', 'http://localhost:5173/tai', 'https://localhost:8443', 'http://127.0.0.1', 'http://127.0.0.1:8081/a?b=1', 'http://[::1]', 'http://[::1]:5173/x', 'HTTP://LOCALHOST:5173/', 'https://127.0.0.1#a',
  '  http://localhost?q=1  ', 'http://localhost.evil.com', 'http://127.0.0.1.evil.com', 'http://evil.com/localhost', 'http://localhost@evil.com', 'http://localhost:abc/', 'http://127.0.0.10/', 'ftp://localhost/', 'chrome://settings', 'about:blank',
  '', '   ', 'https://example.com/?u=http://localhost'];
const LOCAI = '1\t0\t0\thttp://localhost:5173/\tLocAI Studio', REAL = '3\t0\t0\thttps://example.com/tides\tTide\ttimes\tfor the week';
const row = (w: number, m: number, s: number, url: string, title = '') => [w, m, s, url, title].join('\t');
const LEFT = row(1, 0, -1, 'https://left.example/', 'Left'), RIGHT = row(1, 0, 1, 'https://right.example/', 'Right'), MINI = row(2, 1, 0, 'https://mini.example/', 'Mini');
const PAGES = ['', '\n\n', LOCAI, `${LOCAI}\n2\t0\t0\thttp://127.0.0.1:8081/\tLocAI`, `${REAL}\n${LOCAI}`, `${LOCAI}\n${REAL}\n4\t0\t0\thttps://example.org/\tSecond`, `${LOCAI}\n2\t0\t0\tchrome://newtab/\tNew Tab\nabout:blank\t\n\t\n${REAL}`,
  '1\t0\t0\tchrome://settings\tSettings', '1\t0\t0\thttps://example.com', `1\t0\t0\thttp://localhost.evil.com/\tNot LocAI\n${REAL}`, '1\t0\t0\t  https://example.com/x  \t  Spaced   title  ', `1\t0\t0\thttps://example.com/\t${'x'.repeat(400)}`,
  [MINI, LEFT, RIGHT, REAL].join('\n'), [MINI, LEFT, RIGHT].join('\n'), [RIGHT, LEFT, MINI].join('\n'), [row(1, 0, 2, 'https://two.example/'), LEFT].join('\n'), [row(2, 0, 1, 'https://w2.example/'), row(1, 0, -3, 'https://w1.example/')].join('\n'),
  [MINI, row(3, 1, 0, 'https://mini2.example/')].join('\n'), [MINI, RIGHT, REAL, row(4, 0, 0, 'https://y.example/'), row(5, 0, 0, 'https://z.example/')].join('\n'),
  [row(1, 0, 0, 'http://localhost:3000/', 'Mine'), REAL].join('\n'), 'https://bare.example/', 'x\t0\t0\thttps://a.example/\tA', '1\t\t0\thttps://b.example/', '1\t0\t1.5\thttps://c.example/', '1\t0\thttps://d.example/', '1234567\t0\t0\thttps://e.example/', '1\t0\t0', '1\t0\t-0\thttps://f.example/'];
const C = { claim: undefined as never };
const opts = { ...C, id: 'v68810.s2.gate_a.swift_desktop_rules_equal_the_js', evidence: 'artifact' as const, sourceRef: 'Senses/DesktopBridgeRules.swift desktopClipboardRefusal / desktopWebUrl / desktopLine vs desktop-bridge.mjs (tests/support/desktop-bridge-rules/main.swift)' };
const tool = findSwiftc();
if (!tool) notRun(opts, swiftcMissingReason());
else {
  const dir = mkdtempSync(join(tmpdir(), 'locai-desktop-rules-'));
  try {
    proves({ ...opts, sourceRef: `${opts.sourceRef} compiled with ${tool.version}` }, () => {
      const exe = join(dir, 'desktop-rules-sim'), cases = join(dir, 'cases.json');
      writeFileSync(cases, JSON.stringify(INPUTS));
      const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-o', exe, join(process.cwd(), 'tests/support/desktop-bridge-rules/main.swift'), join(process.cwd(), 'scripts/tai-native/Senses/DesktopBridgeRules.swift'), join(process.cwd(), 'scripts/tai-native/Senses/HandsRules.swift')], { encoding: 'utf8', timeout: 600000 });
      assert.equal(c.status, 0, `compile failed: ${`${c.stdout}${c.stderr}`.slice(-3000)}`);
      const r = spawnSync(exe, [cases], { encoding: 'utf8', timeout: 60000 });
      assert.equal(r.status, 0, r.stderr);
      const got = JSON.parse(r.stdout) as { clip: Array<string | null>; url: Array<string | null>; line: string[] };
      INPUTS.forEach((s, i) => {
        assert.equal(got.clip[i], desktopClipboardRefusal(s), `refusal of ${JSON.stringify(s).slice(0, 50)}`);
        assert.equal(got.url[i], desktopWebUrl(s), `web address of ${JSON.stringify(s).slice(0, 50)}`);
        assert.equal(got.line[i], desktopLine(s), `line of ${JSON.stringify(s).slice(0, 50)}`);
      });
      // v6.8.8.11 s2 (Gate C): every app, with every set of confirmed apps, and every way a script ends
      const apps = [DESKTOP_FINDER_ID, ...Object.keys(DESKTOP_BROWSERS)], sets = [[], ...apps.map(a => [a]), [apps[2]!, apps[0]!], [...apps]];
      const budget = apps.flatMap(app => sets.flatMap(confirmed => [true, false].map(firstGrant => ({ app, confirmed, firstGrant }))));
      const after = apps.flatMap(app => sets.flatMap(confirmed => [true, false].flatMap(answered => [null, -1743, -1744, -1712, -600, 0, -1728, 1].map(errorNumber => ({ app, confirmed, answered, errorNumber })))));
      writeFileSync(cases, JSON.stringify({ budget, after }));
      const r2 = spawnSync(exe, [cases], { encoding: 'utf8', timeout: 60000 });
      assert.equal(r2.status, 0, r2.stderr);
      const grant = JSON.parse(r2.stdout) as { budget: unknown[]; after: string[][] };
      budget.forEach((c, i) => assert.deepEqual(grant.budget[i], desktopReadBudget(c.app, c.confirmed, c.firstGrant), `budget ${JSON.stringify(c)}`));
      after.forEach((c, i) => assert.deepEqual(grant.after[i], desktopConfirmedAfter(c.confirmed, c.app, c), `after ${JSON.stringify(c)}`));
      writeFileSync(cases, JSON.stringify({ own: ADDRESSES, pages: PAGES, ports: PORTS }));
      const r3 = spawnSync(exe, [cases], { encoding: 'utf8', timeout: 60000 });
      assert.equal(r3.status, 0, r3.stderr);
      const byPort = JSON.parse(r3.stdout) as Array<{ own: boolean[]; pages: unknown[] }>;
      PORTS.forEach((port, n) => {
        ADDRESSES.forEach((u, i) => assert.equal(byPort[n]!.own[i], desktopIsOwnTab(u, port), `own tab ${JSON.stringify(u)} on port "${port}"`));
        PAGES.forEach((l, i) => assert.deepEqual(byPort[n]!.pages[i], desktopFindPage(l, port), `page found in ${JSON.stringify(l).slice(0, 80)} on port "${port}"`));
      });
      assert.equal(desktopIsOwnTab('http://localhost:3000/', '5173'), false, 'another page of his own on this Mac is a page like any other'); assert.equal(desktopIsOwnTab('http://localhost:3000/'), true, 'with no port said, any');
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
finishEvidenceSuite('v6.8.8.10 s2 Gate A — the Desktop Bridge rules in Swift equal the JS');
