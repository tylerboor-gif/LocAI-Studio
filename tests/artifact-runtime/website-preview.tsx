// v6.6.6.4 Gate N — Artifact Runtime II website preview (§17.5), on Slice 0.
// Hub-built site → exact artifact revision → sandbox preview → state
// persistence / reopen / revision isolation. No deployment, no Interact.
import '../support/setup';
import { scriptedEngine, role, until, openBoardTab, type ToolCall } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, isJobBusy, jobArtifactRecords,
  BUILT_IN_JOB_PRESETS, type HubTask, type HubEngineDeps,
} from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects, getProjects } from '../../src/utils/projectStore';
import { newProject } from '../../src/utils/projectChat';
import { putJobFile } from '../../src/utils/jobFiles';
import { loadArtifactSnapshot } from '../../src/utils/artifactSnapshots';
import { manifestFromNote } from '../../src/utils/interactiveArtifact';
import { handleArtifactStateRequest, artifactMessageSourceAuthorized, ARTIFACT_BRIDGE_PROTOCOL } from '../../src/utils/artifactRuntimeState';
import {executionArtifactPackage,jobArtifactPackage} from '../../src/utils/artifactPackage';
import AdmZip from 'adm-zip';
import { ArtifactViewer } from '../../src/components/ArtifactViewer';
import { FileCard } from '../../src/components/FileCard';
import { ArtifactInspector } from '../../src/components/HubMissionControlUI';
import { pinExecutionOutputs } from '../../src/utils/executionImport';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { RUNTIME_FIXTURE_FILES } from '../../src/data/artifactRuntimeFixture';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';
import { setSteadyClock } from '../../src/utils/steadyTimer';

// The emulated DOM never loads an iframe, so the runner's 8 s self-test limit can only expire. Expire it at once;
// the production runner and its timed-out result are unchanged.
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = ((fn: () => void, ms?: number, ...rest: unknown[]) => realSetTimeout(fn, ms === 8000 ? 20 : ms, ...rest)) as typeof setTimeout;
// The scheduler looks again every 400 ms. Look sooner; other waits keep their length.
setSteadyClock({ every(ms, fn) { const h = setInterval(fn, ms === 400 ? 10 : ms); return () => clearInterval(h); } });

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string) => getJobs().find(j => j.id === id)!;
const writeSite = (files = RUNTIME_FIXTURE_FILES) => async (tool: ToolCall) => { for (const f of files) await tool('write_file', { name: f.name, content: f.text, why: 'site' }); return 'site written'; };
const buildTask = (id: string, title: string, over: Partial<HubTask> = {}): HubTask => ({ id, title, detail: 'Build the site.', roleId: 'impl', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0,
  artifactExpectation: 'interactive-web', checks: [{ kind: 'interactive-web', entry: 'index.html' }], ...over });
function siteJob(name: string, projectId = '', output: 'job' | 'project' = 'job') {
  const j = newJob(name, projectId, 'Build the tiny stateful website.', { output, maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0 } as never);
  j.roles = [role('impl', 'kimi', 'kimi-k3')];
  j.tasks = [buildTask('site', 'Build site')];
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  return J(j.id);
}
const req = (capability: 'state.read' | 'state.write', payload?: unknown) => ({ protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'request', requestId: `r${Math.random()}`, capability, payload }) as never;

let jobId = ''; let artifactId = '';
await provesAsync({ claim: 'artifact.runtime_website_preview', id: 'v6664.n.hub_built_revision', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts runJob → finalizeStandaloneInteractiveArtifact → pinArtifactSnapshot' }, async () => {
  const j = siteJob('Website');
  jobId = j.id;
  await runJob(scriptedEngine({ tasks: { 'Build site': writeSite() } }).deps, jobId);
  await until(() => !isJobBusy(jobId) && J(jobId).status !== 'running', 'run settles');
  const recs = jobArtifactRecords(J(jobId));
  assert.equal(recs.length, 1, 'exactly one interactive artifact, registered on its Standalone owner');
  artifactId = recs[0].id;
  assert.equal(recs[0].revision, 1);
  assert.deepEqual([...recs[0].files].sort(), ['app.js', 'index.html', 'styles.css']);
  const manifest = manifestFromNote(J(jobId).artifacts!.find(a => a.id === artifactId)!.note)!;
  assert.deepEqual(manifest.capabilities, ['state.read', 'state.write'], 'capabilities declared from the site\'s own bridge usage');
  const pinned = await loadArtifactSnapshot(artifactId, 1);
  assert.deepEqual(pinned?.map(f => f.text).sort(), RUNTIME_FIXTURE_FILES.map(f => f.text).sort(), 'revision 1 pins the exact bytes the Hub wrote');
  assert.equal(J(jobId).tasks[0].verification, 'passed', 'the interactive-web check read the job workspace');
  assert.ok(getProjects().every(p => !(p.artifacts ?? []).some(a => a.id === artifactId)), 'not mirrored into any Project');
});

