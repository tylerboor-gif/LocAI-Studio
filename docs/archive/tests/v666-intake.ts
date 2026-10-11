import { FIXTURE_FILES } from '../scripts/make-selfheal-fixture.mjs';
// v6.6.6 §41 — CHECKPOINT ONE: contained source intake + self-heal fixture.
//
// These drive the REAL intake and the REAL contained workspace. Nothing is
// mocked except the transport hop, and no network or provider is touched.
import { strict as assert } from 'node:assert';
import { readFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AdmZip from 'adm-zip';
import { createHash } from 'node:crypto';
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
import { inspectZip, extractZip, ZIP_LIMITS } from '../scripts/heal/intake.mjs';
import * as S from '../scripts/heal/session.mjs';
import { detectVerification, describeSnapshot, CONTAINMENT_NOTE } from '../src/utils/sourceIntake';

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1600) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');
const WS = mkdtempSync(join(tmpdir(), 'locai-v666-'));
const FIXTURE = 'tests/fixtures/LocAI-SelfHeal-Smoke.zip';

// ── §3 — the intake stays ORCHESTRATION ONLY ──────────────────────────────
await test('§3: sourceIntake.ts orchestrates; it does not reimplement validation', () => {
  const intake = src('src/utils/sourceIntake.ts');
  /* The hardened rules live in scripts/heal/intake.mjs and are audited there.
     A second copy here would mean two sets of traversal rules and only one of
     them getting reviewed — so this file must contain none of them. */
  const code = intake.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const forbidden of ['AdmZip', 'symlink', 'createHash', 'sha256', 'maxEntries',
    'posix\\.normalize', "split\\('/'\\)", 'entryName', 'startsWith\\(\'/\'\\)']) {
    assert.doesNotMatch(code, new RegExp(forbidden),
      `sourceIntake must not reimplement ${forbidden} — that belongs to scripts/heal/intake.mjs`);
  }
  /* It must call the existing authorities rather than a new one. */
  assert.match(intake, /from '\.\/healClient'/);
  assert.match(intake, /healStageZip/);
  assert.match(intake, /healStageRoot/);
  /* And the card is presentation over it, with no archive logic of its own. */
  const card = src('src/components/SourceIntakeCard.tsx');
  const cardCode = card.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
  assert.doesNotMatch(cardCode, /AdmZip|createHash|entryName/);
});

// ── §41 — safe ZIP, malicious ZIP, hash, contained copy, original immutable ─
await test('§41: a safe ZIP is accepted with its real file count', () => {
  const buf = readFileSync(FIXTURE);
  const r = inspectZip(buf, ZIP_LIMITS);
  assert.equal(r.ok, true, r.error);
  /* v6.6.6.1 §19.1 — the fixture's file set is its contract, not a magic number. */
  assert.equal(r.count, FIXTURE_FILES.length, FIXTURE_FILES.join(', '));
  assert.ok(r.total > 0);
});

await test('§41: a traversal ZIP is refused before anything is written', () => {
  /* AdmZip normalises a traversal path on write, so a hostile archive has to be
     built the way a hostile archive really is: the entry name is set directly
     after the entry exists. Testing `addFile('../..')` would have proved only
     that AdmZip sanitises its own input. */
  const evil = new AdmZip();
  evil.addFile('placeholder', Buffer.from('no'));
  evil.getEntries()[0].entryName = '../../etc/pwned';
  const r = inspectZip(evil.toBuffer(), ZIP_LIMITS);
  assert.equal(r.ok, false, 'zip-slip must be refused');
  assert.match(String(r.error), /escapes the archive|\.\./);

  const absolute = new AdmZip();
  absolute.addFile('placeholder', Buffer.from('no'));
  absolute.getEntries()[0].entryName = '/etc/pwned';
  const abs = inspectZip(absolute.toBuffer(), ZIP_LIMITS);
  assert.equal(abs.ok, false);
  assert.match(String(abs.error), /absolute path/);

  /* Refusal is whole-archive: one bad entry rejects everything, so a mostly
     safe archive cannot smuggle one entry through. */
  const mixed = new AdmZip();
  mixed.addFile('ok.txt', Buffer.from('fine'));
  mixed.addFile('escape.txt', Buffer.from('no'));
  mixed.getEntries()[1].entryName = '../escape.txt';
  assert.equal(inspectZip(mixed.toBuffer(), ZIP_LIMITS).ok, false);
});

