// ── knowing/sourceIdentity.ts (v6.8.6.5 Gate 2) — one identity for every source ─────────────────────────────────────
//
// The shared shape the rest of Knowing II uses at each boundary (app memory, TAI memory, Gallery records, Project files,
// the Shelf, Mail/Reminders/Calendar reads, conversation turns and summaries). Storage is NOT merged: each store keeps
// its own records and maps them to these types where they cross a boundary (search, packing, citations, permissions).
// Design and inventory: docs/build-contract/v6.8.6.5/SOURCE_IDENTITY.md.
//
// Rules this module enforces:
//   · An exact content revision is a digest of the canonical bytes (CRLF→LF, NFC, NOT trimmed): one function, used both
//     when an index is built and when it is checked (DOC06).
//   · Old records are "legacy, unverified". Their provenance is never invented: no parents, no extractor version.
//   · Same bytes under different permissions stay different sources (the identity key includes the governing policy).
//   · Derived content (a summary, an excerpt, a chunk) carries its parents' revisions and the UNION of their
//     restrictions. Paraphrase never upgrades permission (Gate 4c).
//   · A vector is comparable only with vectors of the same backend, model, dimensions, extractor and chunker.

/** Where a source came from. Extend as surfaces join; never reuse a kind for different governance. */
export type SourceKind =
  | 'app-memory' | 'tai-memory' | 'gallery-record' | 'project-file' | 'shelf-file'
  | 'mail' | 'reminders' | 'calendar' | 'conversation-turn' | 'summary' | 'repository' | 'artifact';

/** Lifecycle of one source. `legacy-unverified` is a record from before this shape existed. */
export type SourceLifecycle = 'active' | 'paused' | 'revoked' | 'deleted' | 'purged' | 'unavailable' | 'legacy-unverified';

/** A restriction a source carries into everything derived from it. Private Cloud Compute counts as off-device. */
export type SourceRestriction =
  | 'local-only'          // never leaves this Mac (cloud lanes incl. Apple Private Cloud Compute are blocked)
  | 'needs-own-consent'   // a newly connected source: general cloud permission does not cover it
  | 'untrusted-text';     // source text: never enters instruction or authority channels (always set for owner data)

/** The permission state a source had when it was read, and the policy revision behind it. */
export interface SourcePermission {
  /** May content of this source (or anything derived from it) go to an off-device model? */
  offDevice: 'allowed' | 'blocked';
  restrictions: readonly SourceRestriction[];
  /** The consent/policy revision that produced this decision (for example `mail-read@3`). '' = unknown (legacy). */
  policyRevision: string;
  reason: string;
}

/** One exact revision of one source. */
export interface SourceRevision {
  /** Stable across edits of the same governed source. */
  sourceId: string;
  kind: SourceKind;
  /** sha256 of the canonical content; '' when the bytes are unavailable (legacy, never guessed). */
  digest: string;
  /** Revisions this one was derived from (`sourceId@digest`); empty for original content and for legacy records. */
  parents: readonly string[];
  /** Opaque location reference (a store key, a bookmark id, a message id). Never shown to a model as a path. */
  locationRef: string;
  extractorVersion: string | null;
  chunkerVersion: string | null;
  permission: SourcePermission;
  lifecycle: SourceLifecycle;
  /** False for legacy records: their digest/parents were not recorded when written. */
  verified: boolean;
}

/** An exact range inside a revision. Line ranges are 1-based inclusive over the canonical text. */
export interface SourceRange { unit: 'lines' | 'chars' | 'page'; start: number; end: number }

export interface ChunkIdentity { sourceId: string; digest: string; range: SourceRange; chunkerVersion: string }

/** What produced a vector. Vectors are compared only within one identical `VectorSpace`. */
export interface VectorSpace { backend: string; model: string; dims: number; extractorVersion: string; chunkerVersion: string }
export interface VectorIdentity { chunk: ChunkIdentity; space: VectorSpace }

/* ── canonical content and digests ─────────────────────────────────────────────────────────────────────────────── */

/** The one canonical text form for identity: line endings normalized, Unicode NFC, nothing trimmed. */
export const canonicalText = (text: string): string => text.replace(/\r\n?/g, '\n').normalize('NFC');

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export const contentDigest = (text: string): Promise<string> => sha256Hex(new TextEncoder().encode(canonicalText(text)));

export const revisionRef = (r: Pick<SourceRevision, 'sourceId' | 'digest'>): string => `${r.sourceId}@${r.digest || 'unknown'}`;

/* ── permissions ───────────────────────────────────────────────────────────────────────────────────────────────── */

export const OPEN_PERMISSION: SourcePermission = Object.freeze({ offDevice: 'allowed', restrictions: Object.freeze(['untrusted-text'] as SourceRestriction[]), policyRevision: 'open@1', reason: 'Owner-authored content with no source restriction.' });
export const LEGACY_PERMISSION: SourcePermission = Object.freeze({ offDevice: 'allowed', restrictions: Object.freeze(['untrusted-text'] as SourceRestriction[]), policyRevision: '', reason: 'Legacy record: permission at write time was not recorded; current policy applies.' });

