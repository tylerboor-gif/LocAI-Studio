// First Light's own controls: Replay, which piece plays, and the credit its piano asks for (v6.9 session 4, Gates A1, A2).
// In TIA's Visuals drawer and in About LocAI.
import { useState } from 'react';
import { loadSoundtrack, requestReplayFirstLight, saveSoundtrack } from '../utils/firstLight';
import type { Soundtrack } from '../utils/firstLightScore';
import { Button, Segmented, SettingRow } from './ui';

export const PIANO_CREDIT = { work: 'Salamander Grand Piano V3 (Yamaha C5) by Alexander Holm', licence: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/' } as const;
export function FirstLightSettings() {
  const [score, setScore] = useState<Soundtrack>(loadSoundtrack);
  const choose = (s: Soundtrack) => { saveSoundtrack(s); setScore(s); };
  return <div className="first-light-settings" data-first-light-settings>
    <SettingRow label="First Light" help="The film LocAI opens with, on the day’s first open. It stays away while your Mac reduces motion or her Calm motion is on; Replay always plays it."
      control={<Button size="sm" onClick={requestReplayFirstLight} data-first-light-replay>Replay First Light</Button>} />
    <Segmented label="First Light’s soundtrack" value={score} tabs={[{ id: 'flutter', label: 'Flutter · piano' }, { id: 'organ', label: 'Organ and piano' }]} onChange={s => choose(s as Soundtrack)} />
    <p className="ui-note">Piano: {PIANO_CREDIT.work}, licensed under <a href={PIANO_CREDIT.url} target="_blank" rel="noreferrer">{PIANO_CREDIT.licence}</a>.</p>
  </div>;
}