await test('§41: limits refuse oversized archives rather than truncating them', () => {
  const big = new AdmZip();
  big.addFile('huge.bin', Buffer.alloc(2048));
  const r = inspectZip(big.toBuffer(), { ...ZIP_LIMITS, maxEntryBytes: 1024 });
  assert.equal(r.ok, false);
  assert.match(String(r.error), /per-file limit/);
});

await test('§41: staging produces a contained copy, a fingerprint, and preview truth', () => {
  const ws = S.codeWorkspace(WS, 'intake-job')!;
  const staged = S.stage(ws, { kind: 'zip', buffer: readFileSync(FIXTURE), name: 'LocAI-SelfHeal-Smoke.zip' }, { replace: true });
  assert.equal(staged.ok, true, staged.error);
  assert.equal(staged.files, FIXTURE_FILES.length, FIXTURE_FILES.join(', '));
  assert.ok(staged.baseFingerprint, 'a content fingerprint is required');
  assert.ok((staged.bytes ?? 0) > 0);
  /* §4 — the owner can see what came in without a repository browser. */
  const names = (staged.preview ?? []).map((f: { rel: string }) => f.rel).sort();
  assert.deepEqual(names, [...FIXTURE_FILES]);
  /* Verification is READ from the source, not guessed. */
  assert.equal(staged.verification, 'npm test');
  assert.equal(staged.source.sha256?.length > 0, true, 'the uploaded bytes are hashed');
});

await test('§4: a source with no test script is NOT offered npm test', () => {
  const plain = new AdmZip();
  plain.addFile('index.js', Buffer.from('console.log(1)\n'));
  plain.addFile('package.json', Buffer.from(JSON.stringify({ name: 'no-tests', version: '1.0.0' })));
  const ws = S.codeWorkspace(WS, 'no-verify-job')!;
  const staged = S.stage(ws, { kind: 'zip', buffer: plain.toBuffer(), name: 'plain.zip' }, { replace: true });
  assert.equal(staged.ok, true, staged.error);
  assert.equal(staged.verification, undefined, 'offering a test script that does not exist is a lie');
  /* The client-side detector agrees with the server, from the same rule. */
  assert.equal(detectVerification(JSON.stringify({ name: 'x' })), undefined);
  assert.equal(detectVerification(JSON.stringify({ scripts: { test: 'node test.js' } })), 'npm test');
  assert.equal(detectVerification(JSON.stringify({ scripts: { verify: 'tsc' } })), 'npm run verify');
  assert.equal(detectVerification(undefined), undefined);
});

