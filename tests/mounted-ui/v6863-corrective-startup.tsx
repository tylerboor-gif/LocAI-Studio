import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { idbPutStrict } from '../../src/utils/idb';
import { saveVoicePrefs, saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { saveTtsPrefs, setQwenRollbackForTests } from '../../src/utils/tai/ttsPrefs';
// v6.8.6.4 Owner Stop B: Qwen3-TTS is retired (voices unavailable). This file tests its kept rollback path until it leaves.
setQwenRollbackForTests(true);
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
await provesAsync({claim:'v6863.voice',id:'corrective.saved_voice_discovered_before_dropdown_opens',evidence:['production-mount','production-callsite'],sourceRef:'actual TestLab → TaiAppHost startup useTaiVoices → fixture launcher → closed VoicePill'},async()=>{
 const L=await ttsLauncher('all-downloaded'),old=globalThis.fetch;const host=document.createElement('div'),rail=document.createElement('div');document.body.append(host,rail);const root=createRoot(host);
 try{await L.listen();globalThis.fetch=L.fetcher;saveTaiTransportPreference('qwen-apple');saveTtsPrefs({engines:'both'});saveVoicePrefs({'qwen-apple':'qwen:preset:Ryan'});await idbPutStrict('test-lab:experiments:v1',JSON.stringify([{id:'tai-companion',status:'experiment',note:'',updatedAt:0}]));
 await act(async()=>root.render(<><BannerSlot/><TestLab active settingsRailEl={rail} onNavigate={async()=>{}}/></>));
 const end=Date.now()+12000;while(!/Voice · Ryan/.test(host.textContent??'')&&Date.now()<end)await act(async()=>{await new Promise(r=>setTimeout(r,50));});
 assert.match(host.textContent??'',/Voice · Ryan/);assert.equal(document.querySelector('[data-tai-voice-popup]'),null,'roster loaded without opening selector');
 assert.ok(!L.events.some(e=>e.type==='micStarted'),'voice discovery did not capture microphone');
 }finally{await act(async()=>root.unmount());host.remove();rail.remove();globalThis.fetch=old;await L.close();}
});
finishEvidenceSuite('Saved voice startup selection: real host and fixture native voice roster, no physical microphone or hardware voice claim.');
