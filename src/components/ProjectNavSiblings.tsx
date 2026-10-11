/**
 * ProjectNavSiblings (v6.6.6 §22–§24) — ONE CONVERSATION GRAMMAR.
 *
 *   parent → current conversation → + New Chat → other conversations
 *
 * Interact settled this grammar; Projects had the same underlying capability
 * and presented it differently, so the app taught two ways to do one thing.
 *
 * ⚠️ THIS IS PRESENTATION AND MIGRATION ONLY.
 * `ChatProject.chats` already holds up to fifty conversations per project, with
 * `lastActiveChatId`, `newChat`, rename and delete all working. Nothing here
 * introduces a store, a second conversation model, or a migration of message
 * data — the audit finding was that Projects were *navigated* differently, not
 * that they were stored differently. It deliberately reuses the exact CSS class
 * names Interact uses (`nav-siblings`, `nav-sibling`, `nav-sibling-new`),
 * because a shared grammar that is merely "similar" drifts within a release.
 *
 * WHAT IS PROJECT-SPECIFIC STAYS PROJECT-SPECIFIC. Project files, cross-chat
 * awareness and project-scoped context are unchanged and are not pulled into
 * Interact's model.
 */
import { useState } from 'react';
import type { ChatProject, ProjectChat } from '../utils/projectChat';
import { newChat, MAX_CHATS_PER_PROJECT } from '../utils/projectChat';

export interface ProjectNavSiblingsProps {
  project: ChatProject | null;
  activeChatId: string | null;
  onSelect: (chatId: string) => void;
  onPatch: (chatId: string, patch: Partial<ProjectChat>) => void;
  onCreate: (chat: ProjectChat) => void;
  onDelete: (chatId: string) => void;
}

/**
 * §23 — a conversation is archived by flag, never by deletion, so history is
 * kept out of the way rather than destroyed. Mirrors Interact exactly.
 */
export function isArchived(chat: ProjectChat): boolean {
  return (chat as ProjectChat & { archived?: boolean }).archived === true;
}

/** Live conversations for this project, most recently updated first. */
export function liveChats(project: ChatProject | null): ProjectChat[] {
  if (!project) return [];
  return project.chats.filter(c => !isArchived(c)).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function archivedChats(project: ChatProject | null): ProjectChat[] {
  return (project?.chats ?? []).filter(isArchived);
}

/** §24 — the title a conversation earns from its first user turn. */
export function autoChatTitle(chat: ProjectChat): string {
  const first = chat.messages.find(m => m.role === 'user' && (m.content ?? '').trim());
  const text = (first?.content ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return chat.title || 'New chat';
  return text.length > 44 ? `${text.slice(0, 43)}…` : text;
}

export function ProjectNavSiblings({
  project, activeChatId, onSelect, onPatch, onCreate, onDelete,
}: ProjectNavSiblingsProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [notice, setNotice] = useState('');

  if (!project) return null;
  const chats = liveChats(project);
  const archived = archivedChats(project);
  const atLimit = project.chats.length >= MAX_CHATS_PER_PROJECT;
  const current = chats.find(c => c.id === activeChatId) ?? chats[0] ?? null;

  const commit = (id: string) => {
    if (draft.trim()) onPatch(id, { title: draft.trim() });
    setEditing(null);
  };

  return (
    <div className="nav-siblings" data-surface={`project:${project.id}`}>
      {current && (
        <div className="nav-sibling active" data-conversation={current.id}>
          <button type="button" className="nav-sibling-title" aria-current="true"
            onClick={() => onSelect(current.id)} title={`${current.messages.length} messages`}>
            <span className="nav-sibling-dot" aria-hidden>◇</span>
            <span className="nav-sibling-label">{current.title || autoChatTitle(current)}</span>
          </button>
          <button type="button" className="nav-sibling-picker-btn" aria-label="Choose project conversation"
            aria-expanded={pickerOpen} aria-controls={`project-conversations-${project.id}`}
            onClick={() => setPickerOpen(v => !v)}>⌄</button>
        </div>
      )}

      {pickerOpen && (
        <div className="nav-conv-picker project-conversation-picker" id={`project-conversations-${project.id}`} role="menu">
      {chats.map(c => (
        <div key={c.id} className={`nav-sibling ${activeChatId === c.id ? 'active' : ''}`} data-conversation={c.id}>
          {editing === c.id ? (
            <input autoFocus value={draft} onChange={e => setDraft(e.target.value)}
              onBlur={() => commit(c.id)}
              onKeyDown={e => {
                if (e.key === 'Enter') commit(c.id);
                if (e.key === 'Escape') setEditing(null);
              }} />
          ) : (
            <button type="button" className="nav-sibling-title"
              aria-current={activeChatId === c.id ? 'true' : undefined}
              onClick={() => { onSelect(c.id); setPickerOpen(false); }}
              onDoubleClick={() => { setEditing(c.id); setDraft(c.title); }}
              title={`${c.messages.length} message${c.messages.length === 1 ? '' : 's'}${c.originProvider ? ` · started in ${c.originProvider}` : ''}`}>
              <span className="nav-sibling-dot" aria-hidden>◇</span>
              <span className="nav-sibling-label">{c.title || autoChatTitle(c)}</span>
            </button>
          )}
          <span className="nav-sibling-actions">
            <button type="button" title="Rename" aria-label={`Rename ${c.title}`}
              onClick={() => { setEditing(c.id); setDraft(c.title); }}>✎</button>
            <button type="button" title="Archive — keeps the conversation and its history, out of this list"
              aria-label={`Archive ${c.title}`}
              onClick={() => onPatch(c.id, { archived: true } as Partial<ProjectChat>)}>⌸</button>
            <button type="button" title="Delete permanently" aria-label={`Delete ${c.title}`}
              onClick={() => {
                /* §23 — archive is the soft path; delete asks once, plainly. */
                const ok = typeof window !== 'undefined'
                  && window.confirm(`Delete “${c.title}” permanently? Archive keeps it instead.`);
                if (ok) onDelete(c.id);
              }}>✕</button>
          </span>
        </div>
      ))}

      {archived.length > 0 && (
        <div className="conv-archive">
          <button type="button" className="hub-linkbtn" onClick={() => setShowArchived(v => !v)}>
            {showArchived ? 'Hide' : `Archived (${archived.length})`}
          </button>
          {showArchived && archived.map(c => (
            <div key={c.id} className="nav-sibling muted">
              <span className="nav-sibling-label">{c.title}</span>
              <button type="button" className="hub-linkbtn"
                onClick={() => onPatch(c.id, { archived: false } as Partial<ProjectChat>)}>Restore</button>
            </div>
          ))}
        </div>
      )}
        </div>
      )}

      <div className="project-conversation-tools">
        <button type="button" className="nav-sibling-plus" disabled={atLimit}
          title={atLimit ? `This project already has ${MAX_CHATS_PER_PROJECT} conversations.` : 'Start another conversation'}
          onClick={() => {
            if (atLimit) { setNotice(`This project is at its limit of ${MAX_CHATS_PER_PROJECT} conversations.`); return; }
            const created = newChat('New chat'); onCreate(created); setNotice('');
          }}>＋ New chat</button>
        <span className="nav-provider-count">{project.chats.length}/{MAX_CHATS_PER_PROJECT}</span>
      </div>
      {notice && <span className="hub-fine" role="status">{notice}</span>}
    </div>
  );
}
