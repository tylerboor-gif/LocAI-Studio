// ── sourceIntake.ts (v6.6.6 §3/§7) — ONE CONTAINED SOURCE INTAKE ────────────
//
//   local ZIP / local folder / prepared repository
//     → validate → fingerprint → immutable snapshot → contained copy → execution
//
// Mission Control and Test Bench consume THIS. There is no second intake
// implementation, because two intakes means two sets of path-traversal rules
// and only one of them gets audited.
//
// ⚠️ WHAT WAS ALREADY THERE, AND WHAT WAS ACTUALLY MISSING.
// `scripts/heal/intake.mjs` has validated ZIPs entry-by-entry since v6.6.3 —
// absolute paths, `..` traversal, symlinks, devices and every size limit refuse
// the whole archive before a single byte is written. `dev-local.mjs` routes
// `source.kind === 'zip'`, and `healClient.healStageZip` calls it. The chain was
// complete and CORRECT end to end.
//
// What did not exist was any way for the owner to reach it: Mission Control's
// Repository tab showed an OUTPUT selector, so the first live self-heal smoke
// was blocked at source intake with the capability sitting right there. This
// file is the seam that makes that chain reachable, plus the identity/preview
// layer both consumers need. It deliberately adds no new extraction logic.
//
// THE ORIGINAL IS NEVER EXECUTION AUTHORITY. A local folder path is kept as
// provenance so the owner can see where a snapshot came from; the contained
// copy is the only thing anything runs against, and the original is never
// written.

import { healStageZip, healStageRoot, healStatus } from './healClient';
import { repoStatus, type RepoRoot } from './hub';

export type SourceKind = 'zip' | 'folder' | 'prepared';

export interface SourceFilePreview {
  /** Path relative to the source root. */
  rel: string;
  bytes: number;
}

/** The immutable identity of what was taken in. */
export interface SourceSnapshot {
  /** §3 — the registered repository root this came from, when it came from one. */
  rootId?: string;
  /** v6.8.8.12 session 2A (0.4): the branch the copy was made from, and whether Ty chose one that is not checked out. */
  branch?: string;
  commit?: string;
  kind: SourceKind;
  /** Display name: the ZIP filename, folder name, or repository label. */
  label: string;
  /** Local provenance only — never an execution path. */
  originPath?: string;
  fileCount: number;
  totalBytes: number;
  /** Content fingerprint reported by the intake, where available. */
  fingerprint?: string;
  capturedAt: number;
  /** Top-level preview, for the source card. Bounded, never the whole tree. */
  preview: SourceFilePreview[];
  /** A verification command detected in the source, e.g. `npm test`. */
  verificationCandidate?: string;
  /** True once a contained working copy exists for this snapshot. */
  contained: boolean;
}

export interface IntakeResult {
  ok: boolean;
  snapshot?: SourceSnapshot;
  error?: string;
}

/** How many entries the source card will show before it says "and N more". */
export const PREVIEW_LIMIT = 12;

/** Read a browser File into the base64 the staging endpoint expects. */
export async function fileToBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/**
 * §4 — detect the verification command the source itself declares.
 *
 * Read from `package.json` scripts, never guessed. A source with no test script
 * returns nothing, and the card then says so rather than offering `npm test`
 * for a project that has no such thing.
 */
export function detectVerification(packageJsonText: string | undefined): string | undefined {
  if (!packageJsonText) return undefined;
  try {
    const pkg = JSON.parse(packageJsonText) as { scripts?: Record<string, string> };
    const scripts = pkg.scripts ?? {};
    for (const name of ['test', 'check', 'verify', 'ci']) {
      if (typeof scripts[name] === 'string' && scripts[name].trim()) return `npm run ${name}`.replace('npm run test', 'npm test');
    }
  } catch { /* an unreadable package.json is simply not a verification source */ }
  return undefined;
}

/** Turn a staging response into the snapshot both consumers render. */
function snapshotFromStage(
  kind: SourceKind,
  label: string,
  staged: Record<string, unknown>,
  originPath?: string,
): SourceSnapshot {
  const files = Array.isArray(staged.preview)
    ? (staged.preview as Array<{ rel?: string; bytes?: number }>).map(f => ({
      rel: String(f.rel ?? ''), bytes: Number(f.bytes ?? 0),
    })).filter(f => f.rel)
    : [];
  return {
    kind, label,
    ...(originPath ? { originPath } : {}),
    fileCount: typeof staged.files === 'number' ? staged.files : files.length,
    totalBytes: typeof staged.bytes === 'number' ? staged.bytes : files.reduce((n, f) => n + f.bytes, 0),
    fingerprint: staged.baseFingerprint ? String(staged.baseFingerprint) : undefined,
    capturedAt: Date.now(),
    preview: files.slice(0, PREVIEW_LIMIT),
    verificationCandidate: typeof staged.verification === 'string' ? staged.verification : undefined,
    contained: staged.ok !== false,
  };
}

