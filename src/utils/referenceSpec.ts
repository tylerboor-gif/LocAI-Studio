// ── Reference logic: limits, member status, local prep, upload lifecycle,
//    prompt helpers, and the single generation gate (v4.10) ─────────────────
//
// Everything a Reference needs that is not React. Two things are true of every
// function here and worth keeping true of anything added later:
//
//   1. LOCAL IS THE DEFAULT PATH. A reference is stored as data on this
//      machine and sent as base64 with every generation unless the user turns
//      on remoteCache for that specific reference (off by default — see
//      ReferenceSpec.remoteCache in utils/collections.ts). Uploading is
//      always something the code does BECAUSE the user asked, never as a side
//      effect of something else.
//   2. A MISSING PIECE BLOCKS, NEVER SHRINKS SILENTLY. If a member's archive
//      entry is gone, or its uploaded file is gone, generation stops with a
//      plain sentence naming the problem — never a request quietly sent with
//      one fewer reference than the user configured.

import type { CollectionDef, ReferenceMember, ReferenceRole, ReferenceSpec } from './collections';
import { ROLE_PHRASES } from './collections';
import { idbGet, makeThumbnail } from './idb';
import {
  uploadFile, listAllFiles, deleteFile, REFERENCE_CACHE_TTL_SECONDS,
  normalizeFileExpiry, reconcileRemoteMembers, remoteFileIsFresh,
} from './files';

// ── Model limits ─────────────────────────────────────────────────────────────

export interface R2VLimits {
  maxImages: number;
  maxVoices: number;
  maxDuration: number;
  resolution: string;
}

/**
 * v4.10 D3 — reference-to-video is documented differently per model: 1.5 takes
 * up to 7 reference images and up to 3 voices; 1.0 takes up to 3 images and no
 * voices at all. The codebase's own prior comment (api.ts, pre-v4.10) claimed
 * "up to 3 images" unconditionally and named only 1.0 as valid — both wrong,
 * corrected per Ty's P0.1 probe (18 Aug 2026): both models accept
 * reference_images. Where a limit is uncertain, this table takes the LOWER
 * documented value and the UI names which limits are in force.
 */
export const R2V_LIMITS: Record<string, R2VLimits> = {
  'grok-imagine-video-1.5': { maxImages: 7, maxVoices: 3, maxDuration: 15, resolution: '720p' },
  'grok-imagine-video': { maxImages: 3, maxVoices: 0, maxDuration: 15, resolution: '720p' },
};

export const DEFAULT_R2V_MODEL = 'grok-imagine-video-1.5';

/** An unknown model id returns the STRICTER (1.0) row rather than an unlimited
 *  default — never silently permissive. The caller must display which limits
 *  are in force so this never surprises anyone. */
export function limitsFor(model: string | undefined): R2VLimits {
  return R2V_LIMITS[model ?? DEFAULT_R2V_MODEL] ?? R2V_LIMITS['grok-imagine-video'];
}

// ── Member status ────────────────────────────────────────────────────────────

export type MemberStatus =
  | 'ready'
  | 'missing-entry'
  | 'not-an-image'
  | 'not-uploaded'
  | 'missing-file';

/**
 * `entry` is whatever the caller has for that archive record (may be undefined
 * if it was deleted). `remoteCache` is this reference's own toggle — with it
 * off, upload-related statuses are impossible by construction, because nothing
 * was ever meant to be uploaded. `liveFileIds === null` means "not verified
 * yet this session": a member with a fileId is then `ready`, NEVER
 * `missing-file` — an unverified state must never render as broken (the same
 * principle as the Gallery's `measured` guard from v4.9.1.1: an absence of
 * information is not evidence of failure).
 */
export function memberStatus(
  m: ReferenceMember,
  entry: { mode?: string } | undefined,
  remoteCache: boolean,
  liveFileIds: Set<string> | null
): MemberStatus {
  if (!entry) return 'missing-entry';
  if (!isImageMode(entry.mode)) return 'not-an-image';
  if (!remoteCache) return 'ready';
  if (!m.fileId) return 'not-uploaded';
  if (!remoteFileIsFresh(m)) return 'missing-file';
  if (liveFileIds === null) return 'ready';
  return liveFileIds.has(m.fileId) ? 'ready' : 'missing-file';
}

