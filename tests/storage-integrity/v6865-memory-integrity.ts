// v6.8.6.5 Gate 3 — memory tells the truth (Astra M01–M08). Isolated fake IndexedDB, synthetic entries, $0.
//   M01 compaction approval bound to the exact body; stale approval refused; prior body kept
//   M02 overlapping edits: both land (same tab) or an explicit conflict (another writer between read and write)
//   M03 a failed body write reports failure and leaves content unchanged
//   M04 model promotion resets owner authority on the destination
//   M05 view and search carry the same freshness verdict as the manifest
//   M06 partial checking is "partial", not "current"
//   M07 a redirected create keeps its turn evidence on the entry actually written
//   M08 promotion keeps a legacy digest's source name/hash link
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  runMemoryCommand, resolveScope, memoryBodyDigest, priorBodyOf, peekMemoryBody, setMemoryEditSeamsForTests, setMemoryAuthority,
  provenanceOf, setTurnSourceRefs, memoryManifest, entryFreshness,
} from '../../src/utils/memoryTool';
import { resolveFreshness } from '../../src/utils/memorySourceRefs';
import { idbPutStrict } from '../../src/utils/idb';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const core = resolveScope({ kind: 'chat' }, 'Claude');

await provesAsync({ claim: 'v6865.memory_integrity', id: 'v6865.g3.m01_compaction_bound_to_the_approved_body', evidence: 'production-behavior', sourceRef: 'toolBridge memory compact → memoryBodyDigest(card body) → runMemoryCommand(…, { approvedDigest }) → compact CAS + mem-prior' }, async () => {
  const path = '/memories/m01.md';
  assert.equal((await runMemoryCommand({ command: 'create', path, file_text: 'Fact one.\nFact two.' }, core)).isError, false);
  const shown = await peekMemoryBody(path);
  const approved = await memoryBodyDigest(shown);
  // Another writer adds a unique fact after the card was shown.
  assert.equal((await runMemoryCommand({ command: 'insert', path, insert_line: 0, insert_text: 'UNIQUE-SENTINEL fact.' }, resolveScope({ kind: 'chat' }, 'Grok'))).isError, false);
  const stale = await runMemoryCommand({ command: 'compact', path, file_text: 'Facts one and two.' }, core, { approvedDigest: approved });
  assert.equal(stale.isError, true); assert.match(stale.text, /changed after you approved/);
  assert.match((await peekMemoryBody(path))!, /UNIQUE-SENTINEL/, 'the newer fact is kept');
  // No approval binding at all (a route other than the card, e.g. a model passing args): refused.
  const unbound = await runMemoryCommand({ command: 'compact', path, file_text: 'x', expected_digest: approved } as never, core);
  assert.equal(unbound.isError, true); assert.match(unbound.text, /approval card/);
  // Approved against the current body: compacts, and the replaced text is recoverable.
  const before = await peekMemoryBody(path);
  const ok = await runMemoryCommand({ command: 'compact', path, file_text: 'All three facts.' }, core, { approvedDigest: await memoryBodyDigest(before) });
  assert.equal(ok.isError, false, ok.text);
  assert.equal((await peekMemoryBody(path))!.trim(), 'All three facts.');
  assert.equal((await priorBodyOf(path))?.body, before, 'the prior body is kept, not just a stamp');
});

