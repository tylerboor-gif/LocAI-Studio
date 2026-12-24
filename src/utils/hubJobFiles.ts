// ── hubJobFiles.ts (v6.8.7.5 Gate 9, item 1) — FILES ON A JOB, FROM THE BOX OR THE THREAD ──
//
// Before this gate the only way to give a new job a file was to bind a Project in the job settings. Now a file can be
// attached (or dropped) on "What do you want?" and on the thread's reply box. It travels with the job as a job file:
//
//   · Attaching keeps the bytes on this Mac only ("held", in IndexedDB under hub:job-held:<job>). The crew cannot list or
//     read a held file. The Lead's planning turn is told each file's NAME, type and size (Ty, 2026-11-19), never a byte of
//     its content. Nothing else is sent anywhere until Go.
//   · Go (hubCommands.go) releases held files into the job's input files (jobFiles.ts, role "input"), the same immutable
//     copies a Roundtable hand-off makes. Workers list them with list_files and read them with read_file.
//   · On a job that is already past Go, attaching in the thread is itself the say-so: the button says the crew may read the
//     file at once, and it becomes an input file straight away.
//   · A file still held can be removed (removeHeldFile; the thread's reply box shows a Remove button).
//   · The plan check lists them under what the crew may read.
//
// PDF and Word (.docx), the same way Projects reads them: Projects turns a dropped PDF or Word file into text ON THIS MAC
// with documentSources.parsePdf (pdf.js, bundled, no network) and parseDocx (the document's text parts, unzipped locally),
// keeps the original bytes, and models read the extracted text (projectChat.extractFiles). Attachments use those same two
// extractors; there is no second reader. A PDF or Word file becomes two job files at Go: its text, "<name>.txt", which every
// worker reads with read_file, and the original, "<name>", for a worker that runs code (to write an updated Word file, say).
// A file that cannot be read (corrupt, password-protected, an older .doc, no extractable text such as a scanned PDF, over the
// page limit) is refused by name with the reason, as Projects refuses it.
//
// Limits (ATTACH_LIMITS): text files 256 KB each; PDF and Word files 10 MB and 300 pages each, at most 1 MB of extracted
// text; 8 files and 20 MB in all per job.

import type { HubJob } from './hub';
import { attachedLine, type HubBrief } from './hubBrief';
import type { ThreadStore } from './hubThread';
import type { PlanCheckLine } from './hubPlanCheck';
import { fmtBytes, type JobAttachment } from './hubJobExtras';
import { putJobFile, type JobFileRole } from './jobFiles';
import { binaryFile, type ExecutionFile } from './executionFiles';
import { idbDelete, idbGet, idbPutStrict } from './idb';
import { sha256Hex } from './sourceCapture';

