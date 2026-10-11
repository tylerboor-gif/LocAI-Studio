// v6.6.6.2 Gates E/F — portable presets and the production Work Queue → Hub
// Self-Heal boundary. $0: local stores, deterministic packets, mocked staging.
import './v64-setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubAccountPage } from '../src/components/HubAccount';
import { WorkQueue } from '../src/components/WorkQueue';
import {
  BUILT_IN_JOB_PRESETS, portablePresetSettings, normalizeJobPreset,
  newJobForProject, planningBlockers, planApprovalBlockers, verifiedMappedTicketIds, setJobs, getJobs,
} from '../src/utils/hub';
import { validateHubPlan } from '../src/utils/hubPlanContract';
import {
  buildWorkContextPacket, egressSummary, relatedTicketSuggestions,
  type WorkContextPacket,
} from '../src/utils/workHandoff';
import {
  ensureTicketsLoaded, setTickets, getTickets, newTicket, linkTicketTasks,
  recordTicketVerification, markTicketsReview, ownerAcceptTickets, ownerRequestRevisionTickets,
} from '../src/utils/tickets';
import { proves, provesAsync, finishEvidenceSuite } from './support/evidence';

(globalThis as { window?: unknown }).window ??= globalThis;
await ensureTicketsLoaded();

const source = {
  hub: readFileSync('src/utils/hub.ts', 'utf8'),
  hubUi: readFileSync('src/components/HubWorkspace.tsx', 'utf8'),
  account: readFileSync('src/components/HubAccount.tsx', 'utf8'),
  queue: readFileSync('src/components/WorkQueue.tsx', 'utf8'),
  app: readFileSync('src/App.tsx', 'utf8'),
};

const baseTicket = newTicket({
  id: 'T-1', title: 'Fix the adder', type: 'bug', status: 'backlog', priority: 'p1',
  description: 'The contained fixture subtracts.', reproduction: 'Run the fixture.',
  acceptance: ['2 + 3 returns 5'], relatedTicketIds: ['T-2'], attachmentIds: ['att-log'],
  repoRootId: 'self', provider: 'gpt',
});
const related = newTicket({ id: 'T-2', title: 'Cover the adder', type: 'maintenance', status: 'backlog', relatedTicketIds: ['T-1'], repoRootId: 'self' });
const unrelated = newTicket({ id: 'T-3', title: 'Unrelated copy', type: 'feature', status: 'backlog' });

// ── Gate E ─────────────────────────────────────────────────────────────────

proves({ claim: 'presets.portable_settings', id: 'presets.allowlist.behavior', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts portablePresetSettings' }, () => {
  const result = portablePresetSettings({
    output: 'repo', maxParallel: 4, jobCeilingUsd: 3,
    containedSource: { kind: 'prepared', label: 'private', files: 1, bytes: 1, rootId: 'secret-root' },
    audioSource: { name: 'a.wav', mimeType: 'audio/wav', format: 'wav', durationSeconds: 1, originalBytes: 1, originalBase64: 'AA==', payloadBase64: 'AA==', startSeconds: 0, endSeconds: 1, materialized: true, path: '' },
    repoRoot: 'secret-root', buildPlan: { path: 'x', label: 'x' } as never,
  });
  assert.equal(result.settings.output, 'job');
  assert.equal(result.settings.maxParallel, 4);
  assert.deepEqual(result.discarded, ['audioSource', 'buildPlan', 'containedSource', 'repoRoot']);
  assert.equal('containedSource' in result.settings, false);
});
proves({ claim: 'presets.portable_settings', id: 'presets.allowlist.save_and_migration_callsite', evidence: 'production-callsite', sourceRef: 'src/utils/hub.ts ensurePresetsLoaded + saveJobPreset' }, () => {
  assert.match(source.hub, /saved\.jobs[\s\S]*\.map\(normalizeJobPreset\)/);
  assert.match(source.hub, /const safe = normalizeJobPreset/);
  const migrated = normalizeJobPreset({ id: 'old', name: 'Old', hint: '', goal: 'g', crew: [], settings: { repoRoot: 'self', output: 'repo' } });
  assert.match(migrated.migrationNotes?.join(' ') ?? '', /repoRoot/);
});

