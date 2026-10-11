// v6.6.6.9 WS-D — memory provenance & freshness: source refs on explicit writes,
// one freshness resolver (repository snapshot / project file), ACCEPTED·STALE,
// current source wins, compaction lineage + verify-before-archive, sidecars
// deleted with bodies, orphan cleanup, retrieval never auto-writes.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runMemoryCommand, promoteEntryManually, resolveScope, memoryManifest, setTurnSourceRefs, noteRepositorySnapshot, provenanceOf, entryFreshness, setMemoryAuthority, compactRunTier, listMemory, cleanupOrphanProvenance, deleteMemoryFile, writeMemoryManually } from '../../src/utils/memoryTool';
import {memoryFileFor} from '../../src/utils/memoryTool';
import {coreMemoryFamily} from '../../src/utils/memoryNames';
import { idbDelete } from '../../src/utils/idb';
import { implementationTruth, provenanceBadge, resolveFreshness } from '../../src/utils/memorySourceRefs';
import { buildLocaiSourceContext } from '../../src/utils/locaiSourceContext';
import { setRepoTransport } from '../../src/utils/repoIntel';
import { provesAsync, proves, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { readFileSync } from 'node:fs';

const ref = (snap: string) => ({ kind: 'repository' as const, repositorySnapshot: snap, path: 'src/components/NewModelsIndicator.tsx', sourceHash: `h-${snap}`, lineStart: 40, lineEnd: 60 });

await provesAsync({ claim: 'memory.provenance', id: 'v6669.d.snapshot_change_marks_stale', evidence: 'production-behavior', sourceRef: 'memoryTool.runMemoryCommand → attachTurnProvenance; memoryManifest → entryFreshness (shared resolver)' }, async () => {
  const scope = resolveScope({ kind: 'project', id: 'p1' }, 'Claude');
  setTurnSourceRefs(scope.root!, [ref('snapA')], { surface: 'project', provider: 'anthropic', model: 'claude-sonnet-5', conversationId: 'c1', turnId: 't9' });
  const out = await runMemoryCommand({ command: 'create', path: `${scope.root}/finding_newmodels.md`, file_text: 'New Models cards overflow because the grid track is auto-sized.' }, scope);
  assert.equal(out.isError, false);
  setTurnSourceRefs(scope.root!, null);
  const prov = (await provenanceOf(`${scope.root}/finding_newmodels.md`))!;
  assert.deepEqual(prov.sourceRefs, [ref('snapA')], 'an EXPLICIT write during a sourced turn carries the evidence refs');
  assert.deepEqual(prov.origin, { surface: 'project', provider: 'anthropic', model: 'claude-sonnet-5', conversationId: 'c1', turnId: 't9' }, 'origin: surface / conversation / turn / provider / model (D6)');
  noteRepositorySnapshot('snapA');
  assert.doesNotMatch(await memoryManifest(scope), /finding_newmodels\.md[^\n]*STALE/, 'current snapshot → the entry is current');
  noteRepositorySnapshot('snapB');
  assert.match(await memoryManifest(scope), /finding_newmodels\.md[^\n]*STALE \(derived from LocAI snapshot snapA \(src\/components\/NewModelsIndicator\.tsx\); the source has changed since — current LocAI source wins for code truth\)/, 'a repository snapshot change makes the finding STALE');
  // D4 — authority and freshness are orthogonal.
  await setMemoryAuthority(`${scope.root}/finding_newmodels.md`, 'accepted');
  const p2 = (await provenanceOf(`${scope.root}/finding_newmodels.md`))!;
  assert.equal(provenanceBadge(p2.authority!, entryFreshness(p2, { repositorySnapshot: 'snapB' }), p2.sourceRefs), 'ACCEPTED · STALE · derived from LocAI snapshot snapA');
});

proves({ claim: 'memory.provenance', id: 'v6669.d.freshness_parity_and_precedence', evidence: 'production-behavior', sourceRef: 'memorySourceRefs.resolveFreshness / implementationTruth' }, () => {
  // One resolver, whatever surface wrote the entry.
  for (const surface of ['interact', 'project', 'roundtable', 'hub-run']) {
    assert.equal(resolveFreshness([{ ...ref('snapA'), sourceId: surface }], { repositorySnapshot: 'snapB' }).freshness, 'stale', surface);
    assert.equal(resolveFreshness([{ ...ref('snapA'), sourceId: surface }], { repositorySnapshot: 'snapA' }).freshness, 'current', surface);
  }
  assert.equal(resolveFreshness([ref('snapA')], { repositorySnapshot: 'snapB', repositoryFileHash: () => 'h-snapA' }).freshness, 'current', 'a finer per-file hash beats a snapshot-level change');
  // D9 — memory says implementation A; the current repository says B → B wins, A is stale.
  const t = implementationTruth({ value: 'grid track auto-sized (A)', refs: [ref('snapA')] }, { value: 'tracks pinned to minmax(0,1fr) (B)', snapshot: 'snapB' }, { repositorySnapshot: 'snapB' });
  assert.deepEqual(t, { value: 'tracks pinned to minmax(0,1fr) (B)', basis: 'current-source', memoryFreshness: 'stale' });
  // Even a snapshot-CURRENT memory loses to conflicting current source for code truth.
  assert.equal(implementationTruth({ value: 'A', refs: [ref('snapB')] }, { value: 'B', snapshot: 'snapB' }, { repositorySnapshot: 'snapB' }).value, 'B');
});

await provesAsync({ claim: 'memory.provenance', id: 'v6669.d.compaction_lineage_and_safety', evidence: 'production-behavior', sourceRef: 'memoryTool.compactRunTier (verify destination before archiving; derivedFrom)' }, async () => {
  const run = resolveScope({ kind: 'run', id: 'job1', readAll: false }, 'Kimi');
  setTurnSourceRefs(run.root!, [ref('snapA')]);
  await runMemoryCommand({ command: 'create', path: `${run.root}/notes.md`, file_text: 'run note one' }, run);
  setTurnSourceRefs(run.root!, null);
  await runMemoryCommand({ command: 'create', path: `${run.root}/plan.md`, file_text: 'run note two' }, run);
  const to = (await compactRunTier('job1', 'p1', 'Build'))!;
  const dest = (await provenanceOf(to))!;
  assert.deepEqual(dest.derivedFrom?.sort(), [`${run.root}/notes.md`, `${run.root}/plan.md`].sort(), 'structural derivedFrom lineage');
  assert.deepEqual(dest.sourceRefs, [ref('snapA')], 'source refs survive compaction');
  assert.ok(!(await listMemory()).some(f => f.path.startsWith(`${run.root}/`)), 'sources archived only after the destination verified');
  // A destination that CANNOT be written (over the size limit) must leave every source intact.
  const big = resolveScope({ kind: 'run', id: 'job2', readAll: false }, 'Kimi');
  const chunk = 'x'.repeat(50_000);
  for (const n of ['a', 'b', 'c', 'd']) assert.equal(await writeMemoryManually(`${big.root}/${n}.md`, chunk, 'Kimi'), null);
  assert.equal(await compactRunTier('job2', 'p1', 'Huge'), null, 'the oversized destination write is refused → compaction reports nothing');
  assert.equal((await listMemory()).filter(f => f.path.startsWith(`${big.root}/`)).length, 4, 'every run-scratch entry is still there (the pre-v6.6.6.9 code archived + deleted them anyway)');
});

await provesAsync({ claim: 'memory.provenance', id: 'v6669.d.delete_and_orphans', evidence: 'production-behavior', sourceRef: 'memoryTool delete / deleteMemoryFile / cleanupOrphanProvenance' }, async () => {
  const scope = resolveScope({ kind: 'project', id: 'p2' }, 'Claude');
  await runMemoryCommand({ command: 'create', path: `${scope.root}/x.md`, file_text: 'x' }, scope);
  assert.ok(await provenanceOf(`${scope.root}/x.md`));
  await runMemoryCommand({ command: 'delete', path: `${scope.root}/x.md` }, scope);
  assert.equal(await provenanceOf(`${scope.root}/x.md`), undefined, 'the model delete removes body AND sidecar');
  await runMemoryCommand({ command: 'create', path: `${scope.root}/y.md`, file_text: 'y' }, scope);
  await deleteMemoryFile(`${scope.root}/y.md`);
  assert.equal(await provenanceOf(`${scope.root}/y.md`), undefined, 'the app delete removes body AND sidecar');
  // A pre-v6.6.6.9 orphan (body gone, sidecar left behind) is cleaned up.
  await runMemoryCommand({ command: 'create', path: `${scope.root}/z.md`, file_text: 'z' }, scope);
  await idbDelete(`mem:${scope.root}/z.md`);
  const orphans = await cleanupOrphanProvenance();
  assert.ok(orphans.includes(`${scope.root}/z.md`)); assert.equal(await provenanceOf(`${scope.root}/z.md`), undefined);
});

await provesAsync({ claim: 'memory.provenance', id: 'v6669.d.retrieval_never_writes', evidence: 'production-behavior', sourceRef: 'locaiSourceContext.buildLocaiSourceContext (D5)' }, async () => {
  setRepoTransport({ status: async () => ({ snapshot: 's', indexedAt: 1, files: 1, readOnly: true, operations: [] }), search: async () => ({ snapshot: 's', indexedAt: 1, query: 'q', files: 1, lines: 3, readOnly: true, hits: [{ path: 'src/a.ts', hash: 'h', startLine: 1, endLine: 3, reason: 'x', text: 'export const raw = 1;' }] }), read: async () => { throw new Error('x'); } });
  const before = (await listMemory(true)).map(f => f.path).sort();
  await buildLocaiSourceContext('Why is the LocAI pricing registry broken?', { mode: 'auto' });
  assert.deepEqual((await listMemory(true)).map(f => f.path).sort(), before, 'raw retrieved code chunks never become durable memory');
  setRepoTransport(null);
});

await provesAsync({ claim: 'memory.provenance', id: 'reissue.i.promotion_preserves_lineage', evidence: 'production-behavior', sourceRef: 'memoryTool.promoteEntryManually → lineageOf (union into the Core file)' }, async () => {
  const scope = resolveScope({ kind: 'project', id: 'p9' }, 'Claude');
  const refA = { kind: 'repository' as const, repositorySnapshot: 'snapP', path: 'src/a.ts', sourceHash: 'ha', lineStart: 1, lineEnd: 9 };
  const refB = { kind: 'repository' as const, repositorySnapshot: 'snapP', path: 'src/b.ts', sourceHash: 'hb', lineStart: 5, lineEnd: 8 };
  setTurnSourceRefs(scope.root!, [refA], { surface: 'project', provider: 'anthropic', model: 'claude-sonnet-5', conversationId: 'c9', turnId: 't1' });
  await runMemoryCommand({ command: 'create', path: `${scope.root}/finding_a.md`, file_text: 'A is grounded.' }, scope);
  setTurnSourceRefs(scope.root!, [refB], { surface: 'project', conversationId: 'c9', turnId: 't2' });
  await runMemoryCommand({ command: 'create', path: `${scope.root}/finding_b.md`, file_text: 'B is grounded.' }, scope);
  setTurnSourceRefs(scope.root!, null);
  const a = await promoteEntryManually(`${scope.root}/finding_a.md`); const b = await promoteEntryManually(`${scope.root}/finding_b.md`);
  assert.ok(a.ok && b.ok && a.to === b.to, 'both promoted into the same Core file');
  const core = (await provenanceOf(a.to!))!;
  assert.deepEqual(core.sourceRefs?.map(r => r.path).sort(), ['src/a.ts', 'src/b.ts'], 'source refs survive promotion (union — the earlier promotion keeps its refs)');
  assert.ok(core.derivedFrom?.includes(`${scope.root}/finding_a.md`) && core.derivedFrom?.includes(`${scope.root}/finding_b.md`), 'derivedFrom lineage');
  assert.ok(core.origin && core.origin.conversationId === 'c9', 'origin preserved');
  noteRepositorySnapshot('snapQ');
  assert.equal(entryFreshness(core, { repositorySnapshot: 'snapQ' }).freshness, 'stale', 'promoted Core memory still goes STALE when its source changes');
});

provesStatic({ claim: 'memory.freshness_static', id: 'reissue.i.startup_repo_snapshot', sourceRef: 'App.tsx startup effect → /launcher/repo/status → noteRepositorySnapshot' }, () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /React\.useEffect\(\(\) => \{ void fetch\('\/launcher\/repo\/status'\)[\s\S]{0,200}noteRepositorySnapshot\(st\.snapshot\)/, 'repository freshness initializes at startup, independent of any LocAI Source query');
});

for(const {claim,family,ids} of [{claim:'owner.24.50',family:'DeepSeek',ids:['deepseek-v4.1','deepseek-chat']},{claim:'owner.24.51',family:'GLM',ids:['glm-5.2','Z.ai']},{claim:'owner.24.52',family:'Qwen',ids:['qwen3.8-max','qwen3.8-omni-flash']}] as const)await provesAsync({claim:[claim,'owner.24.54'],id:`memory.canonical_${family.toLowerCase()}`,evidence:['production-callsite','production-behavior'],sourceRef:'canonical core family → existing runMemoryCommand write / app signature / sourced-turn origin / view / manifest'},async()=>{
 const before=await listMemory();const path=memoryFileFor(ids[0]);assert.equal(path,`/memories/Core_Memories_${family}.md`);for(const id of ids){assert.equal(coreMemoryFamily(id),family);assert.equal(memoryFileFor(id),path);}assert.ok(!before.some(f=>f.path===path),'migration/bootstrap does not invent a historical core file');
 const scope=resolveScope({kind:'chat'},ids[0]);const origin={surface:'interact',provider:family==='DeepSeek'?'deepseek':family==='GLM'?'zai':'alibaba',model:ids[0],conversationId:'canonical-family',turnId:family};setTurnSourceRefs(scope.root!,[ref('family-fixture')],origin);try{const written=await runMemoryCommand({command:'create',path,file_text:'Owner-approved fresh fixture note'},scope);assert.equal(written.isError,false,written.text);const viewed=await runMemoryCommand({command:'view',path},scope);assert.match(viewed.text,/Owner-approved fresh fixture note/);assert.match(viewed.text,new RegExp(ids[0].replace(/\./g,'\\.')));assert.deepEqual((await provenanceOf(path))!.origin,origin);assert.match(await memoryManifest(scope),new RegExp(`Core_Memories_${family}`));}finally{setTurnSourceRefs(scope.root!,null);await deleteMemoryFile(path);}
 assert.ok((await listMemory()).every(f=>!['DeepSeek','GLM','Qwen'].some(n=>f.path.endsWith(`Core_Memories_${n}.md`))));
});
proves({claim:'owner.24.53',id:'memory.creative_families_excluded',evidence:'production-behavior',sourceRef:'coreMemoryFamily excludes image/video/Wan, never assigns a conversational core family'},()=>{for(const id of ['qwen-image-2.1-pro','qwen-image-3.0','wan2.7-image','wan2.7-i2v','wan3.0-video-prime','glm-image','cogvideox-3'])assert.equal(coreMemoryFamily(id),undefined);});
finishEvidenceSuite('v6.6.6.9 WS-D — memory provenance & freshness');
