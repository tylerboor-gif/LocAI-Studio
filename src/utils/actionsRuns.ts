// ── actionsRuns.ts (v6.8.8.12 session 2B, Gate B) — how a GitHub Actions run reads on Test Bench. Pure; browser-safe. ──
import type { ActionsJob, ActionsRun, ActionsStep, ActionsWorkflow } from './githubClient';

export type RunLook = 'running' | 'queued' | 'passed' | 'failed' | 'stopped' | 'needs-you';
export const LOOK_WORD: Readonly<Record<RunLook, string>> = { running: 'Running', queued: 'Queued', passed: 'Passed', failed: 'Failed', stopped: 'Cancelled', 'needs-you': 'Needs you' };
type State = Pick<ActionsRun, 'status' | 'conclusion'>;
/** One look for a run, a job or a step, from GitHub's own two words. Anything not known is never shown as passed. */
export function lookOf(x: State): RunLook {
  if (x.status === 'in_progress') return 'running';
  if (x.status !== 'completed') return x.status === 'action_required' ? 'needs-you' : 'queued';
  if (x.conclusion === 'success') return 'passed';
  if (x.conclusion === 'action_required') return 'needs-you';
  return x.conclusion === 'cancelled' || x.conclusion === 'skipped' || x.conclusion === 'neutral' || x.conclusion === 'stale' ? 'stopped' : 'failed';
}
export const wordOf = (x: State): string => (x.conclusion === 'skipped' ? 'Skipped' : x.conclusion === 'timed_out' ? 'Timed out' : LOOK_WORD[lookOf(x)]);
export const isLive = (x: State): boolean => x.status !== 'completed' && x.status !== null;

/** "2 min 4 s", "58 s", "1 h 3 min". */
export function lasted(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60);
  return s < 60 ? `${s} s` : m < 60 ? `${m} min${s % 60 ? ` ${s % 60} s` : ''}` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
/** How long a run took, or has taken so far. */
export function runMs(r: Pick<ActionsRun, 'status' | 'startedAt' | 'updatedAt'>, now: number): number | null {
  const from = Date.parse(r.startedAt ?? ''), to = r.status === 'completed' ? Date.parse(r.updatedAt ?? '') : now;
  return Number.isFinite(from) && Number.isFinite(to) ? Math.max(0, to - from) : null;
}
export function spanMs(x: Pick<ActionsStep, 'startedAt' | 'completedAt' | 'status'>, now: number): number | null {
  const from = Date.parse(x.startedAt ?? ''), to = x.completedAt ? Date.parse(x.completedAt) : x.status === 'in_progress' ? now : NaN;
  return Number.isFinite(from) && Number.isFinite(to) ? Math.max(0, to - from) : null;
}
export function agoWord(at: string | null, now: number): string {
  const t = Date.parse(at ?? ''); if (!Number.isFinite(t)) return '';
  const m = Math.floor((now - t) / 60_000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`;
}
/** A job's steps done of all of them. A job GitHub has not started lists none yet. In a job that did not pass, the steps GitHub
 *  passed over were not done, so its bar stops where it stopped. */
export const progressOf = (j: Pick<ActionsJob, 'steps' | 'status' | 'conclusion'>): { done: number; total: number } => ({ done: j.steps.filter(s => s.status === 'completed' && (j.conclusion === 'success' || s.conclusion !== 'skipped')).length, total: j.steps.length });

/** What the inputs row starts with: each input's default, and the chosen branch's commit where a workflow asks for a commit. */
export const startingInputs = (w: ActionsWorkflow | undefined, sha: string | null): Record<string, string> => Object.fromEntries((w?.inputs ?? []).map(i => [i.name, i.default || (/^(?:commit_?)?sha$/i.test(i.name) && i.required ? sha ?? '' : '')]));
/** The first required input still empty, or null. */
export const missingInput = (w: ActionsWorkflow | undefined, values: Record<string, string>): string | null => w?.inputs.find(i => i.required && !(values[i.name] ?? '').trim())?.name ?? null;
/** "58s", "12m 02s", "1h 03m 12s": a clock that holds its width while it ticks. */
export function clockWord(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}h ${two(m)}m ${two(s % 60)}s` : m ? `${m}m ${two(s % 60)}s` : `${s}s`;
}
/* v6.8.8.12 s3 (B2): GitHub's own steps around a workflow's: "Set up job", "Post Run actions/checkout@…", "Complete job". */
const AROUND = /^(?:set up job|complete job|initialize containers|stop containers|post run .+)$/i;
/** A job's own steps, and GitHub's around them. One of GitHub's that failed stands with the job's own: it is what went wrong. */
export function stageSteps(steps: readonly ActionsStep[]): { real: ActionsStep[]; around: ActionsStep[] } {
  /* "Post <a step's own name>" is GitHub tidying after that step; a workflow's own step may begin with the word too ("Post the receipt") */
  const named = new Set(steps.map(s => s.name.trim())), isAround = (s: ActionsStep) => (AROUND.test(s.name.trim()) || (/^Post /.test(s.name) && named.has(s.name.trim().slice(5)))) && lookOf(s) !== 'failed';
  return { real: steps.filter(s => !isAround(s)), around: steps.filter(isAround) };
}
const ACTION_WORDS: Readonly<Record<string, string>> = { 'actions/checkout': 'Check out the code', 'actions/setup-node': 'Set up Node', 'actions/setup-python': 'Set up Python', 'actions/upload-artifact': 'Upload the files it made', 'actions/download-artifact': 'Fetch files made earlier', 'actions/cache': 'Kept files' };
/** A step's name for a row: a pinned action by what it does or its own name, never its commit; no note in brackets. The whole name is the row's tooltip. */
export function stepTitle(name: string): string {
  const plain = name.trim().replace(/@(?:[0-9a-f]{7,40}|v?\d[\w.-]*)\b/gi, ''), post = /^post\s+/i.test(plain), action = /^(?:post\s+)?(?:run\s+)?([\w.-]+\/[\w./-]+)$/i.exec(plain)?.[1];
  if (action) return `${post ? 'After: ' : ''}${ACTION_WORDS[action.toLowerCase()] ?? action}`;
  return shortTitle(plain.replace(/^post\s+(?=run\b)/i, 'After: '));
}
/** How far a whole run is: its jobs' own steps done, of all of them. */
export const runProgress = (jobs: readonly ActionsJob[]): { done: number; total: number } => jobs.reduce((n, j) => { const p = progressOf({ ...j, steps: stageSteps(j.steps).real }); return { done: n.done + p.done, total: n.total + p.total }; }, { done: 0, total: 0 });
/** A workflow's title without its warning in brackets, for a row; the whole title is its tooltip. */
export const shortTitle = (t: string): string => t.replace(/\s*\([^)]*\)\s*$/, '') || t;