/** Modes that produce a still image, i.e. usable as a reference image. Video,
 *  text notes and reference sheets themselves are not — a reference cannot
 *  reference a reference (avoids an accidental cycle in the contact sheet). */
function isImageMode(mode: string | undefined): boolean {
  return mode === 'text-to-image' || mode === 'image-to-image' || mode === 'multi-image-edit';
}

export function statusExplanation(s: MemberStatus): string {
  switch (s) {
    case 'ready':
      return 'Ready to use.';
    case 'missing-entry':
      return 'The Gallery entry was deleted. Remove or replace this reference.';
    case 'not-an-image':
      return 'Only images work as reference images. This entry stays in the collection.';
    case 'not-uploaded':
      return 'No reusable xAI copy yet. Builds can upload one; generation can still use the local Gallery image.';
    case 'missing-file':
      return 'The optional xAI copy is missing or near expiry. The local Gallery image remains usable and the next build can refresh it.';
  }
}

// ── Local preparation (the default path) ────────────────────────────────────

/**
 * v4.10 D5 — reference-to-video caps at 720p, so sending a full-resolution
 * source is wasted bandwidth on every single generation. 1280px on the long
 * edge is comfortably above 720p's need and keeps the local (no-upload) path
 * cheap enough that staying local by default costs the user almost nothing.
 */
export const REF_MAX_EDGE = 1280;

/** IDB values can be a data URI string OR a Blob (see archiveThumb.ts's
 *  tier-chain reader — this mirrors its handling of `out:`/`prev:`). */
async function toDataUri(v: string | Blob): Promise<string> {
  if (typeof v === 'string') return v;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => resolve(e.target?.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(v);
  });
}

/**
 * Is this a base64 image data URI we can actually put on the wire?
 *
 * Exported because three places need the same answer and must not each invent
 * one: this module's prepare/validate path, the Builder's pre-flight check,
 * and anything added later that hands bytes to a provider.
 *
 * SVG is deliberately excluded — `data:image/svg+xml` is frequently
 * percent-encoded rather than base64, and no image model here accepts it.
 */
export function isImageDataUri(s: string): boolean {
  return /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]{32,}$/.test(s);
}

/**
 * Reads an archive entry's stored bytes and returns them downscaled to
 * REF_MAX_EDGE, re-encoded as JPEG, and GUARANTEED to be a base64 image data
 * URI — or throws saying why.
 *
 * v4.10.2 — the guarantee is the point, and its absence was the
 * `WKE=invalid_image` bug. idb.ts's `makeThumbnail` opens with:
 *
 *     if (!dataUri || !dataUri.startsWith('data:image')) { resolve(dataUri); return; }
 *
 * — it passes anything that is not an image data URI straight THROUGH,
 * unchanged. That is right for a thumbnail helper (asked to shrink a URL, hand
 * back the URL) and wrong for this function, which used to treat "a string came
 * back" as "image bytes came back" and post the result to xAI. The previous
 * comment here claimed makeThumbnail "silently returns the original bytes";
 * it returns the original INPUT, which may not be bytes at all.
 *
 * Two shapes reach this in a real archive, both handled below:
 *   1. A non-image Blob. `out:` stores video clips as Blobs, and v4.10.0's
 *      add-drawer had no mode filter, so a video entry could be designated a
 *      reference member. `toDataUri` faithfully produces `data:video/mp4;…`.
 *   2. A URL string. `out:`/`prev:` are only written when the output starts
 *      with `data:` (useStorage.ts's isImageOutput), so an entry whose output
 *      is a remote https URL has neither tier and may resolve to a link.
 *
 * Tier order is `out:` (full-res) → `prev:` (640px, permanent) → `thumb:`.
 * `thumb:` is new here: for URL-output entries it is often the only tier that
 * exists, and a small real image beats a hard failure.
 */
