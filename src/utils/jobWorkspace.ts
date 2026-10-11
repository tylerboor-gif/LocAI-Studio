// ── jobWorkspace.ts (v6.4.3 §24-§26/§28) — CLIENT SIDE OF THE JOB WORKSPACE ──
//
// Thin. Every rule that matters — realpath containment, the package-script
// allowlist, the daemon refusal, the timeout and process-tree kill — lives in
// `scripts/job-workspace.mjs`, on the Node side where it can actually be
// enforced. A browser-side check would be advice, not a boundary.
//
// This module's only job is to call that bridge and report what it said.

const BASE = '/launcher/workspace';

export interface WorkspaceRunResult {
  ok: boolean;
  script?: string;
  workspace?: string;
  exitCode?: number | null;
  timedOut?: boolean;
  cancelled?: boolean;
  ms?: number;
  output?: string;
  error?: string;
  /** Always 0: a local check calls no provider. */
  usd: number;
}

async function call<T>(path: string, init?: RequestInit): Promise<T & { ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${BASE}/${path}`, init);
    const body = await res.json().catch(() => ({})) as Record<string, unknown>;
    if (!res.ok) return { ok: false, error: String(body.error ?? `HTTP ${res.status}`) } as never;
    return body as never;
  } catch (e) {
    /* The launcher is only running under `npm run dev`. Saying so beats a bare
       "Failed to fetch", which reads as a code fault rather than a setup one. */
    return {
      ok: false,
      error: `The local launcher is not reachable. Job workspaces need it running (npm run dev). ${e instanceof Error ? e.message : ''}`.trim(),
    } as never;
  }
}

export const listWorkspaceFiles = (jobId: string, path = '.') =>
  call<{ files: Array<{ path: string; bytes: number }> }>(`list?jobId=${encodeURIComponent(jobId)}&path=${encodeURIComponent(path)}`);

export const readWorkspaceFile = (jobId: string, path: string) =>
  call<{ path: string; content: string }>(`read?jobId=${encodeURIComponent(jobId)}&path=${encodeURIComponent(path)}`);

const post = (action: string, body: Record<string, unknown>, signal?: AbortSignal) =>
  call<Record<string, unknown>>(action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  });

export const writeWorkspaceFile = (jobId: string, path: string, content: string) => post('write', { jobId, path, content });
export const deleteWorkspaceFile = (jobId: string, path: string) => post('delete', { jobId, path });
export const moveWorkspaceFile = (jobId: string, from: string, to: string) => post('move', { jobId, from, to });

/** Persist a decoded WAV as a generic job file. This never activates code work. */
export const materializeWorkspaceAudio = (jobId: string, body: { fileName: string; base64: string; clipSha256: string }) =>
  post('audio-materialize', { jobId, ...body }) as Promise<{ ok: boolean; path?: string; bytes?: number; sha256?: string; error?: string }>;

/** Run one allowlisted package script in the job's workspace. Always `$0`. */
export async function runWorkspaceScript(jobId: string, script: string, signal?: AbortSignal): Promise<WorkspaceRunResult> {
  const r = await post('run', { jobId, script }, signal) as unknown as WorkspaceRunResult;
  if (signal?.aborted) return { ...r, ok: false, cancelled: true, error: 'Verification cancelled.', usd: 0 };
  // `usd` is always 0 for a local check; the server says so and we do not override it.
  return { ...r, usd: r.usd ?? 0 };
}

/** Does a path exist in the workspace? Used by artifact-existence checks. */
export async function workspaceFileExists(jobId: string, path: string): Promise<boolean> {
  /* v6.4.3.2 (§2.10) — metadata, not content. Reading the file to learn whether
     it exists is expensive for a build artifact and wrong for one that is not
     valid UTF-8: a real binary would have reported "missing". */
  const r = await call<{ exists: boolean }>(`stat?jobId=${encodeURIComponent(jobId)}&path=${encodeURIComponent(path)}`);
  return r.ok === true && r.exists === true;
}
