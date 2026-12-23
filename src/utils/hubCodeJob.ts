// ── hubCodeJob.ts (v6.6.3 §20–§33) — CONTAINED CODE JOBS IN THE HUB ─────────
//
//   Work Queue owns the ticket · Prepared Repository helps models navigate ·
//   the job workspace copy is execution truth · deterministic tools decide ·
//   V&V adds judgment · the owner decides · the original repo is never modified.
//
// A code job's workers get ONLY the contained workspace tools (never the live
// `/repo/*` write path). Its designated producer carries a `code-profile`
// check: LocAI runs the approved verification profile against the copy
// (failing gates first, then the full required profile). The result is ONE
// code-change record per job, reviewed through the same readiness authority
// as interactive artifacts.

import { jobWorkspace } from './hubJobWorkspace';
import { listingText } from './hubToolResult';
import type { HubJob, HubTask, HubRole } from './hub';
import type { ArtifactAcceptance, ArtifactCheckState } from './interactiveArtifact';
import { healDiff, healExport, healTool, healVerify, type DiffTotals, type RunResult } from './healClient';

export interface CodeJobSource { kind: 'root'; rootId: string; label?: string; /** v6.8.8.12 session 2A (0.4): the branch Ty chose, when it is not the one checked out */ branch?: string }
export interface CodeJobZipSource { kind: 'zip'; name: string }

export interface CodeChangeCheck { script: string; ok: boolean; exitCode: number | null; required: boolean; pass: string; ms?: number; timedOut?: boolean; blocked?: boolean; outputTail: string }