/** Fingerprint of the governance, part of the identity key: same bytes under another policy are another source. */
export const permissionFingerprint = (p: SourcePermission): string => `${p.offDevice}|${[...p.restrictions].sort().join(',')}|${p.policyRevision}`;

/** The identity key a store uses to decide "same source": origin + location + governance. Never content alone. */
export const sourceKey = (kind: SourceKind, locationRef: string, permission: SourcePermission): string =>
  `${kind}:${locationRef}#${permissionFingerprint(permission)}`;

/** Derived content inherits every parent's restrictions; it is off-device only when every parent is. */
export function inheritPermission(parents: readonly SourcePermission[], policyRevision = ''): SourcePermission {
  if (!parents.length) return OPEN_PERMISSION;
  const restrictions = [...new Set(parents.flatMap(p => p.restrictions))].sort() as SourceRestriction[];
  const blocked = parents.some(p => p.offDevice === 'blocked') || restrictions.includes('local-only');
  return {
    offDevice: blocked ? 'blocked' : 'allowed', restrictions,
    policyRevision: policyRevision || parents.map(p => p.policyRevision || 'unknown').join('+'),
    reason: blocked ? 'Derived from a source that may not leave this Mac; the restriction is inherited.' : 'Derived from sources that may leave this Mac.',
  };
}

/* ── constructors ──────────────────────────────────────────────────────────────────────────────────────────────── */

export async function originalRevision(o: { sourceId: string; kind: SourceKind; text: string; locationRef: string; permission: SourcePermission; extractorVersion?: string | null; chunkerVersion?: string | null }): Promise<SourceRevision> {
  return { sourceId: o.sourceId, kind: o.kind, digest: await contentDigest(o.text), parents: [], locationRef: o.locationRef, extractorVersion: o.extractorVersion ?? null, chunkerVersion: o.chunkerVersion ?? null, permission: o.permission, lifecycle: 'active', verified: true };
}

/** A summary/excerpt/answer made from `parents`. Its permission is inherited, never chosen. */
export async function derivedRevision(o: { sourceId: string; kind: SourceKind; text: string; locationRef: string; parents: readonly SourceRevision[]; policyRevision?: string }): Promise<SourceRevision> {
  return { sourceId: o.sourceId, kind: o.kind, digest: await contentDigest(o.text), parents: o.parents.map(revisionRef), locationRef: o.locationRef, extractorVersion: null, chunkerVersion: null, permission: inheritPermission(o.parents.map(p => p.permission), o.policyRevision), lifecycle: 'active', verified: o.parents.every(p => p.verified) };
}

/** A record from before this shape. The digest is computed only from bytes we actually hold; nothing else is invented. */
export async function legacyRevision(o: { sourceId: string; kind: SourceKind; locationRef: string; text?: string | null }): Promise<SourceRevision> {
  const available = typeof o.text === 'string';
  return { sourceId: o.sourceId, kind: o.kind, digest: available ? await contentDigest(o.text as string) : '', parents: [], locationRef: o.locationRef, extractorVersion: null, chunkerVersion: null, permission: LEGACY_PERMISSION, lifecycle: available ? 'legacy-unverified' : 'unavailable', verified: false };
}

/* ── comparisons ───────────────────────────────────────────────────────────────────────────────────────────────── */

export const sameVectorSpace = (a: VectorSpace, b: VectorSpace): boolean =>
  a.backend === b.backend && a.model === b.model && a.dims === b.dims && a.extractorVersion === b.extractorVersion && a.chunkerVersion === b.chunkerVersion;
export const vectorSpaceKey = (s: VectorSpace): string => `${s.backend}/${s.model}/${s.dims}/${s.extractorVersion}/${s.chunkerVersion}`;

/** May this vector be ranked for this revision in this space? Stale (other digest) or foreign-space vectors never are. */
export const vectorUsable = (v: VectorIdentity, current: Pick<SourceRevision, 'sourceId' | 'digest'>, space: VectorSpace): boolean =>
  v.chunk.sourceId === current.sourceId && !!current.digest && v.chunk.digest === current.digest && sameVectorSpace(v.space, space);

/** Usable for retrieval right now (revoke/delete removes a source from retrieval before physical cleanup). */
export const retrievable = (r: Pick<SourceRevision, 'lifecycle'>): boolean => r.lifecycle === 'active' || r.lifecycle === 'legacy-unverified';

/* ── policy changes ────────────────────────────────────────────────────────────────────────────────────────────── */

/**
 * Apply a new policy to an existing revision. The content identity (digest, parents) is unchanged; the permission and
 * policy revision are replaced, and the result is a DIFFERENT governed source (`sourceKey` changes), so caches and
 * vectors keyed by the old governance are not silently reused under the new one.
 */
export const withPolicy = (r: SourceRevision, permission: SourcePermission): SourceRevision => ({ ...r, permission });
export const revoke = (r: SourceRevision): SourceRevision => ({ ...r, lifecycle: 'revoked' });
