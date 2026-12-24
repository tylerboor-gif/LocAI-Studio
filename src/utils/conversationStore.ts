// ── conversationStore.ts (v6.6.5 §14–§16) — DURABLE INTERACT CONVERSATIONS ───
//
// Provider-neutral. This file knows nothing about how any provider is called:
// no transport, no sender, no request shape. It stores conversations and hands
// them back. That is deliberate — Checkpoint Two is a MIGRATION, and a store
// that needed a transport rewrite to work would not be one.
//
// WHAT IT REPLACES. Interact kept one conversation per surface, behind
// `useChatSession(key, defaults)`, persisted at a single `sessionRecovery` key
// holding `{ messages, input, config }`. Sixteen of those pairs live in App.
// This store keeps that exact record shape INSIDE each conversation, so a
// surface can be moved across one at a time and the ones that have not moved
// keep working unchanged.
//
// THE MIGRATION RULE. Owner history is never discarded. The first time a
// surface asks this store for its conversations, whatever was in the legacy
// recovery record becomes that surface's conversation #1, keeping its messages,
// its draft and its model. `migratedFrom` records where it came from. The
// legacy record is left untouched on disk: a migration that deletes its own
// source cannot be re-run, and cannot be proven afterwards.
//
// PROVIDER CONTINUATION IDS ARE HINTS (owner decision, v6.6.5). `messages` is
// the canonical record and must always be sufficient to rebuild the turn.
// `providerContinuationId` may be absent, stale or deliberately cleared at any
// time and nothing may break. See utils/interactCapabilities.ts.

import { idbGet, idbPut } from './idb';
import { readRecovery, sealLegacySurface, purgeRecoveryScope } from './sessionRecovery';
import type { ChatMessage, ProviderKey } from '../types';

export type ConversationMode = 'chat' | 'coding';

/** A tool step worth keeping on the conversation's receipt (§35). */
export interface ConversationToolReceipt {
  at: number;
  tool: string;
  title: string;
  ok: boolean;
  /** What left LocAI, in a sentence. Never a dump. */
  egress?: string;
}

export function meaningfulActiveConversation(c: Pick<InteractConversation, 'title' | 'messages' | 'archived' | 'input' | 'titleLocked'> & Partial<Pick<InteractConversation,'toolReceipts'|'attachmentRefs'>>): boolean {
  return !c.archived && (c.messages.some(m => !!m.content?.trim() || !!m.imageDataUri || !!m.toolEvents?.length || !!m.producedFiles?.length || !!m.generatedImages?.length) || !!c.input?.trim() || !!c.toolReceipts?.length || !!c.attachmentRefs?.length);
}
export interface InteractConversation {
  id: string;
  /** The Interact surface this belongs to — the old session key, e.g. `gpt-chat`. */
  surfaceKey: string;
  /** Explicit + New chat stays in navigation even before its first turn. */
  navigationCreated?: boolean;
  provider: ProviderKey;
  title: string;
  /** §18 — every conversation starts in Chat unless explicitly created otherwise. */
  mode: ConversationMode;
  createdAt: number;
  updatedAt: number;
  /** The canonical transcript. Always sufficient on its own. */
  messages: ChatMessage[];
  /** The unsent draft, preserved across switching and reload. */
  input: string;
  /** Per-conversation model and settings: two siblings may differ. */
  config: Record<string, unknown>;
  /** Names of files attached in this conversation; bytes stay where they live. */
  attachmentRefs: string[];
  /** Accelerator only. Never the sole copy of anything (§2.3). */
  providerContinuationId?: string;
  toolReceipts: ConversationToolReceipt[];
  spendUsd: number;
  archived: boolean;
  /** §21 — a ticket may route here; the canonical ticket stays in Work Queue. */
  handoff?: {
    ticketIds?: string[];
    packet?: string;
    at: number;
    diagnosisPolicy?: {
      maxToolRounds: number;
      spendCeilingUsd: number;
      memory: boolean;
      codeInterpreter: boolean;
      webSearch: boolean;
      stopWhenEvidenceMissing: boolean;
    };
    diagnosisModel?: string;
    attachmentEgress?: Array<{ id?: string; name?: string; include: boolean }>;
  };
  /**
   * §19/§20 — this conversation's workspace binding, present only in Coding
   * mode. The contained workspace itself is owned by the existing heal/Prepared
   * Repository substrate and keyed by this conversation's id; what lives here
   * is the binding, not a second copy of the workspace.
   */
  coding?: {
    rootId?: string;
    rootLabel?: string;
    staged?: { at: number; baseFingerprint?: string; files?: number };
    profile?: { required: string[]; advisory: string[] };
    /**
     * §20 — the RESULT of running that profile. Separate from `profile` on
     * purpose: approving a profile is not a passing run, and only this field
     * may be rendered as "passed". `stale` means the workspace changed after
     * the run, so the result no longer describes the tree.
     */
    verification?: {
      state: 'running' | 'passed' | 'failed' | 'blocked' | 'errored' | 'stale';
      at: number;
      profile: string[];
      reason?: string;
      results?: Array<{ script?: string; ok: boolean; output?: string }>;
    };
    /** Read-only until the owner says otherwise. Never defaulted to true. */
    canWrite: boolean;
    filesInContext: string[];
  };
  /**
   * §28 — images this conversation made, in order, with their edit lineage.
   * Local and canonical: an edit chain must be reconstructible with every
   * provider continuation id absent, expired or switched off.
   */
  images?: Array<{
    id: string; url: string; at: number;
    prompt?: string; action: 'generate' | 'edit';
    parentId?: string; masked?: boolean; responseId?: string; model?: string;
  }>;
  /** Set when this conversation was created by migrating a legacy surface. */
  migratedFrom?: string;
  /** Set when this conversation came from the now-removed standalone Code page. */
  foldedFrom?: string;
  /** True once the owner renames it; auto-titling stops respecting the owner. */
  titleLocked?: boolean;
}

