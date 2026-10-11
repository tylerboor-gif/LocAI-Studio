import { useState } from 'react';
import type { SavedSystemPrompt } from '../types';
import { SavedPromptList } from './SavedPromptList';
/** Save → drawer, with one compact hierarchy on every provider rail. */
export function SavedPromptControl({ content, prompts, onSave, onLoad, onDelete }: { content: string; prompts: SavedSystemPrompt[]; onSave?: (name:string,content:string)=>void; onLoad:(content:string)=>void; onDelete?:(id:string)=>void }) {
  const [editing,setEditing]=useState(false),[name,setName]=useState('');
  const save=()=>{if(!content.trim()||!onSave)return;onSave(name.trim(),content);setName('');setEditing(false);};
  return <div className="saved-prompt-control">
    {onSave && (!editing ? <button type="button" className="btn btn-ghost btn-sm" disabled={!content.trim()} onClick={()=>setEditing(true)}>Save system prompt</button> : <div className="saved-prompt-save"><input autoFocus aria-label="Saved prompt name" placeholder="Name (optional)" value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')save();if(e.key==='Escape')setEditing(false);}}/><button type="button" className="btn btn-primary btn-sm" onClick={save}>Save</button><button type="button" className="btn btn-ghost btn-sm" aria-label="Cancel saving prompt" onClick={()=>setEditing(false)}>×</button></div>)}
    <SavedPromptList prompts={prompts} onLoad={onLoad} onDelete={onDelete}/>
  </div>;
}