const selfBuild = BUILT_IN_JOB_PRESETS.find(p => p.id === 'selfbuild-locai')!;
proves({ claim: 'presets.core_selfbuild', id: 'presets.selfbuild.contract', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts BUILT_IN_JOB_PRESETS' }, () => {
  assert.equal(selfBuild.sourceIntent, 'self');
  assert.deepEqual(selfBuild.requirements, { requiresRepository: true, requiresBuildPlan: true, qualificationRequired: true, artifactKind: 'release-package' });
  assert.equal(selfBuild.settings?.output, 'job');
  assert.match(selfBuild.goal, /contained staged copy/);
});
proves({ claim: 'presets.core_selfbuild', id: 'presets.selfbuild.production_mount', evidence: 'production-mount', sourceRef: 'HubWorkspace Composer → SourceIntakeCard preferredRootId' }, () => {
  assert.match(source.hubUi, /preferredRootId=\{preset\?\.sourceIntent === 'self' \? 'self'/);
  assert.match(source.hubUi, /requiresBuildPlan && !settings\.buildPlan/);
});

const selfHeal = BUILT_IN_JOB_PRESETS.find(p => p.id === 'repair-ticket-backlog')!;
proves({ claim: 'presets.core_selfheal', id: 'presets.selfheal.contract', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts BUILT_IN_JOB_PRESETS' }, () => {
  assert.equal(selfHeal.sourceIntent, 'work-queue');
  assert.equal(selfHeal.requirements?.requiresTicketBundle, true);
  assert.equal(selfHeal.requirements?.requiresRepository, true);
  assert.equal(selfHeal.settings?.output, 'job');
});
proves({ claim: 'presets.core_selfheal', id: 'presets.selfheal.production_mount', evidence: 'production-mount', sourceRef: 'HubWorkspace Composer preset requirements' }, () => {
  assert.match(source.hubUi, /Start this workflow from Work Queue with selected tickets/);
  assert.match(source.hubUi, />Open Work Queue</);
  assert.match(source.app, /presetId: 'repair-ticket-backlog'/);
});

proves({ claim: 'presets.legacy_repo_retired', id: 'presets.retired_live_repo_builtins', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts BUILT_IN_JOB_PRESETS' }, () => {
  assert.equal(BUILT_IN_JOB_PRESETS.some(p => ['smoke-repo', 'selfheal', 'memory-merge'].includes(p.id)), false);
  assert.equal(BUILT_IN_JOB_PRESETS.some(p => p.settings?.output === 'repo'), false);
});
proves({ claim: 'presets.job_output_support', id: 'presets.job_output.behavior', evidence: 'production-behavior', sourceRef: 'portablePresetSettings + JobSettings.output' }, () => {
  assert.equal(portablePresetSettings({ output: 'job' }).settings.output, 'job');
});

await provesAsync({ claim: 'presets.job_output_support', id: 'presets.job_output.editor_mount', evidence: 'production-mount', sourceRef: 'HubAccountPage Job preset editor' }, async () => {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(<HubAccountPage active={false} connections={[]} catalogs={{} as never} />); });
  const presetsTab = renderer.root.findAll(node => node.type === 'button' && node.children.join('').includes('Presets & Repository'))[0];
  await act(async () => presetsTab.props.onClick());
  const newJobPreset = renderer.root.findAll(node => node.type === 'button' && node.children.join('').includes('New job preset'))[0];
  await act(async () => newJobPreset.props.onClick());
  const text = renderer.root.findAll(node => node.type === 'button' || node.type === 'option').flatMap(node => node.children).join(' ');
  assert.match(text, /job workspace/);
  assert.doesNotMatch(source.account.slice(source.account.indexOf('Job presets')), /<option value="repo">repository<\/option>/);
  await act(async () => renderer.unmount());
});

// ── Gate F ─────────────────────────────────────────────────────────────────

const input = {
  ticketIds: ['T-1'], destination: 'hub' as const, intent: 'build' as const, repoRootId: 'self', includeDiagnoses: true,
  workflow: 'self-heal' as const,
  repairBundle: { selectedTicketIds: ['T-1'], addedRelatedTicketIds: [], removedTicketIds: [], repoRootId: 'self', confirmedAt: 10 },
  providerOpsSnapshots: [{ connectionId: 'gpt', provider: 'gpt', name: 'OpenAI', connected: false, generation: 2, health: 'disconnected' as const, lastError: 'local timeout' }],
};
const egress = egressSummary({ tickets: [baseTicket], includeDiagnoses: true, includedAttachments: 0, destinationLabel: 'Repair with Hub', local: true });
const packet = buildWorkContextPacket({ tickets: [baseTicket], input, dossier: null, egress });

