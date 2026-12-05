// ── hubCarry.ts (v6.8.8.5 session 2, Gate B, B3) — what a later task carries from the earlier ones ──────────────────────
//
// One model cost $1.40 (job_mx6nj1lw_072l), and each round re-sends the whole transcript (GATE_L's inventory: nothing is
// compacted). With several models in one job, every task re-reading the files an earlier task already read and summarised
// multiplies that. Between tasks (and so between models), a task carries the earlier tasks' own notes (their reports, which
// the seat wrote for exactly this) and the files each already read, not the raw tool results. It is told not to read those
// files again unless it must edit them. A task's direct dependencies keep their fuller result (workerTurnFor). Pure.
import type { HubJob, HubTask } from './hub';
import { repairRootId } from './hubRepair';

export const CARRY_NOTE_CHARS = 1_500;
export const CARRY_TOTAL_CHARS = 6_000;
const READ_TOOLS = new Set(['workspace_read', 'read_file']);

/** The paths a task read, from its tool log ("path: src/x.ts · …"), in order, once each. */
export function pathsRead(t: Pick<HubTask, 'toolLog'>): string[] {
  const out: string[] = [];
  for (const x of t.toolLog ?? []) {
    if (!READ_TOOLS.has(x.name) || !x.ok) continue;
    const p = /(?:^|·\s*)(?:path|name|file):\s*([^\s·]+)/.exec(x.detail ?? '')?.[1];
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

/** The notes block for `task`: each earlier finished task (not its own lineage, not a direct dependency) with its report,
 *  cut to CARRY_NOTE_CHARS, and the files it read. Empty when there is none. */
export function earlierTaskNotes(job: Pick<HubJob, 'tasks'>, task: HubTask): string {
  const root = repairRootId(task);
  const earlier = job.tasks.filter(t => t.id !== task.id && t.status === 'done' && !!t.result?.trim() && repairRootId(t) !== root && !task.dependsOn.includes(t.id));
  if (!earlier.length) return '';
  const blocks: string[] = [];
  let used = 0;
  const read = new Set<string>();
  for (const t of earlier) {
    const note = t.result!.trim();
    const cut = note.length > CARRY_NOTE_CHARS ? `${note.slice(0, CARRY_NOTE_CHARS)}… (cut)` : note;
    const files = pathsRead(t);
    files.forEach(f => read.add(f));
    /* v6.8.8.5 session 4 (Gate 0.1): what the task left for later tasks and the Lead comes first, so a cut never drops it. */
    const later = (t.laterNotes ?? []).length ? `Left for later tasks and the Lead: ${t.laterNotes!.map(n => n.length > 300 ? `${n.slice(0, 299)}…` : n).join(' · ')}\n` : '';
    const block = `### ${t.title}\n${later}${cut}${files.length ? `\nRead: ${files.join(', ')}` : ''}`;
    if (used + block.length > CARRY_TOTAL_CHARS) { blocks.push(`(${earlier.length - blocks.length} earlier task${earlier.length - blocks.length === 1 ? '' : 's'} not carried: the notes are long)`); break; }
    blocks.push(block); used += block.length;
  }
  return [
    'NOTES FROM EARLIER TASKS IN THIS JOB (their own reports; the raw tool results are not carried).',
    ...blocks,
    read.size ? `Files these tasks already read and summarised: ${[...read].join(', ')}. Do not read one again unless you must edit it or the notes above do not answer what you need.` : '',
  ].filter(Boolean).join('\n\n');
}
