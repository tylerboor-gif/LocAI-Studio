import { newJob, roleFromPreset, rolePresetNamed, type HubJob, type HubTask, type JobSettings, type RolePreset } from './hub';
import { linkTicketToJob, type Ticket } from './tickets';

export interface Workplan {
  id: string;
  job: HubJob;
  ticketIds: string[];
  risks: string[];
  checks: string[];
  objective: string;
}

export function buildWorkplanFromTickets(
  tickets: Ticket[],
  opts: {
    projectId?: string;
    catalogs: Record<string, Array<{ id: string }>>;
    roles: RolePreset[];
  },
): Workplan {
  const workplanId = `wp_${Date.now().toString(36)}`;
  const objective = tickets.map(t => `- [${t.type}] ${t.title}`).join('\n');
  const settings: Partial<JobSettings> = {
    output: opts.projectId ? 'project' : 'job',
    sourcePolicy: 'none',
    reviewGate: true,
    maxParallel: 1,
  };
  const job = newJob(tickets.length === 1 ? tickets[0].title : `Workplan (${tickets.length} tickets)`, opts.projectId ?? '', `Fix the selected work items:\n${objective}`, settings);
  job.workspaceKind = opts.projectId ? 'project' : 'standalone';
  job.ticketIds = tickets.map(t => t.id);
  job.workplanId = workplanId;
  const pick = (name: string) => rolePresetNamed(opts.roles, name) ?? opts.roles[0];
  const lead = pick('Lead');
  const implementer = pick('Implementer');
  const scribe = pick('Scribe');
  const modelFor = (provider: string) => opts.catalogs[provider]?.[0]?.id ?? '';
  const chosen = [lead, implementer, scribe].filter((r, i, all) => r && all.findIndex(x => x?.name === r.name) === i) as RolePreset[];
  job.roles = chosen.map(p => roleFromPreset(p, modelFor(p.provider)));
  const implementerId = job.roles.find(r => r.name === 'Implementer')?.id ?? job.roles[0]?.id ?? '';
  const verifyId = job.roles.find(r => r.name === 'Scribe')?.id ?? job.roles[job.roles.length - 1]?.id ?? implementerId;
  const impl: HubTask = {
    id: `task_impl_${Math.random().toString(36).slice(2, 6)}`,
    title: 'Apply contained code change',
    detail: tickets.map(t => t.title).join('; '),
    roleId: implementerId,
    status: 'todo',
    dependsOn: [],
    createdBy: 'you',
    order: 0,
    spendUsd: 0,
    ticketIds: tickets.map(t => t.id),
    checks: [{ kind: 'artifact', path: 'src/app.js', contains: 'return a + b' }],
  };
  const verify: HubTask = {
    id: `task_verify_${Math.random().toString(36).slice(2, 6)}`,
    title: 'Verify deterministic checks',
    detail: 'Re-run contained checks and record evidence.',
    roleId: verifyId,
    status: 'todo',
    dependsOn: [impl.id],
    createdBy: 'you',
    order: 1,
    spendUsd: 0,
    ticketIds: tickets.map(t => t.id),
    checks: [{ kind: 'artifact', path: 'src/app.js', contains: 'Todo Board' }],
  };
  job.tasks = [impl, verify];
  for (const ticket of tickets) linkTicketToJob(ticket.id, job.id, workplanId);
  return {
    id: workplanId,
    job,
    ticketIds: tickets.map(t => t.id),
    risks: opts.projectId ? [] : ['Standalone job — files stay job-local until promoted.'],
    checks: ['file-exists', 'contains'],
    objective,
  };
}
