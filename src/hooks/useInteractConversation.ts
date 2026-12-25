/**
 * useInteractConversation (v6.6.5 §14–§16) — THE MIGRATION SEAM.
 *
 * Returns the SAME `ChatSession` shape `useChatSession` has always returned —
 * `messages / setMessages / input / setInput / config / patchConfig /
 * resetConversation` — so a surface moves onto durable conversations by
 * swapping one hook call, with no change to `ChatPage`, to any sender, or to
 * any provider transport. That is the whole design: Checkpoint Two is a
 * migration, and the proof that it is one is that `utils/senders.ts`,
 * `utils/api.ts` and `utils/anthropic.ts` are untouched by it.
 *
 * Surfaces that have not moved keep calling `useChatSession` and keep working.
 * Both paths coexist on purpose, so providers can be moved one at a time and
 * each one proven before the next.
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ChatMessage, ProviderKey } from '../types';
import type { ChatConfig } from '../components/ChatConfigPanel';
import type { ChatSession } from './useChatSession';
import {
  ensureConversationsLoaded, subscribeConversations, getConversations, conversationsFor,
  conversationById, createConversation, patchConversation, renameConversation,
  archiveConversation, unarchiveConversation, deleteConversation, setActiveConversation,
  activeConversationId, ensureActiveConversation, migrateLegacySurface, setConversationMode,
  flushConversations, conversationScope, foldCodeSurface, surfaceIsFolded, homeSurface, archivedFor, closeArchivedView,
  type InteractConversation, type ConversationMode,
} from '../utils/conversationStore';

export interface InteractConversationSession extends ChatSession {
  /** Live siblings for this surface, newest first. */
  conversations: InteractConversation[];
  /** This surface's archived conversations, the most recently archived first. */
  archived: InteractConversation[];
  active: InteractConversation | null;
  ready: boolean;
  /** §16 lifecycle. */
  newConversation: (opts?: { mode?: ConversationMode; title?: string }) => string;
  selectConversation: (id: string) => void;
  rename: (id: string, title: string) => void;
  /** Archiving the active one lands on the newest live sibling, or on a fresh conversation. */
  archive: (id: string) => void;
  /** Back to the live list, and selected. */
  unarchive: (id: string) => void;
  /** Destructive; the caller must pass an explicit confirmation. */
  remove: (id: string, confirmed: boolean) => { ok: boolean; error?: string };
  /** §19 — Coding is a mode on this conversation, not another page. */
  mode: ConversationMode;
  setMode: (mode: ConversationMode) => void;
  /**
   * The key every piece of per-conversation UI state must be stored under —
   * staged image, attachments, sources, transcript window. Changes when the
   * conversation changes, which is what keeps siblings from sharing them.
   */
  scopeKey: string;
}

