// ── hubJobExtras.ts (v6.8.7.5 Gate 9) — WHAT GATE 9 STORES ON A JOB, AND ITS LINES IN THE CONVERSATION ──
//
// Three records, each optional on HubJob:
//   attachments    files you attached from the box or the thread (hubJobFiles.ts). Held on this Mac until Go.
//   secondOpinions a second opinion on the plan, from one model you picked (hubSecondOpinion.ts). Advice only.
//   procedure      "Save how this was done": the SKILL.md drafted after you accepted the job, and whether you kept it,
//                  plus the saved procedure the Lead chose for this job (hubProcedures.ts).
//
// Types and one pure function only. Like hubThread.ts and hubBuildThread.ts, this file never imports hub.ts at
// runtime, so hubThread.jobThread can call it without an import cycle.

import type { HubJob } from './hub';
import type { ThreadEntry } from './hubThread';

/** One file you attached. Its bytes live on this Mac: held (IndexedDB, not readable by the crew) until Go, then a job input file. */
export interface JobAttachment {
  name: string;
  bytes: number;
  /** The type shown to you: the file's extension, upper-case ("CSV"). */
  type: string;
  sha256: string;
  addedAt: number;
  from: 'box' | 'thread' | 'roundtable';
  /** held: on this Mac only, the crew cannot read it. readable: a job input file the crew may read (after Go). */
  state: 'held' | 'readable';
  releasedAt?: number;
  /** Saving the bytes failed; the file is not on the job. */
  error?: string;
  /** A PDF or Word file: read on this Mac with the Projects extractors; the crew reads its text as `readAs`. */
  kind?: 'pdf' | 'docx' | 'image';
  readAs?: string;
}

/** One run of the second-opinion seat on one plan. */
export interface SecondOpinionRun {
  id: string;
  at: number;
  provider: string;
  model: string;
  /** The plan it read (house rule 2: advice is tied to the plan it was given). */
  planFingerprint: string;
  estimateUsd: number;
  state: 'running' | 'done' | 'failed' | 'stopped';
  usd?: number;
  /** The concerns it returned, one per line, as advice. */
  concerns?: string[];
  /** Its whole reply when it could not be read as a list. */
  text?: string;
  failed?: string;
  finishedAt?: number;
}

/** "Save how this was done" on this job, and the saved procedure loaded into it. */
export interface JobProcedureRecord {
  /** The draft shown for your approval (a SKILL.md). */
  draft?: { at: number; text: string };
  /** You approved it and it was kept, under this name. */
  savedAt?: number;
  savedName?: string;
  /** You threw the draft away. */
  discardedAt?: number;
  /** The saved procedure the Lead chose for this job, and when its SKILL.md became a job file (at Go). */
  loaded?: { name: string; at?: number };
}

export const fmtBytes = (n: number): string => n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

/** Whether the second-opinion seat ran on this job (it ran when one run finished with advice). */
export const secondOpinionRan = (job: Pick<HubJob, 'secondOpinions'>): boolean => (job.secondOpinions ?? []).some(r => r.state === 'done');

/** Gate 9's lines in the conversation: files you attached, second opinions, the procedure. Pure. */
export function extraThreadEntries(job: HubJob): ThreadEntry[] {
  const out: ThreadEntry[] = [];
  const batches = new Map<string, JobAttachment[]>();
  for (const a of job.attachments ?? []) batches.set(`${a.from}:${a.addedAt}`, [...(batches.get(`${a.from}:${a.addedAt}`) ?? []), a]);
  for (const [key, files] of batches) {
    const ok = files.filter(f => !f.error), bad = files.filter(f => f.error);
    const where = ok.every(f => f.state === 'readable') ? 'The crew may read them.' : 'Held on this Mac: the Lead sees the names, and the crew can read them after you press Go.';
    out.push({
      id: `files:${key}`, at: files[0].addedAt, kind: 'files', from: 'owner',
      title: `You attached ${files.length === 1 ? files[0].name : `${files.length} files`}${files[0].from === 'roundtable' ? ' from the Roundtable' : ''}`,
      text: [...ok.map(f => `${f.name} · ${f.type} · ${fmtBytes(f.bytes)}${f.readAs ? ` · read as ${f.readAs}` : ''}`), ok.length ? (ok.length === 1 ? where.replace('them', 'it') : where) : '', ...bad.map(f => `${f.name} was not saved: ${f.error}`)].filter(Boolean).join('\n'),
      status: bad.length ? 'fail' : undefined,
    });
  }
  for (const r of job.secondOpinions ?? []) {
    const head = `Second opinion · ${r.model}`;
    out.push({
      id: `opinion:${r.id}`, at: r.finishedAt ?? r.at, kind: 'opinion', from: 'locai',
      title: r.state === 'running' ? `${head} · reading the plan` : r.state === 'done' ? `${head} · advice, not a change to the plan` : r.state === 'stopped' ? `${head} · stopped` : `${head} · no advice`,
      text: r.state === 'done' ? (r.concerns?.length ? r.concerns.map(c => `• ${c}`).join('\n') : r.text || 'No concerns.') : r.failed,
      status: r.state === 'running' ? 'working' : r.state === 'failed' ? 'fail' : r.state === 'stopped' ? 'stopped' : undefined,
    });
  }
  const p = job.procedure;
  if (p?.loaded?.at) out.push({ id: `procedure:loaded:${p.loaded.at}`, at: p.loaded.at, kind: 'procedure', from: 'locai', title: `Saved procedure “${p.loaded.name}” given to the crew`, text: `The Lead chose it for this job. The crew may read procedures/${p.loaded.name}/SKILL.md.` });
  if (p?.savedAt) out.push({ id: `procedure:saved:${p.savedAt}`, at: p.savedAt, kind: 'procedure', from: 'owner', title: `You saved how this was done as “${p.savedName}”`, text: 'Later Leads see its name and description, and load it when a job matches.' });
  return out;
}
