// ── geminiFiles.ts (v6.7 · plan §10) — ONE AUTHORITY FOR GETTING A FILE TO GEMINI ─────────────────
//
// The v6.6.6.9 code had a narrow "Gemini video upload" that every page reached for. This replaces the concept with a shared file-input
// authority that DECIDES how a file travels — inline data, a Files-API upload, or a URI the caller explicitly supplied — instead of forcing
// everything through Google's Files API. It owns three things nobody else may scatter across pages:
//   1. the provider's numeric limits, as DATED capability metadata (not literals in pages);
//   2. the local-first EGRESS RECEIPT written for every remote upload (Gallery/Project/local bytes stay canonical);
//   3. bounded REUSE of a still-valid Google File within a session (no mandatory remote cache database).

const headers = (key: string) => ({ 'x-goog-api-key': key, 'Content-Type': 'application/json' });

/** PROVIDER capability — what Google documents. Not a product preference (see LOCAI_FILE_ROUTING below). */
export interface GeminiFileLimits {
  asOf: string; source: string;
  /** Largest payload Google accepts inline in a request. */
  inlineMaxBytes: number;
  /** Google's (lower) inline limit for PDFs. */
  pdfInlineMaxBytes: number;
  /** Files API per-file limit. */
  fileApiMaxBytes: number;
  /** Files API storage per project. */
  fileApiProjectStorageBytes: number;
  /** How long Google keeps an uploaded file. */
  fileApiRetentionHours: number;
}
export const GEMINI_FILE_LIMITS: GeminiFileLimits = {
  asOf: '2026-09-30',
  source: 'Google Gemini API file-input documentation (owner-verified against the current official page)',
  inlineMaxBytes: 100 * 1024 * 1024,
  pdfInlineMaxBytes: 50 * 1024 * 1024,
  fileApiMaxBytes: 2 * 1024 * 1024 * 1024,
  fileApiProjectStorageBytes: 20 * 1024 * 1024 * 1024,
  fileApiRetentionHours: 48,
};

/**
 * LocAI PRODUCT POLICY — deliberately separate from provider capability. Google would accept a larger inline payload; LocAI prefers to keep
 * request bodies modest and route anything above this threshold through the Files API. Changing it is a product decision, not a provider fact.
 */
export const LOCAI_FILE_ROUTING = {
  inlineThresholdBytes: 20 * 1024 * 1024,
  note: 'LocAI sends a file inline only up to this size even though the provider allows more; larger files travel by Files-API reference.',
} as const;

export type FileRoute = 'inline' | 'files-api' | 'supplied-uri' | 'too-large';
export interface FileRouteDecision { route: FileRoute; reason: string }

export function chooseFileRoute(i: { bytes: number; mime: string; suppliedUri?: string }, limits: GeminiFileLimits = GEMINI_FILE_LIMITS, policy: { inlineThresholdBytes: number } = LOCAI_FILE_ROUTING): FileRouteDecision {
  if (i.suppliedUri) return { route: 'supplied-uri', reason: 'the caller explicitly supplied a URI, so nothing is uploaded' };
  if (i.bytes > limits.fileApiMaxBytes) return { route: 'too-large', reason: `larger than the Files API per-file limit (${limits.fileApiMaxBytes} bytes)` };
  const mime = (i.mime || '').toLowerCase();
  // inline only when BOTH the provider allows it and LocAI's own routing policy prefers it
  const cap = Math.min(mime === 'application/pdf' ? limits.pdfInlineMaxBytes : limits.inlineMaxBytes, policy.inlineThresholdBytes);
  if ((mime.startsWith('image/') || mime.startsWith('audio/') || mime.startsWith('video/') || mime === 'application/pdf') && i.bytes <= cap) return { route: 'inline', reason: `small enough to send inline (≤ ${cap} bytes)` };
  return { route: 'files-api', reason: i.bytes > cap ? `above the inline threshold (${cap} bytes; provider allows ${mime === 'application/pdf' ? limits.pdfInlineMaxBytes : limits.inlineMaxBytes})` : 'not an inline-capable type' };
}

/** Written locally for EVERY remote upload. */
export interface EgressReceipt {
  localSource: string; mime: string; bytes: number; sha256: string;
  provider: 'google-gemini-files'; googleFileName: string; googleFileUri: string;
  uploadedAt: string; retentionHours: number; requiredBy: string;
  /** True when a later request reused this upload rather than sending the bytes again. */
  reusedBy?: number;
}

export interface PreparedFile {
  route: FileRoute; reason: string; mime: string;
  /** Interactions content block for this file. */
  part: { type: 'image' | 'audio' | 'video' | 'document'; mime_type: string; uri?: string; data?: string };
  receipt?: EgressReceipt; reused: boolean;
}

