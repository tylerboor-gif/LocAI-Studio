// ── hubProcedures.ts (v6.8.7.5 Gate 9, item 4) — SAVED PROCEDURES: "SAVE HOW THIS WAS DONE" ──
//
// After you accept a job, "Save how this was done" drafts a SKILL.md in the open Agent Skills format: front matter with a
// `name` (lower-case letters, digits and hyphens, at most 64 characters) and a `description` (what it does and when to use
// it), then the steps the crew took and the pitfalls its repairs revealed. The draft is written by this script from the
// job's own record: free, no model is called. You can edit it; nothing is kept until you press "Keep this procedure".
//
// Where they live: on this Mac only, in LocAI's own storage (IndexedDB, key `hub:procedures`). Nothing is uploaded.
// How you delete one: Hub › ＋ New job › "What do you want?" › Saved procedures › Delete beside its name (also reachable
// from the "Save how this was done" card on an accepted job).
//
// How later Leads use them (progressive disclosure): a job started from the box carries the saved procedures' NAMES AND
// DESCRIPTIONS ONLY in its brief, so the Lead sees them when it plans. If one matches, the Lead names it in the plan. At Go
// its full SKILL.md becomes a job input file, procedures/<name>/SKILL.md, that the crew reads with read_file. A job whose
// Lead chose none gets nothing.

import type { HubJob } from './hub';
import type { ThreadStore } from './hubThread';
import { idbGet, idbPutStrict } from './idb';
import { putJobFile } from './jobFiles';
import { parseStructuredObject } from './hubStructuredProtocol';

export const PROCEDURES_KEY = 'hub:procedures';
export const PROCEDURE_NAME_MAX = 64;
export const PROCEDURE_DESCRIPTION_MAX = 1024;
/** How many the Lead is shown, and how much of each description. */
export const PROCEDURE_INDEX_MAX = 20;
const INDEX_DESCRIPTION_CHARS = 240;

export interface SavedProcedure { name: string; description: string; text: string; savedAt: number; fromJobId?: string; fromJobName?: string }
export interface ProcedureIndexEntry { name: string; description: string }

// ── The store (this Mac) ────────────────────────────────────────────────────
let cache: SavedProcedure[] | null = null;
const listeners = new Set<() => void>();
const emit = () => { for (const fn of [...listeners]) fn(); };
export function subscribeProcedures(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }

export async function ensureProceduresLoaded(): Promise<SavedProcedure[]> {
  if (cache) return cache;
  const raw = await idbGet(PROCEDURES_KEY).catch(() => '');
  let list: SavedProcedure[] = [];
  if (typeof raw === 'string' && raw) { try { const v = JSON.parse(raw); if (Array.isArray(v)) list = v as SavedProcedure[]; } catch { /* unreadable store reads as empty */ } }
  cache = list; emit();
  return list;
}
/** What is saved, as last loaded. Empty until ensureProceduresLoaded resolves. */
export const listProcedures = (): SavedProcedure[] => cache ?? [];
async function write(next: SavedProcedure[]): Promise<void> { await idbPutStrict(PROCEDURES_KEY, JSON.stringify(next)); cache = next; emit(); }

export async function deleteProcedure(name: string): Promise<boolean> {
  const list = await ensureProceduresLoaded();
  if (!list.some(p => p.name === name)) return false;
  await write(list.filter(p => p.name !== name));
  return true;
}
/** Tests only. */
export function __resetProceduresForTests(): void { cache = null; listeners.clear(); }

