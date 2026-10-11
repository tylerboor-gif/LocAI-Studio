import { recordDiagnostic } from './diagnostics';
import { listJobFiles, putJobFile, type JobFile } from './jobFiles';

export interface WorkspaceFile {
  path: string;
  text: string;
}

export function normalizeWorkspacePath(input: string): string | null {
  const raw = input.replace(/\\/g, '/').trim();
  if (!raw || raw.startsWith('/') || raw.includes(':')) return null;
  const parts: string[] = [];
  for (const part of raw.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') return null;
    parts.push(part);
  }
  return parts.join('/');
}

export function assertContainedPath(path: string): string {
  const normalized = normalizeWorkspacePath(path);
  if (!normalized) {
    recordDiagnostic({
      severity: 'error',
      category: 'workspace',
      authority: 'contained-workspace',
      evidence: [{ kind: 'path', detail: path, at: Date.now() }],
      confidence: 'high',
      source: 'containment',
      message: `Blocked path outside workspace: ${path}`,
    });
    throw new Error(`Workspace path rejected: ${path}`);
  }
  return normalized;
}

export async function readWorkspaceFile(jobId: string, path: string): Promise<WorkspaceFile | undefined> {
  const normalized = assertContainedPath(path);
  const files = await listJobFiles(jobId);
  const hit = files.find(f => f.name === normalized);
  return hit ? { path: hit.name, text: hit.text } : undefined;
}

export async function writeWorkspaceFile(jobId: string, path: string, text: string): Promise<JobFile[]> {
  const normalized = assertContainedPath(path);
  return putJobFile(jobId, { name: normalized, text, role: 'working' });
}

export function workspaceDiff(before: Record<string, string>, after: Record<string, string>): { path: string; kind: 'add' | 'delete' | 'edit'; before?: string; after?: string }[] {
  const paths = new Set([...Object.keys(before), ...Object.keys(after)]);
  const out: { path: string; kind: 'add' | 'delete' | 'edit'; before?: string; after?: string }[] = [];
  for (const path of [...paths].sort()) {
    if (!(path in before)) out.push({ path, kind: 'add', after: after[path] });
    else if (!(path in after)) out.push({ path, kind: 'delete', before: before[path] });
    else if (before[path] !== after[path]) out.push({ path, kind: 'edit', before: before[path], after: after[path] });
  }
  return out;
}

export type ContainedCheck =
  | { kind: 'file-exists'; path: string }
  | { kind: 'contains'; path: string; text: string }
  | { kind: 'not-contains'; path: string; text: string };

export function runContainedChecks(files: Record<string, string>, checks: ContainedCheck[]): { kind: string; passed: boolean; detail: string }[] {
  return checks.map(check => {
    if (check.kind === 'file-exists') {
      const passed = check.path in files;
      return { kind: check.kind, passed, detail: passed ? `${check.path} exists` : `${check.path} missing` };
    }
    const body = files[check.path] ?? '';
    const has = body.includes(check.text);
    if (check.kind === 'contains') return { kind: check.kind, passed: has, detail: has ? `found ${JSON.stringify(check.text)}` : `missing ${JSON.stringify(check.text)}` };
    return { kind: check.kind, passed: !has, detail: !has ? `absent ${JSON.stringify(check.text)}` : `still contains ${JSON.stringify(check.text)}` };
  });
}
