// ── ticketDraft.ts (v6.6.5.1 §11) — THE DRAFT OUTLIVES THE SHEET ────────────
//
// THE BUG. `TicketIntakeSheet` held every field in React state and was mounted
// as `{open && <TicketIntakeSheet …/>}`. Closing the overlay unmounted it, and
// so did anything that re-rendered the topbar — which includes switching
// conversation, switching provider and changing space. All of it was gone: the
// title you typed, the description, the attachments, the route you picked.
//
// A global topbar draft cannot be owned by the component that happens to be
// showing it, and it certainly cannot be owned by the selected conversation.
// So it lives here, outside React, and the sheet reads and writes it.
//
// WHAT PERSISTS, AND WHY ALL OF IT DOES. Every field is written to IndexedDB,
// attachments included.
//
// ⚠️ An earlier version of this file kept attachments in module memory only and
// claimed the browser "will not let us recreate a File from disk". That was
// wrong, and worth recording so nobody re-derives it: we cannot re-open the
// user's path, but we already HAVE the bytes the moment they pick the file.
// Reading them with `arrayBuffer()` and rebuilding a `File` from those bytes on
// load is ordinary work, and the app already stores far larger blobs. The
// limitation was assumed, not tested.
//
// Bytes are capped per file and in total, because a draft is a draft: past the
// cap the attachment stays usable in this session and is recorded as
// not-persisted, which is a real answer rather than a silent truncation.
//
// The draft clears on exactly three things: a successful Create, an explicit
// Discard, and nothing else.

import { idbGet, idbPut } from './idb';

export type TicketType = 'bug' | 'feature' | 'task' | 'maintenance' | 'integration';
export type TicketPriority = 'p0' | 'p1' | 'p2' | 'p3';

export interface TicketDraftFields {
  githubOperationId?:string;
  githubDraftId?:string;
  githubMilestone?:number|null;
  type: TicketType;
  priority: TicketPriority;
  title: string;
  description: string;
  reproduction?: string;
  acceptance?: string;
  tags?: string;
  integrationKind: 'model' | 'provider' | 'service';
  integrationTarget: string;
  /** The route/designee choice, already in the sheet's own shape. */
  route?: unknown;
  repoRootId: string;
  /** Where the draft was started, so the ticket keeps its context. */
  origin?: { space?: string; page?: string; conversationId?: string; provider?: string; model?: string; projectId?: string };
  diagnosisModel?: string;
  diagnosisPolicy?: {
    maxToolRounds: number; spendCeilingUsd: number; memory: boolean;
    codeInterpreter: boolean; webSearch: boolean; stopWhenEvidenceMissing: boolean;
  };
  attachmentEgress?: Array<{ name: string; include: boolean }>;
  /** The last cost preview shown, so reopening does not look like it reset. */
  estimate?: { provider?: string; model?: string; inputTokens?: number; baseUsd?: number; ceilingUsd?: number };
  updatedAt: number;
}

const KEY = 'ticket:draft';

export const EMPTY_DRAFT: TicketDraftFields = {
  type: 'bug', priority: 'p2', title: '', description: '',
  integrationKind: 'model', integrationTarget: '', repoRootId: '', updatedAt: 0,
};

/** Per-file and total ceilings for persisted draft bytes. */
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES = 24 * 1024 * 1024;

interface StoredAttachment { name: string; type: string; lastModified: number; base64: string }

let draft: TicketDraftFields = { ...EMPTY_DRAFT };
let attachments: File[] = [];
let draftTouched=false,attachmentsTouched=false;
/** Names of attachments too large to persist; kept for this session only. */
let unpersisted: string[] = [];
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() { for (const fn of [...listeners]) { try { fn(); } catch { /* keep going */ } } }
export function subscribeTicketDraft(fn: () => void): () => void {
  listeners.add(fn); return () => { listeners.delete(fn); };
}

const ATTACH_KEY = 'ticket:draft:attachments';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

/** Read the bytes we already hold and store them, within the ceilings. */
async function persistAttachments(): Promise<void> {
  const stored: StoredAttachment[] = [];
  const skipped: string[] = [];
  let total = 0;
  for (const f of attachments) {
    if (f.size > MAX_FILE_BYTES || total + f.size > MAX_TOTAL_BYTES) { skipped.push(f.name); continue; }
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      stored.push({ name: f.name, type: f.type, lastModified: f.lastModified, base64: bytesToBase64(bytes) });
      total += f.size;
    } catch { skipped.push(f.name); }
  }
  unpersisted = skipped;
  emit();
  try { await idbPut(ATTACH_KEY, JSON.stringify(stored)); } catch { /* best effort */ }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void idbPut(KEY, JSON.stringify(draft)).catch(() => { /* a draft is best effort */ });
  }, 200);
}