/** The job's one code-change candidate (reviewed like an artifact). */
export interface CodeChangeRecord {
  id: string;
  kind: 'code-change';
  jobId: string;
  title: string;
  /** Lineage root (the designated producer). */
  taskId?: string;
  revision: number;
  verification: ArtifactCheckState;
  acceptance: ArtifactAcceptance;
  files: string[];
  totals?: DiffTotals;
  diffHash?: string;
  /** Bounded unified diff text for repair prompts and V&V. */
  diffText?: string;
  checks: CodeChangeCheck[];
  failingScripts: string[];
  /** v6.8.8.5 session 2 (Gate R, R1): on the CI lane, what failed on the CI Mac for the last pushed commit, in CI's words
   *  (hubCiLane ciFailures); cleared when a run is green. `rec.checks` stays empty on that lane (no script runs here). */
  ciFailures?: import('./hubCiLane').CiFailures | null;
  repairs: number;
  vv?: 'pass' | 'concerns' | 'fail';
  vvModel?: string;
  ticketIds: string[];
  targetVersion?: string;
  candidate?: { name: string; at: number; entries?: number; includesDist?: boolean };
  model?: string;
  acceptedAt?: number;
  acceptedDespiteWarning?: boolean;
  rejectedReason?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CodeJobState {
  /** 'fix' = self-heal (writers edit the copy); 'audit' = read-only analysis. */
  mode: 'fix' | 'audit';
  source?: CodeJobSource | CodeJobZipSource;
  staged?: { at: number; baseFingerprint: string; files: number; label?: string; packageVersion?: string };
  staging?: { startedAt: number; error?: string };
  profile?: { required: string[]; advisory: string[]; approvedAt: number; networkPolicy?: 'offline' };
  dependencies?: { status: string; detail: string };
  targetVersion?: string;
  change?: CodeChangeRecord;
  /** v6.8.4.3 D1 — 'remote-verified': all building/verification runs provider-hosted; the launcher refuses local execution for this job. One-way. */
  lane?: 'local' | 'remote-verified' | 'ci-verified';   // v6.8.8.4 C4: 'ci-verified' — checked on Ty's CI Mac; latched at staging
  remote?: RemoteLaneSettings;
}
/** Owner-approved envelope for a remote-verified job. Source egress consent is explicit and recorded; it is never implied by selecting a provider. */
export interface RemoteLaneSettings {
  environmentId: 'openai-shell' | 'anthropic-managed';
  enrolledAt: number;
  sourceEgressApprovedAt: number;
  /** From the launcher's lockfile-derived dependency plan; never widened silently. */
  allowedDomains: string[];
  /** Focused package scripts each remote gate runs before its checkpoint. */
  scripts: string[];
  issue?: number | null;
}

export const CODE_CHANGE_PREFIX = 'cc_';
export const isCodeChangeId = (id: string) => id.startsWith(CODE_CHANGE_PREFIX);

export function newCodeChangeRecord(job: HubJob, producer: HubTask, role?: HubRole): CodeChangeRecord {
  const now = Date.now();
  return {
    id: `${CODE_CHANGE_PREFIX}${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: 'code-change', jobId: job.id,
    title: job.codeJob?.targetVersion ? `Candidate ${job.codeJob.targetVersion}` : `Code change · ${job.codeJob?.staged?.label ?? job.name}`,
    taskId: producer.id, revision: 1, verification: 'pending', acceptance: 'candidate',
    files: [], checks: [], failingScripts: [], repairs: 0,
    ticketIds: job.ticketIds ?? [], targetVersion: job.codeJob?.targetVersion,
    model: role?.model, createdAt: now, updatedAt: now,
  };
}

/** Why a code job may not RUN yet (planning is allowed before staging). */
export function codeJobRunProblems(job: HubJob): string[] {
  const c = job.codeJob;
  if (!c) return [];
  const out: string[] = [];
  if (!c.staged) out.push('Stage a fixed copy of the repository first (Code workspace panel).');
  // v6.8.8.4 Gate C (C4): a CI-lane job has no local profile: Ty's sandbox CI run on its pushed commit is its check.
  if (c.mode === 'fix' && c.lane !== 'ci-verified' && !c.profile?.required.length) out.push('Approve a verification profile (the scripts that decide whether the change passes).');
  if (c.mode === 'fix' && c.dependencies && c.dependencies.status !== 'ready' && c.dependencies.status !== 'no-package') out.push(`Dependencies are not ready offline: ${c.dependencies.detail}`);
  return out;
}

// ── Tool schemas ────────────────────────────────────────────────────────────

const obj = (props: Record<string, unknown>, required: string[]) => ({ type: 'object', properties: props, required, additionalProperties: false });
const str = (description: string) => ({ type: 'string', description });

export const WORKSPACE_READ_TOOLS = [
  { name: 'workspace_list', description: 'List files in the contained repository copy (dependencies, VCS, build output and credential files are excluded).', parameters: obj({ dir: str('Optional folder, e.g. "src".') }, []) },
  { name: 'workspace_search', description: 'Ranked search of the prepared index of the contained copy. Hits are NAVIGATION ONLY: read the file with workspace_read before relying on or changing it.', parameters: obj({ query: str('Symbols, words or an error message.'), limit: { type: 'number' } }, ['query']) },
  { name: 'workspace_read', description: 'Read a text file from the contained copy (current bytes + fingerprint). Required before changing an existing file.', parameters: obj({ path: str('Repo-relative path.'), from: { type: 'number' }, to: { type: 'number' } }, ['path']) },
  { name: 'workspace_diff', description: 'Show the current change against the frozen base snapshot (added/edited/deleted files with unified diffs).', parameters: obj({}, []) },
];
export const WORKSPACE_WRITE_TOOLS = [
  { name: 'workspace_write', description: 'Write the COMPLETE contents of one text file in the contained copy. Existing files must have been read with workspace_read first and be unchanged since.', parameters: obj({ path: str('Repo-relative path.'), content: str('Full new contents.'), expect_fingerprint: str('Optional fingerprint from workspace_read.') }, ['path', 'content']) },
  { name: 'workspace_edit', description: 'Replace an exact text span in one file of the contained copy (read it first). Prefer this to rewriting whole files.', parameters: obj({ path: str('Repo-relative path.'), old_text: str('Exact existing text.'), new_text: str('Replacement.'), replace_all: { type: 'boolean' } }, ['path', 'old_text', 'new_text']) },
  { name: 'workspace_delete', description: 'Delete one file from the contained copy (read it first).', parameters: obj({ path: str('Repo-relative path.') }, ['path']) },
  { name: 'workspace_move', description: 'Move/rename one file inside the contained copy (read it first).', parameters: obj({ from: str('Existing path.'), to: str('New path.') }, ['from', 'to']) },
  { name: 'workspace_run_check', description: 'Run ONE script from the approved verification profile against the contained copy, offline. Give the script NAME only (never a shell command).', parameters: obj({ script: str('A script name from the approved profile.') }, ['script']) },
];
export const REPORT_TOOL = { name: 'job_report_write', description: 'Write a report file (Markdown) to this job\'s own files. Never touches the repository.', parameters: obj({ name: str('File name, e.g. HONESTY_CHECK.md'), content: str('Full contents.') }, ['name', 'content']) };

/** v6.8.8.5 Gate A (A1): the schema of each workspace tool a job's workspace names (jobWorkspace in hubJobWorkspace.ts), in
 *  that order. A name with no schema here is not a workspace tool and is left out. */
export function workspaceToolSchemas(names: readonly string[]): Array<{ name: string; description: string; parameters: unknown }> {
  const all = [...WORKSPACE_READ_TOOLS, ...WORKSPACE_WRITE_TOOLS, REPORT_TOOL];
  return names.flatMap(n => all.filter(t => t.name === n));
}
/** The contained copy's tools for this seat: the workspace and report tools its workspace description names (v6.8.8.5 A1:
 *  the description and the tool list are one fact). v6.8.8.4 Gate C (C4): on the CI lane no check runs on this Mac. */
export function codeJobToolsFor(job: HubJob, role: HubRole): Array<{ name: string; description: string; parameters: unknown }> {
  if (!job.codeJob) return [];
  return workspaceToolSchemas(jobWorkspace(job, role).tools);
}

/** Compact, model-readable tool output. */
export async function runWorkspaceToolForTask(job: HubJob, role: HubRole, task: HubTask, name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<{ text: string; ok: boolean; wrote?: string }> {
  const mutating = /^workspace_(write|edit|delete|move|run_check)$/.test(name);
  if (mutating && (!role.canWrite || job.codeJob?.mode !== 'fix')) return { ok: false, text: `Refused: the ${role.name} role cannot change the contained copy${job.codeJob?.mode === 'audit' ? ' (this is a read-only audit)' : ''}.` };
  const r = await healTool(job.id, name, args, { canWrite: role.canWrite && job.codeJob?.mode === 'fix', taskId: task.id, signal });
  if (!r.ok) return { ok: false, text: `Refused: ${String(r.error ?? r.output ?? 'the workspace tool failed')}` };
  switch (name) {
    case 'workspace_list': {
      const files = (r.files as Array<{ path: string; bytes: number }>) ?? [];
      /* Gate 7 corrective 2 — a large tree is listed at the folder level first (hubToolResult.ts). */
      return { ok: true, text: listingText(files, String(args.dir ?? ''), r.truncated === true) };
    }
    case 'workspace_search': {
      const hits = (r.hits as Array<{ path: string; from: number; to: number; fingerprint: string; stale?: boolean; excerpt: string }>) ?? [];
      return { ok: true, text: hits.length ? hits.map(h => `### ${h.path}:${h.from}-${h.to} (sha256 ${h.fingerprint.slice(0, 12)}${h.stale ? ', CHANGED since indexing' : ''}) — navigation only; workspace_read before editing\n${h.excerpt}`).join('\n\n') : 'No hits.' };
    }
    case 'workspace_read':
      return { ok: true, text: `${r.path} · fingerprint ${String(r.fingerprint)} · lines ${r.from}-${r.to} of ${r.lines}\n${String(r.text ?? '')}` };
    case 'workspace_diff': {
      const changes = (r.changes as Array<{ path: string; kind: string; diff: string }>) ?? [];
      return { ok: true, text: changes.length ? changes.map(c => c.diff || `${c.kind} ${c.path} (binary)`).join('\n').slice(0, 60_000) : 'No changes against the base snapshot yet.' };
    }
    case 'workspace_run_check':
      return { ok: true, text: `${r.command ?? r.script}: ${r.ok ? 'PASSED' : r.timedOut ? 'TIMED OUT' : r.blocked ? 'BLOCKED' : `FAILED (exit ${String(r.exitCode)})`}\n${String(r.output ?? '').slice(-6000)}` };
    default:
      return { ok: true, text: `${name} applied to ${String(r.path ?? r.to ?? '')}. The index was refreshed for changed files.`, wrote: String(r.path ?? r.to ?? '') };
  }
}