proves({ claim: 'selfheal.work_context_persisted', id: 'selfheal.packet.persisted_behavior', evidence: 'production-behavior', sourceRef: 'WorkContextPacket → HubWorkspaceSeed → HubJob.workContext' }, () => {
  const job = newJobForProject('Repair', null, 'g', { output: 'job' });
  job.workContext = packet;
  setJobs(() => [job]);
  const restored = JSON.parse(JSON.stringify(getJobs()[0])) as typeof job;
  assert.deepEqual(restored.workContext?.repairBundle?.selectedTicketIds, ['T-1']);
  assert.equal(restored.workContext?.attachmentIds[0], 'att-log');
});
proves({ claim: 'selfheal.work_context_persisted', id: 'selfheal.packet.production_callsite', evidence: 'production-callsite', sourceRef: 'App registerHandoffHandler + HubWorkspace createFromComposer' }, () => {
  assert.match(source.app, /workContext: req\.packet/);
  assert.match(source.hubUi, /j\.workContext = seed\.workContext/);
});

globalThis.fetch = async inputUrl => {
  const url = String(inputUrl);
  if (url.includes('/launcher/repo/status')) return new Response(JSON.stringify({ ok: true, roots: [{ id: 'self', label: 'LocAI (This Repo)' }] }), { status: 200 });
  throw new Error(`Network forbidden: ${url}`);
};
setTickets([baseTicket, related, unrelated]);
await provesAsync({ claim: 'selfheal.workqueue_repair_action', id: 'selfheal.workqueue.action_mount', evidence: 'production-mount', sourceRef: 'WorkQueue selected toolbar' }, async () => {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(<WorkQueue catalogs={{}} providers={[]} connections={[]} />); await new Promise(resolve => setTimeout(resolve, 30)); });
  const repo = renderer.root.findAll(node => node.type === 'select' && node.props['aria-label'] === 'Repository')[0];
  await act(async () => repo.props.onChange({ target: { value: 'self' } }));
  const box = renderer.root.findAll(node => node.type === 'input' && node.props.type === 'checkbox')[0];
  await act(async () => box.props.onChange({ target: { checked: true } }));
  const button = renderer.root.findAll(node => node.type === 'button' && node.children.join('').includes('Repair with Hub'))[0];
  assert.ok(button);
  assert.equal(button.props.disabled, false);
  await act(async () => button.props.onClick());
  assert.equal(renderer.root.findAll(node => node.props?.['data-repair-bundle'] !== undefined).length, 1);
  const edit = renderer.root.findAll(node => node.type === 'button' && node.children.join('').includes('Navigate / Edit ticket'))[0];
  await act(async () => edit.props.onClick());
  assert.equal(renderer.root.findAll(node => node.props?.['data-repair-ticket-edit'] !== undefined).length, 1);
  await act(async () => renderer.unmount());
});
proves({ claim: 'selfheal.workqueue_repair_action', id: 'selfheal.workqueue.action_behavior', evidence: 'production-behavior', sourceRef: 'WorkQueue openRepairBundle repository gate' }, () => {
  assert.match(source.queue, /if \(!repoRootId\) \{ setNotice\('Choose a repository/);
  assert.match(source.queue, /No provider call happens here/);
});

setTickets([baseTicket]);
await provesAsync({ claim: 'selfheal.workqueue_repair_action', id: 'selfheal.workqueue.single_ticket_dropdown', evidence: 'production-mount', sourceRef: 'WorkQueue single-ticket Hub route dropdown' }, async () => {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(<WorkQueue catalogs={{}} providers={[]} connections={[]} />); await new Promise(resolve => setTimeout(resolve, 30)); });
  const repo = renderer.root.findAll(node => node.type === 'select' && node.props['aria-label'] === 'Repository')[0];
  await act(async () => repo.props.onChange({ target: { value: 'self' } }));
  const row = renderer.root.findAll(node => node.type === 'button' && node.props.className === 'wq-main')[0];
  await act(async () => row.props.onClick());
  const hub = renderer.root.findAll(node => node.type === 'select' && node.props['aria-label'] === 'Hub')[0];
  const options = hub.findAll(node => node.type === 'option');
  const generic = options.find(node => node.children.join('').includes('Mission Control draft'))!;
  const repair = options.find(node => node.children.join('').includes('Repair with Hub'))!;
  assert.notEqual(generic.props.value, repair.props.value, 'generic Hub and Self-Heal routes require distinct identities');
  const currentTarget = { value: repair.props.value };
  await act(async () => hub.props.onChange({ target: { value: repair.props.value }, currentTarget }));
  const bundles = renderer.root.findAll(node => node.props?.['data-repair-bundle'] !== undefined);
  assert.equal(bundles.length, 1);
  const heading = bundles[0].findAll(node => node.props.className === 'hub-kicker')[0];
  assert.match(heading.children.join(''), /1 selected/);
  await act(async () => renderer.unmount());
});
proves({ claim: 'selfheal.workqueue_repair_action', id: 'selfheal.route_identity.production_guard', evidence: 'production-callsite', sourceRef: 'WorkQueue workflow identity + App Hub seed guard' }, () => {
  assert.match(source.queue, /t\?\.workflow === 'self-heal'/);
  assert.match(source.app, /req\.workflow === 'self-heal' && !!req\.repairBundle/);
  assert.match(source.app, /selfHeal \? \{ presetId: 'repair-ticket-backlog' \} : \{\}/);
});

proves({ claim: 'selfheal.bundle_authority', id: 'selfheal.bundle.authority_mount', evidence: 'production-mount', sourceRef: 'WorkQueue [data-repair-bundle] + HubWorkspace [data-repair-bundle-summary]' }, () => {
  assert.match(source.queue, /data-repair-bundle/);
  assert.match(source.queue, /Remove from bundle/);
  assert.match(source.hubUi, /data-repair-bundle-summary/);
});
proves({ claim: 'selfheal.bundle_authority', id: 'selfheal.bundle.authority_behavior', evidence: 'production-behavior', sourceRef: 'WorkContextPacket.repairBundle' }, () => {
  assert.deepEqual(packet.repairBundle?.selectedTicketIds, ['T-1']);
  assert.equal(packet.repairBundle?.repoRootId, 'self');
  assert.equal(packet.egress.attachmentsRetained, 1);
});

proves({ claim: 'selfheal.related_scope_control', id: 'selfheal.related.suggestions_behavior', evidence: 'production-behavior', sourceRef: 'relatedTicketSuggestions' }, () => {
  assert.deepEqual(relatedTicketSuggestions(['T-1'], [baseTicket, related, unrelated]).map(t => t.id), ['T-2']);
});
proves({ claim: 'selfheal.related_scope_control', id: 'selfheal.related.explicit_mount', evidence: 'production-mount', sourceRef: 'WorkQueue related suggestion buttons' }, () => {
  assert.match(source.queue, /Related tickets — suggestions only/);
  assert.match(source.queue, /setRepairIds\(\[\.\.\.repairIds, ticket\.id\]\)/);
});

proves({ claim: 'selfheal.diagnostics_context', id: 'selfheal.diagnostics.packet_behavior', evidence: 'production-behavior', sourceRef: 'buildWorkContextPacket providerOpsSnapshots' }, () => {
  assert.equal(packet.providerOpsSnapshots?.[0].health, 'disconnected');
  assert.equal(packet.providerOpsSnapshots?.[0].lastError, 'local timeout');
});
proves({ claim: 'selfheal.diagnostics_context', id: 'selfheal.diagnostics.planner_callsite', evidence: 'production-callsite', sourceRef: 'hub.ts planJob SELF-HEAL context' }, () => {
  assert.match(source.hub, /Provider Ops snapshots \(local, timestamped, no probe\)/);
  assert.match(source.queue, /map\(providerOpsSnapshot\)/);
});

proves({ claim: 'selfheal.attachment_lineage', id: 'selfheal.attachments.packet_behavior', evidence: 'production-behavior', sourceRef: 'WorkContextPacket.attachmentIds + EgressSummary' }, () => {
  assert.deepEqual(packet.attachmentIds, ['att-log']);
  assert.equal(packet.egress.attachments, 0);
  assert.equal(packet.egress.attachmentsRetained, 1);
});
proves({ claim: 'selfheal.attachment_lineage', id: 'selfheal.attachments.production_callsite', evidence: 'production-callsite', sourceRef: 'WorkQueue Repair Bundle local evidence' }, () => {
  assert.match(source.queue, /loadAttachment\(id\)/);
  assert.match(source.queue, /retained locally; not sent automatically/);
});

proves({ claim: 'selfheal.contained_staging', id: 'selfheal.staging.gate_behavior', evidence: 'production-behavior', sourceRef: 'planningBlockers HubJob.workContext' }, () => {
  const job = newJobForProject('Repair', null, 'g', { output: 'job' });
  job.workContext = packet; job.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'self' }, staging: { startedAt: 1 } };
  assert.match(planningBlockers(job)[0], /still staging/);
  job.codeJob.staged = { at: 2, baseFingerprint: 'f'.repeat(64), files: 3 };
  assert.deepEqual(planningBlockers(job), []);
});
proves({ claim: 'selfheal.contained_staging', id: 'selfheal.staging.production_callsite', evidence: 'production-callsite', sourceRef: 'HubWorkspace createFromComposer → healStageRoot' }, () => {
  assert.match(source.hubUi, /healStageRoot\(stage\.jobId, stage\.rootId, true\)/);
  assert.match(source.hubUi, /data-repair-staging/);
});

