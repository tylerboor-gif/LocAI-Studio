import type { HistoryEntry } from '../types';
import { type CollectionDef, loadCollections, saveCollection } from './collections';
import { idbGet, idbPut } from './idb';

// ── Filing chat-born images (v3.9.6.4) ───────────────────────────────────────
// An image from a hosted tool arrives as a complete data URI already in memory,
// so there is nothing to download and no CORS to negotiate — filing it is the
// same call every generate tab makes. What was missing was only the wire.
//
// These land in a dedicated "Chat" collection. Chat images are often throwaway
// and grids already made archive growth a live concern, so auto-filing is only
// safe if the result is filterable and bulk-deletable in one gesture.

const CHAT_COLLECTION = 'Chat';
export const COMPARE_IMAGE_COLLECTION = 'Compare Image';
export const COMPARE_VIDEO_COLLECTION = 'Compare Video';

// v4.10 — this used to be a FOURTH independent `interface CollectionDef`
// (found while adopting the shared one elsewhere; not one of the three the
// order-propagation bug was traced to, since this function never displays a
// sorted list — but a fifth copy is how the same drift starts again). Now
// imports the shared type and read/write helpers from utils/collections.ts:
// one idbGetAll-backed read instead of an idbKeys+idbGet loop per lookup, and
// one save path.

/** Finds a collection by NAME, creating it once. Name-matched so a user who
 *  renames or deletes it is not silently handed a second copy. */
export async function ensureCollectionNamed(name: string): Promise<string | null> {
  try {
    const defs = await loadCollections();
    const existing = defs.find(d => d.name === name);
    if (existing) return existing.id;
    const def: CollectionDef = { id: crypto.randomUUID(), name, createdAt: Date.now() };
    await saveCollection(def);
    return def.id;
  } catch {
    return null; // archive unavailable — filing is best-effort, never blocking
  }
}

export const ensureChatCollection = () => ensureCollectionNamed(CHAT_COLLECTION);

export interface ChatImageContext {
  provider: string;
  model: string;
  /** The user turn that triggered this image, verbatim */
  userPrompt: string;
  /** Anything the tool itself reported as the prompt it was given */
  toolPrompt?: string;
}

/**
 * Builds the archive entry for a chat-born image.
 *
 * PROMPT PROVENANCE IS LABELLED, NOT GUESSED. If the tool reports the prompt it
 * was actually given, that is used and the record says so. Otherwise the
 * triggering user turn is stored verbatim and the record says THAT — because
 * "make that one at night" describes a delta, not an image, and presenting it as
 * the generation prompt would be inventing provenance. Same discipline as
 * recording $0 rather than a made-up price.
 */
export function buildChatImageEntry(
  dataUri: string,
  ctx: ChatImageContext,
  collectionId: string | null,
): HistoryEntry {
  const source = ctx.toolPrompt ? 'tool' : 'user turn (verbatim)';
  return {
    id: crypto.randomUUID(),
    provider: ctx.provider,
    mode: 'text-to-image',
    prompt: (ctx.toolPrompt || ctx.userPrompt || 'Generated in chat').slice(0, 2000),
    model: ctx.model,
    settings: `Generated in chat · Prompt source: ${source}`,
    outputUrl: dataUri,
    inputImageUrl: '',
    thumbnailUrl: '',
    timestamp: Date.now(),
    estimatedCost: 0,
    count: 1,
    collections: collectionId ? [collectionId] : undefined,
  } as HistoryEntry;
}

/**
 * v4.8 — save a text response to the archive.
 *
 * Ty asked for responses to be saveable to the Gallery. The Gallery is built on
 * images, so the honest way to do this is NOT to render the text as a picture —
 * that would make it unsearchable and unreadable at thumbnail size for no gain.
 * The entry stores the text as its prompt, marks mode 'note', and carries no
 * output image. The Gallery renders a card with the text; the archive spine
 * gains a searchable, exportable, collectable record.
 *
 * A response worth keeping is usually kept for what it SAYS, so the text is the
 * payload rather than an attachment to a picture that does not exist.
 */
