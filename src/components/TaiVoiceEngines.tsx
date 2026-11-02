import { useState,useSyncExternalStore } from 'react';
import { effectiveEngines,loadTtsPrefs,saveTtsPrefs,subscribeTtsPrefs,ttsPrefsRevision,type VoiceEngines } from '../utils/tai/ttsPrefs';
import { nativeInvoke } from '../utils/tai/nativeClient';
import { ttsCall } from '../utils/tai/ttsClient';
export function TaiVoiceEngines({savedCount,onChange}:{savedCount?:number;onChange?:()=>void}) {
 useSyncExternalStore(subscribeTtsPrefs,ttsPrefsRevision,ttsPrefsRevision);
 const p=loadTtsPrefs(),engine=effectiveEngines(savedCount);
 const [voices,setVoices]=useState<Array<{id:string;label:string}>>([]),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const patch=(v:Parameters<typeof saveTtsPrefs>[0])=>{saveTtsPrefs(v);onChange?.();};
 return <div className="tai-voice-engines" data-voice-engines>
  <div className="locai-pill-group" role="radiogroup" aria-label="Voice engines">{(['apple','qwen','both'] as VoiceEngines[]).map(e=><button type="button" role="radio" aria-checked={engine===e} className={`locai-pill${engine===e?' on':''}`} key={e} onClick={()=>patch({engines:e})}>{e==='apple'?'Apple':e==='qwen'?'Qwen3-TTS':'Both'}</button>)}</div>
  <p className="tai-fine">Voice menu choices apply to the next session. Apple is used until you save a Qwen voice, then Both unless you choose otherwise.</p>
  <label>Fallback Apple voice<select aria-label="Fallback Apple voice" value={p.fallbackAppleVoice??''} onChange={e=>patch({fallbackAppleVoice:e.target.value||null})}><option value="">System default</option>{p.fallbackAppleVoice&&!voices.some(v=>v.id===p.fallbackAppleVoice)&&<option value={p.fallbackAppleVoice}>Saved Apple selection</option>}{voices.map(v=><option value={v.id} key={v.id}>{v.label}</option>)}</select></label>
  <button type="button" className="locai-pill" disabled={busy} onClick={()=>{setBusy(true);void nativeInvoke<{voices:Array<{id:string;label:string}>}>('voice','voice','voices').then(({result})=>{setVoices(result.voices??[]);setNotice('Installed Apple voices loaded.');}).catch(e=>setNotice(String(e.message))).finally(()=>setBusy(false));}}>Load installed Apple voices</button>
  <label>First audio limit (ms)<input aria-label="First audio limit (ms)" type="number" min={500} max={5000} step={100} value={p.firstAudioMs} onChange={e=>patch({firstAudioMs:Number(e.target.value)})}/></label>
  <label>Idle unload (minutes)<input aria-label="Idle unload (minutes)" type="number" min={1} max={120} value={p.idleUnloadMin} onChange={e=>{const n=Number(e.target.value);patch({idleUnloadMin:n});void ttsCall('settings',{idleUnloadMin:n}).then(()=>setNotice('Idle unload updated.')).catch(e=>setNotice(e.message));}}/></label>
  <p className="tai-fine" role="status">{notice||(p.appleWhileWarming?'If Qwen is not ready or fails, your Apple fallback voice speaks that whole reply (never switching midway). No paid provider.':'If Qwen is not ready in time, that reply is shown as text; an Apple voice stands in only if you turn on “Use the Apple voice while warming up” in TAI Voice. No paid provider.')}</p>
 </div>;
}