setTickets([baseTicket, related]);
proves({ claim: 'selfheal.ticket_task_mapping', id: 'selfheal.ticket_task.mapping_behavior', evidence: 'production-behavior', sourceRef: 'linkTicketTasks' }, () => {
  linkTicketTasks('job-repair', [{ taskId: 'task-fix', ticketIds: ['T-1'] }]);
  const ticket = getTickets().find(t => t.id === 'T-1')!;
  assert.equal(ticket.jobId, 'job-repair');
  assert.deepEqual(ticket.taskIds, ['task-fix']);
});
proves({ claim: 'selfheal.ticket_task_mapping', id: 'selfheal.ticket_task.planner_callsite', evidence: 'production-callsite', sourceRef: 'planJob validateHubPlan → linkTicketTasks' }, () => {
  assert.match(source.hub, /allowedTicketIds: job\.workContext\?\.repairBundle\?\.selectedTicketIds/);
  assert.match(source.hub, /linkTicketTasks\(jobId/);
});
proves({ claim: 'selfheal.ticket_task_mapping', id: 'selfheal.ticket_task.inverse_coverage', evidence: 'production-behavior', sourceRef: 'validateHubPlan allowedTicketIds inverse coverage' }, () => {
  const validation = validateHubPlan({ tasks: [{ title: 'Fix T1', role: 'lead', ticketIds: ['T-1'] }] }, {
    roleIds: ['lead'], leadRoleId: 'lead', allowedTicketIds: ['T-1', 'T-2'],
  });
  assert.equal(validation.ok, false);
  assert.match(validation.problems.join(' '), /T-2/);

  const job = newJobForProject('Partial repair', null, 'g', { output: 'job' });
  job.workContext = {
    ...packet,
    ticketIds: ['T-1', 'T-2'],
    repairBundle: { ...packet.repairBundle!, selectedTicketIds: ['T-1', 'T-2'] },
  };
  job.ticketIds = ['T-1', 'T-2'];
  job.tasks = [{ id: 'task-t1', title: 'Fix T1', detail: 'bounded', roleId: 'lead', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ticketIds: ['T-1'] }];
  assert.match(planApprovalBlockers(job).join(' '), /T-2/);
});
proves({ claim: 'selfheal.ticket_task_mapping', id: 'selfheal.ticket_task.verified_subset', evidence: 'production-behavior', sourceRef: 'verifiedMappedTicketIds' }, () => {
  const job = newJobForProject('Verified subset', null, 'g', { output: 'job' });
  job.ticketIds = ['T-1', 'T-2'];
  job.workContext = { ...packet, ticketIds: ['T-1', 'T-2'], repairBundle: { ...packet.repairBundle!, selectedTicketIds: ['T-1', 'T-2'] } };
  job.tasks = [
    { id: 'task-t1', title: 'Fix T1', detail: 'done', roleId: 'lead', status: 'done', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ticketIds: ['T-1'], verification: 'passed' },
    { id: 'task-t2', title: 'Fix T2', detail: 'failed', roleId: 'lead', status: 'blocked', dependsOn: [], createdBy: 'lead', order: 1, spendUsd: 0, ticketIds: ['T-2'], verification: 'failed' },
  ];
  assert.deepEqual(verifiedMappedTicketIds(job), ['T-1']);
});

proves({ claim: 'selfheal.ticket_evidence', id: 'selfheal.ticket_evidence.behavior', evidence: 'production-behavior', sourceRef: 'recordTicketVerification' }, () => {
  recordTicketVerification('job-repair', 'cc-1', [{ id: 'task-fix', title: 'Fix', ticketIds: ['T-1'], verification: 'passed', checkResults: [{ target: 'npm test', passed: true, detail: 'green' }] }]);
  markTicketsReview(['T-1'], 'cc-1');
  const ticket = getTickets().find(t => t.id === 'T-1')!;
  assert.equal(ticket.status, 'review');
  assert.match(ticket.evidence.at(-1)?.detail ?? '', /task-fix.*npm test:pass/);
  assert.ok(ticket.artifactIds.includes('cc-1'));
});
proves({ claim: 'selfheal.ticket_evidence', id: 'selfheal.ticket_evidence.callsite', evidence: 'production-callsite', sourceRef: 'settleJobCompletion → recordTicketVerification' }, () => {
  assert.match(source.hub, /recordTicketVerification\(job\.id, code\.id, job\.tasks\)/);
});
proves({ claim: 'selfheal.ticket_evidence', id: 'selfheal.ticket_evidence.artifact', evidence: 'artifact', sourceRef: 'Ticket evidence + artifactIds durable record' }, () => {
  const artifact = JSON.parse(JSON.stringify(getTickets().find(t => t.id === 'T-1')));
  assert.equal(artifact.status, 'review');
  assert.deepEqual(artifact.artifactIds, ['cc-1']);
  assert.equal(artifact.evidence.at(-1).kind, 'hub-verification');
});

proves({ claim: 'selfheal.owner_acceptance', id: 'selfheal.owner.lifecycle_behavior', evidence: 'production-behavior', sourceRef: 'tickets ownerAcceptTickets + ownerRequestRevisionTickets' }, () => {
  ownerAcceptTickets(['T-1'], 'cc-1');
  assert.equal(getTickets().find(t => t.id === 'T-1')?.status, 'resolved');
  ownerRequestRevisionTickets(['T-1'], 'Needs another pass');
  assert.equal(getTickets().find(t => t.id === 'T-1')?.status, 'reopened');
});
proves({ claim: 'selfheal.owner_acceptance', id: 'selfheal.owner.actions_mount', evidence: 'production-mount', sourceRef: 'HubWorkspace artifact Accept / Request revision' }, () => {
  assert.match(source.hubUi, /acceptArtifact\(job\.id/);
  assert.match(source.hubUi, /requestArtifactRevision\(job\.id/);
  assert.match(source.hub, /ownerAcceptTickets\(verifiedMappedTicketIds\(job\)/);
  assert.match(source.hub, /markTicketsReview\(verifiedTickets/);
});

proves({ claim: 'regression.v6661_active_suite', id: 'regression.v6661.active_suite_retained', evidence: 'production-behavior', sourceRef: 'src/utils/bench/report.ts BENCH_CASES + package.json scripts' }, () => {
  const report = readFileSync('src/utils/bench/report.ts', 'utf8');
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
  for (const script of ['test:v6661', 'test:v6661-planner', 'test:v6661-bfp', 'test:v6661-loop', 'test:v6661-buildcrew', 'test:v6661-standalone', 'test:v6661-package', 'test:v6661-audio', 'test:v6661-benchui', 'test:v6661-selfbuild', 'test:v6661-releases', 'test:v6661-recovery']) {
    assert.ok(pkg.scripts[script], `${script} must remain runnable`);
    assert.match(report, new RegExp(script.replace(':', '\\:')));
  }
});

finishEvidenceSuite('v6662 Gates E/F presets + Self-Heal');
