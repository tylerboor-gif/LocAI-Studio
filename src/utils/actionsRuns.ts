// ── actionsRuns.ts (v6.8.8.12 session 2B, Gate B) — how a GitHub Actions run reads on Test Bench. Pure; browser-safe. ──
import type { ActionsJob, ActionsRun, ActionsStep, ActionsWorkflow, RunBenchmark } from './githubClient';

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

/* ── v6.9 session 3 (B3): how long a run works, and how long one like it took before ─────────────────────────────────────────────
   Time spent waiting for a machine is never counted as work: a run that waited an hour for the CI Mac took the three minutes it ran. */
/** When a job really began. GitHub gives a queued job a start time too, so only one that runs or ran has one here. */
const began = (j: ActionsJob): number => (j.status === 'in_progress' || (j.status === 'completed' && j.conclusion !== 'skipped') ? Date.parse(j.startedAt ?? '') : NaN);
/** How long a run's jobs have worked: two at once count once, a gap between them not at all. Null until one has begun. */
export function activeJobMs(jobs: readonly ActionsJob[], now: number): number | null {
  const spans = jobs.map(j => [began(j), j.status === 'completed' ? Date.parse(j.completedAt ?? '') : now] as const).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b)).sort((x, y) => x[0] - y[0]);
  let total = 0, to = -Infinity;
  for (const [a, b] of spans) if (b > to) { total += Math.max(0, b - Math.max(a, to)); to = b; }
  return spans.length ? total : null;
}
/** How long a run waited for its first machine, or has waited so far. Null when that was ten seconds or less, or is not known. */
export function queuedWaitMs(run: State & Pick<ActionsRun, 'createdAt' | 'startedAt' | 'attempt'>, jobs: readonly ActionsJob[], now: number): number | null {
  const starts = jobs.map(began).filter(Number.isFinite), to = starts.length ? Math.min(...starts) : isLive(run) ? now : NaN;
  const ms = to - Date.parse((run.attempt > 1 ? run.startedAt : null) ?? run.createdAt ?? '');
  return ms > 10_000 ? ms : null;
}