// ── §5 — the self-heal fixture, end to end, deterministically ─────────────
await test('§5: the fixture fails, is repaired inside the copy, and then passes', async () => {
  const ws = S.codeWorkspace(WS, 'selfheal-job')!;
  const original = readFileSync(FIXTURE);
  /* Hash the uploaded source BEFORE anything touches it. Comparing buffers at
     the end proves the file object did not change; a hash taken up front and
     re-taken after proves it independently of anything we held in memory. */
  const hashBefore = sha(original);
  const staged = S.stage(ws, { kind: 'zip', buffer: original, name: 'LocAI-SelfHeal-Smoke.zip' }, { replace: true });
  assert.equal(staged.ok, true, staged.error);

  S.approveProfile(ws, { required: ['test'], advisory: [] });

  /* 4/5 — deterministic failure first. */
  const before = await S.verify(ws, { first: ['test'] });
  assert.equal(before.passed, false, 'the fixture must fail before repair');
  const failureText = JSON.stringify(before);
  assert.match(failureText, /add\(2,3\) should be 5|exit|FAIL/i, 'the failure must be citable');

  /* 7/9 — a BOUNDED repair, inside the contained copy only. */
  await S.tool(ws, 'workspace_read', { path: 'math.js' }, { canWrite: false });
  const edit = await S.tool(ws, 'workspace_edit', {
    path: 'math.js', old_text: 'return a - b;', new_text: 'return a + b;',
  }, { canWrite: true });
  assert.equal(edit.ok !== false, true, JSON.stringify(edit));

  const diff = S.diff(ws);
  assert.equal(diff.changes?.length, 1, 'exactly one file may change for this fixture');
  assert.equal(diff.changes[0].path, 'math.js');
  /* §5 — broad rewrites or new dependencies mean the qualification failed. */
  assert.ok((diff.totals?.added ?? 0) <= 2, `repair must be minimal, saw +${diff.totals?.added}`);
  assert.ok((diff.totals?.removed ?? 0) <= 2, `repair must be minimal, saw -${diff.totals?.removed}`);

  /* 10/11 — it passes now. */
  const after = await S.verify(ws, { first: ['test'] });
  assert.equal(after.passed, true, `the repaired copy must pass: ${JSON.stringify(after).slice(0, 400)}`);

  /* 12 — a candidate package is produced. */
  const exported = S.exportZip(ws, { version: '6.6.6', repoName: 'selfheal' });
  assert.equal(exported.ok, true, exported.error);
  assert.ok((exported.entries ?? 0) >= 3);

  /* 13 — THE ORIGINAL IS UNTOUCHED. Proved three ways, because this is the
     claim most worth disproving: the hash taken before intake, a byte compare,
     and the archive's own contents re-read from disk. */
  const afterBytes = readFileSync(FIXTURE);
  const hashAfter = sha(afterBytes);
  assert.equal(hashAfter, hashBefore, `source hash changed: ${hashBefore} → ${hashAfter}`);
  assert.equal(Buffer.compare(original, afterBytes), 0, 'the uploaded source must be immutable');
  const originalZip = new AdmZip(afterBytes);
  const math = originalZip.getEntry('math.js')!.getData().toString('utf8');
  assert.match(math, /return a - b;/, 'the original must remain broken — repair happens in the copy');
});

await test('§3C: a prepared repository is reusable, identified, and never written', async () => {
  const root = join(WS, 'prepared-reuse');
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'math.js'), 'export const add = (a, b) => a - b;\n');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'prep-reuse', version: '1.0.0', type: 'module', scripts: { test: 'node -e "process.exit(0)"' } }));
  const rootHashBefore = sha(readFileSync(join(root, 'math.js')));

  const ws = S.codeWorkspace(WS, 'prepared-reuse-job')!;
  const first = S.stage(ws, { kind: 'root', path: root, rootId: 'prep-reuse', label: 'Prepared Reuse' }, { replace: true });
  assert.equal(first.ok, true, first.error);
  /* Identity the source card renders: which repository, at which fingerprint. */
  assert.equal(first.source.kind, 'root');
  assert.equal(first.source.rootId, 'prep-reuse');
  assert.equal(first.source.label, 'Prepared Reuse');
  assert.ok(first.source.stagedAt > 0, 'last-prepared time is recorded');
  assert.ok(first.baseFingerprint, 'a prepared root gets the same fingerprint treatment as a ZIP');
  assert.equal(first.verification, 'npm test', 'its verification profile is detected the same way');

  /* Reuse: staging the SAME root again yields the same fingerprint, so "current
     vs stale" is a comparison the UI can actually make. */
  const again = S.stage(ws, { kind: 'root', path: root, rootId: 'prep-reuse', label: 'Prepared Reuse' }, { replace: true });
  assert.equal(again.baseFingerprint, first.baseFingerprint, 'unchanged source, unchanged fingerprint');

  /* Editing the CONTAINED copy must not reach the prepared root. */
  await S.tool(ws, 'workspace_read', { path: 'math.js' }, { canWrite: false });
  const edit = await S.tool(ws, 'workspace_edit', { path: 'math.js', old_text: 'a - b', new_text: 'a + b' }, { canWrite: true });
  assert.equal(edit.ok !== false, true, JSON.stringify(edit));
  assert.equal(S.diff(ws).changes?.length, 1, 'the change lives in the copy');
  assert.equal(sha(readFileSync(join(root, 'math.js'))), rootHashBefore,
    'the prepared repository root must be byte-identical after a contained repair');

  /* And a changed source produces a DIFFERENT fingerprint, which is what makes
     a stale indication meaningful rather than decorative. */
  writeFileSync(join(root, 'math.js'), 'export const add = (a, b) => a + b;\n');
  const afterChange = S.stage(ws, { kind: 'root', path: root, rootId: 'prep-reuse', label: 'Prepared Reuse' }, { replace: true });
  assert.notEqual(afterChange.baseFingerprint, first.baseFingerprint, 'a changed root must fingerprint differently');
});

