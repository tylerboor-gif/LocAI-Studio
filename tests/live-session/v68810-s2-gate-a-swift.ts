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
import { desktopClipboardRefusal, desktopWebUrl, desktopLine, desktopReadBudget, desktopConfirmedAfter, DESKTOP_BROWSERS, DESKTOP_FINDER_ID } from '../../scripts/tai-native/desktop-bridge.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

const INPUTS = ['4111 1111 1111 1111', '482913', '1234', '123', '123456789', 'your code is 482913', 'Verification: 5521', 'sk-proj-abcdefghijklmnopqrstuv', 'ghp_abcdefghijklmnopqrstuvwx',
  'github_pat_abcdefghijklmnopqrstuvwxyz', 'xoxb-1234567890-abcdef', 'id AKIAABCDEFGHIJKLMNOP here', 'AIzaSyA-abcdefghijklmnopqrstuvwxyz0123456', '-----BEGIN RSA PRIVATE KEY-----\nabc',
  'password: hunter2x', 'Secret = abcd1234', 'The meeting moved to Thursday at three.', 'the task-runner', 'meeting at 1530 in room 12', '', '   ', 'skeleton-key-of-the-tower',
  `The postal code is 12345. ${'Plain words here. '.repeat(10)}`, 'https://example.com/a?b=1', '  HTTP://example.com  ', 'file:///Users/x/a.txt', 'chrome://settings', 'javascript:alert(1)',
  'data:text/html,hi', 'https://a b.com', `https://${'a'.repeat(2000)}`, `a\n\tb   c${'x'.repeat(400)}`, 'tab\tseparated\nlines'];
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
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
finishEvidenceSuite('v6.8.8.10 s2 Gate A — the Desktop Bridge rules in Swift equal the JS');