// ── Verification ────────────────────────────────────────────────────────────

const tail = (s: string | undefined, n = 4000) => (s ?? '').slice(-n);

/** Run the approved profile (failing gates first) and shape the evidence. */
export async function verifyCodeChange(jobId: string, failingFirst: string[], signal?: AbortSignal): Promise<{ results: Array<{ passed: boolean; inconclusive?: boolean; target: string; detail: string }>; checks: CodeChangeCheck[]; passed: boolean; blocked: boolean; failing: string[] }> {
  const v = await healVerify(jobId, failingFirst, signal);
  const checks: CodeChangeCheck[] = (v.results ?? []).map((r: RunResult) => ({
    script: r.script ?? '?', ok: !!r.ok, exitCode: r.exitCode ?? null, required: r.required !== false, pass: r.pass ?? 'full',
    ms: r.ms, timedOut: r.timedOut, blocked: r.blocked || r.refused, outputTail: tail(r.output),
  }));
  const results = checks.filter(c => c.required).map(c => ({
    passed: c.ok,
    inconclusive: c.blocked,
    target: c.script,
    detail: `${c.pass === 'targeted' ? '[failing gate rerun] ' : ''}npm run ${c.script} → ${c.ok ? 'passed' : c.timedOut ? 'timed out' : c.blocked ? 'blocked' : `exit ${c.exitCode}`}${c.ok ? '' : `\n${tail(c.outputTail, 1500)}`}`,
  }));
  if (v.blocked && !results.some(r => r.inconclusive)) results.push({ passed: false, inconclusive: true, target: 'profile', detail: v.reason ?? 'Verification is blocked (dependencies or profile).' });
  if (!results.length) results.push({ passed: false, inconclusive: true, target: 'profile', detail: v.reason ?? 'No required script ran.' });
  const failing = [...new Set(checks.filter(c => c.required && !c.ok).map(c => c.script))];
  return { results, checks, passed: !!v.passed && !!v.fullProfilePassed, blocked: !!v.blocked, failing };
}