export const ATTACH_LIMITS = {
  textBytes: 256 * 1024,
  documentBytes: 10 * 1024 * 1024, documentPages: 300, documentTextBytes: 1024 * 1024,
  files: 8, totalBytes: 20 * 1024 * 1024,
} as const;
/** Text formats the crew reads as they are. */
export const ATTACH_TYPES = ['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'html', 'htm', 'css', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'h', 'cpp', 'hpp', 'cs', 'php', 'sh', 'sql', 'svg', 'log', 'srt', 'vtt'] as const;
/** Documents read through the Projects extractors. */
export const DOCUMENT_TYPES = ['pdf', 'docx'] as const;
/** v6.8.8.12 s1 (Gate B): pictures, kept as they are. The crew can put one in what it builds; nobody reads words from it. */
export const IMAGE_TYPES = ['png', 'jpg', 'jpeg', 'webp', 'gif'] as const;
/** One plain sentence for the screen. */
export const ATTACH_LIMITS_TEXT = `Text files (txt, md, csv, json, html, code and similar) up to ${fmtBytes(ATTACH_LIMITS.textBytes)} each; PDF and Word (.docx) files up to ${fmtBytes(ATTACH_LIMITS.documentBytes)} and ${ATTACH_LIMITS.documentPages} pages each; pictures (png, jpg, webp, gif) up to ${fmtBytes(ATTACH_LIMITS.documentBytes)} each. ${ATTACH_LIMITS.files} files and ${fmtBytes(ATTACH_LIMITS.totalBytes)} in all.`;

export type AttachKind = 'text' | 'pdf' | 'docx' | 'image';
/** A file read from the picker or a drop, ready to attach. `bytes` is the file's own size. A PDF or Word file carries its
 *  extracted `text` and its `original` bytes. */
export interface AttachedFile { name: string; text: string; bytes: number; kind?: AttachKind; original?: { dataBase64: string; mimeType: string } }

const MIME: Record<'pdf' | 'docx', string> = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
const imageMime = (name: string) => `image/${extOf(name) === 'jpg' ? 'jpeg' : extOf(name)}`;
const heldKey = (jobId: string) => `hub:job-held:${jobId}`;
const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');
export const kindOf = (name: string): AttachKind | null => {
  const ext = extOf(name);
  return (DOCUMENT_TYPES as readonly string[]).includes(ext) ? ext as 'pdf' | 'docx' : (IMAGE_TYPES as readonly string[]).includes(ext) ? 'image' : (ATTACH_TYPES as readonly string[]).includes(ext) ? 'text' : null;
};
export const typeOf = (name: string) => { const k = kindOf(name); return k === 'pdf' ? 'PDF' : k === 'docx' ? 'Word' : (extOf(name) || 'text').toUpperCase(); };
/** The job file the crew reads: the file itself, or a PDF or Word file's extracted text. */
export const readAsName = (f: Pick<AttachedFile, 'name' | 'kind'>): string => (f.kind === 'pdf' || f.kind === 'docx' ? `${f.name}.txt` : f.name);

/** A safe job-file name from whatever the picker gave: the last path part, no control or path characters. */
export function attachName(raw: string): string {
  const leaf = raw.split(/[\\/]/).pop() ?? '';
  const clean = leaf.normalize('NFC').replace(/[\x00-\x1f]/g, '').replace(/^\.+/, '').trim().slice(0, 120);
  return clean || 'file.txt';
}

/** Why this file cannot be attached, or null. Size and type only; the content is checked when it is read. */
export function attachProblem(name: string, bytes: number): string | null {
  const ext = extOf(name);
  if (ext === 'doc') return `${name} is an older Word file (.doc), which LocAI cannot read. Save it as .docx or PDF and attach that.`;
  const kind = kindOf(name);
  if (!kind) return `${name} is not a file the crew can read. ${ATTACH_LIMITS_TEXT}`;
  if (kind === 'text' && bytes > ATTACH_LIMITS.textBytes) return `${name} is ${fmtBytes(bytes)}; the limit for a text file is ${fmtBytes(ATTACH_LIMITS.textBytes)}.`;
  if (kind !== 'text' && bytes > ATTACH_LIMITS.documentBytes) return `${name} is ${fmtBytes(bytes)}; the limit for a ${kind === 'pdf' ? 'PDF' : kind === 'image' ? 'picture' : 'Word file'} is ${fmtBytes(ATTACH_LIMITS.documentBytes)}.`;
  return null;
}

/** A PDF or Word file, through the same extractors Projects uses. Text plus the original bytes, or why it cannot be read. */
async function readDocument(f: Blob, name: string, kind: 'pdf' | 'docx'): Promise<AttachedFile | string> {
  const what = kind === 'pdf' ? 'a PDF' : 'a Word document';
  let text: string;
  try {
    const { parsePdf, parseDocx } = await import('./documentSources');
    text = (kind === 'pdf' ? await parsePdf(f, { maxPages: ATTACH_LIMITS.documentPages }) : await parseDocx(f, { maxEntryBytes: 16 * 1024 * 1024, maxTotalBytes: 32 * 1024 * 1024 })).text;
  } catch (e) {
    return `${name} could not be read as ${what}: ${e instanceof Error ? e.message : String(e)}`;
  }
  if (!text.trim()) return kind === 'pdf'
    ? `${name} has no text LocAI can read. It may be a scanned PDF; reading scanned pages is not included.`
    : `${name} has no text LocAI can read: an image-only or empty Word file.`;
  const textBytes = new TextEncoder().encode(text).length;
  if (textBytes > ATTACH_LIMITS.documentTextBytes) return `${name} holds ${fmtBytes(textBytes)} of text; the limit is ${fmtBytes(ATTACH_LIMITS.documentTextBytes)}.`;
  const original = binaryFile(name, new Uint8Array(await f.arrayBuffer()), MIME[kind]);
  return { name, text, bytes: f.size, kind, original: { dataBase64: original.dataBase64!, mimeType: MIME[kind] } };
}

/** Read picked or dropped files. Each one either comes back readable or is named with why it was left out. */
export async function readAttachments(files: ArrayLike<File>): Promise<{ files: AttachedFile[]; problems: string[] }> {
  const out: AttachedFile[] = []; const problems: string[] = [];
  for (const f of Array.from(files)) {
    const name = attachName(f.name);
    const problem = attachProblem(name, f.size);
    if (problem) { problems.push(problem); continue; }
    const kind = kindOf(name)!;
    if (kind === 'image') { const o = binaryFile(name, new Uint8Array(await f.arrayBuffer()), imageMime(name)); out.push({ name, text: '', bytes: f.size, kind, original: { dataBase64: o.dataBase64!, mimeType: imageMime(name) } }); continue; }
    if (kind !== 'text') { const r = await readDocument(f, name, kind); if (typeof r === 'string') problems.push(r); else out.push(r); continue; }
    const text = typeof f.text === 'function' ? await f.text() : await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result ?? '')); r.onerror = () => rej(r.error); r.readAsText(f); });
    if (text.includes('\u0000')) { problems.push(`${name} looks like a binary file, not text. ${ATTACH_LIMITS_TEXT}`); continue; }
    out.push({ name, text, bytes: new TextEncoder().encode(text).length, kind: 'text' });
  }
  return { files: out, problems };
}