export interface RunEstimate { lowMs: number; midMs: number; highMs: number; sampleCount: number; /** the fewest and the most test files among them */ fileRange?: [number, number]; basis: 'size-matched' | 'workflow' }
const middle = (ns: readonly number[]): number => { const s = [...ns].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const summed = (ms: readonly number[], basis: RunEstimate['basis'], files?: readonly number[]): RunEstimate => ({ lowMs: Math.min(...ms), midMs: middle(ms), highMs: Math.max(...ms), sampleCount: ms.length, basis, ...(files ? { fileRange: [Math.min(...files), Math.max(...files)] as [number, number] } : {}) });
/** At most this many runs make an estimate: of about its size (within `NEAR` of it), the closest when none is, or the latest. */
const ALIKE = 6, CLOSEST = 5, LATEST = 5, NEAR = 0.4;
/** How long a run like this one took before. `liveFiles`: how many test files it runs, when it has said so. `liveFocus`: whether it is a
 *  focus run (a few named files), null when not known. Null with fewer than two runs to go by: no guess is made. */
export function estimateRunDuration(run: Pick<ActionsRun, 'id' | 'workflow' | 'event'>, benchmarks: readonly RunBenchmark[], liveFiles: number | null, liveFocus: boolean | null = null): RunEstimate | null {
  let like = benchmarks.filter(b => b.workflow === run.workflow && b.event === run.event && b.id !== run.id && b.jobMs > 0);
  if (liveFocus !== null) like = like.filter(b => b.focus === liveFocus);
  else if (like.some(b => b.focus) && like.some(b => !b.focus)) return null;   // a focus run takes a minute and a whole one ten: which this is comes with its plan
  const newest = (a: RunBenchmark, b: RunBenchmark) => Date.parse(b.createdAt) - Date.parse(a.createdAt);
  const sized = like.filter((b): b is RunBenchmark & { files: number } => b.files !== null);
  if (liveFiles !== null && sized.length >= 2) {
    const far = (b: { files: number }) => Math.abs(b.files - liveFiles), byNearness = [...sized].sort((a, b) => far(a) - far(b) || newest(a, b)), near = byNearness.filter(b => far(b) <= liveFiles * NEAR);
    if (near.length >= 2) { const took = near.slice(0, ALIKE); return summed(took.map(b => b.jobMs), 'size-matched', took.map(b => b.files)); }
    /* None of its size: the closest ones, each moved by what a file more or less has cost over all of them, and never past half or double its own time. */
    const n = sized.length, mx = sized.reduce((s, b) => s + b.files, 0) / n, my = sized.reduce((s, b) => s + b.jobMs, 0) / n, spread = sized.reduce((s, b) => s + (b.files - mx) ** 2, 0);
    const perFile = spread ? Math.max(0, sized.reduce((s, b) => s + (b.files - mx) * (b.jobMs - my), 0) / spread) : 0, took = byNearness.slice(0, CLOSEST);
    return summed(took.map(b => Math.min(b.jobMs * 2, Math.max(b.jobMs / 2, b.jobMs + (liveFiles - b.files) * perFile))), 'size-matched', took.map(b => b.files));
  }
  /* A red run that ended early (a failed typecheck) is not how long a whole one takes. */
  const passed = like.filter(b => b.conclusion === 'success').map(b => b.jobMs), whole = passed.length ? like.filter(b => b.conclusion === 'success' || b.jobMs >= middle(passed) / 2) : like;
  return whole.length >= 2 ? summed(whole.sort(newest).slice(0, LATEST).map(b => b.jobMs), 'workflow') : null;
}
/** How full a going run's bar is: by time, from 2 to 95. Only GitHub saying that it has ended fills it. `over`: past the longest like it. */
export const liveBarProgress = (activeMs: number, e: RunEstimate): { percent: number; over: boolean } => ({ percent: activeMs > e.highMs ? 95 : Math.min(95, Math.max(2, Math.round((activeMs / e.midMs) * 100))), over: activeMs > e.highMs });

const minutes = (ms: number): number => Math.round(ms / 60_000);
/** "45s", "9m", "1h 04m": a length said shortly. */
const shortly = (ms: number): string => { const m = minutes(ms); return ms < 59_500 ? `${Math.max(1, Math.round(ms / 1000))}s` : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
/** "About 4 min left", "About 2–5 min left", "Taking longer than usual (+2m past 9m)". Never a time below nothing. */
export function leftWords(activeMs: number, e: RunEstimate): string {
  if (activeMs > e.highMs) return `Taking longer than usual (+${shortly(activeMs - e.highMs)} past ${shortly(e.highMs)})`;
  const high = minutes(e.highMs - activeMs), low = Math.min(high, Math.max(1, minutes(e.lowMs - activeMs)));
  return high < 1 ? 'Less than a minute left' : low === high ? `About ${high} min left` : `About ${low}–${high} min left`;
}
/** What it is judged by: "Typical 6–9 min · 5 similar runs (450–640 files)", "Typical 29–39 min · 5 runs". */
export function typicalWords(e: RunEstimate): string {
  const low = minutes(e.lowMs), high = minutes(e.highMs), time = high < 1 ? 'under a minute' : low === high ? `${high} min` : low < 1 ? `up to ${high} min` : `${low}–${high} min`;
  const files = e.fileRange ? ` (${e.fileRange[0] === e.fileRange[1] ? e.fileRange[0] : `${e.fileRange[0]}–${e.fileRange[1]}`} files)` : '';
  return `Typical ${time} · ${e.sampleCount} ${e.basis === 'size-matched' ? 'similar ' : ''}runs${files}`;
}
export const filesWord = (n: number): string => `${n.toLocaleString('en-US')} test file${n === 1 ? '' : 's'}`;