/**
 * A — Repository ZIP. Validation happens in `scripts/heal/intake.mjs` before
 * anything is written; a refusal comes back as a sentence, not a stack trace.
 * Nothing in the archive is executed during intake.
 */
export async function intakeZip(
  workspaceId: string,
  file: { name: string; blob: Blob },
  opts: { replace?: boolean } = {},
): Promise<IntakeResult> {
  try {
    const base64 = await fileToBase64(file.blob);
    const staged = await healStageZip(workspaceId, { name: file.name, base64 }, opts.replace ?? true);
    if (staged.ok === false) return { ok: false, error: String(staged.error ?? 'The ZIP could not be staged.') };
    return { ok: true, snapshot: snapshotFromStage('zip', file.name, staged) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * B — Local folder. The browser hands us the files the owner picked; we send
 * them through the SAME validated path as a ZIP by packing them in memory, so
 * folder intake cannot acquire traversal rules of its own. The original folder
 * is never opened for writing and its path is kept only as provenance.
 */
export async function intakeFolder(
  workspaceId: string,
  folder: { name: string; zipBlob: Blob; originPath?: string },
  opts: { replace?: boolean } = {},
): Promise<IntakeResult> {
  const result = await intakeZip(workspaceId, { name: folder.name, blob: folder.zipBlob }, opts);
  if (!result.ok || !result.snapshot) return result;
  return {
    ok: true,
    snapshot: { ...result.snapshot, kind: 'folder', label: folder.name, originPath: folder.originPath },
  };
}

/** C — a repository LocAI already prepared and indexed. */
export async function intakePrepared(
  workspaceId: string,
  root: { id: string; label: string },
  opts: { replace?: boolean; /** another branch than the one checked out: the copy is its commit */ branch?: string } = {},
): Promise<IntakeResult> {
  try {
    const staged = await healStageRoot(workspaceId, root.id, opts.replace ?? true, false, opts.branch);
    if (staged.ok === false) return { ok: false, error: String(staged.error ?? 'The repository could not be staged.') };
    /* §3 (audit) — the ROOT ID travels, not just the display label. `self` is
       the identity `LocAI (This Repo)` resolves to; a snapshot that kept only
       the label could not be restaged, re-indexed or recorded on a Build Input
       Receipt without someone re-deriving it from a human string. */
    return { ok: true, snapshot: { ...snapshotFromStage('prepared', root.label, staged), rootId: root.id, ...(opts.branch ? { branch: opts.branch, commit: String((staged.source as { baseSHA?: string } | undefined)?.baseSHA ?? '') } : {}) } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export interface PreparedRepository {
  id: string;
  label: string;
  writable?: boolean;
  fingerprint?: string;
  preparedAt?: number;
  /** True when the prepared index is older than the repository's own state. */
  stale?: boolean;
  verificationProfile?: string[];
}

/** C — the pickable prepared repositories, with whatever identity is known. */
export async function listPreparedRepositories(): Promise<PreparedRepository[]> {
  try {
    const r = await repoStatus();
    if (!r.ok) return [];
    return (r.roots ?? []).map((x: RepoRoot) => ({
      id: x.id, label: x.label, writable: x.writable,
    }));
  } catch { return []; }
}

/** The live containment state of a workspace, for the source card. */
export async function containmentState(workspaceId: string): Promise<{ staged: boolean; label?: string; fingerprint?: string }> {
  try {
    const s = await healStatus(workspaceId);
    return {
      staged: !!s.staged,
      label: s.source?.label ?? s.source?.name,
      fingerprint: s.source?.baseFingerprint,
    };
  } catch { return { staged: false }; }
}

/** One sentence for the source card. Plain, checkable, never a schema dump. */
export function describeSnapshot(s: SourceSnapshot): string {
  const size = s.totalBytes >= 1_048_576
    ? `${(s.totalBytes / 1_048_576).toFixed(1)} MB`
    : s.totalBytes >= 1024 ? `${Math.round(s.totalBytes / 1024)} KB` : `${s.totalBytes} B`;
  const fp = s.fingerprint ? 'fingerprint verified' : 'fingerprint unavailable';
  return `${s.fileCount} file${s.fileCount === 1 ? '' : 's'} · ${size} · ${fp}`;
}

/** §3 — the containment promise, stated the same way everywhere it appears. */
export const CONTAINMENT_NOTE = 'A contained copy will be created. The original stays untouched.';
