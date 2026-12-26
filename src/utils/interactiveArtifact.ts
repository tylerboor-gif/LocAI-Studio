// ── interactiveArtifact.ts (v6.5) — CANONICAL INTERACTIVE-WEB ARTIFACT ────────
// Extends the existing Project artifact registry. Bytes stay in Project files
// or the job workspace. This module is the contract: identity, manifest,
// revision, verification state, and a srcdoc the in-app viewer can launch
// without giving the artifact LocAI origin authority.

import type { ChatProject, ProjectArtifact } from './projectChat';
import { findLocalFile } from './localArtifactRef';
import { sealPage } from '../../scripts/remote/sealed-lockdown.mjs';

export const INTERACTIVE_WEB = 'interactive-web' as const;
export type ArtifactType = typeof INTERACTIVE_WEB;

export type ArtifactAcceptance = 'candidate' | 'accepted' | 'rejected';
/** v6.8.2.1 — `inconclusive`: checks RAN but could not reach a verdict (e.g. truncated evaluator). Distinct from `pending`
 *  (never ran) and `fail` (a real failure). */
export type ArtifactCheckState = 'pending' | 'checking' | 'pass' | 'fail' | 'inconclusive' | 'repair-requested' | 'repairing' | 'rechecking' | 'accepted' | 'blocked';
/** Implemented today. v6.6.6.6 Gate M: see artifactCapabilities.ts for reserved/unknown. */
export type ArtifactCapability = 'state.read' | 'state.write';

export interface InteractiveWebManifest {
  type: ArtifactType;
  title: string;
  entry: string;
  files: string[];
  revision: number;
  /** v6.6.6.3 — explicit, fail-closed host authority. v6.6.6.6 Gate M — may DECLARE reserved
   *  future capabilities (model.invoke, tool.invoke, file.read); declaring never activates them. */
  capabilities?: import('./artifactCapabilities').DeclarableCapability[];
  /** v6.6.6.8 AR2 — the parsed `locai.runtime.json` REQUEST saved with THIS exact revision (untrusted; re-evaluated per revision). */
  runtimeRequest?: import('./runtimeAuthority').RuntimeRequestManifest;
  runtimeManifestSha256?: string;
  /* v6.6.1 — lineage evidence, flat so the note stays one JSON object. */
  /** FNV-1a over the manifest files' names + bytes. A new revision needs a change. */
  contentHash?: string;
  /** Model V&V verdict attached to this lineage (never a deterministic claim). */
  vv?: 'pass' | 'concerns' | 'fail';
  vvModel?: string;
  vvTaskId?: string;
  /** When the owner explicitly accepted (the only writer of acceptance:accepted). */
  acceptedAt?: number;
  acceptedDespiteWarning?: boolean;
  /** v6.6.2 — this lineage revises an artifact of an earlier job. */
  derivedFrom?: string;
  derivedFromJobId?: string;
  /** v6.6.3.1 Gate H — legacy (pre-snapshot) revision sealing outcome. */
  sealStatus?: 'sealed' | 'unprovable' | 'no-evidence' | 'pending';
  sealedAt?: number;
}

export interface InteractiveArtifactRecord {
  id: string;
  projectId: string;
  jobId: string;
  taskId?: string;
  roleId?: string;
  model?: string;
  provider?: string;
  type: ArtifactType;
  title: string;
  entry: string;
  files: string[];
  revision: number;
  createdAt: number;
  verification: ArtifactCheckState;
  verifier?: string;
  verificationNotes?: string;
  acceptance: ArtifactAcceptance;
  spendUsd?: number;
  contentHash?: string;
  vv?: 'pass' | 'concerns' | 'fail';
  vvModel?: string;
  acceptedAt?: number;
  acceptedDespiteWarning?: boolean;
  derivedFrom?: string;
  derivedFromJobId?: string;
  sealStatus?: 'sealed' | 'unprovable' | 'no-evidence' | 'pending';
  sealedAt?: number;
}