export async function prepareReferenceDataUri(entryId: string): Promise<string> {
  const raw = (await idbGet(`out:${entryId}`))
    || (await idbGet(`prev:${entryId}`))
    || (await idbGet(`thumb:${entryId}`));
  if (!raw) {
    throw new Error('it has no stored image in the archive (it may have been deleted)');
  }

  // A Blob announces its own type — check before spending a FileReader on it.
  if (raw instanceof Blob && raw.type && !raw.type.startsWith('image/')) {
    throw new Error(`it is stored as ${raw.type || 'a non-image file'}, not an image`);
  }

  let dataUri = await toDataUri(raw as string | Blob);

  // Not an image data URI. One recovery attempt: if it looks like something
  // fetchable, fetch it and use the bytes. Relative paths resolve against the
  // app origin, which is how the /imgen and /xai-cdn proxies are reached.
  if (!dataUri.startsWith('data:image')) {
    if (dataUri.startsWith('data:')) {
      const kind = dataUri.slice(5, dataUri.indexOf(';')) || 'an unknown type';
      throw new Error(`it is stored as ${kind}, not an image`);
    }
    if (/^(https?:|blob:|\/)/.test(dataUri)) {
      try {
        const res = await fetch(dataUri);
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        if (!blob.type.startsWith('image/')) {
          throw new Error(`it is stored as a link to ${blob.type || 'a non-image file'}`);
        }
        dataUri = await toDataUri(blob);
      } catch (e) {
        throw Object.assign(new Error(`it is stored as a link that could not be loaded (${e instanceof Error ? e.message : 'fetch failed'})`), { cause: e });
      }
    } else {
      throw new Error('its stored value is not an image');
    }
  }

  const shrunk = await makeThumbnail(dataUri, REF_MAX_EDGE, 0.85);
  // Validate the OUTPUT too. makeThumbnail can hand back its input unchanged
  // (a decode failure, a missing 2D context), and an unchecked return value is
  // exactly what caused this bug the first time.
  if (!isImageDataUri(shrunk)) {
    if (isImageDataUri(dataUri)) return dataUri; // resize failed; the source is still good
    throw new Error('its image data could not be read');
  }
  return shrunk;
}

/**
 * Prepares every member's bytes, in order — order IS the reference order that
 * referencePhrase() describes in the prompt.
 *
 * v4.10.2 — the reason now travels with the reference number. This used to
 * flatten every failure into "could not be read — it may have been deleted",
 * which was a guess presented as a diagnosis; when the real cause was a video
 * member, the user got xAI's `WKE=invalid_image` instead and nothing pointed at
 * which of their references was at fault.
 */
export async function collectReferenceDataUris(
  spec: ReferenceSpec,
  onStatus?: (done: number, total: number) => void
): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < spec.members.length; i++) {
    try {
      out.push(await prepareReferenceDataUri(spec.members[i].entryId));
    } catch (e) {
      const why = e instanceof Error ? e.message : 'it could not be read';
      throw Object.assign(new Error(`Reference ${i + 1} cannot be used — ${why}. Remove it in the Reference Builder and add a still image.`), { cause: e });
    }
    onStatus?.(i + 1, spec.members.length);
  }
  return out;
}

// ── Remote cache (opt-in only) ───────────────────────────────────────────────

/** `comfy.ts` has its own private copy of this exact conversion for the same
 *  reason (uploading a data URI as multipart form data); not consolidated here
 *  — five near-identical private copies already exist across the codebase
 *  (archiveExport.ts, comfy.ts, download.ts, gemini.ts x2) and merging them is
 *  a real refactor with its own blast radius, out of scope for this feature.
 *  Earmarked in the archived architecture notes rather than done as a drive-by. */
function dataUriToFile(uri: string, filename: string): File {
  const [head, b64] = uri.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg';
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return new File([buf], filename, { type: mime });
}

/** Only ever called when a reference's remoteCache is true. Uploads the SAME
 *  downscaled bytes the local path would have sent — the trade this toggle
 *  offers is "send once, reuse the file_id", not "send a different image". */
export async function uploadMember(apiKey: string, entryId: string): Promise<{ fileId: string; fileExpiresAt?: number }> {
  const dataUri = await prepareReferenceDataUri(entryId);
  const file = dataUriToFile(dataUri, `reference-${entryId}.jpg`);
  const uploaded = await uploadFile(apiKey, file, {
    purpose: 'assistants', expiresAfter: REFERENCE_CACHE_TTL_SECONDS,
  });
  return { fileId: uploaded.id, fileExpiresAt: normalizeFileExpiry(uploaded.expires_at) };
}