await provesAsync({ claim: 'v6865.memory_integrity', id: 'v6865.g3.m02_overlapping_edits_both_land_or_conflict', evidence: 'production-behavior', sourceRef: 'memoryTool str_replace/insert: withPathLock + casBody (idbAtomicUpdate compare-and-swap)' }, async () => {
  const path = '/memories/m02.md';
  await runMemoryCommand({ command: 'create', path, file_text: 'alpha\nbeta\ngamma' }, core);
  // Two non-conflicting edits that would both read the same body: both land.
  const [a, b] = await Promise.all([
    runMemoryCommand({ command: 'str_replace', path, old_str: 'alpha', new_str: 'ALPHA' }, core),
    runMemoryCommand({ command: 'str_replace', path, old_str: 'gamma', new_str: 'GAMMA' }, core),
  ]);
  assert.equal(a.isError, false); assert.equal(b.isError, false);
  const body = (await peekMemoryBody(path))!;
  assert.match(body, /ALPHA/); assert.match(body, /GAMMA/);
  // Another writer (another tab) changes the entry between this edit's read and its write: explicit conflict.
  setMemoryEditSeamsForTests({ afterRead: async p => { setMemoryEditSeamsForTests({ afterRead: null }); await idbPutStrict(`mem:${p}`, 'ALPHA\nbeta\nGAMMA\nfrom another tab'); } });
  const c = await runMemoryCommand({ command: 'str_replace', path, old_str: 'beta', new_str: 'BETA' }, core);
  assert.equal(c.isError, true); assert.match(c.text, /changed while this edit was being made/);
  assert.match((await peekMemoryBody(path))!, /from another tab/, 'the other writer\'s change is not overwritten');
  assert.doesNotMatch((await peekMemoryBody(path))!, /BETA/);
});

await provesAsync({ claim: 'v6865.memory_integrity', id: 'v6865.g3.m03_failed_write_reports_failure', evidence: 'production-behavior', sourceRef: 'memoryTool putBody/casBody (idbPutStrict) → MemoryWriteError → runMemoryCommand isError' }, async () => {
  const path = '/memories/m03.md';
  await runMemoryCommand({ command: 'create', path, file_text: 'original' }, core);
  setMemoryEditSeamsForTests({ writeFault: () => new Error('QuotaExceededError (fixture)') });
  try {
    for (const cmd of [{ command: 'str_replace', path, old_str: 'original', new_str: 'changed' }, { command: 'insert', path, insert_line: 1, insert_text: 'more' }, { command: 'create', path: '/memories/m03b.md', file_text: 'new' }] as const) {
      const out = await runMemoryCommand(cmd as never, core);
      assert.equal(out.isError, true, cmd.command); assert.equal(out.wrote, false); assert.match(out.text, /NOT saved/);
    }
  } finally { setMemoryEditSeamsForTests({ writeFault: null }); }
  const after = (await peekMemoryBody(path))!;
  assert.match(after, /original/); assert.doesNotMatch(after, /changed|more/, 'unchanged content');
  assert.equal(await peekMemoryBody('/memories/m03b.md'), null);
});

await provesAsync({ claim: 'v6865.memory_integrity', id: 'v6865.g3.m04_promotion_resets_owner_authority', evidence: 'production-behavior', sourceRef: 'memoryTool promote → applyModelAuthority(destination)' }, async () => {
  const dest = '/memories/Core_Memories_Claude.md';
  await runMemoryCommand({ command: 'create', path: dest, file_text: '# Core Memories — Claude\nAccepted fact.' }, core);
  assert.equal(await setMemoryAuthority(dest, 'accepted'), true);
  const scoped = resolveScope({ kind: 'roundtable', id: 'rt1' } as never, 'Claude');
  await runMemoryCommand({ command: 'create', path: `${scoped.root}/note.md`, file_text: 'A model note.' }, scoped);
  const out = await runMemoryCommand({ command: 'promote', path: `${scoped.root}/note.md` }, { ...scoped, coreWrites: undefined } as never);
  assert.equal(out.isError, false, out.text);
  assert.equal((await provenanceOf(dest))?.authority, 'proposal', 'a model-changed destination is a proposal again');
});

