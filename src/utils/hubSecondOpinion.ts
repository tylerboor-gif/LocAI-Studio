// ── hubSecondOpinion.ts (v6.8.7.5 Gate 9, item 3) — A SECOND OPINION ON THE PLAN, BEFORE GO ──
//
// An optional seat on the plan. One model you pick reads the brief, the plan and the plan check, and returns its concerns
// as advice in the conversation. It is advice only:
//   · it never blocks Go (Go's availability does not read anything here);
//   · it never edits the plan (it gets no tools and writes nothing; its reply is stored as advice and shown);
//   · its estimate is shown on the button before it runs;
//   · Stop ends it;
//   · the job records each run (HubJob.secondOpinions) and whether one finished with advice (secondOpinionRan), so the
//     Governor lens can compare jobs with and without.
// Nothing about the second opinion is a preset or a special job type: any connected model can fill the seat.

import { getJobs, runHubWorkerTurn, planFingerprint, hubThreadStore, isJobBusy, SPEAKER_LABEL, type HubEngineDeps, type HubJob, type HubRole } from './hub';
import type { Speaker } from './roundtable';
import type { SecondOpinionRun } from './hubJobExtras';
import { planCheck } from './hubPlanCheck';
import { briefLines } from './hubBrief';
import { estimateTurn, formatUsd } from './hubCost';
import { defaultTextModel } from './modelDefaults';
import { providerIdForSpeaker } from './providerNames';
import { parseStructuredObject } from './hubStructuredProtocol';

export const SECOND_OPINION_TOKENS = 900;
export const SECOND_OPINION_MAX_CONCERNS = 8;
export const SECOND_OPINION_ROLE_ID = 'second-opinion';

export interface OpinionChoice { provider: Speaker; model: string; label: string }

/** Models you can pick: each connected provider's default text model, those not already on the crew first. */
export function secondOpinionChoices(inputs: {
  catalogs: Partial<Record<string, ReadonlyArray<{ id: string }>>>;
  connections: ReadonlyArray<{ id: string; credentialPresent?: boolean; configComplete?: boolean; connected?: boolean }>;
  crew?: ReadonlyArray<Pick<HubRole, 'provider' | 'model'>>;
}): OpinionChoice[] {
  const out: OpinionChoice[] = [];
  for (const [provider, catalog] of Object.entries(inputs.catalogs)) {
    const conn = inputs.connections.find(c => c.id === providerIdForSpeaker(provider as Speaker));
    const usable = !!conn && (conn.connected ?? (!!conn.credentialPresent && conn.configComplete !== false));
    const list = [...(catalog ?? [])];
    if (!usable || !list.length) continue;
    const model = defaultTextModel(provider, list);
    if (!model || !list.some(m => m.id === model)) continue;
    out.push({ provider: provider as Speaker, model, label: `${SPEAKER_LABEL[provider as Speaker] ?? provider} · ${model}` });
  }
  const onCrew = (c: OpinionChoice) => (inputs.crew ?? []).some(r => r.provider === c.provider && r.model === c.model);
  return [...out.filter(c => !onCrew(c)), ...out.filter(onCrew)];
}

/** Whether a second opinion can be asked for now, and why not. Before Go only: a plan exists and is not yet approved. */
export function secondOpinionOffer(job: HubJob | undefined, busy = job ? isJobBusy(job.id) : false): { enabled: boolean; reason?: string } {
  if (!job) return { enabled: false, reason: 'That job no longer exists.' };
  if (!job.tasks.some(t => !t.repairOfTaskId)) return { enabled: false, reason: 'There is no plan yet to read.' };
  if (job.consentAt) return { enabled: false, reason: 'The plan is already approved. A second opinion is asked for before Go.' };
  if (busy) return { enabled: false, reason: 'The Lead is still working on the plan.' };
  if (running.has(job.id)) return { enabled: false, reason: 'A second opinion is already reading this plan.' };
  return { enabled: true };
}

/** What the seat is given: the brief, the plan and the plan check. Nothing else — no files, no tools. */
export function secondOpinionPrompt(job: HubJob): { system: string; user: string } {
  const check = planCheck(job);
  const roleName = (id: string) => job.roles.find(r => r.id === id)?.name ?? id;
  const tasks = job.tasks.filter(t => !t.repairOfTaskId);
  const system = 'You are giving a second opinion on a plan another model wrote for a small crew. You are an adviser: you cannot change the plan, you have no tools, and the owner decides. Read it for risks the plan check cannot see: a missing step, a wrong order, a criterion that would pass on a broken result, a seat given work it cannot do, cost out of proportion. Do not rewrite the plan. Do not repeat what is fine.';
  const user = [
    'THE BRIEF:', ...(job.brief ? briefLines(job.brief).map((l, i) => `${i + 1}. ${l}`) : [job.goal]),
    '', 'THE PLAN:',
    ...tasks.map((t, i) => `${i + 1}. ${t.title} — ${roleName(t.roleId)}${t.dependsOn.length ? ` (after ${t.dependsOn.map(d => job.tasks.find(x => x.id === d)?.title ?? d).join(', ')})` : ''}\n   ${t.detail.replace(/\s+/g, ' ').slice(0, 600)}`),
    ...(job.acceptanceContract?.criteria.length ? ['', 'SUCCESS CRITERIA:', ...job.acceptanceContract.criteria.map(c => `- ${c.id}: ${c.statement} (checked by: ${c.verification})`)] : []),
    '', 'THE PLAN CHECK (a script; it already ran):',
    ...(check ? check.lines.map(l => `- ${l.ok ? 'ok' : 'FAILED'}: ${l.text}`) : ['- not run']),
    '', `Reply with JSON only: {"concerns":["…"]}, at most ${SECOND_OPINION_MAX_CONCERNS} concerns, each one or two plain sentences naming the task or criterion. If you have none, reply {"concerns":[]}.`,
  ].join('\n');
  return { system, user };
}

