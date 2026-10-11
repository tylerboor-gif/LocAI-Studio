import { listJobFiles } from './jobFiles';

/** Seams only. Never invents a Project. Caller must supply an existing project id. */
export async function jobFilesReadyToPromote(jobId: string): Promise<{ name: string; text: string }[]> {
  const files = await listJobFiles(jobId);
  return files.filter(f => f.role === 'generated' || f.role === 'working' || f.role === 'manifest').map(f => ({ name: f.name, text: f.text }));
}
