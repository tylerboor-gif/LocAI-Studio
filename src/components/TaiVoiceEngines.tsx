import { useState,useSyncExternalStore } from 'react';
import { loadTtsPrefs,saveTtsPrefs,subscribeTtsPrefs,ttsPrefsRevision } from '../utils/tai/ttsPrefs';
import { nativeInvoke } from '../utils/tai/nativeClient';
import { SettingRow, Select, Field, Button, Toggle } from './ui';
import { HEY_TIA_LABEL, heyTiaOn, setHeyTia, subscribeHeyTia, heyTiaRevision, readHeyTia } from '../utils/tai/ambient/heyTia';
import { disarmAmbient, getAmbient } from '../utils/tai/ambient/ambient';
import { standingPrefsGet } from '../utils/tai/standing/client';
import { quietHoursOf, quietWords } from '../utils/tai/standing/speakUp';
import { requestTestLabView } from '../utils/tai/hostBridge';
import { useEffect } from 'react';
/* v6.8.6.4 Gate 5: Select, Field and Button from the shared blocks (no native select, no full-width inputs).
   v6.8.6.6 Gate 5d: Qwen3-TTS is removed, so the Apple / Qwen3-TTS / Both choice is gone: TIA speaks with Kyutai Pocket
   TTS, and the Apple voice below stands in when it can't. Idle unload goes to Pocket. */
const pocketSettings=(body:Record<string,unknown>)=>fetch('/launcher/tai/pocket/settings',{method:'POST',headers:{'X-LocAI-Client':'locai-app','Content-Type':'application/json'},body:JSON.stringify(body)}).then(r=>{if(!r.ok)throw new Error(`HTTP ${r.status}`);});
export function TaiVoiceEngines({onChange}:{onChange?:()=>void}) {
 useSyncExternalStore(subscribeTtsPrefs,ttsPrefsRevision,ttsPrefsRevision);
 const p=loadTtsPrefs();
 const [voices,setVoices]=useState<Array<{id:string;label:string}>>([]),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const patch=(v:Parameters<typeof saveTtsPrefs>[0])=>{saveTtsPrefs(v);onChange?.();};
 return <div className="tai-voice-engines" data-voice-engines>
  <SettingRow label="Fallback Apple voice" help="Speaks a whole reply when TIA’s own voice can’t." control={<><Select label="Fallback Apple voice" width="md" value={p.fallbackAppleVoice??''} onChange={v=>patch({fallbackAppleVoice:v||null})}
    options={[{value:'',label:'System default'},...(p.fallbackAppleVoice&&!voices.some(v=>v.id===p.fallbackAppleVoice)?[{value:p.fallbackAppleVoice,label:'Saved Apple selection'}]:[]),...voices.map(v=>({value:v.id,label:v.label}))]} />
    <Button size="sm" variant="quiet" disabled={busy} onClick={()=>{setBusy(true);void nativeInvoke<{voices:Array<{id:string;label:string}>}>('voice','voice','voices').then(({result})=>{setVoices(result.voices??[]);setNotice('Installed Apple voices loaded.');}).catch(e=>setNotice(String(e.message))).finally(()=>setBusy(false));}}>Load installed voices</Button></>} />
  <SettingRow label="First audio limit" help="Milliseconds before a reply gives up waiting for its first audio." control={<Field aria-label="First audio limit (ms)" type="number" width="sm" min={500} max={5000} step={100} value={p.firstAudioMs} onChange={e=>patch({firstAudioMs:Number(e.target.value)})}/>} />
  {/* v6.8.8.7 s4 (D3): "Hey TIA" while LocAI is open; (D2) where quiet hours are, and what they are now. */}
  <HeyTiaRow />
  <QuietHoursRow />
  <SettingRow label="Keep TIA ready while LocAI is open" help="Gets her voice, models and helpers ready in the background and again after an unload. Never listens or calls a cloud service." control={<Toggle label="Keep TIA ready while LocAI is open" checked={p.keepReady} onChange={v=>patch({keepReady:v})} />} />
  <SettingRow label="Idle unload" help={p.keepReady?"Paused while TIA is kept ready, so her voice stays loaded.":"Minutes before an unused voice model is unloaded."} control={<Field aria-label="Idle unload (minutes)" type="number" width="sm" min={1} max={120} value={p.idleUnloadMin} disabled={p.keepReady} onChange={e=>{const n=Number(e.target.value);patch({idleUnloadMin:n});void pocketSettings({idleUnloadMin:n}).then(()=>setNotice('Idle unload updated.')).catch(e=>setNotice(e.message));}}/>} />
  <p className="tai-fine" role="status">{notice||'TIA speaks with Kyutai Pocket TTS on this Mac. If her voice is not ready in time or fails, your Apple fallback voice speaks that whole reply (never switching midway). No paid provider.'}</p>
 </div>;
}

/** D3: one toggle. On asks for his one yes (a standing consent); off ends it and stops listening now. */
function HeyTiaRow() {
  useSyncExternalStore(subscribeHeyTia, heyTiaRevision, heyTiaRevision);
  const [why, setWhy] = useState('');
  useEffect(() => { void readHeyTia(); }, []);
  const on = heyTiaOn();
  const flip = async (v: boolean) => { try { await setHeyTia(v); if (!v && getAmbient().armed) await disarmAmbient('owner'); setWhy(''); } catch (e) { setWhy((e as Error).message); } };
  return <SettingRow label={HEY_TIA_LABEL} data-tai-hey-tia={on ? 'on' : 'off'}
    help={on ? 'On: she listens for “Hey TIA” whenever LocAI is open, and the microphone shows it. Anything not said to her is dropped inside LocAI Voice: never sent, stored or recorded.' : 'Off: you turn listening on yourself, for 30 minutes at a time.'}
    control={<Toggle label={HEY_TIA_LABEL} checked={on} onChange={v => void flip(v)} />}>{why && <p className="tn-error" role="alert">{why}</p>}</SettingRow>;
}
/** D2: where quiet hours are, and what they are now (the default when he set none). */
function QuietHoursRow() {
  const [words, setWords] = useState('Reading…');
  useEffect(() => { void standingPrefsGet().then(p => setWords(quietWords(quietHoursOf(p)))).catch(() => setWords('Quiet hours could not be read.')); }, []);
  return <SettingRow label="Quiet hours" data-tai-quiet-hours-line help={`${words} She doesn’t speak up then (a timer you set still rings); a brief at LocAI’s start shows in Mini TIA instead.`}
    control={<Button size="sm" variant="quiet" onClick={() => requestTestLabView('tai-capabilities')} data-tai-quiet-hours-open>Change</Button>} />;
}
