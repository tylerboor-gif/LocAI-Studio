// ── Collections: the single source of truth (v4.10) ─────────────────────────
//
// Before this file, `CollectionDef` was declared independently in THREE places
// — Gallery.tsx, CollectionPicker.tsx, ReferencePicker.tsx — each with its own
// copy of the load-and-sort logic. That triplication is why dragging a chip to
// reorder it in the Gallery never propagated to the reference and collection
// drawers on generative tabs: two of the three copies never learned that
// `order` existed and kept sorting by `createdAt`. A type declared in three
// files drifts in three directions; this is what that drift looked like.
//
// Every consumer now imports CollectionDef and sortCollections from here. There
// is exactly one comparator or the bug can come back the same way it appeared.
//
// v4.10 also adds the `reference` block: a Reference is a Collection with a
// reference block attached, not a parallel object with its own store. See
// utils/referenceSpec.ts for what lives inside it, and C12 in the archived contracts notes.

import { idbGetAll, idbPut, idbDelete } from './idb';

// ── Reference sub-types (re-exported here so a Collection-only consumer never
//    needs to import referenceSpec.ts) ───────────────────────────────────────

export type ReferenceRole = 'subject' | 'outfit' | 'object' | 'location' | 'style' | 'other';

export const ROLE_LABELS: Record<ReferenceRole, string> = {
  subject: 'Subject',
  outfit: 'Outfit / wardrobe',
  object: 'Object / product',
  location: 'Location / setting',
  style: 'Style / look',
  other: 'Other',
};

/**
 * Plain-language phrasing for the prompt helper. `{n}` is replaced with a
 * 1-based reference number by referenceSpec.referencePhrase().
 *
 * v4.10 D1 — xAI's own docs disagree on whether prompt tokens like <IMAGE_1>
 * are 0- or 1-based (the image example is 1-based; the audio section describes
 * images as <IMAGE_0>...). Ty verified that PLAIN-LANGUAGE reference phrasing
 * works correctly with a real generation. Tokens are not used anywhere in this
 * codebase as a result — video generations are expensive to guess with, and the
 * proven path costs nothing extra. If tokens are ever adopted, this constant
 * and referencePhrase() are the only things that change.
 */
export const ROLE_PHRASES: Record<ReferenceRole, string> = {
  subject: 'the subject from reference {n}',
  outfit: 'the outfit from reference {n}',
  object: 'the object from reference {n}',
  location: 'the setting from reference {n}',
  style: 'the visual style of reference {n}',
  other: 'reference {n}',
};

export interface ReferenceMember {
  /** An archive entry id. The spine owns the pixels; a reference never stores
   *  its own copy of an image outside the archive (D11 in the build plan). */
  entryId: string;
  role: ReferenceRole;
  note?: string;
  /** Set only when the reference's remoteCache is/was true for this member.
   *  null explicitly means "was uploaded, no longer present" (see
   *  referenceSpec.memberStatus) as distinct from undefined = "never uploaded". */
  fileId?: string | null;
  uploadedAt?: number;
  /** Absolute epoch milliseconds for the optional xAI cache copy. The Gallery
   *  bytes remain authoritative before, during, and after this deadline. */
  fileExpiresAt?: number;
}

export interface ReferenceSpec {
  /** Ordered. Index 0 is "reference 1" in prompts and in the contact sheet. */
  members: ReferenceMember[];
  /** 0–3 xAI voice ids. */
  voiceIds: string[];
  /** Preferred reference-to-video model for this reference. */
  model?: string;
  notes?: string;
  /** v4.10 D4 — false by default. True means "keep uploaded copies on xAI
   *  between generations". Off means every generation sends images fresh and
   *  nothing persists server-side. This is a product decision (local-first),
   *  not a technical default — do not flip it casually. */
  remoteCache: boolean;
  /** Archive entry id of this reference's contact sheet, so rebuilding
   *  REPLACES the sheet rather than accumulating a new one every time. */
  sheetEntryId?: string;
  /** v4.10 Q3 — the aspect ratio ('16:9' | '9:16' | '1:1') most recently used
   *  to generate FROM this reference. The contact sheet is rendered at this
   *  aspect so it visually matches what the reference actually produces.
   *  Undefined until a generation has been run; the sheet renderer treats
   *  undefined as 16:9 ("auto"). Set by the Reference → Video / Text → Video /
   *  Image → Video pages after a successful generation, never by the Builder. */
  lastAspect?: string;
  builtAt: number;
  /** Bumped on every save. Cheap invalidation for anything caching a spec. */
  revision: number;
}

export interface CollectionDef {
  system?: boolean;
  id: string;
  name: string;
  createdAt: number;
  /** Display order, shared across every surface that lists collections.
   *  Undefined on collections created before v4.9.1.1 introduced ordering —
   *  they sort last by createdAt until the user drags them, so adopting this
   *  module changes nothing visible on first load. */
  order?: number;
  /** Present only once this collection has been built into a reference. */
  reference?: ReferenceSpec;
}

// ── Change notification ──────────────────────────────────────────────────────
//
// v4.10.1 — collections are read by surfaces that never unmount. Composer
// pages are keep-alive (`display:none`, the codebase's oldest documented
// trap), so `CollectionPicker` loaded its list once at app boot and kept it
// forever: reorder chips in the Gallery, walk to a composer, and you were
// looking at the order from startup. The pickers that DID stay current were
// the ones that happened to reload on an event — `ReferencePicker` reloads on
// `open` — which is luck, not design.
//
// So mutation publishes, and every reader subscribes. The alternative (bump a
// `refreshKey` prop through each parent) is what already existed and is what
// failed: it only fired after a *generation*, because that was the only moment
// anyone remembered to bump it.
//
// Deliberately a bare Set of callbacks, not an EventTarget or a store library:
// there is one event, it carries no payload, and every subscriber does the
// same thing with it (re-read). Anything larger would be scaffolding.

