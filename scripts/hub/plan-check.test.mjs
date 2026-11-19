// plan-check.test.mjs (v6.8.7.5 Gate 7 corrective 3): the free planning check runs on a folder and an issue text with no
// network, and its numbers are the app's own (the same request the Hub sends, the same price function as the button).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const script = join(dirname(fileURLToPath(import.meta.url)), 'plan-check.mjs');
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'locai-plan-check-test-'));
  mkdirSync(join(dir, 'src/utils'), { recursive: true }); mkdirSync(join(dir, 'tests'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{"name":"w","version":"1.0.0"}');
  writeFileSync(join(dir, 'src/utils/api.js'), `// api.js: the video polling path\nexport function pollVideo() { return 'Video check failed'; }\n${Array.from({ length: 300 }, (_, i) => `// line ${i + 3}`).join('\n')}\n`);
  writeFileSync(join(dir, 'tests/api.test.js'), "import { pollVideo } from '../src/utils/api.js';\npollVideo();\n");
  writeFileSync(join(dir, 'issue.md'), '# Say what stopped\n\nWhen checking on a video fails it says "Video check failed". Where: `src/utils/api.js`. Also "not anywhere in here".\n\n## Acceptance\n- [ ] The message says LocAI stopped checking.\n');
  return dir;
}
/* No network: any attempt to fetch fails the run loudly. */
const run = (dir, extra) => spawnSync(process.execPath, [script, '--copy', dir, '--issue', join(dir, 'issue.md'), ...extra], { encoding: 'utf8', timeout: 240_000, env: { ...process.env, HTTPS_PROXY: 'http://127.0.0.1:9', HTTP_PROXY: 'http://127.0.0.1:9', NO_PROXY: '' } });

test('prints the size in tokens and the estimate for the named Lead, from the assembled request', () => {
  const dir = fixture();
  try {
    const r = run(dir, ['--lead', 'gemini:gemini-3.5-flash', '--ceiling', '5', '--json']);
    assert.equal(r.status, 0, r.stderr);
    const o = JSON.parse(r.stdout);
    assert.equal(o.lead, 'gemini gemini-3.5-flash'); assert.equal(o.priceKnown, true);
    assert.equal(o.request.toolSchemas, 0);
    assert.ok(o.request.characters > 5000 && o.request.inputTokens === Math.ceil(o.request.characters / 3.5), JSON.stringify(o.request));
    assert.equal(o.request.outputCapTokens, 8000);
    assert.deepEqual(o.lines.excerpts, ['src/utils/api.js:1-40 (named in the issue)']);   // the quoted string's hit is inside lines already shown
    assert.deepEqual(o.lines.notFound, ['not anywhere in here']);
    assert.ok(o.lines.characters > 0 && o.lines.characters <= o.lines.capCharacters && o.lines.capCharacters === 16000);
    assert.ok(o.estimateUsd.shownOnButton > o.estimateUsd.low && o.estimateUsd.low > 0);
    assert.ok(Math.abs(o.planningLimitUsd - Math.min(2 * o.estimateUsd.shownOnButton, 1.25)) < 1e-9);
    assert.equal(o.wouldSend, true);
    /* A longer issue costs more, by the same function: the figure follows the request. */
    writeFileSync(join(dir, 'issue.md'), `# Say what stopped\n\n${'More detail about the failure. '.repeat(400)}\n`);
    const longer = JSON.parse(run(dir, ['--lead', 'gemini:gemini-3.5-flash', '--ceiling', '5', '--json']).stdout);
    assert.ok(longer.request.inputTokens > o.request.inputTokens + 2500 && longer.estimateUsd.shownOnButton > o.estimateUsd.shownOnButton);
    /* A ceiling too small for it: the check says the call would not be sent. */
    const small = JSON.parse(run(dir, ['--lead', 'gemini:gemini-3.5-flash', '--ceiling', '0.01', '--json']).stdout);
    assert.equal(small.wouldSend, false); assert.ok(Math.abs(small.planningLimitUsd - 0.0025) < 1e-9);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the plain report names the request, and --print shows it; a missing --lead is refused', () => {
  const dir = fixture();
  try {
    const r = run(dir, ['--lead', 'gemini:gemini-3.5-flash', '--print']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^Planning request for gemini gemini-3\.5-flash: ONE call, no tool schemas\. Nothing was sent\.\nSize: [\d,]+ characters, about [\d,]+ input tokens\. Output cap: 8,000 tokens\./);
    assert.match(r.stdout, /Estimate shown on the button: \$\d+\.\d{4} /);
    assert.match(r.stdout, /── REQUEST ──\nGOAL:\n/); assert.match(r.stdout, /You have NO tools in this turn/);
    assert.match(r.stdout, /--- src\/utils\/api\.js · lines 1-40 of \d+ · named in the issue/);
    const bad = run(dir, []);
    assert.equal(bad.status, 2); assert.match(bad.stderr, /name the Lead model with --lead provider:model/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
