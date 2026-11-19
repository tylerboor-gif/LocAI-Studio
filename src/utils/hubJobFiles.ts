// ── hubJobFiles.ts (v6.8.7.5 Gate 9, item 1) — FILES ON A JOB, FROM THE BOX OR THE THREAD ──
//
// Before this gate the only way to give a new job a file was to bind a Project in the job settings. Now a file can be
// attached (or dropped) on "What do you want?" and on the thread's reply box. It travels with the job as a job file:
//
//   · Attaching keeps the bytes on this Mac only ("held", in IndexedDB under hub:job-held:<job>). The crew cannot list or
//     read a held file, and the Lead's planning turn is told only how many files there are and their total size: never a
//     name or a byte of content. Nothing is sent anywhere until Go.
//   · Go (hubCommands.go) releases held files into the job's input files (jobFiles.ts, role "input"), the same immutable
//     copies a Roundtable hand-off makes. Workers list them with list_files and read them with read_file.
//   · On a job that is already past Go, attaching in the thread is itself the say-so: the button says the crew may read the
//     file at once, and it becomes an input file straight away.
//   · The plan check lists them under what the crew may read.
//
// Limits (ATTACH_LIMITS): text files only (the crew reads files as text), 256 KB each, 8 files and 1 MB in all per job.

import type { HubJob } from './hub';
import type { ThreadStore } from './hubThread';
import type { PlanCheckLine } from './hubPlanCheck';
import { fmtBytes, type JobAttachment } from './hubJobExtras';
import { putJobFile } from './jobFiles';
import { idbDelete, idbGet, idbPutStrict } from './idb';
import { sha256Hex } from './sourceCapture';

export const ATTACH_LIMITS = { fileBytes: 256 * 1024, files: 8, totalBytes: 1024 * 1024 } as const;
/** Text formats the crew can read. Anything else is refused with its name and the reason. */
export const ATTACH_TYPES = ['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'html', 'htm', 'css', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'h', 'cpp', 'hpp', 'cs', 'php', 'sh', 'sql', 'svg', 'log', 'srt', 'vtt'] as const;
/** One plain sentence for the screen. */
export const ATTACH_LIMITS_TEXT = `Text files only (${['txt', 'md', 'csv', 'json', 'html', 'code'].join(', ')} and similar), up to ${fmtBytes(ATTACH_LIMITS.fileBytes)} each, ${ATTACH_LIMITS.files} files and ${fmtBytes(ATTACH_LIMITS.totalBytes)} in all.`;

/** A file read from the picker or a drop, ready to attach. */
export interface AttachedFile { name: string; text: string; bytes: number }

const heldKey = (jobId: string) => `hub:job-held:${jobId}`;
const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');
export const typeOf = (name: string) => (extOf(name) || 'text').toUpperCase();

/** A safe job-file name from whatever the picker gave: the last path part, no control or path characters. */
export function attachName(raw: string): string {
  const leaf = raw.split(/[\\/]/).pop() ?? '';
  const clean = leaf.normalize('NFC').replace(/[\x00-\x1f]/g, '').replace(/^\.+/, '').trim().slice(0, 120);
  return clean || 'file.txt';
}

/** Why this file cannot be attached, or null. Size and type only; the content is checked when it is read. */
export function attachProblem(name: string, bytes: number): string | null {
  if (!(ATTACH_TYPES as readonly string[]).includes(extOf(name))) return `${name} is not a text file the crew can read. ${ATTACH_LIMITS_TEXT}`;
  if (bytes > ATTACH_LIMITS.fileBytes) return `${name} is ${fmtBytes(bytes)}; the limit is ${fmtBytes(ATTACH_LIMITS.fileBytes)} a file.`;
  return null;
}

/** Read picked or dropped files. Each one either comes back as text or is named with why it was left out. */
export async function readAttachments(files: ArrayLike<File>): Promise<{ files: AttachedFile[]; problems: string[] }> {
  const out: AttachedFile[] = []; const problems: string[] = [];
  for (const f of Array.from(files)) {
    const name = attachName(f.name);
    const problem = attachProblem(name, f.size);
    if (problem) { problems.push(problem); continue; }
    const text = typeof f.text === 'function' ? await f.text() : await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result ?? '')); r.onerror = () => rej(r.error); r.readAsText(f); });
    if (text.includes('\u0000')) { problems.push(`${name} looks like a binary file, not text. ${ATTACH_LIMITS_TEXT}`); continue; }
    out.push({ name, text, bytes: new TextEncoder().encode(text).length });
  }
  return { files: out, problems };
}

