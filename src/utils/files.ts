// xAI Files API client (via the /v1 Vite proxy → api.x.ai).
// Covers: list, delete, upload, download-as-blob, and public-URL create/revoke.
// All destructive actions (delete file, revoke URL) are surfaced in the UI behind
// an explicit confirm — this module just performs the request.
//
// Docs: https://docs.x.ai/developers/files  ·  .../files/public-urls

export const DEFAULT_PUBLIC_URL_EXPIRY_SECONDS = 3600; // 1 hour — app default per spec
export const MIN_PUBLIC_URL_EXPIRY_SECONDS = 3600;      // xAI floor: 1 hour
export const MAX_PUBLIC_URL_EXPIRY_SECONDS = 2592000;   // xAI ceiling: 30 days
export const REFERENCE_CACHE_TTL_SECONDS = MAX_PUBLIC_URL_EXPIRY_SECONDS;
export const FILE_EXPIRY_SAFETY_MS = 5 * 60 * 1000;

// Content types eligible for public URLs (xAI restriction)
export const PUBLIC_ELIGIBLE_TYPES = ['image/png', 'image/jpeg', 'video/mp4', 'application/pdf'];
export const MAX_PUBLIC_FILE_BYTES = 50 * 1024 * 1024; // 50 MiB

export interface XaiFile {
  id: string;
  filename?: string;
  bytes?: number;
  size?: number;
  created_at?: number;
  content_type?: string;
  mime_type?: string;
  public_url?: string | null;
  public_url_expires_at?: number | null;
  expires_at?: number | string | null;
}

interface ListResponse {
  data?: XaiFile[];
  files?: XaiFile[];
  pagination_token?: string;
}

async function fetchFilesPage(
  apiKey: string,
  opts: { limit: number; order: 'asc' | 'desc'; sortBy: 'created_at' | 'filename' | 'size'; filter?: string; paginationToken?: string },
): Promise<ListResponse> {
  const params = new URLSearchParams();
  params.set('limit', String(opts.limit));
  params.set('order', opts.order);
  params.set('sort_by', opts.sortBy);
  if (opts.filter) params.set('filter', opts.filter);
  if (opts.paginationToken) params.set('pagination_token', opts.paginationToken);
  const res = await fetch(`/v1/files?${params.toString()}`, { headers: authHeaders(apiKey) });
  if (!res.ok) throw new Error(await readError(res, 'Failed to list files'));
  return JSON.parse(await res.text()) as ListResponse;
}

function authHeaders(apiKey: string): HeadersInit {
  return { Authorization: `Bearer ${apiKey}` };
}

async function readError(res: Response, fallback: string): Promise<string> {
  const t = await res.text();
  try {
    const p = JSON.parse(t) as { error?: { message?: string }; message?: string };
    return p.error?.message ?? p.message ?? `${fallback} (${res.status})`;
  } catch {
    return t.trim() ? `${fallback} (${res.status}): ${t.slice(0, 200)}` : `${fallback} (${res.status})`;
  }
}

// List files. sortBy: created_at | filename | size. order: asc | desc.
export async function listFiles(
  apiKey: string,
  opts: { limit?: number; order?: 'asc' | 'desc'; sortBy?: 'created_at' | 'filename' | 'size'; filter?: string } = {}
): Promise<XaiFile[]> {
  const data = await fetchFilesPage(apiKey, {
    limit: Math.min(100, Math.max(1, opts.limit ?? 100)),
    order: opts.order ?? 'desc', sortBy: opts.sortBy ?? 'created_at', filter: opts.filter,
  });
  return data.data ?? data.files ?? [];
}

/** Walks every server page. Reference reconciliation must not call the first
 *  100 files "all files" and invalidate an older but still-live cache entry. */
export async function listAllFiles(
  apiKey: string,
  opts: { order?: 'asc' | 'desc'; sortBy?: 'created_at' | 'filename' | 'size'; filter?: string } = {},
): Promise<XaiFile[]> {
  const all: XaiFile[] = [];
  const seenTokens = new Set<string>();
  let paginationToken: string | undefined;
  for (;;) {
    const page = await fetchFilesPage(apiKey, {
      limit: 100, order: opts.order ?? 'desc', sortBy: opts.sortBy ?? 'created_at',
      filter: opts.filter, paginationToken,
    });
    const files = page.data ?? page.files ?? [];
    all.push(...files);
    if (files.length < 100 || !page.pagination_token) break;
    if (seenTokens.has(page.pagination_token)) throw new Error('xAI Files returned a repeated pagination token.');
    seenTokens.add(page.pagination_token);
    paginationToken = page.pagination_token;
  }
  return all;
}