const PREFIX = 'interactive-web:';

export function isInteractiveRef(ref: string): boolean {
  return ref.startsWith(PREFIX);
}

export function parseInteractiveRef(ref: string): { projectId: string; artifactId: string } | null {
  if (!ref.startsWith(PREFIX)) return null;
  const rest = ref.slice(PREFIX.length);
  const slash = rest.indexOf('/');
  if (slash < 0) return null;
  return { projectId: rest.slice(0, slash), artifactId: rest.slice(slash + 1) };
}

export function interactiveRef(projectId: string, artifactId: string): string {
  return `${PREFIX}${projectId}/${artifactId}`;
}

export function defaultManifest(title: string, files: string[], entry = 'index.html', revision = 1): InteractiveWebManifest {
  const unique = [...new Set(files.length ? files : [entry])];
  if (!unique.includes(entry)) unique.unshift(entry);
  return { type: INTERACTIVE_WEB, title, entry, files: unique, revision };
}

export function manifestFromNote(note: string | undefined): InteractiveWebManifest | null {
  if (!note) return null;
  const m = note.match(/manifest:(\{.*\})/);
  if (!m) return null;
  try {
    const parsed = JSON.parse(m[1]) as InteractiveWebManifest;
    if (parsed?.type !== INTERACTIVE_WEB || !parsed.entry) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function encodeManifestNote(base: string, manifest: InteractiveWebManifest): string {
  const cleaned = base.replace(/\s*manifest:\{[\s\S]*$/, '').trim();
  return `${cleaned}${cleaned ? ' · ' : ''}manifest:${JSON.stringify(manifest)}`;
}

export function filesForManifest(project: ChatProject, manifest: InteractiveWebManifest): import('./executionFiles').ExecutionFile[] {
  return manifest.files
    .map(name => findLocalFile(project.files, name))
    .filter((f): f is ChatProject['files'][number] => !!f)
    .map(f => ({ ...f, text: f.text ?? '' }));
}

/* v6.6.6.9 final recovery B1 — `form-action` does NOT fall back to default-src, so it is
   stated explicitly: JS submit handlers run (the sandbox allows forms) while native /
   external form submission (navigation egress) stays blocked. */
const CSP = "default-src 'none'; img-src data:; media-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'";

/** v6.6.6.9 final recovery B1 — THE artifact sandbox, shared by owner preview AND hidden verification.
    allow-forms lets local submit handlers fire (Chess "Move"); no allow-same-origin / top-navigation / popups. */
export const ARTIFACT_SANDBOX = 'allow-scripts allow-forms';
export const ARTIFACT_CSP = CSP;

/** Read one attribute from an opening tag (quoted, unquoted, or boolean). */
const attr = (tag: string, name: string): string | undefined => {
  const m = new RegExp(`\\s${name}(?=[\\s=/>])(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+)))?`, 'i').exec(tag);
  if (!m) return undefined;
  return m[1] ?? m[2] ?? m[3] ?? '';
};

/**
 * Build the sandboxed srcdoc.
 *
 * v6.6.1 — inlining must preserve load semantics. An inlined script is not a
 * deferred script: `<script defer src="app.js">` in <head> used to become a
 * plain inline <script> that ran before the DOM existed, so every
 * getElementById returned null and a correct artifact looked broken. Deferred
 * and async classic scripts now run where a deferred script would — after the
 * document is parsed. Module scripts keep `type="module"` (inline modules are
 * deferred by the platform). Only stylesheet <link>s are inlined.
 */
export function composeSrcdoc(files: import('./executionFiles').ExecutionFile[], entry = 'index.html'): string {
  const html = findLocalFile(files, entry)?.text ?? '';
  if (!html) return '<!doctype html><title>Missing entry</title><p>This artifact has no entry file.</p>';
  let doc = html.replace(/<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*>/gi, '');
  // Passive local image assets remain offline; scripts/network authority is unchanged.
  doc = doc.replace(/<img\b[^>]*>/gi, tag=>{const ref=attr(tag,'src');const file=ref ? findLocalFile(files,ref,entry) : undefined;if(!file || file.encoding!=='base64' || !/^image\/(?:png|jpeg|gif|webp|svg\+xml)$/.test(file.mimeType??''))return tag;return tag.replace(/(\ssrc\s*=\s*)(?:"[^"]*"|'[^']*'|[^\s>]+)/i, `$1"data:${file.mimeType};base64,${file.dataBase64}"`);});
  const deferred: string[] = [];
  doc = doc.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (whole, attrs: string, body: string) => {
    const tag = `<script${attrs}>`;
    const ref = attr(tag, 'src');
    if (ref === undefined) return whole;
    const file = findLocalFile(files, ref, entry);
    if (!file) return `<!-- unresolved script ${ref.replace(/--/g, '')} -->`;
    const code = file.text.replace(/<\/script/gi, '<\\/script');
    const type = attr(tag, 'type');
    const name = file.name.replace(/"/g, '');
    if (type && /module/i.test(type)) return `<script type="module" data-locai-inline="${name}">${code}</script>`;
    const inline = `<script data-locai-inline="${name}">${code}</script>`;
    if (attr(tag, 'defer') !== undefined || attr(tag, 'async') !== undefined) {
      deferred.push(inline);
      return `<!-- deferred ${name} -->`;
    }
    void body;
    return inline;
  });
  doc = doc.replace(/<link\b[^>]*>/gi, (tag: string) => {
    const rel = (attr(tag, 'rel') ?? '').toLowerCase();
    const ref = attr(tag, 'href');
    const sheet = rel.split(/\s+/).includes('stylesheet') || (!rel && /\.css(?:[?#]|$)/i.test(ref ?? ''));
    if (!ref || !sheet) return /^https?:|^\/\//i.test(ref ?? '') ? '<!-- remote link removed -->' : tag;
    const file = findLocalFile(files, ref, entry);
    if (!file) return `<!-- unresolved stylesheet ${ref.replace(/--/g, '')} -->`;
    return `<style data-locai-inline="${file.name.replace(/"/g, '')}">${file.text.replace(/<\/style/gi, '<\\/style')}</style>`;
  });
  if (deferred.length) {
    const tail = deferred.join('');
    doc = /<\/body\s*>/i.test(doc) ? doc.replace(/<\/body\s*>(?![\s\S]*<\/body\s*>)/i, `${tail}</body>`) : `${doc}${tail}`;
  }
  // v6.8.8.14 s2 (Gate 0.1): the lockdown stands first, here as on a phone. No browser's policy forbids WebRTC yet, so the page loses it itself.
  return sealPage(`<!doctype html><meta http-equiv="Content-Security-Policy" content="${CSP}">${doc.replace(/^\s*<!doctype[^>]*>/i, '')}`);
}

export function parseArtifactState(note: string | undefined): { verification: ArtifactCheckState; acceptance: ArtifactAcceptance } {
  const state = /state:([a-z-]+)/.exec(note ?? '')?.[1] as ArtifactCheckState | undefined;
  const accept = /acceptance:(accepted|rejected|candidate)/.exec(note ?? '')?.[1] as ArtifactAcceptance | undefined;
  return {
    verification: state ?? (/verification passed/.test(note ?? '') ? 'pass' : /verification failed/.test(note ?? '') ? 'fail' : 'pending'),
    acceptance: accept ?? (/\baccepted\b/.test(note ?? '') ? 'accepted' : /\brejected\b/.test(note ?? '') ? 'rejected' : 'candidate'),
  };
}

/** v6.6.1 — FNV-1a, stable across sessions. Not security; change detection. */
export function contentHashOf(files: import('./executionFiles').ExecutionFile[]): string {
  let h = 0x811c9dc5;
  for (const f of [...files].sort((a, b) => a.name.localeCompare(b.name))) {
    const s = `${f.name}\u0000${f.encoding === 'base64' ? f.dataBase64 : f.text}\u0001`;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  }
  return h.toString(16).padStart(8, '0');
}

export interface ArtifactMetaPatch {
  verification?: ArtifactCheckState;
  acceptance?: ArtifactAcceptance;
  manifest?: Partial<InteractiveWebManifest>;
}

/**
 * v6.6.1 — MERGE, never reset. Patching acceptance leaves verification as it
 * was (and vice versa); patching manifest fields leaves the others intact. The
 * old writer defaulted the unspecified half to pending/candidate, which meant
 * an owner Accept could erase a passed verification.
 */
export function mergeArtifactNote(note: string | undefined, patch: ArtifactMetaPatch, fallbackTitle = 'Artifact'): string {
  const current = note ?? '';
  const state = parseArtifactState(current);
  const existing = manifestFromNote(current);
  const base = current
    .replace(/\s*state:[a-z-]+/g, '').replace(/\s*acceptance:(accepted|rejected|candidate)/g, '').trim();
  let next = base;
  if (existing || patch.manifest) {
    const merged = { ...(existing ?? defaultManifest(fallbackTitle, [])), ...(patch.manifest ?? {}) } as InteractiveWebManifest;
    if (patch.manifest?.files) merged.files = defaultManifest(merged.title, patch.manifest.files, merged.entry, merged.revision).files;
    next = encodeManifestNote(base, merged);
  }
  return stampArtifactNote(next, patch.verification ?? state.verification, patch.acceptance ?? state.acceptance);
}

export function stampArtifactNote(note: string, verification: ArtifactCheckState, acceptance: ArtifactAcceptance): string {
  const cleaned = note.replace(/\s*state:[a-z-]+/g, '').replace(/\s*acceptance:(accepted|rejected|candidate)/g, '').trim();
  return `${cleaned} state:${verification} acceptance:${acceptance}`.trim();
}

export function recordFromArtifact(_project: ChatProject, artifact: ProjectArtifact): InteractiveArtifactRecord | null {
  /* Only explicitly registered interactive-web refs. Ordinary hub-job files
     such as SMOKE.md must never project as runnable artifacts. */
  if (!isInteractiveRef(artifact.ref)) return null;
  const parsed = parseInteractiveRef(artifact.ref);
  const manifest = manifestFromNote(artifact.note);
  if (!parsed || !manifest) return null;
  const stamped = parseArtifactState(artifact.note);
  return {
    id: artifact.id,
    projectId: parsed.projectId,
    jobId: artifact.lineage?.jobId ?? artifact.runId ?? '',
    taskId: artifact.lineage?.taskId,
    roleId: artifact.lineage?.roleId,
    model: artifact.model,
    provider: artifact.provider,
    type: INTERACTIVE_WEB,
    title: manifest.title || artifact.title,
    entry: manifest.entry,
    files: manifest.files,
    revision: manifest.revision,
    createdAt: artifact.createdAt,
    verification: stamped.verification,
    acceptance: stamped.acceptance,
    spendUsd: undefined,
    contentHash: manifest.contentHash,
    vv: manifest.vv,
    vvModel: manifest.vvModel,
    acceptedAt: manifest.acceptedAt,
    acceptedDespiteWarning: manifest.acceptedDespiteWarning,
    derivedFrom: manifest.derivedFrom,
    derivedFromJobId: manifest.derivedFromJobId,
    sealStatus: manifest.sealStatus,
    sealedAt: manifest.sealedAt,
  };
}

export function projectInteractiveArtifacts(project: ChatProject): InteractiveArtifactRecord[] {
  return (project.artifacts ?? []).map(a => recordFromArtifact(project, a)).filter((a): a is InteractiveArtifactRecord => !!a);
}
