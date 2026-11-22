/**
 * v6.8.6.4 Gate 6 — TIA's voices from Kyutai Pocket TTS, in TAI Voice. The voices with their names, source and licence,
 * honest about a voice the manifest lists that is not installed, and about licences not yet verified. The credit line
 * names Kyutai Pocket TTS and each voice's source and licence. LocAI never downloads or deletes voices: the owner's setup
 * script does.
 * v6.8.8 Gate T (item 2): all 21 English presets. Each voice has a play button that says one of three short sentences in
 * that voice (voiceAudition.ts) and "Use for TIA", which sets the persona record's voice (personaRecord.ts). A preset the
 * manifest does not list is still offered, served by pocket-tts by its name, and the row says so if it fails to load. The
 * preload choice is a Segmented control and the credits are shown open: no caret dropdown and no caret fold.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Surface, SurfaceHead, SettingRow, Segmented, Button } from './ui';
import { loadTtsPrefs, saveTtsPrefs, subscribeTtsPrefs, ttsPrefsRevision } from '../utils/tai/ttsPrefs';
import { lastVoiceReadiness, subscribeVoiceReadiness, voiceReadinessRevision, voiceReadinessLabel, checkVoiceReadiness } from '../utils/tai/voiceReadiness';
import { PERSONA_RECORD } from '../utils/tai/personaRecord';
import { auditionVoice, stopAudition } from '../utils/tai/voiceAudition';

type PocketVoice = { id: string; name: string; gender: string | null; source: string | null; license: string | null; nonCommercial: boolean; licenseVerified: boolean; installed: boolean; listed?: boolean; loadError?: string; warm: boolean; default?: boolean };
type Roster = { ok: boolean; reason?: string; version?: string; language?: string; voiceLicensesVerified?: boolean; credit: string; voices: PocketVoice[] };
const H = { 'X-LocAI-Client': 'locai-app' };
const HER = PERSONA_RECORD.writtenName;
/** The Speed slider in How TIA speaks (TaiVoiceDelivery), on the same page: bring it into view and put the focus on it. */
function goToSpeed() {
  const el = document.querySelector<HTMLInputElement>('[data-tai-voice-speed] input[type="range"]');
  if (!el) return;
  el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  el.focus({ preventScroll: true });
}