export function useInteractConversation(
  surfaceKey: string,
  provider: ProviderKey,
  defaults: ChatConfig,
): InteractConversationSession {
  const [ready, setReady] = useState(false);
  /* One subscription to the store; React re-renders when any conversation
     changes, including from another surface writing a handoff into ours. */
  const snapshot = useSyncExternalStore(subscribeConversations, getConversations, getConversations);

  useEffect(() => {
    let live = true;
    void (async () => {
      await ensureConversationsLoaded();
      /* STEP 2 — adopt the legacy single-session history as conversation #1
         BEFORE ensuring an active one, so an owner's existing chat is what they
         land in rather than an empty sibling above it. */
      await migrateLegacySurface(surfaceKey, provider);
      /* §19 — the provider's old standalone Code page folds in here, as Coding
         conversations. Chat surfaces only: a Code surface folding into itself
         would be a loop. */
      if (surfaceKey === 'chat' || surfaceKey.endsWith('-chat')) {
        await foldCodeSurface(surfaceKey, provider);
      }
      if (live) setReady(true);
    })();
    return () => { live = false; };
  }, [surfaceKey, provider]);

  /* A folded surface reads through to where its conversations actually live, so
     an old route renders the real thing instead of an empty parallel surface.
     It can fold after the first render, so every action below follows it. */
  const effectiveSurface = homeSurface(surfaceKey);
  const activeId = activeConversationId(effectiveSurface);
  const active = activeId ? conversationById(activeId) : null;

  /* A loaded surface always has a conversation to write in: at first, and again
     after its last live one is archived or deleted. §19 — a folded Code surface
     must not get one of its own; that is how the parallel surface would come back. */
  useEffect(() => {
    if (!ready || activeId || surfaceIsFolded(surfaceKey)) return;
    ensureActiveConversation(surfaceKey, provider, { config: defaults as unknown as Record<string, unknown> });
    // `defaults` is a fresh literal each render in App; it is only read when a
    // conversation is first created, so it must not re-run this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, activeId, surfaceKey, provider]);

  const conversations = conversationsFor(effectiveSurface);
  /* Every change to any conversation is a new snapshot, so a rename, a restore
     and an archive that leave the counts as they were are all seen. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const archived = useMemo(() => archivedFor(effectiveSurface), [effectiveSurface, snapshot]);

  /* Bound to the conversation on screen when it was handed out, not to whichever
     is active when it runs: an answer still arriving keeps going into the
     conversation it was asked in, also after that one is archived or left. */
  const setMessages = useCallback<ChatSession['setMessages']>(next => {
    if (!activeId) return;
    patchConversation(activeId, c => ({
      messages: typeof next === 'function'
        ? (next as (prev: ChatMessage[]) => ChatMessage[])(c.messages)
        : next,
    }));
  }, [activeId]);

  /* Text put in the draft while an archived conversation is being read came from
     somewhere else (its composer is not on screen): show the chat it landed in. */
  const setInput = useCallback((v: string) => {
    const id = activeConversationId(effectiveSurface);
    if (!id) return;
    closeArchivedView(effectiveSurface);
    patchConversation(id, { input: v });
  }, [effectiveSurface]);

  const setConfig = useCallback<ChatSession['setConfig']>(next => {
    const id = activeConversationId(effectiveSurface);
    if (!id) return;
    patchConversation(id, c => ({
      config: typeof next === 'function'
        ? (next as (prev: ChatConfig) => ChatConfig)({ ...defaults, ...c.config } as ChatConfig) as unknown as Record<string, unknown>
        : next as unknown as Record<string, unknown>,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveSurface]);

  const patchConfig = useCallback((patch: Partial<ChatConfig>) => {
    const id = activeConversationId(effectiveSurface);
    if (id) patchConversation(id, c => ({ config: { ...c.config, ...patch } }));
  }, [effectiveSurface]);

  /* The old `resetConversation` emptied the one session in place. With durable
     siblings that would destroy history, so it starts a new conversation
     instead — the same gesture, without the loss. */
  const newConversation = useCallback((opts: { mode?: ConversationMode; title?: string } = {}) => {
    const created = createConversation(effectiveSurface, provider, {
      title: opts.title ?? 'New chat',
      mode: opts.mode ?? 'chat',
      config: defaults as unknown as Record<string, unknown>,
    });
    return created.id;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveSurface, provider]);

  const selectConversation = useCallback((id: string) => {
    setActiveConversation(effectiveSurface, id);
    /* Switching is a reload-sensitive boundary: checkpoint now rather than
       trusting the debounce to survive whatever the owner does next. */
    void flushConversations();
  }, [effectiveSurface]);

  const setMode = useCallback((mode: ConversationMode) => {
    const id = activeConversationId(effectiveSurface);
    if (id) setConversationMode(id, mode);
  }, [effectiveSurface]);

  return {
    messages: active?.messages ?? [],
    setMessages,
    input: active?.input ?? '',
    setInput,
    config: { ...defaults, ...(active?.config ?? {}) } as ChatConfig,
    setConfig,
    patchConfig,
    resetConversation: () => { newConversation(); },
    conversations, archived, active, ready,
    newConversation, selectConversation,
    rename: renameConversation,
    archive: (id: string) => archiveConversation(id),
    unarchive: unarchiveConversation,
    remove: deleteConversation,
    mode: active?.mode ?? 'chat',
    setMode,
    scopeKey: conversationScope(effectiveSurface, active?.id),
  };
}