await test('§41: prepared-repository reuse produces the same contained shape', () => {
  const root = join(WS, 'prepared-root');
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'index.js'), 'export const x = 1;\n');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'prep', version: '1.0.0', scripts: { test: 'node -e 0' } }));
  const ws = S.codeWorkspace(WS, 'prepared-job')!;
  const staged = S.stage(ws, { kind: 'root', path: root, rootId: 'prep', label: 'Prepared' }, { replace: true });
  assert.equal(staged.ok, true, staged.error);
  assert.ok(staged.baseFingerprint);
  assert.equal(staged.verification, 'npm test');
  assert.equal(staged.source.kind, 'root');
  assert.ok(existsSync(join(root, 'index.js')), 'the prepared root itself is never consumed');
});

// ── §4 — input means input ────────────────────────────────────────────────
await test('§4: the Repository tab no longer carries an Output selector', () => {
  const hub = src('src/components/HubWorkspace.tsx');
  const tab = hub.slice(hub.indexOf("{sourceMode === 'repository' && ("), hub.indexOf("{sourceMode === 'previous' && ("));
  assert.doesNotMatch(tab, /settings\.output/,
    'Repository answers what we work FROM; Output belongs to Run Setup');
  assert.match(tab, /<SourceIntakeCard/);
  /* Output still exists — in Run Setup, exactly once. */
  const runSetup = hub.slice(hub.indexOf('nj-run-grid'));
  assert.match(runSetup, /Output/);
  assert.equal((hub.match(/hub-field" title="Where writes go\."/g) ?? []).length, 1,
    'one Output control, one meaning');
});

await test('§4: the card states containment and offers three ways in', () => {
  const card = src('src/components/SourceIntakeCard.tsx');
  assert.match(card, /Attach ZIP/);
  assert.match(card, /Choose folder/);
  assert.match(card, /Prepared repository/);
  assert.match(card, /What code are we working from\?/);
  assert.match(card, /CONTAINMENT_NOTE/);
  assert.match(CONTAINMENT_NOTE, /original stays untouched/i);
  /* Folder is deferred, visibly and with a reason — not silently missing. */
  assert.match(card, /data-deferred="folder-intake"/);
  assert.match(card, /Attach a ZIP of the folder/);
  assert.equal(describeSnapshot({
    kind: 'zip', label: 'x.zip', fileCount: 3, totalBytes: 609, capturedAt: 1,
    preview: [], contained: true, fingerprint: 'abc',
  }), '3 files · 609 B · fingerprint verified');
  assert.match(describeSnapshot({
    kind: 'zip', label: 'x.zip', fileCount: 1, totalBytes: 10, capturedAt: 1, preview: [], contained: true,
  }), /fingerprint unavailable/);
});

console.log(`v6.6.6 checkpoint one: ${passed} passed, ${failed} failed. $0 — no provider, no network.`);
process.exit(failed ? 1 : 0);