await provesAsync({ claim: 'artifact.runtime_website_preview', id: 'v6664.n.new_revision_no_bleed', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts finalizeStandaloneInteractiveArtifact revision rule + snapshots' }, async () => {
  // A second producer pass changes app.js → revision 2. Revision 1's bytes are untouched.
  // The producer and its repair lineage, planned and approved up front — the
  // repair rewrites app.js, so the SAME artifact gets revision 2.
  const changed = RUNTIME_FIXTURE_FILES.map(f => f.name === 'app.js' ? { ...f, text: f.text.replace("'Saved for this revision.'", "'Saved (v2).'") } : f);
  const j = newJob('Website v2', '', 'Build then revise the site.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 1 } as never);
  j.roles = [role('impl', 'kimi', 'kimi-k3')];
  j.tasks = [buildTask('site', 'Build site'), buildTask('site_fix', 'Revise site', { dependsOn: ['site'], artifactExpectation: undefined, repairOfTaskId: 'site', repairRootTaskId: 'site', repairGeneration: 1 })];
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  jobId = j.id;
  await runJob(scriptedEngine({ tasks: { 'Build site': writeSite(), 'Revise site': writeSite(changed) } }).deps, jobId);
  await until(() => !isJobBusy(jobId) && J(jobId).status !== 'running', 'run');
  artifactId = jobArtifactRecords(J(jobId))[0].id;
  const rec = jobArtifactRecords(J(jobId)).find(r => r.id === artifactId)!;
  assert.equal(jobArtifactRecords(J(jobId)).length, 1, 'still ONE artifact — a new revision, not a new record');
  assert.equal(rec.revision, 2);
  const r1 = await loadArtifactSnapshot(artifactId, 1);
  const r2 = await loadArtifactSnapshot(artifactId, 2);
  assert.ok(r1!.find(f => f.name === 'app.js')!.text.includes('Saved for this revision.'), 'r1 bytes are immutable');
  assert.ok(r2!.find(f => f.name === 'app.js')!.text.includes('Saved (v2).'));
  // Mutate the CURRENT workspace file without re-finalizing: no revision sees it.
  await putJobFile(jobId, { name: 'app.js', text: 'BLEED', role: 'generated' });
  assert.ok(!(await loadArtifactSnapshot(artifactId, 2))!.some(f => f.text === 'BLEED'), 'a later edit cannot bleed into a pinned revision');
});

await provesAsync({ claim: 'artifact.runtime_website_preview', id: 'v6664.n.state_persist_isolate', evidence: 'production-behavior', sourceRef: 'src/utils/artifactRuntimeState.ts handleArtifactStateRequest ← minted manifest' }, async () => {
  const note = J(jobId).artifacts!.find(a => a.id === artifactId)!.note;
  const m2 = manifestFromNote(note)!;
  assert.equal(m2.revision, 2);
  // Same revision: write, "close", reopen → restored.
  assert.equal((await handleArtifactStateRequest({ request: req('state.write', { value: { count: 3, note: 'hi', dark: true } }), manifest: m2, artifactId, revision: 2 })).ok, true);
  const reopened = await handleArtifactStateRequest({ request: req('state.read'), manifest: m2, artifactId, revision: 2 });
  assert.deepEqual(reopened.value, { count: 3, note: 'hi', dark: true }, 'same revision restores its state');
  // Revision 1 has its own namespace: clean.
  const m1 = { ...m2, revision: 1 };
  assert.equal((await handleArtifactStateRequest({ request: req('state.read'), manifest: m1, artifactId, revision: 1 })).value, null, 'another revision starts clean');
  // A stale revision cannot use the current manifest.
  assert.match((await handleArtifactStateRequest({ request: req('state.read'), manifest: m2, artifactId, revision: 1 })).error!, /no longer authorized/);
  // Undeclared capability, oversized and non-JSON state: rejected.
  assert.match((await handleArtifactStateRequest({ request: req('state.read'), manifest: { ...m2, capabilities: [] }, artifactId, revision: 2 })).error!, /not declared/);
  assert.match((await handleArtifactStateRequest({ request: req('state.write', { value: 'x'.repeat(70_000) }), manifest: m2, artifactId, revision: 2 })).error!, /exceeds/);
  const circular: Record<string, unknown> = {}; circular.self = circular;
  assert.match((await handleArtifactStateRequest({ request: req('state.write', { value: circular }), manifest: m2, artifactId, revision: 2 })).error!, /JSON-serializable/);
  // Wrong window.
  const frame = {} as Window; const other = {} as Window;
  assert.equal(artifactMessageSourceAuthorized(other, frame), false);
  assert.equal(artifactMessageSourceAuthorized(frame, frame), true);
});

await provesAsync({ claim: ['artifact.runtime_website_preview','corrective.03'], id: 'v6664.n.viewer_sandbox_pinned', evidence: 'production-mount', sourceRef: 'src/components/ArtifactViewer.tsx job owner → pinned srcdoc + sandbox and honest owner spend label' }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<ArtifactViewer job={J(jobId)} artifactId={artifactId} spendUsd={.88} spendLabel="≥ $0.88 known · total unresolved" onClose={() => {}} />); });
  assert.match(JSON.stringify(r.toJSON()),/≥ \$0.88 known · total unresolved/,'viewer preserves known subtotal and unresolved exposure');
  await act(async () => { await new Promise(res => setTimeout(res, 40)); });
  assert.equal(r.root.findAll(n=>n.type==='button'&&n.props['data-artifact-download']).length,1,'generic package export preserved');
  const frame = r.root.findByType('iframe');
  assert.equal(frame.props.inert, true, 'bootstrap frame stays noninteractive until ready');
  assert.equal(frame.props.tabIndex, -1);
  assert.equal(r.root.findByProps({'data-artifact-ready':false}).props['data-artifact-ready'], false);
  await act(async()=>{ await new Promise(res=>setTimeout(res,140)); });
  assert.equal(r.root.findAllByProps({'data-artifact-boot':true}).length,1,'perceptible bootstrap has a real loader');
  /* v6.6.6.9 final recovery B1 — forms allowed for local submit handlers; CSP form-action 'none' blocks egress. */
  assert.equal(frame.props.sandbox, 'allow-scripts allow-forms', 'the shared artifact sandbox: scripts + local forms, never allow-same-origin');
  assert.ok(!String(frame.props.sandbox).includes('allow-same-origin'));
  const doc = String(frame.props.srcDoc);
  assert.match(doc, /Content-Security-Policy[\s\S]*connect-src 'none'/, 'CSP network denial retained');
  assert.match(doc, /Saved \(v2\)\./, 'the preview shows revision 2\'s pinned bytes…');
  assert.doesNotMatch(doc, /BLEED/, '…not the mutated current file');
  assert.match(doc, /data-locai-bridge/, 'the Slice 0 guest bridge is injected');
  r.unmount();
});

