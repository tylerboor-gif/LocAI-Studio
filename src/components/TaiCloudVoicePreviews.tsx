// ── TaiCloudVoicePreviews.tsx (v6.8.8.11 session 2, Gate B; Ty 12-22, locked) — TIA › Voice: hear a cloud voice, paid for once ──
// Gemini Live's and Grok Realtime's voices, the same lists as the voice picker, saying a line he can change. A clip already on
// this Mac plays at once for $0, with Zero-egress on too; any other is made once by the provider on his own key, at the price
// said beside the button, and kept. Nothing plays or is asked for without his press. `blocked`: why a clip may not play now (a
// conversation or minutes have the microphone); a clip playing then stops, as it does when TIA starts to speak.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Badge, Button, ButtonRow, Field, Segmented, Select, Surface, SurfaceHead } from './ui';
import { cloudPrefsRevision, cloudBlockedReason, subscribeCloudPrefs } from '../utils/tai/cloudPrefs';
import { geminiLiveProfilesVersion, subscribeGeminiLiveProfiles } from '../utils/tai/geminiLiveProfiles';
import { sayingNow, stopSaying, subscribeSaying } from '../utils/tai/triggers/sayAloud';
import {
  clearPreviewClips, clipFor, geminiPreviewKeys, loadPreviewChoice, playPreview, previewAudio, previewClips, previewActive, previewDefaultVoice, previewPlaying, previewRevision, previewRoster,
  previewText, previewUsd, previewWanted, readyPreview, savePreviewChoice, stopPreview, subscribePreview, PREVIEW_TEXT_DEFAULT, PREVIEW_TEXT_MAX, type PreviewChoice, type PreviewClip, type PreviewProvider,
} from '../utils/tai/voicePreviews';

const PLAY_ID = 'cloud-voice-preview';
/** A few hundredths of a cent, said so it can be read: "$0.0005", "$0.012". Pure. */
export const smallUsd = (usd: number): string => `$${usd >= 0.01 ? usd.toFixed(3) : usd >= 0.0001 ? usd.toFixed(4) : '0.0001'}`;