/* §16 — a conversation's contained workspace is destroyed with it. The store
   must stay transport-free (asserted by tests), so the destroyer is injected by
   utils/interactCoding.ts rather than imported here. If nothing registered one,
   there is no workspace substrate in this build and there is nothing to destroy. */
type WorkspaceDestroyer = (conversationId: string) => Promise<{ ok: boolean; removed?: boolean; error?: string }>;
let destroyWorkspaceFn: WorkspaceDestroyer | null = null;
export function registerWorkspaceDestroyer(fn: WorkspaceDestroyer | null): void { destroyWorkspaceFn = fn; }

const FOLD_KEY = '__code-surface-fold__';
const KEY = 'interact:conversations';
const ACTIVE_KEY = 'interact:active';

interface StoreShape {
  version: 1;
  conversations: InteractConversation[];
  /** surfaceKey → conversation id. */
  active: Record<string, string>;
  /** surfaceKeys whose legacy record has already been migrated. */
  migrated: string[];
}

let store: StoreShape = { version: 1, conversations: [], active: {}, migrated: [] };
let loaded = false;
let loading: Promise<void> | null = null;
/** surfaceKey → the archived conversation being read there. Never saved, and never the active one: see `openArchivedView`. */
let reading: Record<string, string> = {};
const listeners = new Set<() => void>();

function emit() { for (const fn of [...listeners]) { try { fn(); } catch { /* keep going */ } } }
export function subscribeConversations(fn: () => void): () => void {
  listeners.add(fn); return () => { listeners.delete(fn); };
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void idbPut(KEY, JSON.stringify(store)).catch(e => console.warn('[conversations] save failed', e));
    void idbPut(ACTIVE_KEY, JSON.stringify(store.active)).catch(() => { /* best effort */ });
  }, 250);
}
/** Write now. Used before a reload-sensitive boundary and by tests. */
export async function flushConversations(): Promise<void> {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  await idbPut(KEY, JSON.stringify(store));
  await idbPut(ACTIVE_KEY, JSON.stringify(store.active));
}

const isMessage = (m: unknown): m is ChatMessage =>
  !!m && typeof m === 'object' && typeof (m as ChatMessage).content === 'string';

/**
 * A stream that was cut off by a reload is not a completed answer, and must not
 * look like one. Same wording the legacy session used, kept verbatim so the
 * migration does not change what an owner already saw.
 */
function settleInterrupted(messages: ChatMessage[]): ChatMessage[] {
  return messages.map(m => m.isStreaming
    ? { ...m, isStreaming: false, content: `${m.content || ''}\n\n[Interrupted by reload. This request was not automatically resent.]` }
    : m);
}