/**
 * v6.6.4.2 — the fingerprint of a contained workspace that differs from its
 * staged baseline in nothing at all. `snapshotDiff` folds every change into an
 * FNV-1a hash, so zero changes is always the offset basis. Continuity checks
 * need to recognise "pristine" without re-reading the workspace.
 */
export const PRISTINE_WORKSPACE_FINGERPRINT = (0x811c9dc5 >>> 0).toString(16);

export async function snapshotDiff(jobId: string): Promise<{ files: string[]; totals?: DiffTotals; diffText: string; hash: string }> {
  const d = await healDiff(jobId);
  const changes = d.changes ?? [];
  const diffText = changes.map(c => c.diff || `${c.kind} ${c.path} (binary)`).join('\n');
  let h = 0x811c9dc5;
  for (const c of changes) { const s = `${c.path}:${c.afterHash ?? 'x'}`; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } }
  return { files: changes.map(c => `${c.kind === 'added' ? '+' : c.kind === 'deleted' ? '−' : '~'} ${c.path}`), totals: d.totals, diffText: diffText.slice(0, 80_000), hash: h.toString(16) };
}

export async function buildCandidateZip(jobId: string, version?: string): Promise<CodeChangeRecord['candidate'] | null> {
  const r = await healExport(jobId, version);
  return r.ok && r.name ? { name: r.name, at: Date.now(), entries: r.entries, includesDist: r.includesDist } : null;
}

/** v6.8.8.5 session 2 (Gate R, R1): the diff split per file (each file's block starts at its `--- ` line). Pure. */
export function diffByFile(diffText: string): Array<{ path: string; text: string }> {
  const out: Array<{ path: string; text: string }> = [];
  for (const block of diffText.split(/^(?=--- (?:a\/|\/dev\/null))/m).filter(b => b.startsWith('--- '))) {
    const path = /^\+\+\+ b\/(.+)$/m.exec(block)?.[1] ?? /^--- a\/(.+)$/m.exec(block)?.[1] ?? '';
    if (path) out.push({ path: path.trim(), text: block });
  }
  return out;
}
/** The changed paths of a record (its `files` are "~ path", "+ path", "− path"). */
const changedPaths = (rec: CodeChangeRecord): string[] => rec.files.map(f => f.replace(/^[~+−-]\s+/, ''));

/** v6.8.8.5 session 2 (Gate R, R1): the CI lane's repair prompt. What failed on the CI Mac, each check with its file, line
 *  and message; what did not run because of it; that CI on the next push is the check (no check runs in the copy, and
 *  workspace_run_check is not offered there). The diff of the files the failing checks name, then the other changed files
 *  by name only (before, the whole diff was sent and cut at 20,000 characters). */
