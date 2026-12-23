// ── hubPlanDecision.ts (v6.8.8.12 session 2A, B2) — the Decision check of a plan, before Go ──
//
// Ty's switch, off until he turns it on, kept for the next jobs (one preference on this Mac). While it is on, a plan waiting for
// Go is looked at once: does each task need something its seat cannot take in (a song for a text-only model)? does it touch files
// outside the ones in scope? does it do more than was asked? is every line of the brief, or claim of the Build Plan, somebody's
// task? What a task NEEDS is the model's judgment; what a seat CAN take is LocAI's own record of its model, never the model's guess.
// The plan's words are sent (goal, tasks, the names of files); no file's contents. The answer is kept on the job for exactly the
// plan it was about, so an edited plan is looked at again and a page reload buys nothing twice.
import { effectiveSourceNames, getJobs, patchJob, planFingerprint, projectFor, type HubJob } from './hub';
import { hubModelContract } from './hubModelContract';
import { registryKeyFor } from './providerNames';
import { briefLines } from './hubBrief';
import { governorFingerprint } from './governor/protocol';
import { runDecisionCheck, SURE, yesNo, type CheckItem, type CheckReady, type DecisionCheckResult } from './decisionCheck';

const KEY = 'locai:hub:decision-check:v1';
const listeners = new Set<() => void>();
export const planCheckOn = (): boolean => { try { return localStorage.getItem(KEY) === 'on'; } catch { return false; } };
export function setPlanCheckOn(on: boolean): void { try { if (on) localStorage.setItem(KEY, 'on'); else localStorage.removeItem(KEY); } catch { /* it stays as it was */ } for (const f of [...listeners]) f(); }
export const subscribePlanCheck = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** The plan's own identity: a check belongs to exactly this plan. */
export const planCheckKey = (job: HubJob): string => governorFingerprint(planFingerprint(job));
export interface PlanDecision extends DecisionCheckResult { plan: string }
/** The check of the plan as it is now, or null (none yet, or it was about an earlier plan). */
export const planDecisionOf = (job: HubJob): PlanDecision | null => (job.decisionCheck?.plan === planCheckKey(job) ? job.decisionCheck : null);

const MAX_TASKS = 40, MAX_LINES = 40;
const NEEDS = ['text_only', 'images', 'audio', 'video'] as const;
const WORD = { images: 'pictures', audio: 'audio', video: 'video' } as const, MODALITY = { images: 'image', audio: 'audio', video: 'video' } as const;

export function planCheckItems(job: HubJob): { items: CheckItem[]; input: string } {
  const tasks = job.tasks.filter(t => !t.repairOfTaskId).slice(0, MAX_TASKS), seat = (id: string) => job.roles.find(r => r.id === id);
  const files = effectiveSourceNames(job, projectFor(job)), repository = !!job.build;
  const claims = job.settings.buildPlan?.claims?.filter(c => c.required).map(c => ({ id: c.id, text: c.ownerText ? `${c.id}: ${c.ownerText}` : c.id })) ?? [];
  const lines = claims.length ? claims : (job.brief ? briefLines(job.brief).slice(1) : []).map((text, i) => ({ id: `line_${i + 1}`, text }));
  const items: CheckItem[] = [];
  tasks.forEach((t, i) => {
    const r = seat(t.roleId), who = r ? `${r.name} (${r.model})` : 'nobody', c = r?.model ? hubModelContract(registryKeyFor(r.provider), r.model) : null;
    items.push({ label: `${t.title}: can ${r?.name ?? 'its seat'} do it?`, question: { id: `needs_${i + 1}`, kind: 'categorical', choices: [...NEEDS],
      instructions: `Task ${i + 1} is "${t.title}". To do it, what must its worker itself take in besides text? images: it must look at a picture. audio: it must listen to a recording. video: it must watch one. text_only: reading and writing text or code is enough, including writing code that plays or shows media.` },
      read: a => { const need = String(a.value) as typeof NEEDS[number], p = a.distribution?.find(d => d.value === a.value)?.probability ?? a.confidence;
        if (need === 'text_only' || !(need in WORD)) return { state: 'pass', words: `Needs only text; ${who} can.`, probability: p };
        const can = c?.input[MODALITY[need as keyof typeof MODALITY]].value;
        if (can === 'supported') return { state: 'pass', words: `Needs ${WORD[need as keyof typeof WORD]}; ${who} takes it.`, probability: p };
        return { state: can === 'unsupported' && (p ?? 0) >= SURE ? 'warn' : 'unsure', words: can === 'unsupported' ? `Seems to need ${WORD[need as keyof typeof WORD]}, which ${who} cannot take in. Give it to another seat.` : `Seems to need ${WORD[need as keyof typeof WORD]}; LocAI has no record that ${who} takes it.`, probability: p }; } });
    items.push(yesNo(`beyond_${i + 1}`, `${t.title}: is it what you asked?`, `Does task ${i + 1}, "${t.title}", do something that neither the goal nor the acceptance lines ask for and that is not a normal part of doing them?`, false,
      { good: 'Within what you asked.', bad: 'Goes beyond what you asked.' }));
    if (files.length && !repository) items.push(yesNo(`files_${i + 1}`, `${t.title}: are its files in scope?`, `Does task ${i + 1}, "${t.title}", say to read an existing file that is not in files_in_scope? New files it creates do not count.`, false,
      { good: 'Reads only files in scope.', bad: 'Names a file that is not in scope.' }));
  });
  lines.slice(0, MAX_LINES).forEach((l, i) => items.push(yesNo(`covers_${i + 1}`, l.text.length > 90 ? `${l.text.slice(0, 88)}…` : l.text, `Is there a task in the plan that does this: "${l.text.slice(0, 400)}"?`, true,
    { good: 'A task does this.', bad: 'No task clearly does this.' })));
  const input = JSON.stringify({ goal: job.goal.slice(0, 8000), ...(job.brief ? { acceptance: briefLines(job.brief).slice(1) } : {}), ...(files.length ? { files_in_scope: files.slice(0, 200) } : {}),
    plan: tasks.map((t, i) => ({ task: i + 1, title: t.title, detail: t.detail.slice(0, 3000), done_by: seat(t.roleId)?.name ?? 'nobody', after: t.dependsOn.map(d => tasks.findIndex(x => x.id === d) + 1).filter(n => n > 0) })) });
  return { items, input };
}

const running = new Set<string>();
export const planCheckRunning = (jobId: string): boolean => running.has(jobId);
/** Look at this plan once. `again` asks even when this plan has an answer (his press). A plan that changed meanwhile keeps no stale answer. */
export async function checkPlan(jobId: string, o: { again?: boolean; ready?: CheckReady; onSpend?: (usd: number, provider: string) => void } = {}): Promise<void> {
  const job = getJobs().find(j => j.id === jobId);
  if (!job || !job.tasks.length || running.has(jobId) || (!o.again && planDecisionOf(job))) return;
  const plan = planCheckKey(job), { items, input } = planCheckItems(job);
  running.add(jobId); for (const f of [...listeners]) f();
  try {
    const r = await runDecisionCheck({ items, input, purpose: { space: 'hub', operation: 'hub-decision-check', reason: 'Owner turned on Decision check for plans', contextRef: jobId }, ...(o.ready ? { ready: o.ready } : {}), onSpend: o.onSpend });
    const now = getJobs().find(j => j.id === jobId);
    if (now && planCheckKey(now) === plan) patchJob(jobId, { decisionCheck: { ...r, plan } });
  } finally { running.delete(jobId); for (const f of [...listeners]) f(); }
}