/**
 * v5.1.8 — file a WHOLE conversation into the archive.
 *
 * Export writes a file to disk; this keeps the transcript inside the app, which
 * is what makes clearing a capped Roundtable session safe — the content stays
 * searchable in the Gallery instead of only surviving as a download the user
 * has to remember they made.
 *
 * Speakers are carried, because a roundtable transcript without them is not a
 * debate, it is a wall of prose.
 */
export function buildTranscriptEntry(opts: {
  provider: string;
  surface: string;
  title: string;
  messages: Array<{ role: string; content: string; speaker?: string }>;
}): HistoryEntry {
  const body = opts.messages
    .map(m => {
      const who = m.speaker || (m.role === 'user' ? 'You' : 'Assistant');
      /* v5.2.3 — a heading per turn rather than a bold run-in. The overlay
         renders this as markdown now, so a roundtable reads as a debate with
         named sections instead of a wall of prose with bold bits in it. */
      return `### ${who}\n\n${m.content}`;
    })
    .join('\n\n');
  const first = opts.messages.find(m => m.content.trim());
  const opening = first
    ? `${first.speaker || (first.role === 'user' ? 'You' : 'Assistant')}: ${first.content.trim()}`
    : opts.title;
  return buildResponseNoteEntry({
    provider: opts.provider,
    text: `# ${opts.title}\n\n${body}`,
    surface: opts.surface,
    question: opts.title,
    // Ty's call: the card shows how the conversation OPENED, not its first
    // 2,000 characters. A transcript's opening move is what identifies it.
    excerpt: opening,
  });
}

/**
 * v5.2.3 — WHERE A SAVED CONVERSATION ACTUALLY LIVES.
 *
 * Until this build the whole document went into `prompt`, capped at 2,000
 * characters — and the cap was not a display limit, it was a WRITE limit.
 * Everything past 2,000 characters of a saved roundtable was never stored at
 * all. The record looked complete and was lossy.
 *
 * The archive already has the right pattern and this file was not using it:
 * media is not on the entry, it lives in IndexedDB under a prefix and the entry
 * carries a pointer. Documents now do the same. `doc:<id>` holds the full
 * markdown; `prompt` keeps a short excerpt so the in-memory index — read in
 * full on every Gallery load — stays small and stays searchable.
 *
 * ⚠️ Entries written before this build have no `doc:` record and a truncated
 * prompt. `loadDocument` falls back to the prompt for exactly that reason.
 * Nothing recovers the lost tail; it was never written.
 */
export async function saveDocument(id: string, markdown: string): Promise<void> {
  if (!markdown) return;
  await idbPut(`doc:${id}`, markdown);
}

/** The full text of a saved response, or the entry's own prompt for records
 *  written before `doc:` existed. */
export async function loadDocument(id: string, fallback?: string): Promise<string> {
  const v = await idbGet(`doc:${id}`);
  return typeof v === 'string' && v ? v : (fallback ?? '');
}

export function buildResponseNoteEntry(opts: {
  provider: string;
  model?: string;
  text: string;
  /** What was asked, for context on the card. */
  question?: string;
  surface: string;
  collectionId?: string | null;
  /** v5.2.3 — what the CARD shows. Defaults to the head of the text. */
  excerpt?: string;
}): HistoryEntry {
  const id = crypto.randomUUID();
  /* Fire and forget: the entry is returned synchronously because every caller
     hands it straight to `onGenerated`, and making them all async to await a
     write they do not read would be a refactor with no user-visible payoff.
     A failed write degrades to the excerpt, which is the same behaviour as a
     pre-5.2.3 record — the documented, already-handled case. */
  void saveDocument(id, opts.text);
  return {
    id,
    provider: opts.provider,
    mode: 'note',
    // The INDEX excerpt. The full document is at doc:<id>; see saveDocument.
    prompt: (opts.excerpt ?? opts.text).slice(0, 700),
    model: opts.model ?? '',
    settings: `Saved from ${opts.surface}${opts.question ? ` · Asked: ${opts.question.slice(0, 160)}` : ''}`,
    outputUrl: '',
    inputImageUrl: '',
    thumbnailUrl: '',
    timestamp: Date.now(),
    estimatedCost: 0,
    count: 1,
    collections: opts.collectionId ? [opts.collectionId] : undefined,
  } as HistoryEntry;
}
