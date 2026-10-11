import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { buildProviderConnections } from '../src/utils/providerConnections';
import { resolveModelContract } from '../src/utils/modelContract';
import { syncConnectionAvailability, connectionGeneration, observeModelAvailability, observeModelSuccess } from '../src/utils/connectionAvailability';
import { newJob, ensureJobsLoaded, getJobs, setJobs, saveDraftFields, artifactLineageSpend } from '../src/utils/hub';
import { executionPreflight } from '../src/utils/hubPreflight';
import { seatParamsFor } from '../src/utils/roundtable';
import { lensCoverageFor } from '../src/utils/roundtableCoverage';
import { checkInteractiveWeb } from '../src/utils/artifactChecks';
import { composeSrcdoc } from '../src/utils/interactiveArtifact';
(globalThis as any).window = { setTimeout, clearTimeout };
globalThis.fetch = async () => { throw new Error('No network permitted in v660 gates'); };
await ensureJobsLoaded();
const connections = buildProviderConnections({ xai: 'fixture' });
syncConnectionAvailability('xai', 'fixture');
const generation = connectionGeneration('xai');
const exact = (surface: 'roundtable'|'hub'|'interact'|'projects'|'squad'|'compare') => resolveModelContract({ provider: 'xai', model: 'grok-4', connection: connections[0], surface });
for (const surface of ['roundtable','hub','interact','projects','squad','compare'] as const) assert.equal(exact(surface).eligibility.eligible, true);
observeModelAvailability('xai','grok-4',500,'temporary',generation);
assert.equal(exact('roundtable').eligibility.eligible,true);
observeModelAvailability('xai','grok-4',403,'model access denied',generation);
assert.equal(exact('roundtable').eligibility.eligible,false);
const job = newJob('draft','p','goal');
job.roles = [{ id:'r', name:'Worker', provider:'xai', model:'grok-4', kind:'worker', canWrite:true, tools:{}, ceilingUsd:2, icon:'W', brief:'exact' }];
job.tasks = [{ id:'t', title:'task', detail:'preserve', roleId:'r', status:'todo', dependsOn:[], order:0, createdBy:'you', spendUsd:0 }];
assert.equal(executionPreflight({...job,consentAt:1},null,connections).issues.some(i=>i.code==='model-ineligible'),true);
observeModelSuccess('xai','grok-4',generation);
assert.equal(exact('roundtable').eligibility.eligible,true);
setJobs([job]);
assert.equal(saveDraftFields(job.id,{name:'renamed',goal:'goal',projectId:'p',settings:job.settings}),true);
const saved = getJobs().find(j=>j.id===job.id)!;
assert.deepEqual(saved.roles,job.roles);assert.deepEqual(saved.tasks,job.tasks);
assert.match(artifactLineageSpend(saved,'t'), /^(Unknown|Derived|Estimated) \$0\.0000/);
for(const cap of [256,1234,2048,7777,16384]) assert.equal(seatParamsFor({models:{xai:'grok-4'} as any,params:{xai:{maxTokens:cap}}},'xai').omitMaxTokens,true);
assert.equal(seatParamsFor({models:{xai:'grok-4'} as any,params:{xai:{maxTokens:1234,outputOverrideModel:'grok-4'}}},'xai').maxTokens,1234);
assert.equal(lensCoverageFor({'Launch Coach':'xai'}, {xai:'failed',gpt:'success'}).find(c=>c.lens==='Launch Coach')?.state,'uncovered');
assert.equal(lensCoverageFor({'Launch Coach':'xai'}, {}).find(c=>c.lens==='Launch Coach')?.state,'pending');
for(const entry of ['index.html','src/index.html']) {
 const prefix=entry.startsWith('src/')?'src/':'';
 for(const ref of ['app.js','./app.js']) {
  const files=[{name:entry,text:`<html><script src="${ref}"></script></html>`},{name:prefix+'app.js',text:'const gate660 = 1;'}];
  assert.equal(checkInteractiveWeb({files,manifest:{type:'interactive-web',title:'test',entry,files:files.map(f=>f.name),revision:1}}).every(c=>c.passed),true);
  assert.ok(composeSrcdoc(files,entry).includes('const gate660 = 1;'));
 }
}
const unsafe=[{name:'index.html',text:'<script src="../app.js"></script>'},{name:'app.js',text:'const ok=1;'}];
assert.equal(checkInteractiveWeb({files:unsafe}).some(c=>!c.passed),true);
const hub=readFileSync('src/components/HubWorkspace.tsx','utf8');
assert.ok(!hub.includes('prev.filter(j => j.id !== draftId)'));
assert.ok(hub.includes('createPortal(<span role="tooltip"'));
assert.ok(readFileSync('src/App.tsx','utf8').includes('<RoundtableWorkspace\n            connections={providerConnections}'));
console.log('PASS v660 Gate 0: shared eligibility, preflight, draft preservation, Auto migration, coverage, local path parity, tooltip production wiring.');
assert.ok(hub.includes('Current Team is preserved'));
assert.ok(hub.includes('Edit on Team'));
assert.ok(hub.includes('Save draft'));
assert.ok(hub.includes('draft?.presetName'));

