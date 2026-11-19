// ── hubPlanCheck.ts (v6.8.7.5 Gate 4) — THE PLAN CHECK: A SCRIPT, FREE AND INSTANT ──
//
// Shown as plain lines in the conversation, under the plan:
//   every line of the brief is covered by a success criterion;
//   every criterion has a way to be checked;
//   dependencies resolve;
//   every seat can do what it is assigned;
//   no two tasks write the same file at the same time;
//   anything the result must call live (a model the crew does not include) is listed.
// A failed line blocks Go and offers "Ask the Lead to fix it", which sends the failed lines through `revise`.
// The live line never fails the check: it is what Go will ask consent for (Gate 5).

import type { HubJob, HubTask, PlanApprovalBlocker } from './hub';
import { validateTaskDependencies, assignmentCapabilityProblems, expectationOf } from './hub';
import { uncoveredLines } from './hubBrief';
import { selectableRosterEntry } from './hubSelectable';
import { readsLine } from './hubJobFiles';
import { chosenProcedure } from './hubProcedures';

export type PlanCheckId = 'brief' | 'criteria' | 'dependencies' | 'seats' | 'files' | 'models' | 'live' | 'reads';
export interface PlanCheckLine { id: PlanCheckId; ok: boolean; text: string; details: string[] }
/** A model the finished result calls that no crew seat runs. */
export interface LiveNeed { model: string; provider?: string; selectable: boolean }
export interface PlanCheck { ok: boolean; lines: PlanCheckLine[]; live: LiveNeed[]; failed: PlanCheckLine[] }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Models the plan says the result will call that are not on the crew, and whether Squad can select each. */
export function liveNeeds(job: Pick<HubJob, 'hostAbilities' | 'roles'>): LiveNeed[] {
  const crew = new Set(job.roles.filter(r => r.resource !== 'ollama').map(r => r.model));
  const outside = (job.hostAbilities?.models ?? []).filter(m => !crew.has(m));
  if (!outside.length) return [];
  return outside.map(model => {
    const entry = selectableRosterEntry(model);
    return { model, ...(entry ? { provider: entry.provider } : {}), selectable: !!entry };
  });
}

/** The files a task says it writes (declared checks and expectations only; nothing is guessed from its wording). */
export function declaredWrites(task: Pick<HubTask, 'checks' | 'expectedArtifact' | 'artifactFile' | 'artifactExpectation'>): string[] {
  const out = new Set<string>();
  const owed = expectationOf(task);
  if (owed?.kind === 'file' && owed.path) out.add(owed.path);
  for (const c of task.checks ?? []) {
    if (c.kind === 'artifact' || c.kind === 'project-file') out.add(c.path);
    if (c.kind === 'interactive-web') out.add(c.entry ?? 'index.html');
  }
  return [...out];
}

/** Pairs of tasks that can run at the same time (neither waits for the other) and declare the same file. */
export function fileCollisions(tasks: readonly HubTask[]): Array<{ path: string; a: string; b: string }> {
  const open = tasks.filter(t => !t.repairOfTaskId && t.status !== 'done');
  const byId = new Map(open.map(t => [t.id, t]));
  const upstream = new Map<string, Set<string>>();
  const reach = (id: string, seen = new Set<string>()): Set<string> => {
    const known = upstream.get(id); if (known) return known;
    const out = new Set<string>();
    if (seen.has(id)) return out;
    seen.add(id);
    for (const d of byId.get(id)?.dependsOn ?? []) { out.add(d); for (const x of reach(d, seen)) out.add(x); }
    upstream.set(id, out);
    return out;
  };
  const hits: Array<{ path: string; a: string; b: string }> = [];
  for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) {
    const a = open[i], b = open[j];
    if (reach(a.id).has(b.id) || reach(b.id).has(a.id)) continue;
    const wb = new Set(declaredWrites(b));
    for (const path of declaredWrites(a)) if (wb.has(path)) hits.push({ path, a: a.title, b: b.title });
  }
  return hits;
}

