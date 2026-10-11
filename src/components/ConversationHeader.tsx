import { useState, useSyncExternalStore } from 'react';
import { TipsPill } from './TipsSlot';
import { subscribeConversations, getConversations, activeConversationId, conversationById, renameConversation, archiveConversation, deleteConversation } from '../utils/conversationStore';
/** Mounted in StudioPageHeader, not in the chat body or its navigation child. */
export function ConversationHeader({ surfaceKey, fallback }: { surfaceKey: string; fallback: string }) {
  useSyncExternalStore(subscribeConversations,getConversations,getConversations);
  const id = activeConversationId(surfaceKey), active = id ? conversationById(id) : null;
  const [renaming,setRenaming] = useState(false), [draft,setDraft] = useState('');
  const commit = () => { if(active && draft.trim())renameConversation(active.id,draft.trim());setRenaming(false); };
  return <div className="conversation-page-identity" data-active-conversation={active?.id}>
    <h1 className="studio-pagetitle">{renaming ? <input aria-label="Conversation name" autoFocus value={draft} onChange={e=>setDraft(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')commit();if(e.key==='Escape')setRenaming(false);}}/> : active?.title ?? fallback}<TipsPill/></h1>
    {active && <div className="conversation-page-actions">
      <button type="button" className="btn btn-ghost btn-sm" aria-label={`Rename ${active.title}`} onClick={()=>{setDraft(active.title);setRenaming(true);}}>Rename</button>
      <button type="button" className="btn btn-ghost btn-sm" aria-label={`Archive ${active.title}`} onClick={()=>archiveConversation(active.id)}>Archive</button>
      <button type="button" className="btn btn-ghost btn-sm" aria-label={`Delete ${active.title}`} onClick={()=>void deleteConversation(active.id,window.confirm(`Delete “${active.title}” permanently? Archive keeps it instead.`))}>Delete</button>
    </div>}
  </div>;
}