type CollectionsListener = () => void;
const listeners = new Set<CollectionsListener>();

/** Subscribe to "the collection list changed". Returns an unsubscribe fn, so
 *  the whole React usage is `useEffect(() => subscribeCollections(reload), [])`. */
export function subscribeCollections(fn: CollectionsListener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Fired by every mutation below. Exported because the Gallery and the
 *  Reference Builder also write `coll:` records through `saveCollection`, and
 *  anything that ever writes one outside this module must announce it too. */
export function notifyCollectionsChanged(): void {
  for (const fn of [...listeners]) {
    try { fn(); } catch { /* one bad subscriber must not stop the others */ }
  }
}

// ── Loading & sorting ────────────────────────────────────────────────────────

/**
 * The one comparator. `order` wins; collections without one (pre-v4.9.1.1, or
 * never dragged) fall back to `createdAt`, then name, so the list is always
 * fully deterministic and never depends on IndexedDB's own key ordering.
 */
export function sortCollections(defs: CollectionDef[]): CollectionDef[] {
  return [...defs].sort((a, b) => {
    const ao = a.order ?? Number.MAX_SAFE_INTEGER;
    const bo = b.order ?? Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    const ac = a.createdAt ?? 0, bc = b.createdAt ?? 0;
    if (ac !== bc) return ac - bc;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Reads every `coll:` record in ONE IndexedDB transaction (idbGetAll, not a
 * idbKeys+idbGet loop — see the v4.9.1 lesson in LocAI_HISTORY.md about
 * per-record reads at scale) and returns them sorted. A record that fails to
 * parse is skipped with a single console.warn rather than thrown — a corrupt
 * collection must not take the whole list down.
 */
export async function loadCollections(): Promise<CollectionDef[]> {
  const rows = await idbGetAll('coll:');
  const defs: CollectionDef[] = [];
  let corrupt = 0;
  for (const row of rows) {
    if (typeof row.value !== 'string' || !row.value) continue;
    try {
      defs.push(JSON.parse(row.value) as CollectionDef);
    } catch {
      corrupt++;
    }
  }
  if (corrupt) console.warn(`[collections] skipped ${corrupt} corrupt coll: record(s)`);
  return sortCollections(defs);
}

// ── Mutation ─────────────────────────────────────────────────────────────────

/** The bare write, WITHOUT notifying. Private on purpose: only a caller that
 *  writes several records at once and announces the batch itself should use
 *  it — see reorderCollections, which would otherwise fire one notification
 *  per collection and make every subscriber re-read N times for one drag. */
async function writeCollection(def: CollectionDef): Promise<void> {
  await idbPut(`coll:${def.id}`, JSON.stringify(def));
}

export async function saveCollection(def: CollectionDef): Promise<void> {
  if (def.id === 'favorites') def = { ...def, name: 'Favorites', system: true };
  await writeCollection(def);
  notifyCollectionsChanged();
}

export async function deleteCollection(id: string): Promise<void> {
  if (id === 'favorites') return;
  await idbDelete([`coll:${id}`]);
  notifyCollectionsChanged();
}

export async function renameCollection(
  defs: CollectionDef[], id: string, name: string
): Promise<CollectionDef | null> {
  const clean = name.trim();
  if (!clean) return null;
  const cur = defs.find(c => c.id === id);
  if (id === 'favorites' || cur?.system) return null;
  if (!cur) return null;
  const next: CollectionDef = { ...cur, name: clean };
  await saveCollection(next);
  return next;
}

/**
 * Reorder by dragging `movedId` onto `ontoId`. Splices the array and
 * renumbers EVERY def's `order` to its new index, then persists all of them —
 * lifted verbatim from Gallery.tsx's original implementation (v4.7), which
 * chose "rewrite every card on a move" deliberately: order lives on each
 * CollectionDef rather than in a separate list, so nothing can fall out of
 * sync with the collections themselves, and a deleted collection takes its
 * position with it. Cheap at the realistic scale (a few dozen collections).
 *
 * Returns the new array so the caller can update state optimistically before
 * the persistence promises resolve.
 */
export async function reorderCollections(
  defs: CollectionDef[], movedId: string, ontoId: string
): Promise<CollectionDef[]> {
  if (movedId === ontoId) return defs;
  const from = defs.findIndex(c => c.id === movedId);
  const to = defs.findIndex(c => c.id === ontoId);
  if (from < 0 || to < 0) return defs;
  const next = [...defs];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  const renumbered = next.map((c, i) => ({ ...c, order: i }));
  // One notification for the whole reorder, not one per record (v4.10.1).
  await Promise.all(renumbered.map(writeCollection));
  notifyCollectionsChanged();
  return renumbered;
}

// ── Reference helpers ────────────────────────────────────────────────────────

export function isReference(def: CollectionDef): boolean {
  const ref = def.reference;
  if (!ref) return false;
  return ref.members.length > 0 || ref.voiceIds.length > 0;
}

/** "3 images · 1 voice" / "2 voices" / "" for a plain (non-reference) collection. */
export function referenceSummary(def: CollectionDef): string {
  if (!isReference(def)) return '';
  const ref = def.reference!;
  const parts: string[] = [];
  if (ref.members.length) parts.push(`${ref.members.length} image${ref.members.length === 1 ? '' : 's'}`);
  if (ref.voiceIds.length) parts.push(`${ref.voiceIds.length} voice${ref.voiceIds.length === 1 ? '' : 's'}`);
  return parts.join(' · ');
}
