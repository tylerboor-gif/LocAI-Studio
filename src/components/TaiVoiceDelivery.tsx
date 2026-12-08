/**
 * v6.8.6.3 Gate A (§3.2/§3.2b) — how TIA speaks, in TAI Voice: her speed (every engine), whether her chosen voice is
 * ready, how long a reply waits for it while it warms up, and the one opt-in that lets an Apple voice stand in while
 * warming. A reply never switches voices: without the opt-in, a reply whose voice is not ready in time is shown as text.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { loadTtsPrefs, saveTtsPrefs, subscribeTtsPrefs, ttsPrefsRevision, isQwenVoice, SPEED_MIN, SPEED_MAX, QUIET_MINUTES, type QuietMinutes } from '../utils/tai/ttsPrefs';
import { Surface, SurfaceHead, SettingRow, Toggle, Select, Button, Segmented } from './ui';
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
  /* v6.8.6.4 Gate 5: a Surface sized to its content in the TAI Voice side column; Toggle and Select from the shared blocks. */
  return <Surface className="tai-voice-delivery" aria-labelledby="tai-voice-delivery-h" data-tai-voice-delivery>
    <SurfaceHead id="tai-voice-delivery-h" title="How TIA speaks" help="How fast she talks, and whether her voice is ready." />
    <label className="tai-voice-speed" data-tai-voice-speed={p.speed}>
      <span>Speed <output>{p.speed.toFixed(2).replace(/0$/, '')}×</output></span>
      <input type="range" aria-label="TIA’s speaking speed" aria-describedby="tai-voice-speed-help" min={SPEED_MIN} max={SPEED_MAX} step={0.05} value={p.speed} onChange={e => saveTtsPrefs({ speed: Number(e.target.value) })} />
      <span className="tai-voice-speed-scale" aria-hidden><span>0.75×</span><span>1×</span><span>1.5×</span></span>
      {/* v6.8.8 Gate A item 9: Speed's own help line. Checked in code: an Apple voice takes it as its rate, and a Pocket or
          other generated voice as LocAI Voice's time-stretch (speechVoiceFields → the launcher's speak → playAudio's speed). */}
      <span className="ui-setting-help" id="tai-voice-speed-help" data-tai-voice-speed-help>Applies to every voice, Pocket voices included, from TIA’s next sentence.</span>
    </label>
    {p.speed !== 1 && <Button size="sm" variant="quiet" onClick={() => saveTtsPrefs({ speed: 1 })}>Reset to 1×</Button>}
    {/* v6.8.8.6 session 6B (C5): the quiet stretch that ends listening, as a row of pills (Segmented: a radio group, no
        caret, no dropdown). Applied to the next conversation; one already listening keeps its length. */}
    <SettingRow label="Stop listening after quiet" data-tai-voice-quiet={p.quietMinutes}
      help="How long nothing is said, by you or by her, before she stops listening. From your next conversation."
      control={<Segmented label="Minutes of quiet before TIA stops listening" value={String(p.quietMinutes)} onChange={v => saveTtsPrefs({ quietMinutes: Number(v) as QuietMinutes })}
        tabs={QUIET_MINUTES.map(m => ({ id: String(m), label: `${m} min`, title: `${m} minute${m === 1 ? '' : 's'}${m === 5 ? ' (default)' : ''}` }))} />} />
    <SettingRow label="TIA’s voice" help={<span className="tai-voice-ready" data-tai-voice-ready={state}><span className="tai-chip" data-state={state === 'ready' || state === 'apple' ? 'ready' : state === 'warming' || state === 'cold' || state === 'loaded' ? 'checking' : state === 'unavailable' ? 'failed' : 'unknown'}>{qwen ? voiceReadinessLabel(ready) : 'Ready (Apple voice)'}</span></span>}
      control={qwen && state !== 'ready' && state !== 'warming' ? <Button size="sm" onClick={() => void ensureVoiceWarm(voiceId)}>Load it now</Button> : null} />
    {qwen && <>
      <SettingRow label="Wait for TIA’s voice" help="How long a reply waits while her voice warms up."
        control={<Select label="How long a reply waits for TIA’s voice" width="sm" value={String(p.warmWaitMs)} onChange={v => saveTtsPrefs({ warmWaitMs: Number(v) })}
          options={[1000, 2000, 3000, 5000, 8000].map(ms => ({ value: String(ms), label: `${ms / 1000} s${ms === 3000 ? ' (default)' : ''}` }))} />} />
      <SettingRow label="Use the Apple voice while warming up" data-tai-apple-while-warming={p.appleWhileWarming ? 'on' : 'off'}
        help={p.appleWhileWarming ? 'If TIA’s voice is not ready, an Apple voice speaks that whole reply (a reply never switches voices midway).' : 'Off: if TIA’s voice is not ready in time, that reply is shown as text, and TIA speaks in her own voice from the next one.'}
        control={<Toggle label="Use the Apple voice while warming up" checked={p.appleWhileWarming} onChange={on => saveTtsPrefs({ appleWhileWarming: on })} />} />
    </>}
  </Surface>;
}