/** Add `next` to `current` within the per-job limits. A file with a name already present replaces it. */
export function mergeWithinLimits(current: ReadonlyArray<{ name: string; bytes: number }>, next: readonly AttachedFile[]): { accepted: AttachedFile[]; problems: string[] } {
  const accepted: AttachedFile[] = []; const problems: string[] = [];
  const kept = new Map(current.map(f => [f.name, f.bytes]));
  for (const f of next) {
    const problem = attachProblem(f.name, f.bytes);
    if (problem) { problems.push(problem); continue; }
    const without = new Map(kept); without.delete(f.name);
    const total = [...without.values()].reduce((a, b) => a + b, 0) + f.bytes;
    if (!kept.has(f.name) && kept.size >= ATTACH_LIMITS.files) { problems.push(`${f.name} was left out: a job takes at most ${ATTACH_LIMITS.files} files.`); continue; }
    if (total > ATTACH_LIMITS.totalBytes) { problems.push(`${f.name} was left out: the files would come to ${fmtBytes(total)}, over ${fmtBytes(ATTACH_LIMITS.totalBytes)} in all.`); continue; }
    kept.set(f.name, f.bytes); accepted.push(f);
  }
  return { accepted, problems };
}

const liveAttachments = (job: Pick<HubJob, 'attachments'> | undefined) => (job?.attachments ?? []).filter(a => !a.error);

/** Whether a file attached now waits for Go (true) or is readable by the crew at once (false). */
export const attachWaitsForGo = (job: Pick<HubJob, 'consentAt'>): boolean => !job.consentAt;

async function readHeld(jobId: string): Promise<Array<{ name: string; text: string }>> {
  const raw = await idbGet(heldKey(jobId));
  if (typeof raw !== 'string' || !raw) return [];
  try { return JSON.parse(raw) as Array<{ name: string; text: string }>; } catch { return []; }
}

/** The records for files about to be attached. Computed first so the job shows them before the bytes are saved. */
export async function attachmentRecords(files: readonly AttachedFile[], from: JobAttachment['from'], at = Date.now()): Promise<JobAttachment[]> {
  return Promise.all(files.map(async f => ({ name: f.name, bytes: f.bytes, type: typeOf(f.name), sha256: await sha256Hex(f.text), addedAt: at, from, state: 'held' as const })));
}

/**
 * Attach files to a job. Before Go they are held on this Mac; after Go (or with `now`) they become job input files the crew
 * may read. Limits are checked against what the job already has. Resolves when the bytes are stored.
 */