// ── The SKILL.md format ─────────────────────────────────────────────────────
export const procedureNameFrom = (s: string): string =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-').slice(0, PROCEDURE_NAME_MAX).replace(/-+$/, '') || 'procedure';
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Read a SKILL.md: its front matter must give a valid name and a description. */
export function parseSkill(text: string): { ok: true; name: string; description: string; body: string } | { ok: false; reason: string } {
  const m = /^---\s*\n([\s\S]*?)\n---\s*(?:\n|$)([\s\S]*)$/.exec(text.replace(/\r\n/g, '\n').trimStart());
  if (!m) return { ok: false, reason: 'A SKILL.md starts with front matter between two "---" lines, holding its name and description.' };
  const field = (key: string) => { const f = new RegExp(`^${key}:\\s*(.*)$`, 'm').exec(m[1]); return f ? f[1].trim().replace(/^["']|["']$/g, '') : ''; };
  const name = field('name'), description = field('description');
  if (!name) return { ok: false, reason: 'The front matter has no name.' };
  if (name.length > PROCEDURE_NAME_MAX || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) return { ok: false, reason: `The name must be lower-case letters, digits and single hyphens, at most ${PROCEDURE_NAME_MAX} characters.` };
  if (!description) return { ok: false, reason: 'The front matter has no description. Say what the procedure does and when to use it.' };
  if (description.length > PROCEDURE_DESCRIPTION_MAX) return { ok: false, reason: `The description is longer than ${PROCEDURE_DESCRIPTION_MAX} characters.` };
  if (!m[2].trim()) return { ok: false, reason: 'The procedure has no steps under its front matter.' };
  return { ok: true, name, description, body: m[2] };
}

/** Can how this job was done be saved? After you accept it, or — for a ticket job, which ends in a draft pull request you
 *  review in GitHub and the Hub never sees accepted — once its draft pull request exists (Ty, 2026-11-19). */
export const jobAccepted = (job: Pick<HubJob, 'events' | 'ownerFeedback'> & Partial<Pick<HubJob, 'build'>>): boolean =>
  (job.events ?? []).some(e => e.type === 'artifact.accepted') || (job.ownerFeedback ?? []).some(f => f.action === 'accept' || f.action === 'accept-with-note')
  || !!job.build?.pr;

/** The pitfalls the repairs revealed: attempts that did not stand, repairs queued, results you sent back. */
export function pitfallsOf(job: HubJob): string[] {
  const out: string[] = [];
  for (const t of job.tasks) {
    for (const p of t.priorAttempts ?? []) if (p.reason) out.push(`${t.title}: ${oneLine(p.reason).slice(0, 300)}`);
    if (t.ownerRevisionRequest?.note) out.push(`${t.title}: the owner sent it back — ${oneLine(t.ownerRevisionRequest.note).slice(0, 300)}`);
  }
  for (const e of job.events ?? []) if ((e.type === 'task.repair-queued' || e.type === 'artifact.repair-requested') && e.reason) {
    const title = job.tasks.find(t => t.id === e.taskId)?.title;
    out.push(`${title ? `${title}: ` : ''}${oneLine(e.reason).slice(0, 300)}`);
  }
  for (const d of job.closingReview?.defects ?? []) out.push(`The Lead's review found: ${oneLine(d).slice(0, 300)}`);
  /* A ticket job: a remote check that failed before the change passed. */
  for (const e of job.build?.events ?? []) if (e.kind === 'receipt' && e.ok === false) out.push(`A remote check failed${e.gate ? ` (${e.gate})` : ''}: ${oneLine(e.text).slice(0, 300)}`);
  return [...new Set(out)].slice(0, 20);
}

/** The draft SKILL.md, from the job's own record. Free. */
export function draftSkill(job: HubJob): string {
  const ask = oneLine(job.brief?.ask ?? job.goal.split('\n')[0] ?? job.name);
  const name = procedureNameFrom(job.name || ask);
  const description = `How to ${ask.replace(/^(please\s+)?/i, '').replace(/[.!?]+$/, '').slice(0, 200).replace(/^./, c => c.toLowerCase())}. Use it for a job that asks for the same kind of result.`.slice(0, PROCEDURE_DESCRIPTION_MAX);
  const roleName = (id: string) => { const r = job.roles.find(x => x.id === id); return r ? `${r.name}${r.kind === 'lead' ? ', lead' : r.canWrite ? ', writes' : ', reads only'}` : id; };
  const steps = job.tasks.filter(t => !t.repairOfTaskId).sort((a, b) => a.order - b.order);
  const criteria = job.acceptanceContract?.criteria ?? [];
  const pitfalls = pitfallsOf(job);
  return [
    '---', `name: ${name}`, `description: ${description.replace(/\n/g, ' ')}`, '---', '',
    `# ${job.name || ask}`, '',
    '## When to use', '', ask, '',
    '## Steps', '',
    ...steps.map((t, i) => `${i + 1}. **${t.title}** (${roleName(t.workerOverride?.executionRoleId ?? t.roleId)}). ${oneLine(t.detail).slice(0, 400)}`),
    '',
    ...(criteria.length ? ['## How it was proven', '', ...criteria.map(c => `- ${oneLine(c.statement)}`), ''] : []),
    '## Pitfalls the repairs revealed', '',
    ...(pitfalls.length ? pitfalls.map(p => `- ${p}`) : ['- None: every task stood on its first attempt.']),
    '',
  ].join('\n');
}

// ── On the job: draft, keep, discard ────────────────────────────────────────
const NOT_YET = 'Accept the job first (for a ticket job: once its draft pull request exists); then how it was done can be saved.';
export function startProcedureDraft(store: ThreadStore, jobId: string): { ok: boolean; reason?: string } {
  const job = store.get(jobId);
  if (!job) return { ok: false, reason: 'That job no longer exists.' };
  if (!jobAccepted(job)) return { ok: false, reason: NOT_YET };
  store.patch(jobId, j => ({ procedure: { ...j.procedure, draft: { at: Date.now(), text: draftSkill(j) }, discardedAt: undefined } }));
  return { ok: true };
}

/** You approved the text shown (edited or not). It is kept on this Mac under its name. */
export async function keepProcedure(store: ThreadStore, jobId: string, text: string): Promise<{ ok: boolean; reason?: string; name?: string }> {
  const job = store.get(jobId);
  if (!job) return { ok: false, reason: 'That job no longer exists.' };
  if (!jobAccepted(job)) return { ok: false, reason: NOT_YET };
  const parsed = parseSkill(text);
  if (!parsed.ok) return { ok: false, reason: parsed.reason };
  const list = await ensureProceduresLoaded();
  if (list.some(p => p.name === parsed.name)) return { ok: false, reason: `A procedure named “${parsed.name}” is already saved. Change the name, or delete the old one under Saved procedures.` };
  await write([...list, { name: parsed.name, description: oneLine(parsed.description), text, savedAt: Date.now(), fromJobId: job.id, fromJobName: job.name }]);
  store.patch(jobId, j => ({ procedure: { ...j.procedure, draft: undefined, savedAt: Date.now(), savedName: parsed.name } }));
  return { ok: true, name: parsed.name };
}

export function discardProcedureDraft(store: ThreadStore, jobId: string): void {
  store.patch(jobId, j => ({ procedure: { ...j.procedure, draft: undefined, discardedAt: Date.now() } }));
}

// ── What later Leads see, and loading the one that matches ─────────────────
/** Names and descriptions only, for a new job's brief. */
export const procedureIndex = (): ProcedureIndexEntry[] =>
  listProcedures().slice(-PROCEDURE_INDEX_MAX).map(p => ({ name: p.name, description: oneLine(p.description).slice(0, INDEX_DESCRIPTION_CHARS) }));

/** The Lead's planning instruction about saved procedures. */
export function procedureIndexBlock(index: readonly ProcedureIndexEntry[]): string {
  if (!index.length) return '';
  return [
    'SAVED PROCEDURES (how earlier jobs were done; you see names and descriptions only):',
    ...index.map(p => `- ${p.name}: ${p.description}`),
    'If ONE of them matches this job, add "procedure":"<its name>" at the top level of your JSON and start the detail of each task that should follow it with "Procedure: <its name>." After Go the crew gets its full steps as procedures/<its name>/SKILL.md (read_file). If none matches, do neither.',
  ].join('\n');
}

/** The saved procedure the Lead chose for this job, read from its plan. Only a name it was shown counts. */
export function chosenProcedure(job: Pick<HubJob, 'brief' | 'planText' | 'tasks'>): string | undefined {
  const shown = new Set((job.brief?.procedures ?? []).map(p => p.name));
  if (!shown.size) return undefined;
  if (job.planText) {
    try {
      const v = parseStructuredObject(job.planText, x => Array.isArray(x.tasks)).value;
      if (typeof v.procedure === 'string' && shown.has(v.procedure.trim())) return v.procedure.trim();
    } catch { /* not one JSON object: fall back to the task details */ }
  }
  for (const t of job.tasks) {
    const m = /^\s*Procedure:\s*([a-z0-9-]+)\.?/m.exec(t.detail ?? '');
    if (m && shown.has(m[1])) return m[1];
  }
  return undefined;
}

export const procedurePath = (name: string) => `procedures/${name}/SKILL.md`;

/** Go: the chosen procedure's full SKILL.md becomes a job input file. Returns its name, or undefined when none applies. */
export async function loadChosenProcedure(store: ThreadStore, jobId: string): Promise<string | undefined> {
  const job = store.get(jobId); if (!job) return undefined;
  const name = chosenProcedure(job);
  if (!name || job.procedure?.loaded?.name === name && job.procedure.loaded.at) return undefined;
  const saved = (await ensureProceduresLoaded()).find(p => p.name === name);
  if (!saved) return undefined;
  await putJobFile(jobId, { name: procedurePath(name), text: saved.text, role: 'input' });
  store.patch(jobId, j => ({ procedure: { ...j.procedure, loaded: { name, at: Date.now() } } }));
  return name;
}
