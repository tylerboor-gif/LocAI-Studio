// ── Notes (v4.3) ─────────────────────────────────────────────────────────────
// Two surfaces, ONE store.
//
//   Tab sticky   — a standing observation about a page. "Doesn't handle
//                  perspective well." Scoped to the tab key, so it follows the
//                  page rather than the provider or the session.
//   Entry note   — about one generation. "Waste of credits." Scoped to the
//                  generation id.
//
// They are different objects, as agreed, but they are the same SHAPE in the
// same store, differing only by scope. That is what makes the Gallery's
// read-only summary cheap: it is one read over one store, grouped by scope,
// not a second system to keep in step with the first.
//
// Tab keys come from promptScopeKey — the same function the prompt drawer uses.
// One definition of "which tab am I on" for both features.

export type NoteScope = string;

export interface Note {
  /** Scope key: a tab key ('comfy-txt2img') or 'entry:<generationId>'. */
  scope: NoteScope;
  text: string;
  updatedAt: number;
  /** Model-created content is editable user workspace content with retained origin. */
  provenance?: { createdBy: string; provider?: string; session: string; createdAt: number; turnId?: string };
  /** Sticky geometry. Percentages of the viewport, NOT pixels — a note stored
   *  at x:1400 lands off-screen the moment the window is narrowed, and there is
   *  no way for the user to drag back something they cannot see. */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  collapsed?: boolean;
  /** v4.3.1: whether the note EXISTS as an open surface, independent of whether
   *  it has any text yet. Without this, existence was inferred from text being
   *  non-empty — and since putNote deletes on empty text, the expand handler's
   *  placeholder (a single space) trimmed to empty and deleted the record it
   *  had just created. The widget therefore did nothing, on every tab, forever.
   *  Presence and content are different questions and now have different flags. */
  open?: boolean;
}

const KEY = 'locai-notes-v1';

export type NoteMap = Record<NoteScope, Note>;

export function loadNotes(): NoteMap {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as NoteMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    // A corrupt store must not take the app down with it. An empty map loses
    // notes; a thrown error loses the session.
    return {};
  }
}

export function saveNotes(map: NoteMap): void {
  try { localStorage.setItem(KEY, JSON.stringify(map)); } catch { /* quota — ignore */ }
}

export const entryScope = (generationId: string): NoteScope => `entry:${generationId}`;
export const isEntryScope = (s: NoteScope): boolean => s.startsWith('entry:');

/**
 * Write a note. A record survives while it is open OR has text; it is removed
 * only when it is both closed and empty, so a blank note you are still typing
 * into cannot delete itself out from under you.
 */
export function putNote(map: NoteMap, scope: NoteScope, patch: Partial<Note>): NoteMap {
  const existing = map[scope];
  const next: Note = {
    scope,
    text: patch.text ?? existing?.text ?? '',
    provenance: patch.provenance ?? existing?.provenance,
    updatedAt: Date.now(),
    x: patch.x ?? existing?.x,
    y: patch.y ?? existing?.y,
    w: patch.w ?? existing?.w,
    h: patch.h ?? existing?.h,
    collapsed: patch.collapsed ?? existing?.collapsed,
    open: patch.open ?? existing?.open,
  };
  const out = { ...map };
  if (!next.text.trim() && !next.open) delete out[scope];
  else out[scope] = next;
  return out;
}

/** Tab notes only, newest first — what the Gallery rail summarises. */
export function tabNotes(map: NoteMap): Note[] {
  // The summary lists notes with something IN them — an open but empty note is
  // a surface, not an observation.
  return Object.values(map)
    .filter(n => !isEntryScope(n.scope) && n.text.trim())
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/** One line for a summary row, without cutting a word in half. */
export function excerpt(text: string, max = 90): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return `${sp > max * 0.6 ? cut.slice(0, sp) : cut}…`;
}