/** The job files one attachment becomes: the text the crew reads, and for a PDF or Word file its original too. */
export function jobFilesOf(f: AttachedFile): Array<ExecutionFile & { role: JobFileRole }> {
  const kind = f.kind ?? kindOf(f.name) ?? 'text';
  if (kind === 'image' && f.original) return [{ name: f.name, text: '', encoding: 'base64', dataBase64: f.original.dataBase64, mimeType: f.original.mimeType, role: 'input' }];
  if (kind === 'text' || !f.original) return [{ name: kind === 'text' ? f.name : readAsName({ name: f.name, kind }), text: f.text, role: 'input' }];
  return [
    { name: readAsName({ name: f.name, kind }), text: f.text, role: 'input' },
    { name: f.name, text: '', encoding: 'base64', dataBase64: f.original.dataBase64, mimeType: f.original.mimeType, role: 'input' },
  ];
}

/** The record shown on the job (and to the Lead before Go): name, type, size, never content. */
export function recordOf(f: AttachedFile, from: JobAttachment['from'], addedAt: number, sha256 = ''): JobAttachment {
  const kind = f.kind ?? kindOf(f.name) ?? 'text';
  return { name: f.name, bytes: f.bytes, type: typeOf(f.name), sha256, addedAt, from, state: 'held', ...(kind === 'image' ? { kind } : kind !== 'text' ? { kind, readAs: readAsName({ name: f.name, kind }) } : {}) };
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

async function readHeld(jobId: string): Promise<AttachedFile[]> {
  const raw = await idbGet(heldKey(jobId));
  if (typeof raw !== 'string' || !raw) return [];
  try { return JSON.parse(raw) as AttachedFile[]; } catch { return []; }
}

/** The records for files about to be attached. Computed first so the job shows them before the bytes are saved. */
export async function attachmentRecords(files: readonly AttachedFile[], from: JobAttachment['from'], at = Date.now()): Promise<JobAttachment[]> {
  return Promise.all(files.map(async f => recordOf(f, from, at, await sha256Hex(f.original ? Uint8Array.from(atob(f.original.dataBase64), c => c.charCodeAt(0)) : f.text))));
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
      await idbPutStrict(heldKey(jobId), JSON.stringify([...prior, ...accepted]));
    } else {
      for (const f of accepted) for (const jf of jobFilesOf(f)) await putJobFile(jobId, jf);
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
    for (const jf of jobFilesOf(f)) await putJobFile(jobId, jf);
    released.push(f.name);
  }
  await idbDelete(heldKey(jobId));
  if (released.length) {
    const at = Date.now(); const done = new Set(released);
    store.patch(jobId, j => ({ attachments: (j.attachments ?? []).map(a => done.has(a.name) && a.state === 'held' ? { ...a, state: 'readable' as const, releasedAt: at } : a) }));
  }
  return released;
}

/** The files still held for Go, contents and all: what the "What do you want?" box shows when a draft goes back to it. */
export async function heldFiles(job: Pick<HubJob, 'id' | 'attachments'>): Promise<AttachedFile[]> {
  const waiting = new Set(liveAttachments(job).filter(a => a.state === 'held').map(a => a.name));
  return waiting.size ? (await readHeld(job.id)).filter(f => waiting.has(f.name)) : [];
}

/** Are any files held for Go? */
export const hasHeldFiles = (job: Pick<HubJob, 'attachments'> | undefined): boolean => liveAttachments(job).some(a => a.state === 'held');