// Delete a file by ID. Also auto-revokes any public URL on that file (xAI behavior).
export async function deleteFile(apiKey: string, fileId: string): Promise<void> {
  const res = await fetch(`/v1/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: authHeaders(apiKey),
  });
  if (!res.ok) throw new Error(await readError(res, 'Failed to delete file'));
}

// Upload a file (multipart). purpose defaults to 'assistants'. Optional TTL via expiresAfter.
export async function uploadFile(
  apiKey: string,
  file: File,
  opts: { purpose?: string; expiresAfter?: number } = {}
): Promise<XaiFile> {
  const form = new FormData();
  // xAI rejects TTL uploads when expires_after follows the file part.
  // Keep both scalar fields before the file; multipart order is contractual.
  if (opts.expiresAfter) form.append('expires_after', String(opts.expiresAfter));
  form.append('purpose', opts.purpose ?? 'assistants');
  form.append('file', file);

  const res = await fetch('/v1/files', {
    method: 'POST',
    headers: authHeaders(apiKey), // do NOT set Content-Type; browser sets multipart boundary
    body: form,
  });
  if (!res.ok) throw new Error(await readError(res, 'Failed to upload file'));
  return JSON.parse(await res.text()) as XaiFile;
}

// Fetch a private file's bytes (authenticated) as an object URL for preview/download.
export async function fetchFileObjectUrl(apiKey: string, fileId: string): Promise<string> {
  const res = await fetch(`/v1/files/${encodeURIComponent(fileId)}/content`, { headers: authHeaders(apiKey) });
  if (!res.ok) throw new Error(await readError(res, 'Failed to fetch file content'));
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

// Create (or update expiry on) a public URL. expiresAfter in seconds (1h–30d).
// Idempotent: same file returns the same URL; a different expiresAfter updates it in place.
export async function createPublicUrl(
  apiKey: string,
  fileId: string,
  expiresAfter: number = DEFAULT_PUBLIC_URL_EXPIRY_SECONDS
): Promise<{ public_url: string; expires_at?: number }> {
  const clamped = Math.min(MAX_PUBLIC_URL_EXPIRY_SECONDS, Math.max(MIN_PUBLIC_URL_EXPIRY_SECONDS, Math.round(expiresAfter)));
  const res = await fetch(`/v1/files/${encodeURIComponent(fileId)}/public-url`, {
    method: 'POST',
    headers: { ...authHeaders(apiKey), 'Content-Type': 'application/json' },
    body: JSON.stringify({ expires_after: clamped }),
  });
  if (!res.ok) throw new Error(await readError(res, 'Failed to create public URL'));
  return JSON.parse(await res.text()) as { public_url: string; expires_at?: number };
}

// Revoke a file's public URL. Idempotent and safe on files without one.
export async function revokePublicUrl(apiKey: string, fileId: string): Promise<void> {
  const res = await fetch(`/v1/files/${encodeURIComponent(fileId)}/public-url/revoke`, {
    method: 'POST',
    headers: authHeaders(apiKey),
  });
  if (!res.ok) throw new Error(await readError(res, 'Failed to revoke public URL'));
}

export function fileBytes(f: XaiFile): number {
  return f.bytes ?? f.size ?? 0;
}
export function fileType(f: XaiFile): string {
  return f.content_type ?? f.mime_type ?? '';
}
export function isPublicEligible(f: XaiFile): boolean {
  const t = fileType(f);
  return (!t || PUBLIC_ELIGIBLE_TYPES.includes(t)) && fileBytes(f) <= MAX_PUBLIC_FILE_BYTES;
}

export function normalizeFileExpiry(value: XaiFile['expires_at'] | number | undefined): number | undefined {
  if (value == null || value === '') return undefined;
  const numeric = typeof value === 'number' ? value : Number(value);
  if (Number.isFinite(numeric)) return numeric < 1_000_000_000_000 ? numeric * 1000 : numeric;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

export interface RemoteCacheMember {
  fileId?: string | null;
  uploadedAt?: number;
  fileExpiresAt?: number;
}

export function remoteFileIsFresh(member: RemoteCacheMember, now = Date.now()): boolean {
  return !!member.fileId && (!member.fileExpiresAt || member.fileExpiresAt > now + FILE_EXPIRY_SAFETY_MS);
}

/** Pure reconciliation used by Reference Sets and deterministic tests. */
export function reconcileRemoteMembers<T extends RemoteCacheMember>(
  members: T[], files: XaiFile[], now = Date.now(),
): { members: T[]; missing: string[]; expired: string[]; changed: boolean } {
  const live = new Map(files.map(file => [file.id, file]));
  const missing: string[] = [];
  const expired: string[] = [];
  let changed = false;
  const next = members.map(member => {
    if (!member.fileId) return member;
    const remote = live.get(member.fileId);
    const expiresAt = normalizeFileExpiry(remote?.expires_at) ?? member.fileExpiresAt;
    const stale = !!expiresAt && expiresAt <= now + FILE_EXPIRY_SAFETY_MS;
    if (!remote || stale) {
      (stale ? expired : missing).push(member.fileId);
      changed = true;
      return { ...member, fileId: undefined, uploadedAt: undefined, fileExpiresAt: undefined };
    }
    if (expiresAt !== member.fileExpiresAt) {
      changed = true;
      return { ...member, fileExpiresAt: expiresAt };
    }
    return member;
  });
  return { members: next, missing, expired, changed };
}