await provesAsync({ claim: ['artifact.runtime_website_preview','hub.artifacts.single_job_package_zip'], id: 'v6664.n.open_preview_mount', evidence: ['production-mount','production-behavior','artifact'], sourceRef: 'src/components/HubWorkspace.tsx JobOutputs data-open-preview → ArtifactViewer' }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  const engine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
  setJobs(prev => [...prev.filter(j => j.id !== jobId), J(jobId)]);
  await act(async () => { r = TestRenderer.create(<HubWorkspace engine={engine} catalogs={{} as never} connections={[]} active={false} />); });
  await act(async () => { await new Promise(res => setTimeout(res, 40)); });
  await openBoardTab(r);
  const open = r.root.findAll(n => n.type === 'button' && n.props['data-open-preview'] === artifactId);
  assert.equal(open.length, 1, 'Open preview is offered on the Standalone job output');
  assert.equal(r.root.findAll(n=>n.type==='button'&&n.props['data-job-package']).length,1);
  await act(async () => { open[0].props.onClick(); await new Promise(res => setTimeout(res, 40)); });
  const frames = r.root.findAllByType('iframe');
  assert.equal(frames.length, 1, 'the same sandboxed viewer opens');
  assert.equal(r.root.findAll(n=>n.type==='button'&&n.props['data-artifact-download']).length,1,'Hub exposes pinned artifact export');

  const records=jobArtifactRecords(J(jobId));const zip=new AdmZip(Buffer.from(await(await jobArtifactPackage(jobId,[],records,J(jobId).artifacts??[])).arrayBuffer()));assert.ok(zip.getEntry('locai.job.json'));assert.ok(zip.getEntries().some(e=>e.entryName.endsWith('.html')));

  assert.equal(frames[0].props.sandbox, 'allow-scripts allow-forms');
  assert.equal(r.root.findAll(n => typeof n.props?.children === 'string' && /deploy/i.test(n.props.children)).length, 0, 'no deployment is offered');
  r.unmount();
});