export function ciRepairEvidence(rec: CodeChangeRecord, failures: import('./hubCiLane').CiFailures, acceptance: string[], text: (f: import('./hubCiLane').CiFailures) => string, models: readonly import('./hubCiLane').ModelOutcome[] = []): string {
  /* v6.8.8.5 session 2 (Gate B, B2): a repair redoes only the models still open; a model that is done is not read or written again. */
  const done = models.filter(m => m.state === 'wired'), open = models.filter(m => m.state === 'open');
  const scope = models.length > 1 ? `MODELS IN THIS JOB. Still open (work only on these): ${open.map(m => `${m.model} (${m.why})`).join('; ') || 'none'}.${done.length ? ` Done (do not read or write their files again): ${done.map(m => m.model).join(', ')}.` : ''}` : '';
  /* v6.8.8.5 session 4 (Q11, Ty: build it): a failure line that names only a model that is done is not sent. Before, a done
     model's failing line still reached the prompt, which then said not to touch that model's files. A line naming an open
     model, or no model, stays; a check left with no line goes; a file only those lines named is not shown. */
  const mentions = (line: string, ms: readonly { model: string }[]) => ms.some(m => line.includes(m.model));
  const dropped: string[] = [];
  if (done.length) {
    failures = { ...failures, failed: failures.failed.map(c => {
      const lines = c.lines.filter(l => { const out = mentions(l, done) && !mentions(l, open); if (out) dropped.push(l); return !out; });
      return { ...c, lines, files: lines.length === c.lines.length ? c.files : c.files.filter(f => lines.some(l => l.includes(f))) };
    }).filter(c => c.lines.length) };
  }
  const named = new Set(failures.failed.flatMap(c => c.files));
  const files = diffByFile(rec.diffText ?? '');
  const shown = files.filter(f => named.has(f.path));
  const others = changedPaths(rec).filter(p => !named.has(p));
  const DIFF_CAP = 30_000;
  let used = 0;
  const blocks = shown.map(f => { const room = Math.max(0, DIFF_CAP - used); const t = f.text.length > room ? `${f.text.slice(0, room)}\n… (cut: read the rest with workspace_read)` : f.text; used += t.length; return t; });
  return [
    'CONTAINED CODE REPAIR ON THE CI LANE. You work ONLY through workspace_* tools on the job\'s fixed copy. Read a file with workspace_read before changing it. Do not run installs or network commands.',
    `Repairs so far: ${rec.repairs}.`,
    text(failures),
    scope,
    dropped.length ? `Not shown: ${dropped.length} failure line${dropped.length === 1 ? '' : 's'} about models that are done.` : '',
    'Change what these lines name, and nothing else the failures do not require. No check runs in this copy: when you finish, LocAI pushes the change and CI on that push is the check.',
    shown.length ? `THE CHANGE TO THE FILES THE FAILURES NAME (against the base snapshot):\n\`\`\`diff\n${blocks.join('\n')}\n\`\`\`` : named.size ? `The failing checks name ${[...named].join(', ')}, which this change does not touch. Read them with workspace_read.` : '',
    others.length ? `Other files this change touches (not named by a failing check; read one only if the fix needs it): ${others.join(', ')}.` : '',
    acceptance.length ? `TICKET ACCEPTANCE CRITERIA:\n${acceptance.map(a => `- ${a}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
}

/** §28 — the repair prompt starts from evidence LocAI already has. */
export function codeRepairEvidence(rec: CodeChangeRecord | undefined, acceptance: string[]): string {
  if (!rec) return '';
  const failed = rec.checks.filter(c => c.required && !c.ok);
  return [
    'CONTAINED CODE REPAIR. You work ONLY through workspace_* tools on the job\'s fixed copy. Read a file with workspace_read before changing it. Do not run installs or network commands.',
    `Repairs so far: ${rec.repairs}.`,
    failed.length ? `FAILED CHECKS:\n${failed.map(c => `- npm run ${c.script} → ${c.timedOut ? 'timed out' : c.blocked ? 'blocked' : `exit ${c.exitCode}`}\n\`\`\`\n${tail(c.outputTail, 3500)}\n\`\`\``).join('\n')}` : '',
    rec.diffText ? `CURRENT CHANGE AGAINST THE BASE SNAPSHOT:\n\`\`\`diff\n${rec.diffText.slice(0, 20_000)}\n\`\`\`` : 'No files have changed yet.',
    acceptance.length ? `TICKET ACCEPTANCE CRITERIA:\n${acceptance.map(a => `- ${a}`).join('\n')}` : '',
    'Fix the cause of the failures, then run the failing script with workspace_run_check. LocAI reruns the full required profile afterwards.',
  ].filter(Boolean).join('\n\n');
}