/**
 * Write the draft now rather than on the debounce. Used before a
 * reload-sensitive boundary and by tests — durability that depends on a timer
 * having fired is not durability.
 */
export async function flushTicketDraft(): Promise<void> {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  try { await idbPut(KEY, JSON.stringify(draft)); } catch { /* best effort */ }
  await persistAttachments();
}

export function ensureTicketDraftLoaded(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    const initialDraft=draft,initialAttachments=attachments;
    try {
      const raw = await idbGet(KEY);
      if (typeof raw === 'string' && raw) {
        const parsed = JSON.parse(raw) as TicketDraftFields;
        if (!draftTouched&&draft===initialDraft&&parsed && typeof parsed === 'object') draft = { ...EMPTY_DRAFT, ...parsed };
      }
      /* Rebuild real `File` objects from the bytes we kept, so an attachment
         works after a reload exactly as it did before one. */
      const rawFiles = await idbGet(ATTACH_KEY);
      if (typeof rawFiles === 'string' && rawFiles) {
        const list = JSON.parse(rawFiles) as StoredAttachment[];
        if(!attachmentsTouched&&attachments===initialAttachments)attachments = list.map(a => new File([base64ToBytes(a.base64)], a.name, {
          type: a.type, lastModified: a.lastModified,
        }));
      }
    } catch { if(!draftTouched&&draft===initialDraft)draft = { ...EMPTY_DRAFT }; if(!attachmentsTouched&&attachments===initialAttachments)attachments = []; }
    loaded = true; emit();
  })();
  return loading;
}

export function getTicketDraft(): TicketDraftFields { return draft; }
export function getTicketAttachments(): File[] { return attachments; }

/** Has the owner actually put anything in it? Blank drafts are not restored UI. */
export function ticketDraftIsDirty(): boolean {
  return !!(draft.title.trim() || draft.description.trim() || draft.integrationTarget.trim()
    || draft.repoRootId || attachments.length);
}

export function patchTicketDraft(patch: Partial<TicketDraftFields>): void {
  draftTouched=true;
  draft = { ...draft, ...patch, updatedAt: Date.now() };
  emit(); persist();
}

export function setTicketAttachments(files: File[]): void {
  attachmentsTouched=true;
  attachments = files;
  emit(); persist();
  void persistAttachments();
}

/**
 * Non-empty only when an attachment was too large to keep across a reload. It
 * still works in this session; the warning is about tomorrow, not now.
 */
export function attachmentWarning(): string {
  if (!unpersisted.length) return '';
  return `${unpersisted.join(', ')} ${unpersisted.length === 1 ? 'is' : 'are'} too large to keep in a saved draft. `
    + 'It stays attached while this ticket is open, but will need re-attaching if you reload.';
}

/**
 * Clear the draft. `reason` is required so a caller has to say which of the two
 * legitimate reasons this is — there is no third, and an accidental clear
 * should not be expressible as an empty call.
 */
export async function clearTicketDraft(reason: 'created' | 'discarded'): Promise<void> {
  draftTouched=true;attachmentsTouched=true;
  draft = { ...EMPTY_DRAFT, updatedAt: Date.now() };
  attachments = [];
  unpersisted = [];
  void reason;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  emit();
  /* Write an explicit EMPTY record rather than an empty string: a cleared
     draft has to be a stored fact, not the absence of one. An empty write is
     indistinguishable from "nothing was ever saved", and the load path treats
     a falsy value as "no draft to restore" — which quietly left the old title
     in place after a clear. */
  try {
    await idbPut(KEY, JSON.stringify({ ...EMPTY_DRAFT, updatedAt: Date.now() }));
    await idbPut(ATTACH_KEY, JSON.stringify([]));
  } catch { /* best effort */ }
}

export function __resetTicketDraftForTests(): void {
  draftTouched=false;attachmentsTouched=false;
  draft = { ...EMPTY_DRAFT };
  attachments = [];
  unpersisted = [];
  loaded = false; loading = null;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
}

/* ── v6.8.8 Gate A (TIA's proposals on Today) — "open the New ticket sheet" from outside the topbar ──────────────────
   A proposal that should become a GitHub issue prefills the one draft (never a draft Ty has started: the caller checks
   ticketDraftIsDirty first) and asks for the sheet. The topbar's Ticket pill takes the request and opens the sheet; Ty
   presses Create himself. Nothing is sent by asking. */
let sheetRequested = false;
const sheetListeners = new Set<() => void>();
export function requestTicketSheet(): void { sheetRequested = true; for (const fn of [...sheetListeners]) { try { fn(); } catch { /* keep going */ } } }
/** True once per request (the first reader opens the sheet). */
export function takeTicketSheetRequest(): boolean { const r = sheetRequested; sheetRequested = false; return r; }
export function subscribeTicketSheetRequests(fn: () => void): () => void { sheetListeners.add(fn); return () => { sheetListeners.delete(fn); }; }
