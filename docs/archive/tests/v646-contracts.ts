// v6.4.6 focused deterministic contracts. No browser, network or provider calls.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import {
  BUILT_IN_JOB_PRESETS, deriveJobPhase, effectiveSourceNames, parsePlanChecks,
  preflightHubJob, validateTaskDependencies, verificationOutcome, verifierVerdict,
} from '../src/utils/hub';
import { buildDeepWorkIndex, searchSourceIndexes } from '../src/utils/documentSources';
import { canonicalExecutionIdentity } from '../src/utils/telemetry';
import { providerSurfacesFor } from '../src/utils/providerSurfaces';

let passed = 0; let failed = 0;
const test = async (name: string, fn: () => void | Promise<void>) => { try { await fn(); passed++; console.log(`PASS ${name}`); } catch (e) { failed++; console.error(`FAIL ${name}\n  ${e instanceof Error ? e.message : String(e)}`); } };
const assert = (ok: unknown, message: string) => { if (!ok) throw new Error(message); };
const equal = (a: unknown, b: unknown, message: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${message}: got ${JSON.stringify(a)}`);
const source = (path: string) => readFileSync(path, 'utf8');

const project = { id: 'p1', name: 'P', systemPrompt: '', createdAt: 1, updatedAt: 1, files: [
  { id: 'f1', name: 'SOURCE.md', text: 'alpha beta\nsecond line', bytes: 22, include: 'pin', createdAt: 1, updatedAt: 1 },
] } as never;
const role = { id: 'r1', name: 'Scribe', icon: '✎', kind: 'worker', provider: 'kimi', resource: 'cloud', model: 'kimi-k2', ceilingUsd: 1, canWrite: true, tools: {}, brief: '' };
const baseJob = (patch: Record<string, unknown> = {}) => ({
  id: 'j1', name: 'Job', projectId: 'p1', goal: 'Do the bounded work', roles: [role], tasks: [], status: 'draft',
  settings: { maxParallel: 1, reviewGate: true, jobCeilingUsd: 2, output: 'project', compactAtEnd: true, sourcePolicy: 'named-sources', namedSources: ['SOURCE.md'], filesInScope: ['SOURCE.md'] },
  spendByRole: {}, totalUsd: 0, estimate: { plan: 0, job: 0 }, log: [], createdAt: 1, updatedAt: 1, ...patch,
}) as never;

await test('Hub source preflight is local and fails a missing named source', () => {
  const clean = preflightHubJob(baseJob(), project);
  equal(clean, [], 'valid preflight');
  const broken = baseJob({ settings: { ...(baseJob() as any).settings, namedSources: ['MISSING.md'], filesInScope: ['MISSING.md'] } });
  assert(preflightHubJob(broken, project).some(x => x.code === 'source-missing'), 'missing source refused');
});

await test('source policies resolve explicitly', () => {
  equal(effectiveSourceNames(baseJob(), project), ['SOURCE.md'], 'named policy');
  equal(effectiveSourceNames(baseJob({ settings: { ...(baseJob() as any).settings, sourcePolicy: 'none' } }), project), [], 'none policy');
  equal(effectiveSourceNames(baseJob({ settings: { ...(baseJob() as any).settings, sourcePolicy: 'all-project-sources' } }), project), ['SOURCE.md'], 'all policy');
});

await test('one canonical Job phase covers lifecycle states', () => {
  equal(deriveJobPhase(baseJob({ goal: '', roles: [] })), 'draft', 'draft');
  equal(deriveJobPhase(baseJob()), 'team', 'team');
  equal(deriveJobPhase(baseJob({ status: 'planning' })), 'planning', 'planning');
  equal(deriveJobPhase(baseJob({ status: 'planned', tasks: [{ ...role, id: 't', status: 'todo', dependsOn: [] }] })), 'awaiting-approval', 'approval');
  equal(deriveJobPhase(baseJob({ status: 'running' })), 'running', 'running');
  equal(deriveJobPhase(baseJob({ tasks: [{ id: 't', status: 'blocked', dependsOn: [] }] })), 'blocked', 'blocked');
  equal(deriveJobPhase(baseJob({ tasks: [{ id: 't', status: 'review', dependsOn: [] }] })), 'needs-review', 'review');
  equal(deriveJobPhase(baseJob({ status: 'done' })), 'complete', 'complete');
});

await test('dependency validation detects missing edges and cycles', () => {
  assert(validateTaskDependencies([{ id: 'a', dependsOn: ['missing'] }]).some(x => x.kind === 'missing'), 'missing edge');
  assert(validateTaskDependencies([{ id: 'a', dependsOn: ['b'] }, { id: 'b', dependsOn: ['a'] }]).some(x => x.kind === 'cycle'), 'cycle');
});

await test('deterministic outcome semantics fail closed', () => {
  equal(verifierVerdict([{ kind: 'artifact', passed: true, detail: 'ok' }]), 'passed', 'pass');
  equal(verificationOutcome([{ kind: 'artifact', passed: false, detail: 'bad' }]).status, 'failed', 'failure');
  equal(verificationOutcome([{ kind: 'script', passed: false, detail: 'timeout', inconclusive: 'timeout' }]).status, 'abandoned', 'inconclusive');
});

await test('failed or inconclusive verification cannot be accepted as success', () => {
  const hub = source('src/utils/hub.ts');
  const workspace = source('src/components/HubWorkspace.tsx');
  assert(hub.includes("task.verification === 'failed' || task.verification === 'skipped'"), 'production accept guard');
  assert(workspace.includes("t.verification !== 'failed' && t.verification !== 'skipped'"), 'failed Accept action hidden');
  assert(hub.includes('export function settleTaskAttention()'), 'reason-specific attention settlement');
});

await test('artifact contracts retain exact, negative and count predicates', () => {
  const checks = parsePlanChecks([{ projectFile: 'SEVEN_BEAT.svg', regex: '<svg\\b' }, { projectFile: 'SEVEN_BEAT.svg', notRegex: 'https?://' }, { projectFile: 'SEVEN_BEAT.svg', countRegex: 'data-beat=', count: 7 }]);
  assert(checks.length === 3 && checks[1].kind === 'project-file' && checks[1].notRegex === 'https?://', 'negative predicate');
  assert(checks[2].kind === 'project-file' && checks[2].count === 7, 'count predicate');
});

await test('lowercase behold is an owner-run bounded preset', () => {
  const preset = BUILT_IN_JOB_PRESETS.find(x => x.id === 'lowercase-behold');
  assert(preset?.crew.length === 4, 'four material roles');
  assert(/SEVEN_BEAT\.svg/.test(preset?.goal ?? '') && /data-beat/.test(preset?.goal ?? ''), 'deterministic artifact markers');
});

await test('lowercase behold checks the exact selected-source line count', () => {
  const hub = source('src/utils/hub.ts');
  assert(hub.includes('source.text.split(/\\r?\\n/).length'), 'exact source line count is derived locally');
  assert(hub.includes("=== 1 ? 'line' : 'lines'"), 'exact line-count contract is persisted');
});

await test('Deep Work indexing is stable and lexical search returns locators', async () => {
  const file = { id: 'deep1', name: 'BOOK.md', text: '# One\nalpha beta gamma\n\n# Two\ndelta epsilon alpha', bytes: 50 } as never;
  const first = await buildDeepWorkIndex(file, 'long-form');
  const second = await buildDeepWorkIndex(file, 'long-form');
  equal(first.chunks.map(x => [x.id, x.hash]), second.chunks.map(x => [x.id, x.hash]), 'stable chunks');
  const hits = searchSourceIndexes([first], 'alpha beta');
  assert(hits.length > 0 && hits[0].locator.sourceName === 'BOOK.md' && hits[0].score > 0, 'ranked locator');
  equal(first.manifest.provider, 'local', 'local-only provider');
});

await test('telemetry canonicalizes known aliases without merging unknown providers', () => {
  equal(canonicalExecutionIdentity('GPT', ' m '), { provider: 'openai', model: 'm' }, 'GPT alias');
  equal(canonicalExecutionIdentity('GLM', 'x'), { provider: 'zai', model: 'x' }, 'GLM alias');
  equal(canonicalExecutionIdentity('NewCo', 'x'), { provider: 'newco', model: 'x' }, 'unknown remains distinct');
});

await test('Gallery provider index uses the global roster with no creative children', () => {
  const gallery = providerSurfacesFor('gallery', { xai: true, zai: true });
  assert(gallery.length >= 8, 'global roster');
  assert(gallery.every(x => x.items.length === 0), 'no provider creative children');
  const sidebar = source('src/components/StudioSidebar.tsx');
  assert(sidebar.includes('gallery-provider-index') && sidebar.includes('All generations'), 'provider-neutral Gallery sidebar');
});

await test('central generation shell owns vertical scrolling', () => {
  const css = source('src/styles/25-v648.css'); const stage = source('src/components/ResultStage.tsx');
  assert(/\.main-content:has\([^}]*overflow:\s*auto/s.test(css), 'shell scrolls');
  assert(/\.generation-shell \.result-panel[^}]*overflow:\s*visible/s.test(css), 'result panel does not trap scroll');
  assert(stage.includes('result-stage-image') && stage.includes("maxWidth: '100%'"), 'result uses natural aspect ratio and width limit');
});

await test('DOCX/PDF originals, structured derivatives and backup namespaces are separate', () => {
  const docs = source('src/utils/documentSources.ts'); const archive = source('src/utils/archiveExport.ts');
  assert(docs.includes('project-source:') && docs.includes('project-structured:') && docs.includes('project-deep-work:'), 'separate namespaces');
  assert(docs.includes("format: 'docx'") && docs.includes("format: 'pdf'"), 'two structured formats');
  assert(archive.includes('project-sources/') && archive.includes('projectSourceOriginals'), 'originals backup and restore');
});

await test('shared Preview exposes rendered, text and original modes', () => {
  const preview = source('src/components/PreviewPane.tsx');
  assert(preview.includes("'rendered'") && preview.includes("'text'") && preview.includes("'original'"), 'three modes');
  assert(preview.includes('Find in text') && preview.includes('Download original'), 'mature toolbar');
});

await test('Release Notes contain all v6.4.6 truth sections and smoke corrections', () => {
  const releases = source('src/pages/Releases.tsx');
  for (const marker of ['v6.4.6', 'Draft → Team → Plan', 'DOCX and PDF', 'Prepare for Deep Work', 'lowercase behold', 'attempt one had zero source scope', 'No paid provider']) assert(releases.includes(marker), `missing ${marker}`);
});

console.log(`v6.4.6 contracts: ${passed}/${passed + failed} ($0).`);
if (failed) process.exitCode = 1;