import { newTicket, upsertTicket, getTickets, findOpenByFingerprint, ticketFingerprint, ensureTicketsLoaded } from '../src/utils/tickets';
import { promoteFinding, recordDiagnostic } from '../src/utils/diagnostics';
import { normalizeWorkspacePath } from '../src/utils/containedWorkspace';
import { sampleRepoTickets, SAMPLE_REPO_BASE, SAMPLE_CHECKS } from '../src/utils/sampleRepo';
import { runContainedChecks } from '../src/utils/containedWorkspace';
import { runSampleSelfHeal } from '../src/utils/selfHealLoop';
import { buildWorkplanFromTickets } from '../src/utils/workplan';
import { setLifecycleOverride, clearLifecycleOverride, authoritativeLifecycle } from '../src/utils/modelLifecycle';
import { BUILT_IN_ROLE_PRESETS } from '../src/utils/hub';

await ensureTicketsLoaded();
const t1 = upsertTicket(newTicket({ title: 'Fixture add() bug', type: 'bug', status: 'backlog', source: 'benchmark', surfaces: ['sample-todo'] }));
const again = findOpenByFingerprint(t1.fingerprint);
assert.equal(again?.id, t1.id);
const event = recordDiagnostic({ severity: 'warning', category: 'lifecycle', authority: 'model-lifecycle', surface: 'hub', evidence: [{ kind: 'parity', detail: 'x', at: Date.now() }], confidence: 'high', source: 'health', message: 'Lifecycle parity: a retired model is still newly selectable' });
const promoted = promoteFinding(event);
const promoted2 = promoteFinding(event);
assert.equal(promoted.id, promoted2.id);
assert.ok(getTickets().length >= 2);

assert.equal(normalizeWorkspacePath('../etc/passwd'), null);
assert.equal(normalizeWorkspacePath('src/app.js'), 'src/app.js');

const first = runContainedChecks(SAMPLE_REPO_BASE, SAMPLE_CHECKS);
assert.ok(first.some(c => !c.passed));
const seeded = sampleRepoTickets();
const plan = buildWorkplanFromTickets(seeded, { roles: BUILT_IN_ROLE_PRESETS, catalogs: { gpt: [{ id: 'gpt-4.1' }], anthropic: [{ id: 'claude-sonnet-4-5' }], kimi: [{ id: 'kimi-k2' }] } });
assert.equal(plan.job.workspaceKind, 'standalone');
assert.equal(plan.job.settings.output, 'job');
assert.ok(plan.ticketIds.length === 4);
const loop = runSampleSelfHeal(plan.job.id, seeded);
assert.equal(loop.firstPass.passed, false);
assert.equal(loop.repaired, true);
assert.equal(loop.secondPass.passed, true);
assert.equal(loop.artifact.type, 'code-change');
// v6.6.3 — a fixture never accepts itself: checks passing leaves the candidate at 'passed' for the owner.
assert.equal(loop.artifact.state, 'passed');

setLifecycleOverride('xai', 'grok-legacy', 'retired');
assert.equal(authoritativeLifecycle('xai', 'grok-legacy'), 'retired');
clearLifecycleOverride('xai', 'grok-legacy');

const appSrc = readFileSync('src/App.tsx', 'utf8');
assert.ok(appSrc.includes('hub-queue'));
assert.ok(appSrc.includes('standalone: true'));
assert.ok(readFileSync('src/nav.ts', 'utf8').includes("page: 'hub-queue'"));
console.log('PASS v660 Gate 1-15 helpers: tickets, health dedupe, containment, workplan, sample self-heal, lifecycle overlay, queue route.');
