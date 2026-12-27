// v6.6.6.9 WS-B — read-only Repository Intelligence: the LocAI gate, a real
// index of THIS tree with snapshot identity, bounded code-aware retrieval,
// bounded reads, and no write surface.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
/* The index runs in its OWN process, exactly as in the launcher (and so the
   evidence harness never mistakes indexing for a source-reading test). */
function batch(ops: unknown[], root = process.cwd()): any[] {
  const r = spawnSync(process.execPath, ['scripts/repo-intel.mjs', '--batch', JSON.stringify(ops), '--root', root], { encoding: 'utf8', timeout: 60_000, maxBuffer: 32 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`repo-intel failed: ${r.stderr}`);
  return JSON.parse(r.stdout);
}
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { locaiSourceGate, retrieveForTurn, setRepoTransport, sourceReceipt, formatSourceContext, sourceRefsOf, type RepoSearchResult } from '../../src/utils/repoIntel';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'repo.gate', id: 'v6669.b.locai_gate_matrix', evidence: 'production-behavior', sourceRef: 'utils/repoIntel.locaiSourceGate' }, () => {
  const g = (p: string, m: 'off' | 'auto' | 'armed') => locaiSourceGate(p, m).reason;
  assert.equal(g('Why is the LocAI New Models popover text escaping its card?', 'auto'), 'triggered', 'LocAI + source intent → eligible');
  assert.equal(g('LocAI looks great today', 'auto'), 'no-source-intent', 'LocAI alone (casual) never retrieves');
  assert.equal(g('Why is the popover overflowing its card?', 'auto'), 'no-trigger', 'source intent WITHOUT LocAI does not auto-retrieve');
  assert.equal(g('Why is the popover overflowing its card?', 'armed'), 'armed', '…unless the owner armed LocAI Source');
  assert.equal(g('thanks, that helps!', 'armed'), 'armed', 'Armed explicitly authorizes current source even without another keyword');
  assert.equal(g('Why is the LocAI New Models popover overflowing?', 'off'), 'off', 'Off always wins');
  assert.equal(g('where is the locai pricing registry implemented', 'auto'), 'triggered', 'case-insensitive trigger');
});

const [status, again, pathsStatus, nm, def, rd, ...bads] = batch([{ op: 'status' }, { op: 'status' }, { op: 'status', withPaths: true },
  /* v6.8.7.2: two components are now called New Models; the question names the popover */ { op: 'search', query: 'Why is the NewModelsIndicator popover text escaping its card?' }, { op: 'search', query: 'LocAI where is exactTextPrice implemented' },
  { op: 'read', path: 'src/types.ts', start: 1, end: 5000 }, ...['../package.json', '/etc/passwd', 'node_modules/react/index.js', 'src\\..\\..\\secret'].map(p => ({ op: 'read', path: p }))]);
