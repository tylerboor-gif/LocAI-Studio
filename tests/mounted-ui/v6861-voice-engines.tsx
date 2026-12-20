// v6.8.6.1 Gate F, rewritten v6.8.6.6 Gate 5d — TAI Voice › Voice engines after Qwen3-TTS was removed: no Apple / Qwen3-TTS /
// Both choice; the settings that remain (fallback Apple voice, first-audio limit, keep TAI ready, idle unload) are the
// shared blocks and save; the copy names Kyutai Pocket TTS. Production TaiVoiceEngines, mounted.
import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {TaiVoiceEngines} from '../../src/components/TaiVoiceEngines';
import {loadTtsPrefs,resetTtsPrefsForTests} from '../../src/utils/tai/ttsPrefs';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const host=document.createElement('div');document.body.appendChild(host);const root=createRoot(host);
await provesAsync({claim:['v6861.tts_playback'],id:'v6866.f.voice_settings_without_qwen',evidence:['mounted-ui','production-behavior'],sourceRef:'TaiVoiceEngines (v6.8.6.6 Gate 5d)'},async()=>{
 resetTtsPrefsForTests();let changed=0;
 await act(async()=>root.render(<TaiVoiceEngines onChange={()=>changed++}/>));
 assert.equal(host.querySelector('[role="radiogroup"]'),null,'no engine choice');
 assert.doesNotMatch(host.textContent??'',/Qwen/,'nothing says Qwen');
 assert.match(host.textContent??'',/Kyutai Pocket TTS/);
 assert.equal(host.querySelectorAll('.ui-setting-row').length,4,'fallback voice, first-audio limit, keep ready, idle unload (v6.8.8.9 s9 S6: Hey TIA and quiet hours moved to Abilities › Controls › Microphone always on)');
 assert.equal(host.querySelector('select, input[type="checkbox"]'),null,'shared blocks only');
 const sw=[...host.querySelectorAll('[role="switch"]')].find(x=>/Keep TIA ready/.test(x.getAttribute('aria-label')??x.textContent??'')) as HTMLElement;assert.ok(sw,'the keep-ready switch');assert.equal(sw.getAttribute('aria-checked'),'true');
 await act(async()=>sw.click());assert.equal(loadTtsPrefs().keepReady,false);assert.equal(changed,1);
 await act(async()=>root.unmount());resetTtsPrefsForTests();
});
finishEvidenceSuite('v6861-voice-engines');
