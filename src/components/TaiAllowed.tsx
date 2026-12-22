// ── TaiAllowed.tsx (v6.8.7.4 Gate 6; v6.8.8.3 Gate C: part of Abilities) — what TIA may do on her own ──
// The rows that are not abilities with a switch of their own: seeing running apps, Hub job limits, speaking up (and
// quiet hours) and idle work. Gate C took out the rows that repeated a switch that lives elsewhere: reading the
// calendar, reminders and Mail (the ability rows above switch those), the private cloud (the rail's Deep brain), and
// the desk (Abilities › Permissions & Sources › Where TIA looks). Anything else, TIA asks first. Built from the shared blocks.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { ButtonRow, Card, CardGrid, Field, Segmented, Toggle } from './ui';
import { setIdleWorkAllowed, standingPrefsGet, standingPrefsSave, type SpeakUp, type StandingPrefs } from '../utils/tai/standing/client';
import { forgetStandingPrefs } from '../utils/tai/standing/live';
import { hubLimitsRevision, loadHubLimits, parseUsd, saveHubLimits, subscribeHubLimits, usd } from '../utils/tai/controls/limits';

/** On TAI's host mounting: the saved "Idle work" choice applies to the jobs queue before anything asks (default on). */
export async function applyIdleWorkPref(): Promise<void> {
  try { const p = await standingPrefsGet(); setIdleWorkAllowed(p.idleWork !== false); } catch { /* the launcher is not reachable: the default (on) stands */ }
}