export function TaiCloudVoicePreviews({ xaiApiKey, blocked = null }: { xaiApiKey?: string; blocked?: string | null }) {
  const [choice, setChoice] = useState<PreviewChoice>(loadPreviewChoice);
  const [clips, setClips] = useState<PreviewClip[]>([]);
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  useSyncExternalStore(subscribePreview, previewRevision, previewRevision);
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision, cloudPrefsRevision);
  useSyncExternalStore(subscribeGeminiLiveProfiles, geminiLiveProfilesVersion, geminiLiveProfilesVersion);
  const speaking = useSyncExternalStore(subscribeSaying, sayingNow, sayingNow);
  const change = (p: Partial<PreviewChoice>) => { const next = { ...choice, ...p }; setChoice(next); savePreviewChoice(next); setSaid(null); };
  const read = useCallback(() => previewClips().then(setClips, () => undefined), []);
  useEffect(() => { void read(); }, [read]);
  // Stop, leaving the page or something with the microphone: a clip still on its way is kept, and does not play when it arrives.
  const quiet = useCallback(() => { stopPreview(); }, []);
  useEffect(() => quiet, [quiet]);
  useEffect(() => { if (blocked || speaking) quiet(); }, [blocked, speaking, quiet]);

  const { provider } = choice, roster = previewRoster(provider), voiceId = choice.voice[provider] ?? previewDefaultVoice(provider);
  const text = previewText(choice.text), saved = text ? clipFor(clips, provider, voiceId, text) : null, keys = geminiPreviewKeys(choice.tier);
  const free = provider === 'gemini' && keys.tier === 'free', cloudOff = cloudBlockedReason(), active = previewActive() === PLAY_ID, playing = previewPlaying() === PLAY_ID;
  const why = !text ? `Write a sample of 1 to ${PREVIEW_TEXT_MAX} characters.` : blocked ?? (!saved && cloudOff ? `${cloudOff} Voices already saved here still play.` : null);
  const cost = !text || saved ? null : free ? 'First play: $0 on your free Google key (Google may use the line to improve its products). Saved on this Mac.'
    : `First play: about ${smallUsd(previewUsd({ provider, tier: keys.tier, text, at: Date.now() }))}. Saved on this Mac for free replay.`;

  const play = async () => {
    if (!text || why) return;
    setBusy(true); setSaid(null); const mine = readyPreview(PLAY_ID);
    try {
      const clip = await previewAudio({ provider, voiceId, text, tier: keys.tier, ...(saved ? { cachedOnly: true } : { apiKey: provider === 'xai' ? xaiApiKey : keys.key }) });
      if (!clip.cached) void read();
      if (clip.saved === false) setSaid({ text: 'This clip could not be kept on this Mac, so playing it again will cost again.', bad: true });
      if (!previewWanted(mine)) return;
      if (sayingNow()) stopSaying();
      await playPreview(PLAY_ID, clip);
    } catch (e) { setSaid({ text: (e as Error).message, bad: true }); if (previewWanted(mine)) stopPreview(); void read(); }   // read again: it may be gone, or have cost something
    finally { setBusy(false); }
  };
  const clear = async () => { quiet(); try { const n = await clearPreviewClips(); setClips([]); setSaid({ text: `${n} saved ${n === 1 ? 'clip' : 'clips'} removed.`, bad: false }); } catch (e) { setSaid({ text: (e as Error).message, bad: true }); } };

  return <Surface aria-labelledby="cloud-voices-h" data-cloud-voice-previews>
    <SurfaceHead id="cloud-voices-h" title="Cloud voice previews" help="Hear a Gemini Live or Grok voice before you pick it. Each clip is made once, then plays from this Mac." />
    <Segmented label="Whose voices" fill value={provider} tabs={[{ id: 'gemini', label: `Gemini Live (${previewRoster('gemini').length})` }, { id: 'xai', label: `Grok Realtime (${previewRoster('xai').length})` }]} onChange={p => { quiet(); change({ provider: p as PreviewProvider }); }} />
    {provider === 'gemini' && keys.free && keys.paid && <Segmented label="Google key" fill value={keys.tier} tabs={[{ id: 'free', label: 'Free key' }, { id: 'paid', label: 'Paid key' }]} onChange={t => change({ tier: t as 'free' | 'paid' })} />}
    <Select label="Voice" width="full" portal value={voiceId} options={roster.map(v => ({ value: v.id, label: v.label, ...(text && clipFor(clips, provider, v.id, text) ? { hint: 'Saved · $0' } : {}) }))} onChange={v => { quiet(); change({ voice: { ...choice.voice, [provider]: v } }); }} />
    <div className="cloud-voice-sample">
      <Field aria-label="What the voice says" width="full" maxLength={PREVIEW_TEXT_MAX} value={choice.text} onChange={e => change({ text: e.target.value })} data-cloud-voice-text />
      <Button size="sm" variant="quiet" disabled={choice.text === PREVIEW_TEXT_DEFAULT} onClick={() => change({ text: PREVIEW_TEXT_DEFAULT })} data-cloud-voice-reset>Reset</Button>
    </div>
    <ButtonRow>
      {active ? <Button variant="primary" onClick={quiet} data-cloud-voice-stop>■ {playing ? 'Stop' : 'Stop · getting the clip…'}</Button>
        : <Button variant="primary" disabled={!!why || busy} onClick={() => void play()} data-cloud-voice-play>{busy ? 'Getting the clip…' : '▶ Preview'}</Button>}
      <Button size="sm" variant="quiet" disabled={!clips.length || busy} onClick={() => void clear()} data-cloud-voice-clear>Clear cache ({clips.length} {clips.length === 1 ? 'clip' : 'clips'})</Button>
    </ButtonRow>
    <p className="ui-note" data-cloud-voice-cost={saved ? 'saved' : free ? 'free' : 'paid'}>{saved ? <Badge tone="good">Cached on this Mac · $0</Badge> : why ? why : cost}</p>
    {saved && why && <p className="ui-note">{why}</p>}
    {said && <p className="ui-note" role={said.bad ? 'alert' : 'status'} data-cloud-voice-said={said.bad ? 'error' : 'ok'}>{said.text}</p>}
  </Surface>;
}