export async function reconcileRemoteCache(
  apiKey: string,
  def: CollectionDef,
): Promise<{ def: CollectionDef; live: Set<string>; missing: string[]; expired: string[]; changed: boolean }> {
  const spec = def.reference;
  if (!spec) return { def, live: new Set(), missing: [], expired: [], changed: false };
  const files = await listAllFiles(apiKey);
  const reconciled = reconcileRemoteMembers(spec.members, files);
  const nextDef = reconciled.changed
    ? { ...def, reference: { ...spec, members: reconciled.members } }
    : def;
  return {
    def: nextDef, live: new Set(files.map(file => file.id)), missing: reconciled.missing,
    expired: reconciled.expired, changed: reconciled.changed,
  };
}

/**
 * Uploads every member lacking a fileId. Partial failure does NOT discard
 * successes: members that uploaded keep their fileId and the caller's
 * `def` (with those fileIds already applied) is returned so it can be saved
 * regardless of the outcome — then this throws, listing which members failed,
 * so a retry only re-attempts those. The alternative (all-or-nothing) would
 * silently re-upload members that already succeeded and cost the user twice.
 */
export async function syncRemoteCache(
  apiKey: string,
  def: CollectionDef,
  onStatus?: (msg: string, done: number, total: number) => void
): Promise<CollectionDef> {
  const spec = def.reference;
  if (!spec) return def;
  let working: typeof def;
  try {
    working = (await reconcileRemoteCache(apiKey, def)).def;
  } catch {
    // Listing is an optimization. Known-expired ids are still cleared; unknown
    // remote state never makes the local archive unusable.
    const members = spec.members.map(member => remoteFileIsFresh(member)
      ? member
      : { ...member, fileId: undefined, uploadedAt: undefined, fileExpiresAt: undefined });
    working = { ...def, reference: { ...spec, members } };
  }
  const activeSpec = working.reference ?? spec;
  const toUpload = activeSpec.members.filter(m => !m.fileId);
  const failures: string[] = [];
  const members = [...activeSpec.members];

  for (let i = 0; i < toUpload.length; i++) {
    const m = toUpload[i];
    const idx = members.findIndex(x => x.entryId === m.entryId);
    onStatus?.(`Uploading reference ${idx + 1} of ${members.length}…`, i, toUpload.length);
    try {
      const uploaded = await uploadMember(apiKey, m.entryId);
      members[idx] = { ...members[idx], ...uploaded, uploadedAt: Date.now() };
    } catch {
      failures.push(`reference ${idx + 1}`);
    }
  }

  const nextDef: CollectionDef = { ...working, reference: { ...activeSpec, members } };
  if (failures.length) {
    throw Object.assign(
      new Error(`Some references could not be uploaded: ${failures.join(', ')}. The rest uploaded successfully — try again to retry just those.`),
      { partialResult: nextDef }
    );
  }
  return nextDef;
}

/** One listFiles() call for the WHOLE spec, not one per member — the same
 *  "one transaction, not N" discipline as idb.ts's idbGetAll. */
export async function verifyRemoteCache(
  apiKey: string,
  def: CollectionDef
): Promise<{ def: CollectionDef; live: Set<string>; missing: string[]; expired: string[]; changed: boolean }> {
  return reconcileRemoteCache(apiKey, def);
}

/**
 * Deletes every uploaded file for this reference from xAI and clears the
 * fileIds locally. Called when the user turns remoteCache OFF with uploads
 * present — the UI must confirm once before calling this (see
 * ReferenceBuilder.tsx handleToggleRemoteCache); leaving orphaned remote files
 * behind after an explicit opt-out would be dishonest about what "off" means.
 * Best-effort: a delete failure for one file does not stop the others.
 */
export async function clearRemoteCache(apiKey: string, def: CollectionDef): Promise<CollectionDef> {
  const spec = def.reference;
  if (!spec) return def;
  await Promise.all(
    spec.members
      .filter(m => m.fileId)
      .map(m => deleteFile(apiKey, m.fileId!).catch(() => { /* best-effort */ }))
  );
  const members = spec.members.map(m => ({ ...m, fileId: undefined, uploadedAt: undefined, fileExpiresAt: undefined }));
  return { ...def, reference: { ...spec, members, remoteCache: false } };
}