const SPEAK_TABS = [{ id: 'off', label: 'Off', title: 'Off (your own Say automations still speak)' }, { id: 'important', label: 'Important only' }, { id: 'chatty', label: 'Chatty' }] as const;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function TaiAllowed(_: { onOpenReaders?: () => void } = {}) {
  const [prefs, setPrefs] = useState<StandingPrefs | null>(null);
  const [error, setError] = useState('');
  const [quiet, setQuiet] = useState({ start: '22:00', end: '08:00' });   // v6.8.8.7 s4 (D2): the default, 10 pm to 8 am
  // v6.8.7.5 Gate 8: the two dollar limits for Hub jobs TIA starts. Unset until set here; TIA has no way to change them.
  useSyncExternalStore(subscribeHubLimits, hubLimitsRevision, hubLimitsRevision);
  const limits = loadHubLimits();
  const [typed, setTyped] = useState<{ perJobUsd?: string; perDayUsd?: string }>({});
  const limitText = (k: 'perJobUsd' | 'perDayUsd') => typed[k] ?? (limits[k] != null ? limits[k]!.toFixed(2) : '');
  const limitBad = (k: 'perJobUsd' | 'perDayUsd') => typed[k] !== undefined && typed[k]!.trim() !== '' && parseUsd(typed[k]!) == null;
  const setLimit = (k: 'perJobUsd' | 'perDayUsd', text: string) => { setTyped(t => ({ ...t, [k]: text })); if (text.trim() === '') saveHubLimits({ [k]: null }); else { const n = parseUsd(text); if (n != null) saveHubLimits({ [k]: n }); } };
  const limitHelp = (k: 'perJobUsd' | 'perDayUsd', each: string) => limits[k] != null ? `${usd(limits[k]!)} ${each}.` : `Not set ${each}.`;

  const refresh = useCallback(async () => {
    try { const p = await standingPrefsGet(); setPrefs(p); if (p.quietHours) setQuiet(p.quietHours); } catch (e) { setError(`TIA’s settings could not be read: ${(e as Error).message}`); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const save = async (patch: Partial<StandingPrefs>) => {
    try { const next = await standingPrefsSave(patch); setPrefs(next); setError(''); if ('idleWork' in patch) setIdleWorkAllowed(patch.idleWork !== false); forgetStandingPrefs(); }
    catch (e) { setError(`That couldn’t be saved: ${(e as Error).message}`); }
  };
  const hours = prefs?.quietHours ?? null;
  const saveHours = (next: { start: string; end: string }) => { setQuiet(next); if (hours && HHMM.test(next.start) && HHMM.test(next.end)) void save({ quietHours: next, quietSet: true }); };

  // v6.8.8.3 corrective G2: one card each (the switch on its title line, the description under it, choices inside).
  const onOff = (on: boolean) => <span className="tai-chip" data-state={on ? 'ready' : 'unknown'}>{on ? 'On' : 'Off'}</span>;
  return <CardGrid data-tai-allowed data-tai-allowed-page>
    {error && <p className="ui-alert" role="alert" data-tai-allowed-error>{error}</p>}
    <Card data-tai-allowed-row="apps" title="See running apps" status={onOff(prefs?.seeApps !== false)}
      control={<Toggle label="Seeing running apps" checked={prefs?.seeApps !== false} disabled={!prefs} showState={false} onChange={on => void save({ seeApps: on })} data-tai-allowed-toggle="apps" />}
      description="Names what’s slowing the Mac and offers to quit an app. Quitting always asks first." />
    <Card data-tai-allowed-row="speak-up" title="Speaking up" status={onOff((prefs?.speakUp ?? 'important') !== 'off')}
      description="Important only: a reminder or Say you set, a job you asked for finishing while you’re at the Mac, and something due within ten minutes.">
      <span data-tai-allowed-select="speak-up"><Segmented label="Speaking up" tabs={SPEAK_TABS} value={prefs?.speakUp ?? 'important'} disabled={!prefs} onChange={(v: SpeakUp) => void save({ speakUp: v })} /></span>
    </Card>
    <Card data-tai-allowed-row="quiet-hours" title="Quiet hours" status={onOff(!!hours)}
      control={<Toggle label="Quiet hours" checked={!!hours} disabled={!prefs} showState={false} onChange={on => void save({ quietHours: on ? (HHMM.test(quiet.start) && HHMM.test(quiet.end) ? quiet : { start: '22:00', end: '08:00' }) : null, quietSet: true })} data-tai-allowed-toggle="quiet-hours" />}
      description={`${prefs?.quietSet ? '' : 'Until you set your own: 10 pm to 8 am. '}She doesn’t speak up in these hours; what she would have said waits for you in Today, and a brief at LocAI’s start shows in Mini TIA instead. A timer you set still rings and speaks.`}>
      {hours && <ButtonRow data-tai-allowed-row="quiet-times"><Field width="sm" aria-label="Quiet from" value={quiet.start} placeholder="22:00" onChange={e => saveHours({ ...quiet, start: e.target.value })} data-tai-allowed-quiet="start" />
        <span className="tai-fine">until</span><Field width="sm" aria-label="Quiet until" value={quiet.end} placeholder="07:00" onChange={e => saveHours({ ...quiet, end: e.target.value })} data-tai-allowed-quiet="end" /></ButtonRow>}
      {hours && (!HHMM.test(quiet.start) || !HHMM.test(quiet.end)) && <p className="ui-note" role="status" data-tai-allowed-quiet-bad>Use hours and minutes like 22:00. The last good times are kept until then.</p>}
    </Card>
    <Card data-tai-allowed-row="idle-work" title="Idle work" status={onOff(prefs?.idleWork !== false)}
      control={<Toggle label="Idle work" checked={prefs?.idleWork !== false} disabled={!prefs} showState={false} onChange={on => void save({ idleWork: on })} data-tai-allowed-toggle="idle-work" />}
      description="Her own background work (her note about you, noticing, the brief) runs only when you’re away for two minutes, memory is normal, and the Mac is on power or above 30% battery." />
    <Card data-tai-allowed-row="hub-limits" title="Hub job limits" status={<span className="tai-chip" data-state={limits.perJobUsd != null && limits.perDayUsd != null ? 'ready' : 'unknown'}>{limits.perJobUsd != null && limits.perDayUsd != null ? 'Set' : 'Not set'}</span>}
      description="The most the Hub jobs she starts may cost. She starts the crew only when its estimate fits; otherwise the plan waits for you. She can’t start a Hub job until both are set."
      foot={`${limitHelp('perJobUsd', 'per job')} ${limitHelp('perDayUsd', 'per day')}`}>
      <ButtonRow data-tai-allowed-row="hub-per-job"><span className="tai-fine">Per job $</span><Field width="sm" aria-label="Hub jobs: dollars per job" inputMode="decimal" placeholder="Not set" value={limitText('perJobUsd')} onChange={e => setLimit('perJobUsd', e.target.value)} data-tai-allowed-hub-limit="per-job" data-set={limits.perJobUsd != null} />
        <span className="tai-fine" data-tai-allowed-row="hub-per-day">Per day $</span><Field width="sm" aria-label="Hub jobs: dollars per day" inputMode="decimal" placeholder="Not set" value={limitText('perDayUsd')} onChange={e => setLimit('perDayUsd', e.target.value)} data-tai-allowed-hub-limit="per-day" data-set={limits.perDayUsd != null} /></ButtonRow>
      {(limitBad('perJobUsd') || limitBad('perDayUsd')) && <p className="ui-note" role="status" data-tai-allowed-hub-limit-bad>Use dollars and cents like 1 or 2.50. The last good amount is kept until then.</p>}
    </Card>
  </CardGrid>;
}