await provesAsync({ claim: 'artifact.runtime_website_preview', id: 'v6664.n.project_owner', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts finalizeTaskArtifacts (Project owner) vs Standalone owner' }, async () => {
  const p = newProject('Site project'); setProjects([p]);
  const j = siteJob('Project website', p.id, 'project');
  await runJob(scriptedEngine({ tasks: { 'Build site': writeSite() } }).deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'project run');
  const recs = jobArtifactRecords(J(j.id));
  assert.equal(recs.length, 1);
  const proj = getProjects().find(x => x.id === p.id)!;
  assert.ok((proj.artifacts ?? []).some(a => a.id === recs[0].id), 'a Project job\'s artifact is owned by the Project');
  assert.ok(!(J(j.id).artifacts ?? []).some(a => a.id === recs[0].id), 'and not mirrored onto the job');
  assert.deepEqual(manifestFromNote(proj.artifacts!.find(a => a.id === recs[0].id)!.note)!.capabilities, ['state.read', 'state.write'], 'Project artifacts declare capabilities the same way');
});

proves({ claim: 'artifact.runtime_website_preview', id: 'v6664.n.owner_smoke_preset', evidence: 'helper-unit', mechanism: 'helper', sourceRef: 'src/utils/hub.ts BUILT_IN_JOB_PRESETS runtime-ii-website' }, () => {
  const p = BUILT_IN_JOB_PRESETS.find(x => x.id === 'runtime-ii-website')!;
  assert.equal(p.settings?.output, 'job');
  assert.match(p.goal, /state\.read[\s\S]*state\.write/);
  assert.doesNotMatch(p.goal, /deploy/i);
});

await provesAsync({claim:['corrective.artifacts.revision_lineage','hub.artifacts.single_job_package_zip'],id:'reissue.artifact_revision_inspector',evidence:['production-mount','production-behavior','artifact'],sourceRef:'FileCard current open/download; ArtifactInspector lineage → executionArtifactPackage exact historical identity'},async()=>{
  const id=await pinExecutionOutputs('historical-inspector',[{name:'result.txt',text:'historical bytes'}]);
  let renderer!:TestRenderer.ReactTestRenderer;await act(async()=>{renderer=TestRenderer.create(<FileCard file={{name:'result.txt',bytes:13,version:2,by:'worker',created:false}} resolve={()=>({text:'current bytes',artifactId:id,artifactRevision:1})}/>);});
  assert.equal(renderer.root.findAllByType('button').length,2,'only current-file Open and Download');assert.doesNotMatch(JSON.stringify(renderer.toJSON()),/ZIP r/);await act(async()=>renderer.unmount());
  const job=J(jobId);const file={name:'result.txt',text:'current bytes',artifactId:id,artifactRevision:1};
  await act(async()=>{renderer=TestRenderer.create(<ArtifactInspector job={job} artifactId="execution-revisions" executionFiles={[file]} tab="lineage" onTab={()=>{}} onClose={()=>{}}/>);});
  const btn=renderer.root.findAll(n=>n.type==='button'&&n.props['data-download-revision']===1);assert.equal(btn.length,1);assert.match(JSON.stringify(btn[0].children),/Download revision r/);
  const original=URL.createObjectURL;let blob:Blob|undefined;URL.createObjectURL=(value)=>{blob=value as Blob;return 'blob:fixture';};
  try{await act(async()=>{await btn[0].props.onClick();await new Promise(r=>setTimeout(r,20));});assert.ok(blob);const zip=new AdmZip(Buffer.from(await blob!.arrayBuffer()));assert.equal(zip.readAsText('result.txt'),'historical bytes');const direct=await executionArtifactPackage(id,1);assert.ok(direct.size>0);}finally{URL.createObjectURL=original;await act(async()=>renderer.unmount());}
});
finishEvidenceSuite('v6.6.6.4 Gate N — Artifact Runtime II website preview');
