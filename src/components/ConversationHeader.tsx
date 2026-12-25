import { useState, useSyncExternalStore } from 'react';
import { TipsPill } from './TipsSlot';
import { Button } from './ui';
import { subscribeConversations, getConversations, activeConversationId, conversationById, renameConversation, archivedView, homeSurface } from '../utils/conversationStore';
import { archiveNow, restoreNow, deleteAfterConfirm } from '../utils/conversationActions';
/** Mounted in StudioPageHeader, not in the chat body or its navigation child. It names the conversation on screen: the
 *  active one, or the archived one being read, and its buttons act on that one. */
export function ConversationHeader({ surfaceKey, fallback }: { surfaceKey: string; fallback: string }) {
  useSyncExternalStore(subscribeConversations,getConversations,getConversations);
  const id = activeConversationId(homeSurface(surfaceKey)), active = id ? conversationById(id) : null;
  const archived = archivedView(surfaceKey), shown = archived ?? active;
  const [renaming,setRenaming] = useState(false), [draft,setDraft] = useState('');
  const commit = () => { if(active && draft.trim())renameConversation(active.id,draft.trim());setRenaming(false); };
  return <div className="conversation-page-identity" data-active-conversation={active?.id}>
    <h1 className="studio-pagetitle">{renaming && !archived ? <input aria-label="Conversation name" autoFocus value={draft} onChange={e=>setDraft(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')commit();if(e.key==='Escape')setRenaming(false);}}/> : shown?.title ?? fallback}<TipsPill/></h1>
    {shown && <div className="conversation-page-actions">
      {archived
        ? <Button variant="quiet" size="sm" aria-label={`Restore ${archived.title}`} onClick={()=>restoreNow(archived)}>Restore</Button>
        : <>
          <Button variant="quiet" size="sm" aria-label={`Rename ${shown.title}`} onClick={()=>{setDraft(shown.title);setRenaming(true);}}>Rename</Button>
          <Button variant="quiet" size="sm" aria-label={`Archive ${shown.title}`} onClick={()=>archiveNow(shown)}>Archive</Button>
        </>}
      <Button variant="quiet" size="sm" aria-label={`Delete ${shown.title}`} onClick={()=>deleteAfterConfirm(shown)}>Delete</Button>
    </div>}
  </div>;
}