export function TaiPocketVoices({ activeVoiceId, onUse }: { activeVoiceId?: string | null; onUse?: (voiceId: string) => void }) {
  useSyncExternalStore(subscribeTtsPrefs, ttsPrefsRevision, ttsPrefsRevision);
  useSyncExternalStore(subscribeVoiceReadiness, voiceReadinessRevision, voiceReadinessRevision);
  const [roster, setRoster] = useState<Roster | null>(null), [error, setError] = useState('');
  const [playing, setPlaying] = useState<string | null>(null), [notes, setNotes] = useState<Record<string, string>>({});
  const refresh = useCallback(async () => {
    try { const r = await fetch('/launcher/tai/pocket/voices', { headers: H }); const b = await r.json(); if (!r.ok) throw new Error(b.error ?? `HTTP ${r.status}`); setRoster(b); setError(''); }
    catch (e) { setError(`Kyutai Pocket TTS could not be read: ${(e as Error).message}`); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  useEffect(() => { if (activeVoiceId?.startsWith('pocket:')) void checkVoiceReadiness(activeVoiceId); }, [activeVoiceId]);
  const play = async (id: string) => {
    if (playing === id) { stopAudition(); return; }
    setPlaying(id); setNotes(n => ({ ...n, [id]: '' }));
    const r = await auditionVoice(id);
    setNotes(n => ({ ...n, [id]: r.ok ? '' : r.note ?? '' }));
    setPlaying(p => (p === id ? null : p));
  };
  const p = loadTtsPrefs();
  const listed = Array.isArray(roster?.voices) ? roster!.voices : [], installed = listed.filter(v => v.installed), missing = listed.filter(v => !v.installed);   // an answer without a voice list never crashes the page
  const active = activeVoiceId?.startsWith('pocket:') ? lastVoiceReadiness(activeVoiceId) : null;
  return (
    <Surface data-tai-pocket-voices aria-labelledby="tai-pocket-h">
      <SurfaceHead id="tai-pocket-h" title={`${HER}’s voice · Kyutai Pocket TTS`} help={`A small voice model that runs on this Mac. Press play to hear a voice say a short sentence; press it again for the next one. If the voice isn’t ready when ${HER} answers, the Apple voice speaks that whole reply.`} actions={<Button size="sm" variant="quiet" onClick={() => void refresh()}>Refresh</Button>} />
      {error && <p className="ui-alert" role="alert">{error}</p>}
      {roster && !roster.ok && <p className="ui-note" data-pocket-missing-manifest>{roster.reason}</p>}
      {active && <p className="ui-note" data-pocket-active-state={active.state}>Now: {voiceReadinessLabel(active)}</p>}
      {/* v6.8.8 Gate A item 9: Speed is set once for every voice, in How TIA speaks above; this card points there. */}
      <p className="ui-note" data-pocket-speed-pointer>How fast she talks: {HER} Voice › How {HER} speaks › Speed.{' '}
        <Button size="sm" variant="quiet" data-pocket-speed-jump onClick={goToSpeed}>Go to Speed</Button></p>
      {roster?.ok && <ul className="ui-list" aria-label="Pocket voices">
        {installed.map(v => {
          const note = notes[v.id] || (v.loadError ? `This voice did not load: ${v.loadError}` : '');
          return (
          <li key={v.id} className="ui-list-row" data-pocket-voice={v.id} data-installed="yes" data-listed={v.listed === false ? 'no' : 'yes'}>
            <div>
              <div className="ui-list-title">{v.name}{v.id === activeVoiceId ? ` · ${HER}’s voice` : ''}</div>
              <div className="ui-list-meta">{[v.gender === 'man' ? 'Man' : v.gender === 'woman' ? 'Woman' : null, v.source, v.license].filter(Boolean).join(' · ')}{v.default ? ' · the default' : ''}{v.nonCommercial ? ' · personal use only' : ''}{v.licenseVerified ? '' : ' · licence not yet verified'}{v.listed === false ? ' · not in your voice manifest; served by name' : ''}</div>
              {note && <div className="ui-list-meta" role="status" data-pocket-voice-note>{note}</div>}
            </div>
            <div className="ui-row-actions">
              <Button size="sm" variant="quiet" aria-label={playing === v.id ? `Stop ${v.name}` : `Play ${v.name}`} data-pocket-audition={v.id} onClick={() => void play(v.id)}>{playing === v.id ? '■ Stop' : '▶ Play'}</Button>
              <Button size="sm" variant={v.id === activeVoiceId ? 'quiet' : 'secondary'} disabled={!onUse || v.id === activeVoiceId} onClick={() => onUse?.(v.id)}>{v.id === activeVoiceId ? 'In use' : `Use for ${HER}`}</Button>
            </div>
          </li>); })}
        {missing.map(v => (
          <li key={v.id} className="ui-list-row" data-pocket-voice={v.id} data-installed="no">
            <div><div className="ui-list-title">{v.name}</div><div className="ui-list-meta">Listed in your voice manifest but not installed. Run the voice setup script again.</div></div>
          </li>))}
        {!installed.length && !missing.length && <li className="ui-list-row"><span className="ui-list-meta">Your voice manifest lists no voices.</span></li>}
      </ul>}
      <SettingRow label="Load the voice" help="It stays loaded until your idle-unload time."
        control={<Segmented label="When Kyutai Pocket TTS loads" fill value={p.pocketPreload} onChange={v => saveTtsPrefs({ pocketPreload: v })}
          tabs={[{ id: 'first-session', label: 'First voice session', title: 'With my first voice session' }, { id: 'start', label: 'LocAI start', title: 'When LocAI starts' }]} />} />
      {roster?.ok && <div className="ui-credits" data-pocket-credits>
        <div className="ui-list-title">Credits and licences{roster.version ? ` · pocket-tts ${roster.version}` : ''}</div>
        <p className="ui-list-meta" data-pocket-credit>{roster.credit} {installed.map(v => `${v.name}: ${v.source ?? 'source unknown'}, ${v.license ?? 'licence unknown'}`).join('; ')}.</p>
        {!roster.voiceLicensesVerified && <p className="ui-list-meta">These voice licences were read from Kyutai’s voice repository by the planner; your voice manifest has not yet marked them verified.</p>}
      </div>}
    </Surface>
  );
}