export async function attachToJob(store: ThreadStore, jobId: string, files: readonly AttachedFile[], from: JobAttachment['from'], opts: { now?: boolean; records?: JobAttachment[] } = {}): Promise<{ ok: boolean; reason?: string; held: boolean; attached: string[]; problems: string[] }> {
  const job = store.get(jobId);
  if (!job) return { ok: false, reason: 'That job no longer exists.', held: false, attached: [], problems: [] };
  const { accepted, problems } = mergeWithinLimits(liveAttachments(job), files);
  if (!accepted.length) return { ok: false, reason: problems[0] ?? 'Choose a file first.', held: false, attached: [], problems };
  const held = !opts.now && attachWaitsForGo(job);
  const records = opts.records?.filter(r => accepted.some(f => f.name === r.name)) ?? await attachmentRecords(accepted, from);
  const names = new Set(accepted.map(f => f.name));
  store.patch(jobId, j => ({ attachments: [...(j.attachments ?? []).filter(a => !names.has(a.name)), ...records.map(r => held ? r : { ...r, state: 'readable' as const, releasedAt: Date.now() })] }));
  try {
    if (held) {
      const prior = (await readHeld(jobId)).filter(f => !names.has(f.name));
      await idbPutStrict(heldKey(jobId), JSON.stringify([...prior, ...accepted.map(f => ({ name: f.name, text: f.text }))]));
    } else {
      for (const f of accepted) await putJobFile(jobId, { name: f.name, text: f.text, role: 'input' });
    }
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    store.patch(jobId, j => ({ attachments: (j.attachments ?? []).map(a => names.has(a.name) && a.addedAt === records[0]?.addedAt ? { ...a, error: why.slice(0, 200) } : a) }));
    return { ok: false, reason: `The files could not be saved: ${why}`, held, attached: [], problems };
  }
  return { ok: true, held, attached: [...names], problems };
}

/** Go: every held file becomes a job input file the crew may read. Returns the names released. */
export async function releaseHeldFiles(store: ThreadStore, jobId: string): Promise<string[]> {
  const held = await readHeld(jobId);
  const waiting = new Set(liveAttachments(store.get(jobId)).filter(a => a.state === 'held').map(a => a.name));
  const released: string[] = [];
  for (const f of held) {
    if (!waiting.has(f.name)) continue;
    await putJobFile(jobId, { name: f.name, text: f.text, role: 'input' });
    released.push(f.name);
  }
  await idbDelete(heldKey(jobId));
  if (released.length) {
    const at = Date.now(); const done = new Set(released);
    store.patch(jobId, j => ({ attachments: (j.attachments ?? []).map(a => done.has(a.name) && a.state === 'held' ? { ...a, state: 'readable' as const, releasedAt: at } : a) }));
  }
  return released;
}

/** Are any files held for Go? */
export const hasHeldFiles = (job: Pick<HubJob, 'attachments'> | undefined): boolean => liveAttachments(job).some(a => a.state === 'held');

/** Remove a file that is still held (never one the crew may already have read). */
export async function removeHeldFile(store: ThreadStore, jobId: string, name: string): Promise<boolean> {
  const a = liveAttachments(store.get(jobId)).find(x => x.name === name);
  if (!a || a.state !== 'held') return false;
  await idbPutStrict(heldKey(jobId), JSON.stringify((await readHeld(jobId)).filter(f => f.name !== name)));
  store.patch(jobId, j => ({ attachments: (j.attachments ?? []).filter(x => x.name !== name) }));
  return true;
}

/** What the Lead's planning turn is told: a count and a size, never a name or content (nothing is sent before Go). */
export function attachedForPlanning(job: Pick<HubJob, 'attachments'>): { count: number; bytes: number } | undefined {
  const live = liveAttachments(job);
  return live.length ? { count: live.length, bytes: live.reduce((n, a) => n + a.bytes, 0) } : undefined;
}

/** The plan check's line: what the crew may read. Null when nothing was attached and no procedure was chosen. */
export function readsLine(job: Pick<HubJob, 'attachments'>, procedure?: string): PlanCheckLine | null {
  const live = liveAttachments(job);
  const proc = procedure;
  if (!live.length && !proc) return null;
  const held = live.some(a => a.state === 'held');
  return {
    id: 'reads', ok: true,
    text: `The crew may read ${[live.length ? `${live.length === 1 ? 'the file' : `${live.length} files`} you attached` : '', proc ? `the saved procedure “${proc}”` : ''].filter(Boolean).join(' and ')}${held ? '. Nothing is sent until you press Go' : ''}`,
    details: [...live.map(a => `${a.name} · ${a.type} · ${fmtBytes(a.bytes)}${a.state === 'held' ? ' · held on this Mac' : ''}`), ...(proc ? [`procedures/${proc}/SKILL.md`] : [])],
  };
}
