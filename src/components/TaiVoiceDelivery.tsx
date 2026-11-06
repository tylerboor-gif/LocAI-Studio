/**
 * v6.8.6.3 Gate A (§3.2/§3.2b) — how TAI speaks, in TAI Voice: his speed (every engine), whether his chosen voice is
 * ready, how long a reply waits for it while it warms up, and the one opt-in that lets an Apple voice stand in while
 * warming. A reply never switches voices: without the opt-in, a reply whose voice is not ready in time is shown as text.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { loadTtsPrefs, saveTtsPrefs, subscribeTtsPrefs, ttsPrefsRevision, isQwenVoice, SPEED_MIN, SPEED_MAX } from '../utils/tai/ttsPrefs';
import { checkVoiceReadiness, ensureVoiceWarm, lastVoiceReadiness, subscribeVoiceReadiness, voiceReadinessLabel, voiceReadinessRevision } from '../utils/tai/voiceReadiness';

export function TaiVoiceDelivery({ voiceId }: { voiceId?: string | null }) {
  useSyncExternalStore(subscribeTtsPrefs, ttsPrefsRevision, ttsPrefsRevision);
  useSyncExternalStore(subscribeVoiceReadiness, voiceReadinessRevision, voiceReadinessRevision);
  const p = loadTtsPrefs(), qwen = isQwenVoice(voiceId), ready = qwen ? lastVoiceReadiness(voiceId) : null;
  useEffect(() => {
    if (!qwen) return;
    void checkVoiceReadiness(voiceId);
    const t = setInterval(() => { if (lastVoiceReadiness(voiceId)?.state === 'warming') void checkVoiceReadiness(voiceId); }, 1500);
    return () => clearInterval(t);
  }, [voiceId, qwen]);
  const state = qwen ? ready?.state ?? 'unknown' : 'apple';
  return <section className="ttune-card tai-voice-delivery" aria-labelledby="tai-voice-delivery-h" data-tai-voice-delivery>
    <header className="ttune-card-head"><h3 id="tai-voice-delivery-h">How TAI speaks</h3><p>Speed applies from TAI’s next sentence, in every voice.</p></header>
    <label className="tai-voice-speed" data-tai-voice-speed={p.speed}>
      <span>Speed <output>{p.speed.toFixed(2).replace(/0$/, '')}×</output></span>
      <input type="range" aria-label="TAI’s speaking speed" min={SPEED_MIN} max={SPEED_MAX} step={0.05} value={p.speed} onChange={e => saveTtsPrefs({ speed: Number(e.target.value) })} />
      <span className="tai-voice-speed-scale" aria-hidden><span>0.75×</span><span>1×</span><span>1.5×</span></span>
    </label>
    {p.speed !== 1 && <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => saveTtsPrefs({ speed: 1 })}>Reset to 1×</button>}
    <div className="tai-voice-ready" data-tai-voice-ready={state}>
      <span className="tai-chip" data-state={state === 'ready' || state === 'apple' ? 'ready' : state === 'warming' || state === 'cold' || state === 'loaded' ? 'checking' : state === 'unavailable' ? 'failed' : 'unknown'}>{qwen ? voiceReadinessLabel(ready) : 'Ready (Apple voice)'}</span>
      {qwen && state !== 'ready' && state !== 'warming' && <button type="button" className="locai-pill" onClick={() => void ensureVoiceWarm(voiceId)}>Load it now</button>}
    </div>
    {qwen && <>
      <label className="hub-field">Wait for TAI’s voice
        <select aria-label="How long a reply waits for TAI’s voice" value={p.warmWaitMs} onChange={e => saveTtsPrefs({ warmWaitMs: Number(e.target.value) })}>
          {[1000, 2000, 3000, 5000, 8000].map(ms => <option key={ms} value={ms}>{ms / 1000} s{ms === 3000 ? ' (default)' : ''}</option>)}
        </select>
      </label>
      <label className="gp-switch tn-switch" data-switch-on={p.appleWhileWarming} data-tai-apple-while-warming={p.appleWhileWarming ? 'on' : 'off'}>
        <input type="checkbox" role="switch" aria-label="Use the Apple voice while warming up" checked={p.appleWhileWarming} onChange={e => saveTtsPrefs({ appleWhileWarming: e.target.checked })} />
        <span className="gp-switch-track" aria-hidden />
        <span><strong>Use the Apple voice while warming up <span className="tn-switch-state" data-switch-state>{p.appleWhileWarming ? 'On' : 'Off'}</span></strong>
          <small>{p.appleWhileWarming ? 'If TAI’s voice is not ready, an Apple voice speaks that whole reply (a reply never switches voices midway).' : 'Off: if TAI’s voice is not ready in time, that reply is shown as text, and TAI speaks in his own voice from the next one.'}</small></span>
      </label>
    </>}
  </section>;
}