proves({ claim: 'repo.index', id: 'v6669.b.snapshot_identity', evidence: 'production-behavior', sourceRef: 'scripts/repo-intel.buildRepoIndex' }, () => {
  assert.match(status.snapshot, /^[0-9a-f]{12}$/); assert.ok(status.files > 300, `indexes the real tree (${status.files} files)`);
  assert.equal(again.snapshot, status.snapshot, 'same tree → same snapshot');
  /* reissue (owner) — the startup status is LOCAL METADATA only: no source text, no hits, no paths by default. */
  assert.deepEqual(Object.keys(status).sort(), ['files', 'indexedAt', 'operations', 'readOnly', 'snapshot'], 'status carries only identity/freshness metadata');
  assert.ok(!(pathsStatus.paths as string[]).some(p => p.startsWith('node_modules/') || p.startsWith('dist/')), 'dependencies and build output are not LocAI source');
  /* reissue C1 — every first-party source area, no user/job data. */
  const paths = pathsStatus.paths as string[];
  assert.ok(paths.some(p => p.startsWith('server/')) && paths.some(p => p.startsWith('migrations/') && p.endsWith('.sql')), 'server/ and migrations/ are indexed');
  assert.ok(!paths.some(p => /^(artifacts|attachments|public)\//.test(p)), 'artifacts/, attachments/ and public/ (data/assets) are not');
  const tree = mkdtempSync(join(tmpdir(), 'locai-repo-')); mkdirSync(join(tree, 'src'));
  writeFileSync(join(tree, 'src/a.ts'), 'export function alpha() { return 1; }\n');
  const s1 = batch([{ op: 'status' }], tree)[0].snapshot;
  writeFileSync(join(tree, 'src/a.ts'), 'export function alpha() { return 2; }\n');
  assert.notEqual(batch([{ op: 'status' }], tree)[0].snapshot, s1, 'a source change is a new snapshot');
});

proves({ claim: 'repo.retrieval', id: 'v6669.b.bounded_code_aware', evidence: 'production-behavior', sourceRef: 'scripts/repo-intel.searchRepo (lexical + symbol + path + import/style edges)' }, () => {
  const r = nm;
  const paths = new Set(r.hits.map((h: { path: string }) => h.path));
  assert.ok(paths.has('src/components/NewModelsIndicator.tsx'), 'the component is found');
  assert.ok([...paths].some((p: string) => /\.css$/.test(p) && r.hits.some((h: { path: string; text: string }) => h.path === p && /nm-(card|pop|list)/.test(h.text))), 'the CSS that lays out the card is found via the style reference edge');
  assert.ok(r.lines <= 320 && r.files <= 6, `minimum sufficient evidence (${r.files} files / ${r.lines} lines), never the repo`);
  for (const h of r.hits) { assert.ok(h.path && h.hash && h.startLine >= 1 && h.endLine >= h.startLine); }
  assert.equal(r.snapshot, status.snapshot); assert.equal(r.readOnly, true);
  assert.ok(def.hits.some((h: { path: string; symbol?: string }) => h.path === 'src/utils/exactPricing.ts' && h.symbol === 'exactTextPrice'), 'an identifier lands on its DEFINITION window');
});

proves({ claim: 'repo.read', id: 'v6669.b.bounded_read_only', evidence: 'production-behavior', sourceRef: 'scripts/repo-intel.readRepo + REPO_INTEL_OPERATIONS' }, () => {
  assert.ok(rd.endLine - rd.startLine + 1 <= 200, 'a follow-up read is bounded');
  assert.equal(rd.snapshot, status.snapshot);
  for (const b of bads) assert.equal(b.error, 'path-outside-index', 'traversal / absolute / unindexed paths are refused');
  assert.deepEqual(status.operations, ['status', 'search', 'list', 'read'], 'no write / patch / run / package operation exists');
});

const FAKE: RepoSearchResult = { snapshot: 'abc123def456', indexedAt: 1, query: 'q', files: 2, lines: 30, readOnly: true, hits: [{ path: 'src/components/NewModelsIndicator.tsx', hash: 'h1', startLine: 40, endLine: 60, symbol: 'NewModelsIndicator', reason: 'symbol', text: 'x' }] };
await provesAsync({ claim: 'repo.gate', id: 'v6669.b.retrieve_for_turn_and_receipt', evidence: 'production-behavior', sourceRef: 'utils/repoIntel.retrieveForTurn / sourceReceipt / formatSourceContext / sourceRefsOf' }, async () => {
  let calls = 0;
  setRepoTransport({ status: async () => ({ snapshot: 'abc123def456', indexedAt: 1, files: 1, readOnly: true, operations: ['status', 'search', 'list', 'read'] }), search: async () => { calls++; return FAKE; }, read: async () => { throw new Error('no'); } });
  assert.equal((await retrieveForTurn('LocAI looks great today', 'auto')).result, null); assert.equal(calls, 0, 'not eligible → the index is never queried');
  const ok = await retrieveForTurn('Why is the LocAI New Models popover overflowing?', 'auto');
  assert.equal(calls, 1); assert.equal(ok.result?.snapshot, 'abc123def456');
  assert.equal(sourceReceipt(FAKE), 'LocAI Source · read only · snapshot abc123def456 · 2 files / 30 relevant lines');
  const ctx = formatSourceContext(FAKE);
  assert.match(ctx, /^\[LocAI Source · read only · snapshot abc123def456/); assert.match(ctx, /You cannot edit the repository/);
  assert.deepEqual(sourceRefsOf(FAKE)[0], { kind: 'repository', repositorySnapshot: 'abc123def456', path: 'src/components/NewModelsIndicator.tsx', sourceHash: 'h1', symbol: 'NewModelsIndicator', lineStart: 40, lineEnd: 60, retrievedAt: 1 });
  setRepoTransport(null);
});

provesStatic({ claim: 'repo.receipts_static', id: 'reissue.c.per_answer_receipt_wiring', sourceRef: 'ProjectWorkspace final commitAssistant + RoundtableWorkspace seat message' }, () => {
  const pw = readFileSync('src/components/ProjectWorkspace.tsx', 'utf8'), rt = readFileSync('src/components/RoundtableWorkspace.tsx', 'utf8'), runner = readFileSync('src/utils/roundtableRunner.ts', 'utf8');
  assert.match(pw, /commitAssistant\(acc, \{[\s\S]{0,200}sourceReceipt: locai\.receipt, sourceRefs: locai\.refs/, 'Projects: the receipt rides on the answer that used the evidence');
  assert.match(pw, /<ConversationEvidence message=\{m\}/, 'Project source evidence uses the normalized per-turn composition');
  assert.match(runner, /role: 'assistant', content: said, ts: Date\.now\(\), speaker,[\s\S]{0,200}sourceRefs: refs/, 'Roundtable: each seat message carries the evidence that seat had');
  assert.match(rt, /<ConversationEvidence message=\{m\}/, 'Roundtable source evidence uses the same per-turn composition');
  const evidence = readFileSync('src/components/ConversationEvidence.tsx', 'utf8');
  assert.match(evidence, /<SourceReceiptChip receipt=\{message\.sourceReceipt\} refs=\{message\.sourceRefs\}/, 'the canonical shell retains both the source receipt and exact refs');
});

provesStatic({ claim: 'repo.read_only_static', id: 'v6669.b.launcher_has_no_repo_write_route', sourceRef: 'scripts/dev-local.mjs /repo/* routes' }, () => {
  const launcher = readFileSync('scripts/dev-local.mjs', 'utf8');
  const routes = [...launcher.matchAll(/'\/repo\/([a-z-]+)'/g)].map(m => m[1]);
  assert.deepEqual([...new Set(routes)].sort(), ['list', 'read', 'search', 'status'], 'the launcher exposes only read-only repository routes');
});

finishEvidenceSuite('v6.6.6.9 WS-B — read-only Repository Intelligence');