await provesAsync({ claim: 'v6865.memory_integrity', id: 'v6865.g3.m05_m06_freshness_on_view_and_search', evidence: 'production-behavior', sourceRef: 'memoryTool view/search freshnessNote (same resolver and live hashes as memoryManifest); memorySourceRefs partial' }, async () => {
  const scope = resolveScope({ kind: 'project', id: 'p-m05' }, 'Claude');
  await runMemoryCommand({ command: 'digest', path: `${scope.root}/spec_digest.md`, file_text: 'The spec says FRESHNESS-MARKER.', source_name: 'spec.md', source_hash: 'hash-A' } as never, scope);
  const manifest = await memoryManifest(scope, { 'spec.md': 'hash-B' });
  assert.match(manifest, /spec_digest\.md.*STALE/, manifest);
  const view = await runMemoryCommand({ command: 'view', path: `${scope.root}/spec_digest.md` }, scope);
  assert.match(view.text, /Freshness: .*STALE/);
  const search = await runMemoryCommand({ command: 'search', query: 'freshness-marker' } as never, scope);
  assert.match(search.text, /spec_digest\.md \[.*STALE/);
  // M06: one matching source and one that cannot be checked → partial, never current.
  const v = resolveFreshness([{ kind: 'project-file', sourceName: 'a.md', sourceHash: 'h1' }, { kind: 'project-file', sourceName: 'gone.md', sourceHash: 'h2' }], { projectFileHash: n => n === 'a.md' ? 'h1' : undefined });
  assert.equal(v.freshness, 'partial'); assert.equal(v.checked, 1); assert.equal(v.unchecked, 1);
  assert.equal(resolveFreshness([{ kind: 'project-file', sourceName: 'gone.md', sourceHash: 'h2' }], { projectFileHash: () => undefined }).freshness, 'unknown', 'unavailable is not stale');
});

await provesAsync({ claim: 'v6865.memory_integrity', id: 'v6865.g3.m07_redirected_write_keeps_turn_evidence', evidence: 'production-behavior', sourceRef: 'runMemoryCommand ctx.writtenPath → attachTurnProvenance(actual destination)' }, async () => {
  const scope = resolveScope({ kind: 'project', id: 'p-m07' }, 'Claude');
  setTurnSourceRefs(scope.root!, [{ kind: 'repository', repositorySnapshot: 'snap1', path: 'src/x.ts' }], { surface: 'project', provider: 'anthropic', model: 'm', conversationId: 'c', turnId: 't' } as never);
  const out = await runMemoryCommand({ command: 'create', path: '/memories/outside.md', file_text: 'Redirected note.' }, scope);
  setTurnSourceRefs(scope.root!, null);
  assert.equal(out.isError, false);
  const prov = await provenanceOf(`${scope.root}/outside.md`);
  assert.equal(prov?.sourceRefs?.[0]?.repositorySnapshot, 'snap1', 'evidence on the redirected entry');
  assert.equal(await provenanceOf('/memories/outside.md'), undefined);
});

await provesAsync({ claim: 'v6865.memory_integrity', id: 'v6865.g3.m08_promotion_keeps_legacy_source_link', evidence: 'production-behavior', sourceRef: 'memoryTool lineageOf normalizes sourceName/sourceHash into sourceRefs' }, async () => {
  const scope = resolveScope({ kind: 'chat' }, 'Gemini');
  await runMemoryCommand({ command: 'digest', path: '/memories/scratch/legacy_digest.md', file_text: 'Digest body.', source_name: 'book.md', source_hash: 'H1' } as never, scope);
  const out = await runMemoryCommand({ command: 'promote', path: '/memories/scratch/legacy_digest.md', as_name: 'Promoted_Digest' } as never, scope);
  assert.equal(out.isError, false, out.text);
  const prov = await provenanceOf('/memories/Promoted_Digest.md');
  assert.ok(prov?.sourceRefs?.some(r => r.kind === 'project-file' && r.sourceName === 'book.md' && r.sourceHash === 'H1'), JSON.stringify(prov?.sourceRefs));
  assert.equal(entryFreshness(prov, { projectFileHash: n => n === 'book.md' ? 'H2' : undefined }).freshness, 'stale');
});

finishEvidenceSuite('v6.8.6.5 Gate 3 — memory integrity M01–M08 (synthetic entries)');