export function ensureConversationsLoaded(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    try {
      const raw = await idbGet(KEY);
      if (typeof raw === 'string' && raw) {
        const parsed = JSON.parse(raw) as StoreShape;
        if (parsed?.version === 1 && Array.isArray(parsed.conversations)) {
          const live = new Set(parsed.conversations.filter(c => c && !c.archived).map(c => c.id));
          store = {
            version: 1,
            conversations: parsed.conversations
              .filter(c => c && typeof c.id === 'string' && typeof c.surfaceKey === 'string')
              .map(c => ({
                ...c,
                messages: settleInterrupted((c.messages ?? []).filter(isMessage)),
                input: typeof c.input === 'string' ? c.input : '',
                config: c.config ?? {},
                attachmentRefs: c.attachmentRefs ?? [],
                toolReceipts: c.toolReceipts ?? [],
                spendUsd: typeof c.spendUsd === 'number' ? c.spendUsd : 0,
                archived: !!c.archived,
                mode: c.mode === 'coding' ? 'coding' : 'chat',
              })),
            /* Only a live conversation can be the one a surface writes to. */
            active: Object.fromEntries(Object.entries(parsed.active ?? {}).filter(([, id]) => live.has(id))),
            migrated: parsed.migrated ?? [],
          };
        }
      }
    } catch { /* a corrupt store must not take the app down; start empty */ }
    loaded = true; emit();
  })();
  return loading;
}

