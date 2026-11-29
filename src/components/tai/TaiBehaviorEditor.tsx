import {useState} from 'react';
import {DEFAULT_TAI_BEHAVIOR,TAI_BEHAVIOR_LIMIT,type TaiBehaviorPrefs} from '../../utils/tai/behaviorContract';
export function TaiBehaviorEditor({saved,appliedHash,live,onSave}:{saved:TaiBehaviorPrefs;appliedHash?:string;live:boolean;onSave:(text:string)=>void}){
 const [draft,setDraft]=useState(saved.text);const dirty=draft!==saved.text;
 return <div className="tai-behavior-editor" data-tai-behavior-editor><p className="field-label">Voice &amp; Behavior / System prompt</p>
  <p className="tai-fine">Local style preferences. LocAI permission, privacy and spending rules remain required; tools stay off. Save applies at your next explicit session start.</p>
  <label>Owner behavior<textarea aria-label="TIA owner behavior" value={draft} maxLength={TAI_BEHAVIOR_LIMIT} rows={6} onChange={e=>setDraft(e.target.value)}/></label>
  <div className="tai-behavior-actions"><button type="button" className="btn btn-ghost" disabled={!dirty} onClick={()=>onSave(draft)}>Save behavior</button><button type="button" className="btn btn-ghost" onClick={()=>{setDraft(DEFAULT_TAI_BEHAVIOR);onSave(DEFAULT_TAI_BEHAVIOR);}}>Reset behavior</button></div>
  <p role="status" className="tai-fine" data-tai-behavior-status>{dirty?'Unsaved changes. ': 'Saved locally. '}{live?(appliedHash===saved.hash?'Saved style snapshot applied to current session.':'Saved style pending next session; current session unchanged.'):'Saved style pending next session.'} Qwen, Grok and Gemini Live use the style overlay. The separate Apple fixture mode does not interpret this prompt.</p>
 </div>;
}