export function secondOpinionEstimate(job: HubJob, choice: Pick<OpinionChoice, 'provider' | 'model'>): { usd: number; label: string } {
  const { system, user } = secondOpinionPrompt(job);
  const usd = estimateTurn(choice.provider, choice.model, system.length + user.length, SECOND_OPINION_TOKENS);
  return { usd, label: `est ${formatUsd(usd)}` };
}

/** The concerns in a reply: the JSON list when there is one, else each non-empty line. */
export function readConcerns(text: string): { concerns: string[]; whole?: string } {
  try {
    const v = parseStructuredObject(text, x => Array.isArray(x.concerns)).value;
    if (Array.isArray(v.concerns)) return { concerns: v.concerns.filter((c): c is string => typeof c === 'string').map(c => c.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, SECOND_OPINION_MAX_CONCERNS).map(c => c.slice(0, 500)) };
  } catch { /* prose */ }
  const t = text.trim();
  return t ? { concerns: [], whole: t.slice(0, 4000) } : { concerns: [] };
}

const running = new Map<string, AbortController>();
/** Stop ends a second opinion that is still reading. */
export function stopSecondOpinion(jobId: string): boolean { const c = running.get(jobId); if (!c) return false; c.abort(); return true; }
export const isSecondOpinionRunning = (jobId: string): boolean => running.has(jobId);

let seq = 0;
/** Run the seat once on the plan as it stands. Resolves when its advice (or why there is none) is in the conversation. */
export async function runSecondOpinion(deps: HubEngineDeps, jobId: string, choice: Pick<OpinionChoice, 'provider' | 'model'>): Promise<{ ok: boolean; reason?: string }> {
  const store = hubThreadStore;
  const job = getJobs().find(j => j.id === jobId);
  const offer = secondOpinionOffer(job);
  if (!job || !offer.enabled) return { ok: false, reason: offer.reason };
  const estimate = secondOpinionEstimate(job, choice);
  const run: SecondOpinionRun = { id: `op_${Date.now().toString(36)}_${(seq++).toString(36)}`, at: Date.now(), provider: choice.provider, model: choice.model, planFingerprint: planFingerprint(job), estimateUsd: estimate.usd, state: 'running' };
  const patchRun = (p: Partial<SecondOpinionRun>) => store.patch(jobId, j => ({ secondOpinions: (j.secondOpinions ?? []).map(r => r.id === run.id ? { ...r, ...p } : r) }));
  store.patch(jobId, j => ({ secondOpinions: [...(j.secondOpinions ?? []), run] }));
  const ctrl = new AbortController(); running.set(jobId, ctrl);
  const seat: HubRole = { id: SECOND_OPINION_ROLE_ID, name: 'Second opinion', icon: '◎', kind: 'worker', provider: choice.provider, model: choice.model, ceilingUsd: 0, canWrite: false, tools: {}, brief: 'Reads the plan and returns concerns as advice.' };
  try {
    const { system, user } = secondOpinionPrompt(job);
    const r = await runHubWorkerTurn(deps, job, seat, null, system, user, ctrl.signal, 'review',
      { sourceBlind: true, maxOutputTokens: SECOND_OPINION_TOKENS, maxToolRounds: 1, operation: { stage: 'second-opinion', reason: 'owner asked for a second opinion on the plan' } });
    const read = readConcerns(r.text);
    if (!read.concerns.length && !read.whole) throw new Error('The model returned no reply.');
    patchRun({ state: 'done', usd: r.usd, concerns: read.concerns, ...(read.whole ? { text: read.whole } : {}), finishedAt: Date.now() });
    return { ok: true };
  } catch (error) {
    const stopped = ctrl.signal.aborted;
    patchRun({ state: stopped ? 'stopped' : 'failed', failed: stopped ? 'Stopped before it replied.' : `No advice: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300), finishedAt: Date.now() });
    return { ok: false, reason: stopped ? 'Stopped before it replied.' : 'The second opinion did not reply.' };
  } finally {
    if (running.get(jobId) === ctrl) running.delete(jobId);
  }
}