export function getConversations(): InteractConversation[] { return store.conversations; }
export function conversationById(id: string): InteractConversation | null {
  return store.conversations.find(c => c.id === id) ?? null;
}
/** Live conversations for a surface, newest activity first. Archived excluded. */
export function conversationsFor(surfaceKey: string, opts: { includeArchived?: boolean } = {}): InteractConversation[] {
  return store.conversations
    .filter(c => c.surfaceKey === surfaceKey && (opts.includeArchived || !c.archived))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
/** A surface's archived conversations, the most recently archived first. */
export function archivedFor(surfaceKey: string): InteractConversation[] {
  return conversationsFor(surfaceKey, { includeArchived: true }).filter(c => c.archived);
}

/**
 * Mark a surface migrated AND seal its legacy record in the same breath, so the
 * two can never disagree. Called on every path out of `migrateLegacySurface`,
 * including the paths that adopt nothing.
 */
function markMigrated(surfaceKey: string): void {
  mutate(s => { if (!s.migrated.includes(surfaceKey)) s.migrated = [...s.migrated, surfaceKey]; });
  void sealLegacySurface(surfaceKey);
}

/** A new snapshot for every subscriber, without a save. */
function refresh(): void {
  store = { ...store, conversations: [...store.conversations] };
  emit();
}
function mutate(fn: (s: StoreShape) => void): void {
  fn(store);
  refresh(); persist();
}

/** The one place a surface's active conversation is set. Choosing one also closes an archived one being read there. */
function makeActive(s: StoreShape, surfaceKey: string, id: string): void {
  s.active[surfaceKey] = id;
  delete reading[surfaceKey];
}
/** The active conversation is gone from the list: land on the newest live sibling. With none left the surface has no
 *  active one, and `useInteractConversation` opens a fresh one. */
function landOnSibling(s: StoreShape, surfaceKey: string): void {
  const next = conversationsFor(surfaceKey)[0];
  if (next) makeActive(s, surfaceKey, next.id); else delete s.active[surfaceKey];
}

const newId = () => `conv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

/** §16 — an auto-title from the first thing the owner actually said. */
export function autoTitle(messages: ChatMessage[]): string {
  const first = messages.find(m => m.role === 'user' && (m.content ?? '').trim());
  const text = (first?.content ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return 'New chat';
  return text.length > 48 ? `${text.slice(0, 47)}…` : text;
}

export interface CreateOptions {
  navigationCreated?: boolean;
  title?: string;
  mode?: ConversationMode;
  config?: Record<string, unknown>;
  messages?: ChatMessage[];
  input?: string;
  migratedFrom?: string;
  handoff?: InteractConversation['handoff'];
}

export function createConversation(surfaceKey: string, provider: ProviderKey, opts: CreateOptions = {}): InteractConversation {
  /* §19 — refuse to recreate a folded Code surface. Enforced here rather than
     at the call sites, because every path that could resurrect it runs through
     this function and "remember not to call it" is not a guarantee. */
  if (surfaceIsFolded(surfaceKey)) {
    return createConversation(homeSurface(surfaceKey), provider, { ...opts, mode: opts.mode ?? 'coding' });
  }
  const now = Date.now();
  const conversation: InteractConversation = {
    id: newId(), surfaceKey, provider,
    ...(opts.navigationCreated ? {navigationCreated:true} : {}),
    title: opts.title ?? autoTitle(opts.messages ?? []),
    /* §18 — Chat unless the caller explicitly says otherwise. */
    mode: opts.mode ?? 'chat',
    createdAt: now, updatedAt: now,
    messages: opts.messages ?? [],
    input: opts.input ?? '',
    config: opts.config ?? {},
    attachmentRefs: [], toolReceipts: [], spendUsd: 0, archived: false,
    ...(opts.migratedFrom ? { migratedFrom: opts.migratedFrom } : {}),
    ...(opts.handoff ? { handoff: opts.handoff } : {}),
  };
  mutate(s => { s.conversations = [...s.conversations, conversation]; makeActive(s, surfaceKey, conversation.id); });
  return conversation;
}

export function patchConversation(id: string, patch: Partial<InteractConversation> | ((c: InteractConversation) => Partial<InteractConversation>)): void {
  mutate(s => {
    s.conversations = s.conversations.map(c => {
      if (c.id !== id) return c;
      const next = { ...c, ...(typeof patch === 'function' ? patch(c) : patch) };
      /* An untitled conversation earns its title from its first user turn, and
         stops doing so the moment the owner names it themselves. */
      if (!next.titleLocked && (next.title === 'New chat' || !next.title)) next.title = autoTitle(next.messages);
      next.updatedAt = Date.now();
      return next;
    });
  });
}

/** §16 — the owner's name wins from then on. */
export function renameConversation(id: string, title: string): void {
  const clean = title.trim();
  if (!clean) return;
  mutate(s => {
    s.conversations = s.conversations.map(c => c.id === id ? { ...c, title: clean, titleLocked: true, updatedAt: Date.now() } : c);
  });
}

/** §16 — archive is preferred over delete for durable history. Restoring one also selects it. */
export function archiveConversation(id: string, archived = true): void {
  const surfaceKey = conversationById(id)?.surfaceKey;
  if (!surfaceKey) return;
  mutate(s => {
    s.conversations = s.conversations.map(c => c.id === id ? { ...c, archived, updatedAt: Date.now() } : c);
    if (!archived) makeActive(s, surfaceKey, id);
    else if (s.active[surfaceKey] === id) landOnSibling(s, surfaceKey);
  });
}
export const unarchiveConversation = (id: string) => archiveConversation(id, false);

/**
 * §16 — delete is destructive and the caller must say so explicitly. There is
 * no soft path here: archive is the soft path, and offering both behind one
 * ambiguous verb is how history gets lost.
 */
export function deleteConversation(id: string, confirmed: boolean): { ok: boolean; error?: string; purged?: Promise<string[]>; workspace?: Promise<{ ok: boolean; removed?: boolean; error?: string }> } {
  if (!confirmed) return { ok: false, error: 'Deleting a conversation is permanent. Archive keeps it out of the way instead.' };
  const existing = conversationById(id);
  if (!existing) return { ok: false, error: 'That conversation no longer exists.' };
  const scope = conversationScope(existing.surfaceKey, id);
  mutate(s => {
    /* Conversation-owned state goes with the conversation: the transcript, the
       draft, the continuation id, the tool receipts, the handoff reference and
       the workspace binding are all fields of this record, so removing it
       removes them. What is NOT here — Gallery bytes, collection entries, the
       canonical Work Queue ticket — is shared and survives by reference. */
    s.conversations = s.conversations.filter(c => c.id !== id);
    if (s.active[existing.surfaceKey] === id) landOnSibling(s, existing.surfaceKey);
  });
  /* And its scoped recovery keys, which held the staged image, attachments,
     sources and transcript window — everything needed to reconstruct what the
     owner just asked to destroy. */
  const purged = purgeRecoveryScope(scope);
  void purged.catch(() => { /* reported by sessionRecovery */ });
  /* And its contained workspace, if it had one. A "deleted" conversation that
     left a staged tree with its edits on disk has not been deleted. */
  const workspace = existing.coding?.rootId && destroyWorkspaceFn
    ? destroyWorkspaceFn(id)
    : Promise.resolve({ ok: true, removed: false });
  void workspace.catch(() => { /* surfaced by the caller that awaits it */ });
  return { ok: true, purged, workspace };
}

export function conversationScope(surfaceKey: string, conversationId: string | null | undefined): string {
  return conversationId ? `${surfaceKey}::${conversationId}` : surfaceKey;
}

export function activeConversationId(surfaceKey: string): string | null {
  return store.active[surfaceKey] ?? null;
}
/** An archived conversation is refused: everything that writes to a surface writes to its active one. */
export function setActiveConversation(surfaceKey: string, id: string): void {
  const c = conversationById(id);
  if (!c || c.archived) return;
  mutate(s => { makeActive(s, surfaceKey, id); });
}

/* ── READING AN ARCHIVED CONVERSATION ────────────────────────────────────────
   Opening one shows it in place of the live chat and changes nothing else: the
   surface's active conversation stays the one that drafts, hand-offs, inserted
   pictures and replies go to. That is what makes the view read-only by
   construction rather than by a disabled button. It is not saved, so a reload
   returns to the live chat. */
export function openArchivedView(id: string): void {
  const c = conversationById(id);
  if (!c?.archived) return;
  reading[c.surfaceKey] = id;
  refresh();
}
export function closeArchivedView(surfaceKey: string): void {
  const home = homeSurface(surfaceKey);
  if (!reading[home]) return;
  delete reading[home];
  refresh();
}
/** The archived conversation being read on this surface, or null. A restored or deleted one is not one any more. */
export function archivedView(surfaceKey: string): InteractConversation | null {
  const id = reading[homeSurface(surfaceKey)];
  const c = id ? conversationById(id) : null;
  return c?.archived ? c : null;
}

/**
 * §19 — Coding is a MODE on a conversation, not a separate page. Switching does
 * not touch the transcript: the whole point is that the conversation survives.
 */
export function setConversationMode(id: string, mode: ConversationMode): void {
  mutate(s => { s.conversations = s.conversations.map(c => c.id === id ? { ...c, mode, updatedAt: Date.now() } : c); });
}

/**
 * The continuation id is an accelerator. Storing one never changes `messages`,
 * and clearing one must never lose anything (owner decision, v6.6.5).
 */
export function rememberContinuationId(id: string, continuationId: string | undefined): void {
  mutate(s => {
    s.conversations = s.conversations.map(c => c.id === id
      ? { ...c, providerContinuationId: continuationId || undefined, updatedAt: Date.now() }
      : c);
  });
}

/**
 * STEP 2 OF THE MIGRATION — adopt a legacy single-session surface.
 *
 * Idempotent, and safe to call on every mount: it runs once per surface, and
 * only creates a conversation when the legacy record actually held something.
 * The legacy recovery key is NOT deleted — see the file header.
 */
export async function migrateLegacySurface(
  surfaceKey: string,
  provider: ProviderKey,
  opts: { legacyReader?: (key: string) => Promise<unknown> } = {},
): Promise<InteractConversation | null> {
  await ensureConversationsLoaded();
  if (store.migrated.includes(surfaceKey)) {
    /* Idempotent. The seal is durable in its own right now, so this is a
       belt-and-braces re-assert rather than the thing that restores it. */
    await sealLegacySurface(surfaceKey);
    return null;
  }
  if (conversationsFor(surfaceKey, { includeArchived: true }).length > 0) {
    markMigrated(surfaceKey);
    return null;
  }
  let legacy: { messages?: unknown; input?: unknown; config?: unknown } | undefined;
  try {
    const read = opts.legacyReader ?? readRecovery;
    legacy = await read(surfaceKey) as typeof legacy;
  } catch { legacy = undefined; }

  const messages = settleInterrupted(Array.isArray(legacy?.messages) ? legacy!.messages.filter(isMessage) : []);
  const input = typeof legacy?.input === 'string' ? legacy.input : '';
  const config = (legacy?.config && typeof legacy.config === 'object') ? legacy.config as Record<string, unknown> : {};

  /* Nothing worth keeping: mark the surface migrated so this does not re-read
     on every mount, and let the first conversation be created normally. */
  if (!messages.length && !input && !Object.keys(config).length) {
    markMigrated(surfaceKey);
    return null;
  }
  const adopted = createConversation(surfaceKey, provider, {
    messages, input, config,
    title: autoTitle(messages),
    migratedFrom: surfaceKey,
  });
  markMigrated(surfaceKey);
  return adopted;
}

/** Has this surface already been through migration? */
export function surfaceMigrated(surfaceKey: string): boolean { return store.migrated.includes(surfaceKey); }

/**
 * The conversation a surface should show right now, creating an empty one if
 * the surface has none. Call AFTER `migrateLegacySurface` so an existing
 * history is adopted rather than pushed below a brand-new empty chat.
 */
/**
 * §19 — a surface whose conversations were folded into the Chat surface is
 * CLOSED. The route still resolves so an old link or a restored session does
 * not 404, but nothing may create state on it again: a new conversation born on
 * `gpt-code` would resurrect the parallel Code surface the fold just removed,
 * and it would be invisible because nothing navigates there.
 */
export function surfaceIsFolded(surfaceKey: string): boolean {
  return store.migrated.includes(`${FOLD_KEY}${surfaceKey}`);
}

/** Where a folded surface's conversations actually live now. */
export function surfaceRedirect(surfaceKey: string): string | null {
  if (!surfaceIsFolded(surfaceKey)) return null;
  return surfaceKey === 'code' ? 'chat' : surfaceKey.replace(/-code$/, '-chat');
}
/** The surface whose conversations this route shows: its own, or the Chat surface a Code route was folded into. */
export function homeSurface(surfaceKey: string): string { return surfaceRedirect(surfaceKey) ?? surfaceKey; }

export function ensureActiveConversation(surfaceKey: string, provider: ProviderKey, opts: CreateOptions = {}): InteractConversation {
  const activeId = store.active[surfaceKey];
  const active = activeId ? conversationById(activeId) : null;
  if (active && !active.archived) return active;
  const existing = conversationsFor(surfaceKey)[0];
  if (existing) { setActiveConversation(surfaceKey, existing.id); return existing; }
  return createConversation(surfaceKey, provider, { title: 'New chat', ...opts });
}

/**
 * A full reload simulation: drop everything cached in memory, keeping whatever
 * reached storage. This is what an app restart looks like, so it is also how
 * durability is proven — do NOT make it clear storage.
 */
export function __resetConversationsForTests(): void {
  store = { version: 1, conversations: [], active: {}, migrated: [] };
  reading = {};
  loaded = false; loading = null;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
}

/**
 * Test isolation: wipe memory AND storage, so one case cannot seed the next.
 * Marks the store loaded so no stale read can race the wipe — isolation that
 * depends on a read returning empty is not isolation.
 */
export async function __clearConversationsForTests(): Promise<void> {
  __resetConversationsForTests();
  await idbPut(KEY, '');
  await idbPut(ACTIVE_KEY, '');
  store = { version: 1, conversations: [], active: {}, migrated: [] };
  loaded = true; loading = null;
  emit();
}

/* ── v6.6.5 §15 — CONVERSATION-SCOPED STATE KEYS ─────────────────────────────
   AUDIT FINDING. Messages, draft and config moved into this store, but four
   other pieces of genuinely per-conversation state in ChatPage were still keyed
   by the SURFACE: the pending image attachment, the attached files, the session
   sources a worker may read, and the transcript window. Two siblings on the
   same provider therefore shared all four — switch conversations and the image
   you had staged in one was still hanging off the composer in the other, and
   would have been sent with the next turn.

   Conversation-scoped state uses this key. It is deliberately derived, not
   stored, so there is no second registry to keep in step: change conversation,
   change key, and `useRecoveredState` loads that conversation's own value.

   A conversation that is deleted leaves its scoped keys behind in the recovery
   database. That is orphaned data, not divergent data — nothing reads a key for
   a conversation that no longer exists — and cleaning it up is a maintenance
   job, not a correctness one. */

/* ── v6.6.5 §19 — ONE USER-FACING MODEL FOR CODING ──────────────────────────
   Interact used to ship Chat and Code as two permanent pages per provider, so
   "coding" meant two different things at once: a separate page, and a mode on a
   conversation. Two answers to one question is the contradiction §19 exists to
   remove — "Do not create a permanent separate Code page."

   The Code pages' conversations are therefore adopted by the provider's Chat
   surface as Coding-mode conversations. Nothing is discarded: a `gpt-code`
   conversation becomes a `gpt-chat` conversation with `mode: 'coding'`, keeping
   its transcript, its draft, its model and its title, marked so its origin
   stays legible.

   Idempotent, like every other migration here: it records the fold and will not
   run twice, so a conversation cannot be adopted into two surfaces. */

export function codeSurfaceFor(chatSurfaceKey: string): string {
  return chatSurfaceKey === 'chat' ? 'code' : chatSurfaceKey.replace(/-chat$/, '-code');
}

export async function foldCodeSurface(chatSurfaceKey: string, provider: ProviderKey): Promise<InteractConversation[]> {
  await ensureConversationsLoaded();
  const codeKey = codeSurfaceFor(chatSurfaceKey);
  const fold = `${FOLD_KEY}${codeKey}`;
  if (store.migrated.includes(fold)) return [];

  /* The Code surface's own legacy single session first, so a never-migrated
     Code page does not lose its history to the fold. */
  await migrateLegacySurface(codeKey, provider);

  const moved = conversationsFor(codeKey, { includeArchived: true });
  if (moved.length) {
    mutate(s => {
      s.conversations = s.conversations.map(c => c.surfaceKey === codeKey
        ? {
          ...c, surfaceKey: chatSurfaceKey, mode: 'coding' as const,
          title: c.title === 'New chat' ? 'Code' : c.title,
          foldedFrom: codeKey, updatedAt: c.updatedAt,
        }
        : c);
      delete s.active[codeKey];
    });
  }
  mutate(s => { s.migrated = [...s.migrated, fold]; });
  return conversationsFor(chatSurfaceKey, { includeArchived: true }).filter(c => c.foldedFrom === codeKey);
}

/* ── v6.6.5 §21 — TICKET → A SPECIFIC CONVERSATION ──────────────────────────
   The canonical ticket stays in Work Queue. What arrives here is the
   WorkContextPacket and a reference back, so the conversation can show a
   context banner. There is no second ticket database, and nothing is sent: a
   handoff prepares a conversation, it does not start a turn. */
export interface HandoffDelivery {
  conversationId: string;
  created: boolean;
}

export async function deliverHandoff(args: {
  surfaceKey: string;
  provider: ProviderKey;
  /** An existing conversation, or omitted to start a new one (§21). An archived one takes no new work, so naming one starts a new one too. */
  destinationConversationId?: string;
  ticketIds: string[];
  packet: string;
  title?: string;
  diagnosisPolicy?: NonNullable<InteractConversation['handoff']>['diagnosisPolicy'];
  diagnosisModel?: string;
  attachmentEgress?: Array<{ id?: string; name?: string; include: boolean }>;
}): Promise<HandoffDelivery> {
  await ensureConversationsLoaded();
  const named = args.destinationConversationId ? conversationById(args.destinationConversationId) : null;
  const existing = named?.archived ? null : named;
  const handoff = {
    ticketIds: args.ticketIds, packet: args.packet, at: Date.now(),
    ...(args.diagnosisPolicy ? { diagnosisPolicy: args.diagnosisPolicy } : {}),
    ...(args.diagnosisModel ? { diagnosisModel: args.diagnosisModel } : {}),
    ...(args.attachmentEgress ? { attachmentEgress: args.attachmentEgress } : {}),
  };
  if (existing) {
    patchConversation(existing.id, { handoff });
    setActiveConversation(args.surfaceKey, existing.id);
    return { conversationId: existing.id, created: false };
  }
  const created = createConversation(args.surfaceKey, args.provider, {
    title: args.title ?? `Ticket ${args.ticketIds[0] ?? ''}`.trim(),
    handoff,
  });
  /* Deliberately NOT seeded into `messages`: an auto-populated transcript is a
     turn the owner did not write, one Send away from being billed. The packet
     sits on the conversation and the banner offers it. */
  return { conversationId: created.id, created: true };
}

/** The context banner's source. Null when this conversation had no handoff. */
export function handoffContext(conversationId: string): { ticketIds: string[]; packet: string; at: number } | null {
  const c = conversationById(conversationId);
  if (!c?.handoff) return null;
  return { ticketIds: c.handoff.ticketIds ?? [], packet: c.handoff.packet ?? '', at: c.handoff.at };
}