const EGRESS_LOG: EgressReceipt[] = [];
const SESSION_FILES = new Map<string, EgressReceipt>();   // `${sha256}:${mime}` → the live upload
const LOG_CAP = 200;
export function listEgressReceipts(): readonly EgressReceipt[] { return EGRESS_LOG; }
export function clearFileSession(): void { EGRESS_LOG.length = 0; SESSION_FILES.clear(); }

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const kindOf = (mime: string): 'image' | 'audio' | 'video' | 'document' =>
  mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'audio' : mime.startsWith('video/') ? 'video' : 'document';

const pause = (signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, 2000);
  const abort = () => { clearTimeout(timer); reject(new DOMException('Cancelled', 'AbortError')); };
  if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, { once: true });
});

/** The Files-API upload itself (resumable protocol). Returns Google's file name + URI once ACTIVE. */
async function uploadToFilesApi(key: string, file: File, signal?: AbortSignal): Promise<{ name: string; uri: string }> {
  const start = await fetch('/gemini/upload/v1beta/files', { method: 'POST', signal,
    headers: { ...headers(key), 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start', 'X-Goog-Upload-Header-Content-Length': String(file.size), 'X-Goog-Upload-Header-Content-Type': file.type },
    body: JSON.stringify({ file: { display_name: file.name } }) });
  if (!start.ok) throw new Error(`Google Files upload start failed (${start.status}).`);
  const remote = start.headers.get('x-goog-upload-url');
  if (!remote || !remote.startsWith('https://generativelanguage.googleapis.com/')) throw new Error('Google returned an unsupported upload URL.');
  const sent = await fetch(remote.replace('https://generativelanguage.googleapis.com', '/gemini'), { method: 'POST', signal,
    headers: { 'x-goog-api-key': key, 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' }, body: file });
  if (!sent.ok) throw new Error(`Google Files upload failed (${sent.status}).`);
  let data = await sent.json(); let f = data.file ?? data;
  for (let i = 0; i < 150 && f.state !== 'ACTIVE'; i++) {
    if (f.state === 'FAILED') throw new Error('Google could not process this file.');
    await pause(signal); const r = await fetch('/gemini/v1beta/' + f.name, { headers: headers(key), signal });
    if (!r.ok) throw new Error('Google Files processing lookup failed.'); data = await r.json(); f = data.file ?? data;
  }
  if (f.state !== 'ACTIVE' || !f.uri) throw new Error('Google file processing did not finish.');
  return { name: String(f.name ?? ''), uri: String(f.uri) };
}

export async function prepareGeminiFile(key: string, file: File, opts: {
  /** The feature that needs this file (recorded on the egress receipt). */
  feature: string;
  /** A stable local identity for the source (Gallery id, Project file path…). Defaults to the file name. */
  localSourceId?: string;
  suppliedUri?: string;
  /** Force a remote reference even for a small file (e.g. an API that only takes a URI). */
  requireRemote?: boolean;
  signal?: AbortSignal;
  now?: () => number;
  onReceipt?: (r: EgressReceipt) => void;
}): Promise<PreparedFile> {
  const now = opts.now ?? Date.now;
  const mime = file.type || 'application/octet-stream';
  const decision = chooseFileRoute({ bytes: file.size, mime, suppliedUri: opts.suppliedUri });
  if (decision.route === 'too-large') throw new Error(`This file is ${file.size} bytes — ${decision.reason}.`);
  if (decision.route === 'supplied-uri') return { ...decision, mime, part: { type: kindOf(mime), mime_type: mime, uri: opts.suppliedUri }, reused: false };
  const buf = await file.arrayBuffer();
  if (decision.route === 'inline' && !opts.requireRemote) return { ...decision, mime, part: { type: kindOf(mime), mime_type: mime, data: toBase64(buf) }, reused: false };

  const sha = await sha256Hex(buf);
  const key2 = `${sha}:${mime}`;
  const live = SESSION_FILES.get(key2);
  const retentionMs = GEMINI_FILE_LIMITS.fileApiRetentionHours * 3_600_000;
  // reuse only while comfortably inside Google's retention window (2h margin), never a stale reference
  if (live && now() < Date.parse(live.uploadedAt) + retentionMs - 2 * 3_600_000) {
    live.reusedBy = (live.reusedBy ?? 0) + 1;
    return { ...decision, mime, part: { type: kindOf(mime), mime_type: mime, uri: live.googleFileUri }, receipt: live, reused: true };
  }
  const up = await uploadToFilesApi(key, file, opts.signal);
  const receipt: EgressReceipt = {
    localSource: opts.localSourceId ?? file.name, mime, bytes: file.size, sha256: sha, provider: 'google-gemini-files',
    googleFileName: up.name, googleFileUri: up.uri, uploadedAt: new Date(now()).toISOString(), retentionHours: GEMINI_FILE_LIMITS.fileApiRetentionHours, requiredBy: opts.feature,
  };
  SESSION_FILES.set(key2, receipt);
  EGRESS_LOG.push(receipt); if (EGRESS_LOG.length > LOG_CAP) EGRESS_LOG.shift();
  opts.onReceipt?.(receipt);
  return { ...decision, mime, part: { type: kindOf(mime), mime_type: mime, uri: up.uri }, receipt, reused: false };
}
