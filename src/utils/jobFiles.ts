import { fileBytes, safeExecutionPath, type ExecutionFile } from './executionFiles';
import { idbGet, idbPutStrict, idbDelete } from './idb';

export type JobFileRole = 'input' | 'working' | 'generated' | 'manifest' | 'check' | 'memory';

export interface JobFile extends ExecutionFile {
  name: string;
  text: string;
  role: JobFileRole;
  updatedAt: number;
}

const prefix = (jobId: string) => `hub:job-files:${jobId}`;

/* v6.6.6.9 reissue A6 — a synchronous VIEW of the last-known Job Files, so safe
   diagnostics can state file authority without a second async path. Updated
   only by list/put (I/O events), never by a render. */
const peekCache = new Map<string, Array<{ name: string; bytes: number; role: JobFileRole; updatedAt: number }>>();
const remember = (jobId: string, files: JobFile[]) => peekCache.set(jobId, files.map(f => ({ name: f.name, bytes: fileBytes(f).byteLength, role: f.role, updatedAt: f.updatedAt })));
export function peekJobFiles(jobId: string): Array<{ name: string; bytes: number; role: JobFileRole; updatedAt: number }> | undefined { return peekCache.get(jobId); }

export async function listJobFiles(jobId: string): Promise<JobFile[]> {
  const raw = await idbGet(prefix(jobId));
  if (typeof raw !== 'string' || !raw) { remember(jobId, []); return []; }
  try { const files = JSON.parse(raw) as JobFile[]; remember(jobId, files); return files; } catch { return []; }
}

export async function putJobFile(jobId: string, file: ExecutionFile & { role?: JobFileRole }): Promise<JobFile[]> {
  const files = await listJobFiles(jobId);
  safeExecutionPath(file.name);
  const next: JobFile = { ...file, role: file.role ?? 'working', updatedAt: Date.now() };
  const idx = files.findIndex(f => f.name === file.name);
  if (idx < 0) files.push(next); else files[idx] = next;
  await idbPutStrict(prefix(jobId), JSON.stringify(files));
  remember(jobId, files);
  return files;
}

export async function appendJobMemory(jobId: string, note: string): Promise<void> {
  const existing = (await listJobFiles(jobId)).find(f => f.name === 'RUN_MEMORY.md');
  const text = `${existing?.text ?? ''}${existing?.text ? '\n' : ''}- ${new Date().toISOString()} ${note}\n`;
  await putJobFile(jobId, { name: 'RUN_MEMORY.md', text, role: 'memory' });
}

/** v6.6.6.4 Gate C — remove a never-run draft's own workspace files. Nothing else. */
export async function deleteJobFiles(jobId: string): Promise<void> {
  await idbDelete(prefix(jobId));
}