/** Remove a file that is still held (never one the crew may already have read). */
export async function removeHeldFile(store: ThreadStore, jobId: string, name: string): Promise<boolean> {
  const a = liveAttachments(store.get(jobId)).find(x => x.name === name);
  if (!a || a.state !== 'held') return false;
  await idbPutStrict(heldKey(jobId), JSON.stringify((await readHeld(jobId)).filter(f => f.name !== name)));
  /* v6.8.8 Gate 0 (issue 43) — the brief recorded the box's files at Start (`brief.attached`, what the Lead and the thread
     read) and built the job's goal from it (the thread's Brief, what the crew reads). Removing a held file dropped it from
     the job's files but not from the brief or the goal, so its name stayed in both. */
  store.patch(jobId, j => {
    const attachments = (j.attachments ?? []).filter(x => x.name !== name);
    /* v6.8.8.12 s1: a job set up by hand has no brief; its goal carries the same sentence (hubNewJob.ts goalWithAttached). */
    if (!j.brief?.attached) {
      const was = attachedOf(j.attachments ?? []), now = attachedOf(attachments), line = was ? attachedLine(was) : '';
      const swapped = (text: string) => (line && text.includes(line) ? (now ? text.replace(line, attachedLine(now)) : text.replace(`\n\n${line}`, '').replace(line, '').trim()) : text);
      // The success criteria were written for this same goal, so they follow it (as in the brief's branch below).
      const own = j.acceptanceContract && !j.acceptanceContract.approvedAt && j.acceptanceContract.goal === j.goal ? { acceptanceContract: { ...j.acceptanceContract, goal: swapped(j.acceptanceContract.goal) } } : {};
      return { attachments, goal: swapped(j.goal), ...own };
    }
    const attached = withoutAttached(j.brief.attached, name);
    /* Only the attached-files sentence changes, where it stands (the Lead may have revised the rest of the goal). The
       success criteria carry the goal they were written for; when that was this same goal, the same sentence changes
       there too, so removing a file never reads as a different goal (the criteria themselves are untouched; a held
       file exists only before Go, so nothing approved changes). */
    const oldLine = attachedLine(j.brief.attached), newLine = attached ? attachedLine(attached) : '';
    const swap = (text: string) => !text.includes(oldLine) ? text : newLine ? text.replace(oldLine, newLine) : text.replace(`\n\n${oldLine}`, '').replace(oldLine, '').trim();
    const contract = j.acceptanceContract && !j.acceptanceContract.approvedAt && j.acceptanceContract.goal === j.goal ? { acceptanceContract: { ...j.acceptanceContract, goal: swap(j.acceptanceContract.goal) } } : {};
    return { attachments, brief: { ...j.brief, attached }, goal: swap(j.goal), ...contract };
  });
  return true;
}

/** The same record as `briefAttached`, from what a job already holds. */
export function attachedOf(attachments: readonly JobAttachment[]): HubBrief['attached'] {
  const live = attachments.filter(a => !a.error);
  return live.length ? { count: live.length, bytes: live.reduce((n, a) => n + a.bytes, 0), files: live.map(a => ({ name: a.name, type: a.type, bytes: a.bytes, ...(a.readAs ? { readAs: a.readAs } : {}) })) } : undefined;
}
/** A discarded draft's held bytes go with it. */
export const dropHeldFiles = (jobId: string): Promise<void> => idbDelete(heldKey(jobId)).then(() => undefined);

/** The brief's attached-files record without one file (by its name as attached); undefined when none is left. */
export function withoutAttached(a: NonNullable<HubBrief['attached']>, name: string): HubBrief['attached'] {
  if (!a.files) return a;   // a record with no names cannot say which file went
  const files = a.files.filter(f => f.name !== name);
  if (files.length === a.files.length) return a;
  if (!files.length) return undefined;
  return { count: files.length, bytes: files.reduce((n, f) => n + f.bytes, 0), files };
}

/** What the Lead's planning turn is told (Ty, 2026-11-19): each file's name, type and size, never its content. */
export function briefAttached(files: readonly AttachedFile[]): { count: number; bytes: number; files: Array<{ name: string; type: string; bytes: number; readAs?: string }> } | undefined {
  if (!files.length) return undefined;
  return { count: files.length, bytes: files.reduce((n, f) => n + f.bytes, 0), files: files.map(f => { const r = recordOf(f, 'box', 0); return { name: r.name, type: r.type, bytes: r.bytes, ...(r.readAs ? { readAs: r.readAs } : {}) }; }) };
}

/** The plan check's line: what the crew may read. Null when nothing was attached and no procedure was chosen. */
export function readsLine(job: Pick<HubJob, 'attachments'>, procedure?: string): PlanCheckLine | null {
  const live = liveAttachments(job);
  const proc = procedure;
  if (!live.length && !proc) return null;
  const held = live.some(a => a.state === 'held');
  return {
    id: 'reads', ok: true,
    text: `The crew may read ${[live.length ? `${live.length === 1 ? 'the file' : `${live.length} files`} you attached` : '', proc ? `the saved procedure “${proc}”` : ''].filter(Boolean).join(' and ')}${held ? `. ${live.length === 1 ? 'Its contents stay' : 'Their contents stay'} on this Mac until you press Go` : ''}`,
    details: [...live.map(a => `${a.name} · ${a.type} · ${fmtBytes(a.bytes)}${a.readAs ? ` · the crew reads its text as ${a.readAs}` : ''}${a.state === 'held' ? ' · held on this Mac' : ''}`), ...(proc ? [`procedures/${proc}/SKILL.md`] : [])],
  };
}