/** Null until there is a plan to check. */
export function planCheck(job: HubJob): PlanCheck | null {
  const tasks = job.tasks.filter(t => !t.repairOfTaskId);
  if (!tasks.length) return null;
  const lines: PlanCheckLine[] = [];

  if (job.brief) {
    const missing = uncoveredLines(job);
    lines.push(missing.length
      ? { id: 'brief', ok: false, text: `${plural(missing.length, 'line')} of your brief ${missing.length === 1 ? 'is' : 'are'} not covered by any success criterion`, details: missing.map(m => `Line ${m.line}: “${m.text}”`) }
      : { id: 'brief', ok: true, text: 'Every line of your brief is covered by a success criterion', details: [] });
  }

  const criteria = job.acceptanceContract?.criteria ?? [];
  const uncheckable = criteria.filter(c => (c.mechanism === 'host-script' && !c.script?.length) || (c.mechanism === 'owner' && !c.ownerDisclosure?.trim()));
  lines.push(!criteria.length
    ? { id: 'criteria', ok: false, text: 'The plan has no success criteria', details: [] }
    : uncheckable.length
      ? { id: 'criteria', ok: false, text: `${plural(uncheckable.length, 'success criterion', 'success criteria')} ${uncheckable.length === 1 ? 'has' : 'have'} no way to be checked`, details: uncheckable.map(c => `${c.id}: ${c.statement}`) }
      : { id: 'criteria', ok: true, text: `All ${plural(criteria.length, 'success criterion', 'success criteria')} can be checked`, details: [] });

  const faults = validateTaskDependencies(tasks);
  lines.push(faults.length
    ? { id: 'dependencies', ok: false, text: `${plural(faults.length, 'dependency')} in the plan ${faults.length === 1 ? 'does' : 'do'} not resolve`, details: faults.map(f => f.detail) }
    : { id: 'dependencies', ok: true, text: 'Every task\'s dependencies resolve', details: [] });

  const seats = assignmentCapabilityProblems({ roles: job.roles, tasks });
  lines.push(seats.length
    ? { id: 'seats', ok: false, text: `${plural(seats.length, 'assignment')} cannot be done by the seat ${seats.length === 1 ? 'it is' : 'they are'} given to`, details: seats }
    : { id: 'seats', ok: true, text: 'Every seat can do what it is assigned', details: [] });

  const clashes = fileCollisions(tasks);
  lines.push(clashes.length
    ? { id: 'files', ok: false, text: `${plural(clashes.length, 'pair')} of tasks would write the same file at the same time`, details: clashes.map(c => `${c.path}: “${c.a}” and “${c.b}”`) }
    : { id: 'files', ok: true, text: 'No two tasks write the same file at the same time', details: [] });

  /* v6.8.7.5 Gate 6a — a model the result calls must be one your accounts can select. A name that is not (a typo, a model
     you have no account for) is a failed line: Go is blocked and the Lead is asked to fix it, never a passing note. */
  const unknown = [...new Set(job.hostAbilities?.models ?? [])].filter(m => !selectableRosterEntry(m));
  if (unknown.length) lines.push({
    id: 'models', ok: false,
    text: `The result calls ${unknown.join(', ')}, which ${unknown.length === 1 ? 'is' : 'are'} not a model your accounts can select`,
    details: unknown.map(m => `${m}: use an exact id from the selectable list, or drop the call.`),
  });
  const live = liveNeeds(job);
  const consent = live.filter(l => l.selectable);
  if (consent.length) lines.push({
    id: 'live', ok: true,
    text: `The result calls ${consent.map(l => l.model).join(', ')}, which ${consent.length === 1 ? 'is' : 'are'} not on this crew. Go will ask you before proving that live`,
    details: [],
  });

  /* v6.8.7.5 Gate 9 — what the crew may read: the files you attached (held on this Mac until Go) and the saved procedure the
     Lead chose. Never fails; shown only when there is something to list. */
  const reads = readsLine(job, chosenProcedure(job));
  if (reads) lines.push(reads);

  const failed = lines.filter(l => !l.ok);
  return { ok: failed.length === 0, lines, live, failed };
}

/** What "Ask the Lead to fix it" sends through `revise`: the failed lines, word for word. */
export function fixRequest(check: PlanCheck): string {
  return [
    'The plan check found problems. Fix exactly these and return the complete corrected plan:',
    ...check.failed.flatMap(l => [`- ${l.text}.`, ...l.details.map(d => `    ${d}`)]),
    check.failed.some(l => l.id === 'brief') ? 'For each brief line named above, add or adjust a success criterion and list the line number in its "covers".' : '',
  ].filter(Boolean).join('\n');
}

/** The plan check's failed lines that nothing else blocks approval for: brief coverage, files written at once, and a model no account can select. */
export function planCheckBlockers(job: HubJob): PlanApprovalBlocker[] {
  const check = planCheck(job);
  if (!check) return [];
  return check.failed.filter(l => l.id === 'brief' || l.id === 'files' || l.id === 'models').map(l => ({
    id: `plan-check:${l.id}`, kind: 'plan-check' as const, message: `${l.text}. ${l.details.join(' ')}`.trim(),
    resolver: 'plan-check' as const, resolverLabel: 'Ask the Lead to fix it', ownerResolvable: true,
  }));
}