// ── Prompt helpers (plain language — see collections.ts ROLE_PHRASES) ───────

export function referencePhrase(spec: ReferenceSpec, index: number): string {
  const member = spec.members[index];
  if (!member) return `reference ${index + 1}`;
  return ROLE_PHRASES[member.role].replace('{n}', String(index + 1));
}

/**
 * A starting sentence built from the members' roles, offered behind a
 * "Start from my references" button — NEVER auto-inserted over text the user
 * has already written. Joins with commas and a final "and", capitalizes only
 * the leading "Show".
 */
export function scaffoldPrompt(spec: ReferenceSpec): string {
  if (!spec.members.length) return '';
  const phrases = spec.members.map((_, i) => referencePhrase(spec, i));
  let joined: string;
  if (phrases.length === 1) {
    joined = phrases[0];
  } else if (phrases.length === 2) {
    joined = `${phrases[0]} and ${phrases[1]}`;
  } else {
    joined = `${phrases.slice(0, -1).join(', ')}, and ${phrases[phrases.length - 1]}`;
  }
  return `Show ${joined}.`;
}

// ── Generation gate ───────────────────────────────────────────────────────────

/**
 * The SINGLE place generation-blocking logic lives. Every surface that offers
 * "Generate" with a reference selected must call this and disable the button
 * on failure, showing `reason` verbatim — never re-derive this check locally.
 */
export function validateForGeneration(
  def: CollectionDef,
  entries: Map<string, { mode?: string }>,
  liveFileIds: Set<string> | null,
  /**
   * v4.10.3 — the model the request will ACTUALLY be sent with.
   *
   * A reference stores its own preferred model (`spec.model`) and the page has
   * its own model dropdown; they are two independent values. This function used
   * to validate against the reference's, while the request went out with the
   * page's. A reference built on Imagine Video 1.5 with two voices, generated
   * from a page set to 1.0 (which supports none), passed validation and came
   * back 400: "`reference_audios` is not supported for this model".
   *
   * Validating anything other than what is on the wire is validating a
   * different request than the one being made. Callers pass the send model;
   * omitting it falls back to the spec's, which is right for surfaces that have
   * no model of their own (the Builder).
   */
  sendModel?: string
): { ok: true } | { ok: false; reason: string } {
  const spec = def.reference;
  if (!spec || (spec.members.length === 0 && spec.voiceIds.length === 0)) {
    return { ok: false, reason: 'Add at least one reference image or voice.' };
  }
  for (let i = 0; i < spec.members.length; i++) {
    const m = spec.members[i];
    const status = memberStatus(m, entries.get(m.entryId), spec.remoteCache, liveFileIds);
    if (status === 'missing-entry') {
      return { ok: false, reason: `Reference ${i + 1} was deleted from the Gallery. Remove or replace it before generating.` };
    }
    if (status === 'missing-file') {
      continue; // optional cache miss; the sender falls back to Gallery bytes
    }
    // v4.10 — found while wiring Reference → Video (Phase 8): a member can be
    // Remote cache state never blocks a locally complete Reference Set. The
    // sender verifies reusable ids and falls back to all-local ordered bytes.
    if (status === 'not-uploaded') {
      continue; // optional cache was never populated; local bytes remain valid
    }
    if (status === 'not-an-image') {
      return { ok: false, reason: `Reference ${i + 1} is not a still image. Remove or replace it before generating.` };
    }
  }
  const model = sendModel ?? spec.model;
  const limits = limitsFor(model);
  if (spec.members.length > limits.maxImages) {
    return { ok: false, reason: `${model ?? DEFAULT_R2V_MODEL} takes at most ${limits.maxImages} reference images — this reference has ${spec.members.length}.` };
  }
  if (spec.voiceIds.length > limits.maxVoices) {
    return limits.maxVoices === 0
      ? { ok: false, reason: `${model ?? DEFAULT_R2V_MODEL} does not support voices. Switch to Imagine Video 1.5, or remove the selected voices.` }
      : { ok: false, reason: `${model ?? DEFAULT_R2V_MODEL} takes at most ${limits.maxVoices} voices — this reference has ${spec.voiceIds.length}.` };
  }
  return { ok: true };
}

export type { ReferenceMember, ReferenceRole, ReferenceSpec };
