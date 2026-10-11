import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { modelConfiguration } from '../src/utils/modelCapabilities';
import { seatParamsFor, STANCE_PRESETS, systemFor } from '../src/utils/roundtable';
import { snapRail } from '../src/utils/railFor';
import { qwenReasoningEffort } from '../src/utils/alibaba';
import { proposeEditorialLenses, editorialSearchWarning } from '../src/utils/editorialLenses';
import { formatUsd } from '../src/utils/hubCost';
import { formatCost } from '../src/utils/costs';
import { syncConnectionAvailability, connectionGeneration, observeModelAvailability, modelConnectionIssue } from '../src/utils/connectionAvailability';
import { resolveRoster } from '../src/utils/rosters';
import { profileFor } from '../src/utils/modelProfile';
import { buildDeepWorkIndex, loadValidPreparedIndex } from '../src/utils/documentSources';
import { ensureJobsLoaded, newJob, setJobs, getJobs, patchJob, registerJobArtifact, deriveJobPhase, acceptTask, rejectTask, emitTaskOutcome } from '../src/utils/hub';
import { newProject } from '../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects, getProjects } from '../src/utils/projectStore';
import { ensureTelemetryLoaded, getOutcomes, subscribeTelemetry } from '../src/utils/telemetry';
import { SPACE_NAV } from '../src/nav';

(globalThis as any).window = { setTimeout, clearTimeout };

