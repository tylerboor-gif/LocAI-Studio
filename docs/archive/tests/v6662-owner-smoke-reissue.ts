// Focused v6.6.6.2 owner-smoke reissue contracts. $0, no network/browser.
import './v64-setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  alignChecksToOutputAuthority, bindJobToProject, ensureJobsLoaded, newJobForProject,
  outputAuthorityFor, planApprovalBlockers, readJobOutputFile, runHubWorkerTurn,
  runTaskChecks, setJobs, type HubEngineDeps, type HubRole, type HubTask,
} from '../src/utils/hub';
import { putJobFile } from '../src/utils/jobFiles';
import { newProject, type ProjectFile } from '../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects } from '../src/utils/projectStore';
import { requestScopedRepair } from '../src/utils/hubRepair';

globalThis.fetch = async () => { throw new Error('Network forbidden in owner-smoke reissue contracts'); };
await ensureProjectsLoaded();
await ensureJobsLoaded();

const task = (id: string, check: HubTask['checks']): HubTask => ({
  id, title: `Draft ${id}`, detail: 'Create tablature.md in the selected output.', roleId: 'writer',
  status: 'doing', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, checks: check,
  producedFiles: ['tablature.md'],
});
const file = (name: string, text: string): ProjectFile => ({ id: `f_${name}`, name, text, bytes: text.length, source: 'upload', addedAt: 1 });

// Standalone: verifier reads the exact generic job-workspace bytes.
const standalone = newJobForProject('Standalone tab', null, 'Write tab.', { output: 'job' });
standalone.tasks = [task('standalone', [{ kind: 'artifact', path: 'tablature.md', contains: 'Tuning:' }])];
await putJobFile(standalone.id, { name: 'tablature.md', text: '# Tab\nTuning: E A D G B E', role: 'generated' });
setJobs(() => [standalone]);
assert.equal(outputAuthorityFor(standalone), 'job');
assert.equal((await readJobOutputFile(standalone, 'tablature.md')).content.includes('Tuning:'), true);
const standaloneChecks = await runTaskChecks(standalone.id, 'standalone');
assert.equal(standaloneChecks[0]?.passed, true);
assert.equal(standaloneChecks[0]?.authority, 'job');

// Project-bound: same contract selects Project only there, ignoring a decoy job file.
const project = newProject('Songs'); project.id = 'songs'; project.files = [file('tablature.md', '# Tab\nTuning: Drop D')];
setProjects([project]);
const projectJob = newJobForProject('Project tab', project, 'Write tab.', { output: 'project' });
projectJob.tasks = [task('project', [{ kind: 'project-file', path: 'tablature.md', contains: 'Tuning:' }])];
await putJobFile(projectJob.id, { name: 'tablature.md', text: 'DECOY WITHOUT EXPECTED TEXT', role: 'generated' });
setJobs(() => [projectJob]);
const projectChecks = await runTaskChecks(projectJob.id, 'project');
assert.equal(projectChecks[0]?.passed, true);
assert.equal(projectChecks[0]?.authority, 'project');

// Approval rejects stale hidden metadata; planner normalization binds new metadata correctly.
const contradiction = newJobForProject('Bad hidden target', null, 'Write tab.', { output: 'job' });
contradiction.tasks = [task('bad', [{ kind: 'project-file', path: 'tablature.md', contains: 'Tuning:' }])];
assert.match(planApprovalBlockers(contradiction).join(' '), /verifies tablature\.md in Project files/);
assert.equal(alignChecksToOutputAuthority(contradiction, contradiction.tasks[0].checks!)[0]?.kind, 'artifact');

// Project selection and Output defaults remain one transition.
const toStandalone = bindJobToProject({ output: 'project' }, null);
assert.equal(toStandalone.settings.output, 'job');
const toProject = bindJobToProject({ output: 'job', sourcePolicy: 'none' }, project, 'standalone');
assert.equal(toProject.settings.output, 'project');

// A generated text-only repair is re-routed away from GPT-Audio.
const audioRole: HubRole = { id: 'audio', name: 'Listener', icon: 'A', kind: 'worker', provider: 'gpt', model: 'gpt-audio-1.5', ceilingUsd: 1, canWrite: true, tools: {}, brief: '' };
const textRole: HubRole = { id: 'text', name: 'Writer', icon: 'W', kind: 'worker', provider: 'gpt', model: 'gpt-5.5', ceilingUsd: 1, canWrite: true, tools: {}, brief: '' };
const repairJob = newJobForProject('Repair tab', null, 'Repair tab.', { output: 'job', maxRepairs: 2 });
repairJob.roles = [audioRole, textRole];
repairJob.tasks = [{ ...task('failed', [{ kind: 'artifact', path: 'tablature.md', contains: 'Tuning:' }]), roleId: 'audio', status: 'review', verification: 'failed', checkResults: [{ kind: 'artifact', passed: false, target: 'tablature.md', detail: 'missing' }] }];
setJobs(() => [repairJob]);
const repair = requestScopedRepair(repairJob.id, 'failed');
assert.equal(repair?.roleId, 'text');
assert.equal(repair?.requestedRoleId, 'audio');

// A stale/manual text-only GPT-Audio repair still cannot dispatch.
let dispatches = 0;
const deps = { onSpend: () => {}, getConnections: () => [], runTurn: async () => { dispatches++; } } as unknown as HubEngineDeps;
const stale = { ...repair!, roleId: 'audio', requestedRoleId: undefined, roleSubstituted: undefined };
await assert.rejects(runHubWorkerTurn(deps, repairJob, audioRole, stale, 'sys', 'repair', new AbortController().signal), /requires audio on every request/);
assert.equal(dispatches, 0);

// Owner-facing production mounts: one Stop, sticky title/spend/progress, planning pulse, outputs.
const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
assert.doesNotMatch(ui, /data-stop-job-idle/);
assert.match(ui, /data-job-sticky-header/);
assert.match(ui, /data-job-title-status/);
assert.match(ui, /data-job-progress/);
assert.match(ui, /data-lead-planning/);   // v6.6.6.4 Gate B — planning shows on the Lead card + state chip, not a slab
assert.match(ui, /data-job-outputs/);
assert.match(ui, /readJobOutputFile\(job, name\)/);
assert.match(ui, /openPreview\(\{ kind: 'file'/);
assert.match(ui, /<FileCard key=\{name\}/);

console.log('v6.6.6.2 owner-smoke reissue: PASS');
