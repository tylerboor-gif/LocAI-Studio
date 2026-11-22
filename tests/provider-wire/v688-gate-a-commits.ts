// v6.8.8 Gate A, item 2 — the launcher's recent-commits read for TIA's clean-up proposals: `git log` only, bounded, read only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { parseGitLog, createCommitReader, COMMIT_LIMIT, REPOSITORY } from '../../scripts/github/service.mjs';
import { createGitHubRoutes } from '../../scripts/github/routes.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v688.gate_a.commits', evidence: 'production-behavior' as const };
const rec = (sha: string, date: string, subject: string, body: string, files: string[]) => `\x1e${sha}\x1f${date}\x1f${subject}\x1f${body}\x1f\n${files.join('\n')}\n`;
const A = 'a'.repeat(40), B = 'b'.repeat(40), M = 'c'.repeat(40);

await provesAsync({ ...C, id: 'v688.a.commits_parsed_bounded', sourceRef: 'scripts/github/service.mjs parseGitLog' }, async () => {
  const text = rec(A, '2026-11-21T10:00:00+00:00', 'Fix the mic meter (#12)', 'one\ntwo\nthree\nfour\nfive\nsix', ['src/a.ts', ...Array.from({ length: 50 }, (_, i) => `f${i}.ts`)]) + rec('not-a-sha', 'x', 's', '', []);
  const out = parseGitLog(text);
  assert.equal(out.length, 1, 'a malformed record is skipped');
  assert.equal(out[0].sha, A); assert.equal(out[0].subject, 'Fix the mic meter (#12)');
  assert.equal(out[0].body, 'one\ntwo\nthree\nfour\nfive', 'the body\'s first lines only');
  assert.equal(out[0].files.length, 40, 'files touched are capped'); assert.equal(out[0].files[0], 'src/a.ts');
  assert.equal(out[0].url, `https://github.com/${REPOSITORY}/commit/${A}`);
});

await provesAsync({ ...C, id: 'v688.a.commits_reader_read_only_branch_and_main', sourceRef: 'scripts/github/service.mjs createCommitReader (injected git)' }, async () => {
  const seen: string[][] = [];
  const git = (args: string[]) => {
    seen.push(args);
    if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return 'claude/work\n';
    if (args[0] === 'rev-parse' && args[1] === '--verify') { if (args[3] === 'main^{commit}') throw new Error('no local main'); return `${M}\n`; }
    if (args[0] === 'log') return args.includes('HEAD') ? rec(A, '2026-11-21T10:00:00Z', 'on branch', '', ['x.ts']) + rec(M, '2026-11-01T10:00:00Z', 'shared', '', []) : rec(B, '2026-11-20T10:00:00Z', 'on main', '', ['y.ts']) + rec(M, '2026-11-01T10:00:00Z', 'shared', '', []);
    throw new Error(`unexpected git ${args.join(' ')}`);
  };
  const r = await createCommitReader({ repoRoot: '/repo', exec: git }).recent();
  assert.equal(r.branch, 'claude/work'); assert.equal(r.main, 'origin/main', 'origin/main when there is no local main');
  assert.deepEqual(r.commits.map((c: { sha: string }) => c.sha), [A, B, M], 'both refs, de-duplicated, newest first');
  assert.ok(seen.every(a => ['log', 'rev-parse'].includes(a[0])), 'only git log and rev-parse: nothing fetched, written or pushed');
  assert.ok(seen.filter(a => a[0] === 'log').every(a => a.includes(String(COMMIT_LIMIT)) && a.includes('--no-merges')), `at most ${COMMIT_LIMIT} per ref`);
});

await provesAsync({ ...C, id: 'v688.a.commits_route_get_only', sourceRef: 'scripts/github/routes.mjs /github/commits' }, async () => {
  const headers = { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app' };
  let reads = 0; const router = createGitHubRoutes({ service: {}, credentialStore: {}, commits: { recent: async () => { reads++; return { branch: 'b', main: null, commits: [] }; } } });
  let reply: { code: number; body: { ok: boolean } } | null = null;
  await router.handle(new URL('http://localhost/github/commits'), { headers, method: 'GET' }, (code: number, body: { ok: boolean }) => { reply = { code, body }; });
  assert.equal(reply!.code, 200); assert.equal(reply!.body.ok, true); assert.equal(reads, 1);
  await router.handle(new URL('http://localhost/github/commits'), { headers: { ...headers, host: 'evil.invalid' }, method: 'GET' }, (code: number, body: { ok: boolean }) => { reply = { code, body }; });
  assert.equal(reply!.code, 403, 'the same local guard as every GitHub read'); assert.equal(reads, 1);
});

finishEvidenceSuite('v6.8.8 Gate A, item 2 — recent commits for clean-up proposals (read only)');
