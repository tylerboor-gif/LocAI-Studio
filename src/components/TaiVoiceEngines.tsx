import { useState,useSyncExternalStore } from 'react';
import { effectiveEngines,loadTtsPrefs,saveTtsPrefs,subscribeTtsPrefs,ttsPrefsRevision,type VoiceEngines } from '../utils/tai/ttsPrefs';
import { nativeInvoke } from '../utils/tai/nativeClient';
import { ttsCall } from '../utils/tai/ttsClient';
import { SettingRow, Select, Field, Button, Toggle } from './ui';
/* v6.8.6.4 Gate 5: Select, Field and Button from the shared blocks (no native select, no full-width inputs). */
export function TaiVoiceEngines({savedCount,onChange}:{savedCount?:number;onChange?:()=>void}) {
 useSyncExternalStore(subscribeTtsPrefs,ttsPrefsRevision,ttsPrefsRevision);
 const p=loadTtsPrefs(),engine=effectiveEngines(savedCount);
 const [voices,setVoices]=useState<Array<{id:string;label:string}>>([]),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const patch=(v:Parameters<typeof saveTtsPrefs>[0])=>{saveTtsPrefs(v);onChange?.();};
 return <div className="tai-voice-engines" data-voice-engines>
  <div className="locai-pill-group" role="radiogroup" aria-label="Voice engines">{(['apple','qwen','both'] as VoiceEngines[]).map(e=><button type="button" role="radio" aria-checked={engine===e} className={`locai-pill${engine===e?' on':''}`} key={e} onClick={()=>patch({engines:e})}>{e==='apple'?'Apple':e==='qwen'?'Qwen3-TTS':'Both'}</button>)}</div>
  <p className="tai-fine">Voice menu choices apply to the next session. Apple is used until you save a Qwen voice, then Both unless you choose otherwise.</p>
  <SettingRow label="Fallback Apple voice" help="Speaks a whole reply when TAI’s own voice can’t." control={<><Select label="Fallback Apple voice" width="md" value={p.fallbackAppleVoice??''} onChange={v=>patch({fallbackAppleVoice:v||null})}
    options={[{value:'',label:'System default'},...(p.fallbackAppleVoice&&!voices.some(v=>v.id===p.fallbackAppleVoice)?[{value:p.fallbackAppleVoice,label:'Saved Apple selection'}]:[]),...voices.map(v=>({value:v.id,label:v.label}))]} />
    <Button size="sm" variant="quiet" disabled={busy} onClick={()=>{setBusy(true);void nativeInvoke<{voices:Array<{id:string;label:string}>}>('voice','voice','voices').then(({result})=>{setVoices(result.voices??[]);setNotice('Installed Apple voices loaded.');}).catch(e=>setNotice(String(e.message))).finally(()=>setBusy(false));}}>Load installed voices</Button></>} />
  <SettingRow label="First audio limit" help="Milliseconds before a reply gives up waiting for its first audio." control={<Field aria-label="First audio limit (ms)" type="number" width="sm" min={500} max={5000} step={100} value={p.firstAudioMs} onChange={e=>patch({firstAudioMs:Number(e.target.value)})}/>} />
  <SettingRow label="Keep TAI ready while LocAI is open" help="Gets his voice, models and helpers ready in the background and again after an unload. Never listens or calls a cloud service." control={<Toggle label="Keep TAI ready while LocAI is open" checked={p.keepReady} onChange={v=>patch({keepReady:v})} />} />
  <SettingRow label="Idle unload" help={p.keepReady?"Paused while TAI is kept ready, so his voice stays loaded.":"Minutes before an unused voice model is unloaded."} control={<Field aria-label="Idle unload (minutes)" type="number" width="sm" min={1} max={120} value={p.idleUnloadMin} disabled={p.keepReady} onChange={e=>{const n=Number(e.target.value);patch({idleUnloadMin:n});void ttsCall('settings',{idleUnloadMin:n}).then(()=>setNotice('Idle unload updated.')).catch(e=>setNotice(e.message));}}/>} />
  <p className="tai-fine" role="status">{notice||(p.appleWhileWarming?'If Qwen is not ready or fails, your Apple fallback voice speaks that whole reply (never switching midway). No paid provider.':'If Qwen is not ready in time, that reply is shown as text; an Apple voice stands in only if you turn on “Use the Apple voice while warming up” in TAI Voice. No paid provider.')}</p>
 </div>;
}