// No test below can accidentally initiate provider traffic.
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.4.8 deterministic tests'); };
let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
 try { await run(); passed++; console.log(`PASS ${name}`); } catch(e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? e.message.slice(0,700) : e}`); }
};
const source = (p: string) => readFileSync(p,'utf8');

await test('A: single Generate scroll authority and measured composer clearance', () => {
 const css = source('src/styles/25-v648.css');
 assert.match(css, /overflow-y:\s*auto/);
 assert.match(css, /overflow-x:\s*hidden/);
 assert.doesNotMatch(css, /\.main-content:has\([^}]*overflow:\s*auto/s);
 assert.match(css, /padding-bottom:\s*0/);
 assert.match(css, /\.generation-shell \{[^}]*height: auto[^}]*overflow: visible/s);
 assert.match(css, /data-page-mount.*:has\(.generation-shell\)/);
 for (const p of ['src/styles/22-v644.css','src/styles/23-v646.css','src/styles/24-v647.css']) assert.doesNotMatch(source(p), /\.generation-shell\s*\{[^}]*overflow[^}]*auto/s);
 assert.match(source('src/components/GenerationShell.tsx'), /ResizeObserver/);
 assert.match(source('src/components/GenerationShell.tsx'), /--composer-clearance/);
 assert.match(source('src/pages/TextToImage.tsx'), /GenerationShell/);
 assert.match(source('src/pages/ProviderImage.tsx'), /CloudStudio/);
 assert.match(source('src/components/CloudStudio.tsx'), /GenerationShell/);
});
await test('B: original PDF bytes render locally with page selection and lifecycle cleanup', () => {
 const pane=source('src/components/PreviewPane.tsx'), pdf=source('src/components/PdfOriginalView.tsx');
 assert.match(pane, /PdfOriginalView blob=\{original.blob\}/);
 assert.match(pane, /application\/pdf/); assert.match(pane, /URL.revokeObjectURL\(objectUrl\)/);
 assert.match(pdf, /blob.arrayBuffer\(\)/); assert.match(pdf, /source.render\(/);
 assert.match(pdf, /numPages/); assert.match(pdf, /render\?\.cancel\(\)/); assert.match(pdf, /task\?\.destroy\(\)/);
 assert.doesNotMatch(pdf, /fetch\(/);
 assert.match(pane, /DocxOriginalView blob=\{original.blob\}/);
 assert.match(pane, /body\.scrollTo/);
});
await test('C: persisted preparation validates fresh, stale and absent states', async () => {
 const file={id:'prepared-648',name:'source.txt',text:'alpha beta\nsecond line',bytes:22} as any;
 assert.equal((await loadValidPreparedIndex(file)).index,null);
 await buildDeepWorkIndex(file,'long-form');
 const fresh=await loadValidPreparedIndex(file); assert.ok(fresh.index); assert.equal(fresh.index.manifest.profile,'long-form');
 const stale=await loadValidPreparedIndex({...file,text:'changed'}); assert.equal(stale.index,null); assert.equal((stale as any).reason,'stale-index');
 assert.match(source('src/components/FileContextPanel.tsx'),/loadValidPreparedIndex\(file\)/);
});
await test('D: Interact, Roundtable and Hub model defaults resolve identically', () => {
 for(const [provider,speaker,model,effort] of [
 ['deepseek','deepseek','deepseek-v4.1-flash','high'],['zai','zai','glm-5.3-flash','max'],['alibaba','alibaba','qwen3.8-flash','max'],['kimi','kimi','kimi-k3','high'],['anthropic','anthropic','claude-opus-5','high']]) {
  const native=modelConfiguration(provider as any,model);
  assert.equal(native.effort,effort);
  assert.equal(seatParamsFor({models:{[speaker]:model}},speaker as any).effort,effort);
  const snap=snapRail(provider as any,model,{model,reasoningEffort:undefined,temperature:0.7} as any);
  assert.equal(snap.reasoningEffort,effort);
 }
 assert.equal(modelConfiguration('deepseek','deepseek-v4.1-flash').temperaturePolicy.supported,false);
 assert.equal(modelConfiguration('deepseek','deepseek-v4.1-flash',{effort:'none'}).temperaturePolicy.supported,true);
 assert.equal(modelConfiguration('kimi','kimi-k3',{temperature:0.2}).temperature,1);
 assert.equal(modelConfiguration('anthropic','claude-opus-5').temperaturePolicy.supported,false);
 assert.equal(modelConfiguration('zai','glm-5.3-flash',{effort:'none'}).effort,'max');
 assert.equal(qwenReasoningEffort('max'),'xhigh');
 /* v6.5.1 SUPERSEDES the hub.ts modelConfiguration spread. Hub now consumes
    resolveProductionRequest so thinking/output-cap/temperature cannot drift from
    Roundtable and Projects. Native effort/temperature still come from the same registry. */
 assert.match(source('src/utils/hub.ts'), /resolveProductionRequest\(registryKeyFor\(role.provider\), role.model/);
});
await test('E: lenses use profiles, eligible search and explicit Builder authority', () => {
 const seats=[{speaker:'alibaba',model:'q',profile:{providerPositioning:'writing editing',limits:{}},searchAvailable:false,searchEnabled:false},
 {speaker:'anthropic',model:'c',profile:{providerPositioning:'long context analysis',limits:{contextWindow:200000}},searchAvailable:true,searchEnabled:true}] as any;
 const a=proposeEditorialLenses(seats);
 assert.equal(a['Developmental / Structural'],'anthropic'); assert.equal(a['Line / Copy'],'alibaba'); assert.equal(a['Launch Coach'],'anthropic');
 assert.equal(editorialSearchWarning(seats,a),null);
 assert.equal(proposeEditorialLenses(seats,{'Launch Coach':'alibaba'})['Launch Coach'],'anthropic');
 assert.match(editorialSearchWarning(seats.slice(0,1),proposeEditorialLenses(seats.slice(0,1)))!,/add a search-capable model/);
 assert.match(editorialSearchWarning(seats.map((s:any)=>({...s,searchEnabled:false})),a)!,/Enable Web Search/);
 const stance=STANCE_PRESETS.find(s=>s.id==='editorial')!; assert.ok(stance.prompt.includes('EDITORIAL_SESSION_NOTES.md'));
 const cfg={participants:['alibaba','anthropic'],models:{},systemPrompt:stance.prompt,builder:null,editorialAssignments:a} as any;
 assert.match(systemFor('alibaba',cfg,''),/assigned editorial lenses/); assert.equal(cfg.builder,null);
});
await ensureJobsLoaded(); await ensureProjectsLoaded(); await ensureTelemetryLoaded();
const project=newProject('Fixture project'); setProjects([project]);
const job=newJob('Owner title',project.id,'Fixture goal'); job.roles=[{id:'worker',name:'Worker',provider:'alibaba',model:'qwen3.8-flash',kind:'worker',canWrite:true,tools:{},ceilingUsd:1,icon:'W',brief:''}];
job.tasks=[{id:'task',title:'Fixture task',detail:'',roleId:'worker',status:'review',dependsOn:[],order:0,createdBy:'you',spendUsd:0.0004,attempts:1,inputArtifactIds:['prior-artifact']}];
job.afterJobId='prior-job'; setJobs([job]);
await test('F: candidate artifact precedes acceptance and retains durable lineage', () => {
 const a=registerJobArtifact({jobId:job.id,taskId:'task',roleId:'worker',model:'qwen3.8-flash',path:'NOTES.md',type:'Project file',location:'project'})!;
 assert.ok(a); assert.equal(a.lineage?.previousJobId,'prior-job'); assert.deepEqual(a.lineage?.inputArtifactIds,['prior-artifact']);
 assert.equal(deriveJobPhase(getJobs()[0]),'needs-review');
 assert.equal(registerJobArtifact({jobId:job.id,taskId:'task',path:'NOTES.md',type:'Project file',location:'project'})?.id,a.id);
 patchJob(job.id,j=>({tasks:j.tasks.map(t=>({...t,producedArtifactIds:[a.id]}))}));
 acceptTask(job.id,'task'); assert.equal(deriveJobPhase(getJobs()[0]),'complete');
 assert.equal(getOutcomes().at(-1)?.userAccepted,true);
 assert.ok(getOutcomes().at(-1)?.artifactIds?.includes(a.id));
 assert.equal(getProjects()[0].artifacts?.length,1);
});
await test('F: verification failure refuses acceptance; rejection stays explicit', () => {
 patchJob(job.id,j=>({tasks:j.tasks.map(t=>({...t,status:'review',verification:'failed'}))}));
 acceptTask(job.id,'task'); assert.equal(deriveJobPhase(getJobs()[0]),'needs-review');
 rejectTask(job.id,'task'); assert.equal(getJobs()[0].tasks[0].finalOutcome,'rejected');
});
await test('F: lifecycle, conditional blocked, persistent new draft, one ceiling authority', () => {
 const j=newJob('Second job',project.id,'');setJobs(prev=>[...prev,j]);assert.equal(getJobs().at(-1)?.name,'Second job');assert.equal(deriveJobPhase(j),'draft');
 const src=source('src/components/HubWorkspace.tsx');
 for(const id of ['draft','team','plan','approve','run','review','complete']) assert.ok(src.includes(`id: '${id}'`));
 assert.ok(src.includes("COLUMNS.filter(c => c.id !== 'blocked')"));
 assert.ok(src.includes('draft?.settings ?? seeded?.settings'));assert.ok(src.includes('Needs your attention'));assert.ok(src.includes('setRequestedTaskId(t.id)'));
 assert.doesNotMatch(src.slice(src.indexOf('const applyPreset'),src.indexOf('const selectedPresets')),/setName/);
});
await test('G: model failure is scoped to connection and old in-flight failures are ignored', () => {
 syncConnectionAvailability('zai','fixture-key-a'); const generation=connectionGeneration('zai');
 const before=profileFor('zai','glm-5.3-flash')?.lifecycle;
 observeModelAvailability('zai','glm-5.3-flash',404,'route not found',generation);assert.equal(modelConnectionIssue('zai','glm-5.3-flash'),undefined);
 observeModelAvailability('zai','glm-5.3-flash',404,'model_not_found',generation);assert.match(modelConnectionIssue('zai','glm-5.3-flash')!,/this connection/);
 const connection={credentialPresent:true,configComplete:true,configValues:{}} as any;
 assert.equal(resolveRoster('zai',[{id:'glm-5.3-flash'}],connection)[0].reason,'connection-unavailable');
 assert.equal(profileFor('zai','glm-5.3-flash')?.lifecycle,before ?? 'ga');
 syncConnectionAvailability('zai','fixture-key-b'); observeModelAvailability('zai','glm-5.3-flash',404,'model_not_found',generation);
 assert.equal(modelConnectionIssue('zai','glm-5.3-flash'),undefined);
});
await test('G: one Kimi seed after declaration; outcome-only ranking is preserved', () => {
 const app=source('src/App.tsx'); assert.equal((app.match(/seedIncumbentProfiles\(\[/g)??[]).length,1);
 assert.ok(app.indexOf('const [kimiModels')<app.indexOf('seedIncumbentProfiles(['));
 assert.ok(app.slice(app.indexOf('seedIncumbentProfiles(['),app.indexOf('seedIncumbentProfiles([')+600).includes("provider: 'kimi'"));
 assert.match(source('src/utils/recommendations.ts'),/outcomePerformance\(evidence\)/);
});
await test('G: new outcomes publish immediately; abandoned is not a model failure', () => {
 let n=0; const stop=subscribeTelemetry(()=>{n++});emitTaskOutcome(job.id,'task','abandoned',{failureClass:'cancelled'});stop();
 assert.ok(n>0);assert.equal(getOutcomes().at(-1)?.status,'abandoned');assert.equal(getOutcomes().at(-1)?.verifier,undefined);
});
await test('H: requested navigation cleanup and both version routes', () => {
 for(const space of ['projects','compare','hub']) assert.ok(!(SPACE_NAV as any)[space].flatMap((s:any)=>s.items).some((i:any)=>i.page==='releases'));
 assert.equal((SPACE_NAV as any).hub.flatMap((s:any)=>s.items).find((i:any)=>i.page==='hub-account').label,'Squad');
 assert.match(source('src/components/WelcomeLauncher.tsx'),/onLaunch\('xai', 'releases'/);
 assert.ok(source('src/components/StudioTopBar.tsx').includes('onOpenReleases'));
});
await test('precision: topbar formatter and ledger preserve zero, microspend and unknown', () => {
 for(const n of [0,0.001,0.0004,0.00000001,2]) assert.equal(formatCost(n),formatUsd(n));
 assert.equal(formatUsd(0),'$0.00');assert.notEqual(formatCost(0.0004),'$0.00');assert.equal(formatCost(undefined),'—');
});
await test('Compare/Roundtable spend reaches the shared ledger and all seated chips', () => {
 const app = source('src/App.tsx');
 const table = app.slice(app.indexOf('onRoundtableSeatSpend'), app.indexOf('onRoundtableSeatSpend') + 1800);
 assert.match(table, /space: 'compare'/);
 assert.match(table, /taskClass: 'roundtable'/);
 assert.match(table, /deepseek: addDeepseekSpend/);
 assert.match(table, /zai: addZaiSpend/);
 assert.match(table, /alibaba: addAlibabaSpend/);
 assert.match(app, /title="DeepSeek session spend"/);
 assert.match(app, /title="GLM session spend"/);
 assert.match(app, /title="Qwen session spend"/);
 assert.match(source('src/components/RoundtableWorkspace.tsx'), /onSeatSpend\?\.\(/);
});
console.log(`v6.4.8 deterministic gates: ${passed} passed, ${failed} failed. Computed browser geometry and owner provider success are NOT proven by these tests.`);
if(failed) process.exitCode=1;
