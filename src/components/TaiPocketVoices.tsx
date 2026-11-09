/**
 * v6.8.6.4 Gate 6 — TAI's voices from Kyutai Pocket TTS, in TAI Voice. The installed voices with their names, source and
 * licence, honest about a voice the manifest lists that is not installed, and about licences not yet verified. "Use for
 * TAI" makes a voice TAI's voice for the next reply (and loads it). The credit line names Kyutai Pocket TTS and each
 * voice's source and licence. LocAI never downloads or deletes voices: the owner's setup script does.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Surface, SurfaceHead, SettingRow, Select, Button, Disclosure } from './ui';
import { loadTtsPrefs, saveTtsPrefs, subscribeTtsPrefs, ttsPrefsRevision } from '../utils/tai/ttsPrefs';
import { lastVoiceReadiness, subscribeVoiceReadiness, voiceReadinessRevision, voiceReadinessLabel, checkVoiceReadiness, sendPocketPreload } from '../utils/tai/voiceReadiness';

type PocketVoice = { id: string; name: string; gender: string | null; source: string | null; license: string | null; nonCommercial: boolean; licenseVerified: boolean; installed: boolean; warm: boolean; default?: boolean };
type Roster = { ok: boolean; reason?: string; version?: string; language?: string; voiceLicensesVerified?: boolean; credit: string; voices: PocketVoice[] };
const H = { 'X-LocAI-Client': 'locai-app' };

export function TaiPocketVoices({ activeVoiceId, onUse }: { activeVoiceId?: string | null; onUse?: (voiceId: string) => void }) {
  useSyncExternalStore(subscribeTtsPrefs, ttsPrefsRevision, ttsPrefsRevision);
  useSyncExternalStore(subscribeVoiceReadiness, voiceReadinessRevision, voiceReadinessRevision);
  const [roster, setRoster] = useState<Roster | null>(null), [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try { const r = await fetch('/launcher/tai/pocket/voices', { headers: H }); const b = await r.json(); if (!r.ok) throw new Error(b.error ?? `HTTP ${r.status}`); setRoster(b); setError(''); }
    catch (e) { setError(`Kyutai Pocket TTS could not be read: ${(e as Error).message}`); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  useEffect(() => { if (activeVoiceId?.startsWith('pocket:')) void checkVoiceReadiness(activeVoiceId); }, [activeVoiceId]);
  const p = loadTtsPrefs();
  const listed = Array.isArray(roster?.voices) ? roster!.voices : [], installed = listed.filter(v => v.installed), missing = listed.filter(v => !v.installed);   // an answer without a voice list never crashes the page
  const active = activeVoiceId?.startsWith('pocket:') ? lastVoiceReadiness(activeVoiceId) : null;
  return (
    <Surface data-tai-pocket-voices aria-labelledby="tai-pocket-h">
      <SurfaceHead id="tai-pocket-h" title="TAI’s voice · Kyutai Pocket TTS" help="A small voice model that runs on this Mac. If it isn’t ready when TAI answers, the Apple voice speaks that whole reply." actions={<Button size="sm" variant="quiet" onClick={() => void refresh()}>Refresh</Button>} />
      {error && <p className="ui-alert" role="alert">{error}</p>}
      {roster && !roster.ok && <p className="ui-note" data-pocket-missing-manifest>{roster.reason}</p>}
      {active && <p className="ui-note" data-pocket-active-state={active.state}>Now: {voiceReadinessLabel(active)}</p>}
      {roster?.ok && <ul className="ui-list" aria-label="Pocket voices">
        {installed.map(v => (
          <li key={v.id} className="ui-list-row" data-pocket-voice={v.id} data-installed="yes">
            <div>
              <div className="ui-list-title">{v.name}{v.id === activeVoiceId ? ' · TAI’s voice' : ''}</div>
              <div className="ui-list-meta">{[v.gender === 'man' ? 'Man' : v.gender === 'woman' ? 'Woman' : null, v.source, v.license].filter(Boolean).join(' · ')}{v.default ? ' · TAI\'s default' : ''}{v.nonCommercial ? ' · personal use only' : ''}{v.licenseVerified ? '' : ' · licence not yet verified'}</div>
            </div>
            <Button size="sm" variant={v.id === activeVoiceId ? 'quiet' : 'secondary'} disabled={!onUse || v.id === activeVoiceId} onClick={() => onUse?.(v.id)}>{v.id === activeVoiceId ? 'In use' : 'Use for TAI'}</Button>
          </li>))}
        {missing.map(v => (
          <li key={v.id} className="ui-list-row" data-pocket-voice={v.id} data-installed="no">
            <div><div className="ui-list-title">{v.name}</div><div className="ui-list-meta">Listed in your voice manifest but not installed. Run the voice setup script again.</div></div>
          </li>))}
        {!installed.length && !missing.length && <li className="ui-list-row"><span className="ui-list-meta">Your voice manifest lists no voices.</span></li>}
      </ul>}
      <SettingRow label="Load the voice" help="It stays loaded until your idle-unload time."
        control={<Select label="When Kyutai Pocket TTS loads" width="md" value={p.pocketPreload} onChange={v => { saveTtsPrefs({ pocketPreload: v }); void sendPocketPreload(); }}
          options={[{ value: 'first-session', label: 'With my first voice session' }, { value: 'start', label: 'When LocAI starts' }]} />} />
      {roster?.ok && <Disclosure title="Credits and licences" hint={roster.version ? `pocket-tts ${roster.version}` : undefined}>
        <p data-pocket-credit>{roster.credit} {installed.map(v => `${v.name}: ${v.source ?? 'source unknown'}, ${v.license ?? 'licence unknown'}`).join('; ')}.</p>
        {!roster.voiceLicensesVerified && <p>These voice licences come from the build plan and have not yet been checked against Kyutai’s voice repository.</p>}
      </Disclosure>}
    </Surface>
  );
}
