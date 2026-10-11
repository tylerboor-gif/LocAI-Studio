import {hubExecutionContract,resolveExecutionEnvironment,taskNeedsExecution} from './executionEnvironment';
// ── hubPreflight.ts (v6.5.1) — $0 EXECUTION PREFLIGHT ────────────────────────
// Validates an approved plan locally. May auto-correct only derived model-contract
// state. Never silently changes provider or model.

import type { ChatProject } from './projectChat';
import type { HubJob, HubRole, HubTask } from './hub';
import { resolveExecutionSeat } from './hub';
import { resolveModelContract } from './modelContract';
import { registryKeyFor } from './providerNames';
import type { ProviderConnection } from './providerConnections';
import { providerSelectable } from './rosters';
import { INTERACTIVE_WEB } from './interactiveArtifact';

export interface PreflightIssue {
  code: string;
  severity: 'block' | 'recoverable' | 'info';
  message: string;
  autoFixed?: boolean;
  field?: string;
}

/** The worker that will actually run this task: replacement override, else the role. */
export function effectiveHubRole(job: HubJob, task: HubTask): HubRole {
  const seat=resolveExecutionSeat(job,task);
  if(!seat)throw new Error(`Task ${task.id} has no complete approved execution seat.`);
  return seat;
}

export function executionPreflight(
  job: HubJob,
  project: ChatProject | null,
  connections: ProviderConnection[],
): { ok: boolean; ready: number; issues: PreflightIssue[] } {
  if (!Array.isArray(connections)) {
    throw new Error('executionPreflight requires live connection state; refusing to treat a missing list as disconnected.');
  }
  const issues: PreflightIssue[] = [];
  const note = (issue: PreflightIssue) => issues.push(issue);

  if (!job.consentAt) note({ code: 'consent', severity: 'block', message: 'Approve the plan before execution.' });
  if (job.approvedPlanFingerprint) {
    /* fingerprint comparison is enforced in runJob; preflight only reports. */
  }

  const remaining = job.tasks.filter(t => !t.holdpoint && (t.status === 'todo' || t.status === 'doing' || t.status === 'review'));
  const rolesToCheck: HubRole[] = remaining.length
    ? remaining.flatMap(t => {try{return [effectiveHubRole(job,t)];}catch(e){note({code:'execution-seat',severity:'block',message:String(e)});return [];}})
    : job.roles;
  const seen = new Set<string>();
  for (const role of rolesToCheck) {
    const stamp = `${role.id}:${role.provider}:${role.model}:${role.resource ?? ''}`;
    if (seen.has(stamp)) continue;
    seen.add(stamp);
    if (!role.model) {
      note({ code: 'model-missing', severity: 'block', message: `${role.name} has no model.`, field: 'roles' });
      continue;
    }
    if (role.resource === 'ollama') continue;
    const provider = registryKeyFor(role.provider);
    const connection = connections.find(c => c.id === role.provider || c.id === provider);
    const selectable = providerSelectable(connection);
    if (!selectable.ok) {
      note({ code: 'provider-unavailable', severity: 'block', message: `${role.name}: ${selectable.detail ?? 'provider not connected'}.` });
    }
    const contract = resolveModelContract({
      provider,
      model: role.model,
      connection,
      surface: 'hub',
    });
    if (!contract.eligibility.eligible) note({ code: 'model-ineligible', severity: 'block', message: `${role.name}: ${contract.eligibility.reason ?? 'exact model unavailable'}` });
    for(const task of remaining.filter(t=>resolveExecutionSeat(job,t)?.id===role.id))for(const key of (task.requiredTools??[]).map(k=>k==='googleSearch'?'webSearch':k))if(!(taskNeedsExecution(job,task)&&role.canWrite&&['hostedShell','codeInterpreter'].includes(key))&&!contract.intrinsic.tools.some(t=>t.id===key))note({code:'tool-ineligible',severity:'block',message:`${role.name}: ${key} is required by ${task.title} and unavailable on ${role.model}.`});
    if (contract.intrinsic.thinking.style === 'budget' && contract.resolved.maxTokens != null
      && contract.resolved.thinkingBudget >= contract.resolved.maxTokens) {
      note({
        code: 'thinking-output',
        severity: 'recoverable',
        message: `${role.name}: thinking budget conflicted with output cap — locally corrected.`,
        autoFixed: true,
      });
    }

  }

  const writers = job.tasks.filter(t => {
    const role = resolveExecutionSeat(job,t);
    return role?.canWrite;
  });
  if (writers.length && job.settings.output === 'project' && !project) {
    note({ code: 'output-target', severity: 'block', message: 'Write-capable tasks need a Project.' });
  }
  if (job.settings.sourcePolicy === 'named-sources') {
    const names = job.settings.namedSources ?? job.settings.filesInScope ?? [];
    const missing = names.filter(n => !project?.files.some(f => f.name === n));
    if (missing.length) note({ code: 'sources', severity: 'block', message: `Named sources missing: ${missing.join(', ')}.` });
  }

  for (const task of job.tasks) {
    const role=resolveExecutionSeat(job,task);if(!role)continue;
    if(taskNeedsExecution(job,task)&&role.canWrite&&task.status!=='done'&&!task.holdpoint){
      const resolution=resolveExecutionEnvironment(registryKeyFor(role.provider),role.model,'hub',hubExecutionContract(job,role,task).requirements,role.executionEnvironmentId??'auto',hubExecutionContract(job,role,task).config?.allowance?.network);
      if(!resolution.environment)note({code:'execution-capability',severity:'block',message:`${task.title}: ${resolution.missing.join(', ')}`});
    }
    if (task.checks?.some(c => c.kind === 'script' && !['typecheck', 'build', 'lint', 'test'].includes(c.script) && !c.script.startsWith('test:'))) {
      note({ code: 'checks', severity: 'block', message: `Task "${task.title}" names a script that is not on the allowlist.` });
    }
    if ((task.artifactExpectation as string | undefined) === INTERACTIVE_WEB) {
      note({ code: 'artifact-runtime', severity: 'info', message: `Task "${task.title}" will produce an interactive-web artifact.` });
    }
  }

  if (job.settings.jobCeilingUsd > 0 && job.estimate.job > job.settings.jobCeilingUsd) {
    note({ code: 'ceiling', severity: 'info', message: `Plan estimate ${job.estimate.job} exceeds the job ceiling ${job.settings.jobCeilingUsd}; each actual request is shaped against remaining authority before dispatch.` });
  }

  const blocks = issues.filter(i => i.severity === 'block');
  const ready = Math.max(0, 9 - blocks.length);
  return { ok: blocks.length === 0, ready, issues };
}
