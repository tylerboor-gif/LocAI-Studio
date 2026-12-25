import { NavRow } from './NavRow';
import { Button } from './ui';
/**
 * ConversationNavSiblings (v6.6.5.2 §4–§7)
 * Provider-local fixed conversation children and a New Chat slideout, with the
 * archived ones behind one quiet row.
 */
import { useId, useState, useSyncExternalStore } from 'react';
import type { ProviderKey } from '../types';
import {
  meaningfulActiveConversation, subscribeConversations, getConversations, conversationsFor, activeConversationId,
  createConversation, setActiveConversation,
  flushConversations, conversationById, archivedFor, archivedView, openArchivedView,
} from '../utils/conversationStore';
import { restoreNow, deleteAfterConfirm } from '../utils/conversationActions';

const SURFACE_PROVIDER: Record<string, ProviderKey> = {
  'chat': 'xai', 'code': 'xai', 'gpt-code': 'openai', 'claude-code': 'anthropic',
  'gpt-chat': 'openai',
  'gemini-chat': 'gemini',
  'claude-chat': 'anthropic',
  'kimi-chat': 'kimi',
  'deepseek-chat': 'deepseek',
  'zai-chat': 'zai',
  'alibaba-chat': 'alibaba',
};

export function providerForSurface(page: string): ProviderKey | null {
  return SURFACE_PROVIDER[page] ?? null;
}
export function isConversationSurface(page: string): boolean {
  return page in SURFACE_PROVIDER;
}
export function surfacesForProvider(provider: ProviderKey): string[] {
  return Object.entries(SURFACE_PROVIDER).filter(([, p]) => p === provider).map(([s]) => s);
}
export function activeConversationCountForProvider(provider: ProviderKey): number {
  return surfacesForProvider(provider).reduce((n, surface) => n + conversationsFor(surface).filter(meaningfulActiveConversation).length, 0);
}
export function activeConversationCountForSurface(surfaceKey: string): number {
  return conversationsFor(surfaceKey).filter(meaningfulActiveConversation).length;
}

export function ConversationNavSiblings({ surfaceKey, onSelect, selected = true }: {
  surfaceKey: string; selected?: boolean;
  onSelect: (page: string) => void;
}) {
  useSyncExternalStore(subscribeConversations, getConversations, getConversations);
  const [showArchived, setShowArchived] = useState(false);
  const archivedListId = useId();
  const provider = providerForSurface(surfaceKey);
  if (!provider) return null;

  const stored = conversationsFor(surfaceKey);
  const active = stored.filter(c=>meaningfulActiveConversation(c)||(!c.archived&&c.navigationCreated));
  const activeId=activeConversationId(surfaceKey);
  const current=activeId?conversationById(activeId):null;
  const visible=current&&!current.archived&&!active.some(c=>c.id===current.id)?[...active,current]:active;
  const archived = archivedFor(surfaceKey), reading = archivedView(surfaceKey);
  /* One row is marked as the page's: the archived chat while it is being read, else the active one. */
  const onPage = selected ? reading?.id ?? activeId : null;
  const createChat = () => {
    const created = createConversation(surfaceKey, provider, { title: 'New chat', mode: 'chat', navigationCreated:true });
    void flushConversations();
    onSelect(surfaceKey);
    void created;
  };
  const select = (id: string) => {
    setActiveConversation(surfaceKey, id);
    void flushConversations();
    onSelect(surfaceKey);
  };

  return <div className="nav-children nav-siblings" data-surface={surfaceKey} data-nav-model="fixed-children">
    {visible.map(c=><div key={c.id} className="conversation-nav-current" data-conversation={c.id} data-current={c.id===activeId?'true':'false'}><NavRow className={c.id===onPage?'active nav-child':'nav-child'} aria-current={c.id===onPage?'page':undefined} title={c.title} onClick={()=>select(c.id)}><span className="icon">◇</span><span className="nav-sibling-label">{c.title}</span></NavRow></div>)}
    {/* Above New chat, which unfolds on hover: below it, this row would move away from the pointer. */}
    {archived.length > 0 && <>
      <NavRow className="nav-child nav-archived-toggle" aria-expanded={showArchived} aria-controls={showArchived ? archivedListId : undefined}
        title="Chats you archived: read, restore or delete them" onClick={() => setShowArchived(v => !v)}>
        <span className="icon" aria-hidden>⌸</span><span className="nav-sibling-label">Archived ({archived.length})</span>
      </NavRow>
      {showArchived && <div className="nav-archived-list" id={archivedListId} role="group" aria-label="Archived chats">
        {archived.map(c => <div key={c.id} className="nav-archived-chat" data-archived-conversation={c.id}>
          <NavRow className={c.id===onPage?'active nav-child':'nav-child'} aria-current={c.id===onPage?'page':undefined} title={`Read ${c.title}`}
            onClick={() => { openArchivedView(c.id); onSelect(surfaceKey); }}><span className="nav-sibling-label">{c.title}</span></NavRow>
          <span className="nav-archived-actions">
            <Button variant="quiet" size="sm" aria-label={`Restore ${c.title}`} onClick={() => { restoreNow(c); onSelect(surfaceKey); }}>Restore</Button>
            <Button variant="quiet" size="sm" aria-label={`Delete ${c.title}`} onClick={() => deleteAfterConfirm(c)}>Delete</Button>
          </span>
        </div>)}
      </div>}
    </>}
    <NavRow className="nav-child nav-sibling-new" title="Start another conversation with this provider" onClick={createChat}><span className="nav-sibling-dot" aria-hidden>＋</span><span className="nav-sibling-label">New chat</span></NavRow>
  </div>;
}
