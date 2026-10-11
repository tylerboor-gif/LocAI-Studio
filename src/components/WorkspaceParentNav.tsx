import {useEffect,useState} from 'react';
import {NavRow} from './NavRow';
export interface ParentNavItem {id:string;name:string;chats:Array<{id:string;title:string;messages:unknown[];archived?:boolean}>}
export function WorkspaceParentNav({items,selectedParent,selectedChild,kind,newName,onNewName,onCreate,canCreate,childLimit,onSelect,onNewChild}:{items:ParentNavItem[];selectedParent:string;selectedChild:string;kind:'Project'|'Roundtable';newName:string;onNewName:(v:string)=>void;onCreate:()=>void;canCreate:boolean;childLimit:number;onSelect:(p:string,c?:string)=>void;onNewChild:(p:string)=>void}) {
 const [expanded,setExpanded]=useState(selectedParent);
 const [creating,setCreating]=useState(false);
 useEffect(()=>setExpanded(selectedParent),[selectedParent]);
 const create=()=>{if(canCreate&&newName.trim()){onCreate();setCreating(false);}};
 return <section className="workspace-parent-nav" aria-label={`${kind} navigation`}>
  {creating?<div className="workspace-create"><input autoFocus aria-label={`New ${kind} name`} placeholder={`New ${kind.toLowerCase()}…`} value={newName} onChange={e=>onNewName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')create();if(e.key==='Escape')setCreating(false);}}/><button className="btn btn-ghost" aria-label={`Create ${kind}`} disabled={!canCreate||!newName.trim()} onClick={create}>✓</button><button className="btn btn-ghost" aria-label="Cancel creation" onClick={()=>setCreating(false)}>×</button></div>:<NavRow disabled={!canCreate} onClick={()=>setCreating(true)}>＋ New {kind}</NavRow>}
  {items.map(p=><div key={p.id} className="workspace-nav-parent" data-parent-id={p.id}>
   <NavRow className={p.id===selectedParent?'is-active':''} aria-expanded={expanded===p.id} onClick={()=>{if(p.id===selectedParent)setExpanded(v=>v===p.id?'':p.id);else{setExpanded(p.id);onSelect(p.id);}}}>{p.name}</NavRow>
   {expanded===p.id&&p.id===selectedParent&&<div className="workspace-nav-children nav-siblings" data-parent-children={p.id}>{p.chats.map(c=><NavRow key={c.id} className={c.id===selectedChild?'is-active':''} onClick={()=>onSelect(p.id,c.id)} title={`${c.messages.length} turns`}>{c.archived?'Archived · ':''}{c.title}</NavRow>)}<NavRow className="nav-sibling-new" disabled={p.chats.length>=childLimit} onClick={()=>onNewChild(p.id)}>＋ New {kind==='Project'?'chat':'session'}</NavRow></div>}
  </div>)}
 </section>;
}
