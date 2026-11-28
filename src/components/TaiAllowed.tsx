// ── TaiAllowed.tsx (v6.8.7.4 Gate 6; v6.8.8.3 Gate C: part of Abilities) — what TIA may do on her own ──
// The rows that are not abilities with a switch of their own: seeing running apps, Hub job limits, speaking up (and
// quiet hours) and idle work. Gate C took out the rows that repeated a switch that lives elsewhere: reading the
// calendar, reminders and Mail (the ability rows above switch those), the private cloud (the rail's Deep brain), and
// the desk (This Mac › Where TIA looks). Anything else, TIA asks first. Built from the shared blocks.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { ButtonRow, Field, PageColumns, Select, SettingRow, Surface, SurfaceHead, Toggle } from './ui';
import { setIdleWorkAllowed, standingPrefsGet, standingPrefsSave, type SpeakUp, type StandingPrefs } from '../utils/tai/standing/client';
import { forgetStandingPrefs } from '../utils/tai/standing/live';
import { hubLimitsRevision, loadHubLimits, parseUsd, saveHubLimits, subscribeHubLimits, usd } from '../utils/tai/controls/limits';

/** On TAI's host mounting: the saved "Idle work" choice applies to the jobs queue before anything asks (default on). */
export async function applyIdleWorkPref(): Promise<void> {
  try { const p = await standingPrefsGet(); setIdleWorkAllowed(p.idleWork !== false); } catch { /* the launcher is not reachable: the default (on) stands */ }
}

const SPEAK_OPTIONS = [{ value: 'off', label: 'Off (your own Say automations still speak)' }, { value: 'important', label: 'Important only' }, { value: 'chatty', label: 'Chatty' }] as const;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function TaiAllowed(_: { onOpenReaders?: () => void } = {}) {
  const [prefs, setPrefs] = useState<StandingPrefs | null>(null);
  const [error, setError] = useState('');
  const [quiet, setQuiet] = useState({ start: '22:00', end: '07:00' });
  // v6.8.7.5 Gate 8: the two dollar limits for Hub jobs TIA starts. Unset until set here; TIA has no way to change them.
  useSyncExternalStore(subscribeHubLimits, hubLimitsRevision, hubLimitsRevision);
  const limits = loadHubLimits();
  const [typed, setTyped] = useState<{ perJobUsd?: string; perDayUsd?: string }>({});
  const limitText = (k: 'perJobUsd' | 'perDayUsd') => typed[k] ?? (limits[k] != null ? limits[k]!.toFixed(2) : '');
  const limitBad = (k: 'perJobUsd' | 'perDayUsd') => typed[k] !== undefined && typed[k]!.trim() !== '' && parseUsd(typed[k]!) == null;
  const setLimit = (k: 'perJobUsd' | 'perDayUsd', text: string) => { setTyped(t => ({ ...t, [k]: text })); if (text.trim() === '') saveHubLimits({ [k]: null }); else { const n = parseUsd(text); if (n != null) saveHubLimits({ [k]: n }); } };
  const limitHelp = (k: 'perJobUsd' | 'perDayUsd', each: string) => limits[k] != null ? `Set: ${usd(limits[k]!)} ${each}. Clear the box to unset it.` : `Not set. TIA can’t start a Hub job until both limits are set.`;

  const refresh = useCallback(async () => {
    try { const p = await standingPrefsGet(); setPrefs(p); if (p.quietHours) setQuiet(p.quietHours); } catch (e) { setError(`TIA’s settings could not be read: ${(e as Error).message}`); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const save = async (patch: Partial<StandingPrefs>) => {
    try { const next = await standingPrefsSave(patch); setPrefs(next); setError(''); if ('idleWork' in patch) setIdleWorkAllowed(patch.idleWork !== false); forgetStandingPrefs(); }
    catch (e) { setError(`That couldn’t be saved: ${(e as Error).message}`); }
  };
  const hours = prefs?.quietHours ?? null;
  const saveHours = (next: { start: string; end: string }) => { setQuiet(next); if (hours && HHMM.test(next.start) && HHMM.test(next.end)) void save({ quietHours: next }); };

  const rows = <>
    <Surface aria-labelledby="tai-allowed-h" data-tai-allowed>
      <SurfaceHead id="tai-allowed-h" title="On her own" help="What TIA may do without asking, beyond the abilities you switched on above. She asks before doing anything else." />
      {error && <p className="ui-alert" role="alert" data-tai-allowed-error>{error}</p>}
      {/* v6.8.8.2 B9 (Ty, 11-25): one control for Apple's private cloud, Deep brain in Qwen + Apple Intelligence. This row
          says where it is and what it is set to; it no longer switches anything itself (it was a second copy). */}
      <SettingRow data-tai-allowed-row="apps" label="Seeing running apps" help="TIA may see which apps are open and how much memory they use, so she can tell you what’s slowing the Mac."
        control={<Toggle label="Seeing running apps" checked={prefs?.seeApps !== false} disabled={!prefs} onChange={on => void save({ seeApps: on })} data-tai-allowed-toggle="apps" />} />
      <SettingRow data-tai-allowed-row="hub-per-job" label="Hub jobs: limit per job" help={`The most one Hub job TIA starts may cost, in dollars. TIA starts the crew on a plan only when its estimate is inside this; otherwise the plan waits for you. ${limitHelp('perJobUsd', 'per job')} Switch the Hub on or off in What TIA can do.`}
        control={<Field width="sm" aria-label="Hub jobs: dollars per job" inputMode="decimal" placeholder="Not set" value={limitText('perJobUsd')} onChange={e => setLimit('perJobUsd', e.target.value)} data-tai-allowed-hub-limit="per-job" data-set={limits.perJobUsd != null} />} />
      <SettingRow data-tai-allowed-row="hub-per-day" label="Hub jobs: limit per day" help={`The most all the Hub jobs TIA starts in one day may cost, in dollars. ${limitHelp('perDayUsd', 'per day')}`}
        control={<Field width="sm" aria-label="Hub jobs: dollars per day" inputMode="decimal" placeholder="Not set" value={limitText('perDayUsd')} onChange={e => setLimit('perDayUsd', e.target.value)} data-tai-allowed-hub-limit="per-day" data-set={limits.perDayUsd != null} />} />
      {(limitBad('perJobUsd') || limitBad('perDayUsd')) && <p className="ui-note" role="status" data-tai-allowed-hub-limit-bad>Use dollars and cents like 1 or 2.50. The last good amount is kept until then.</p>}
      <SettingRow data-tai-allowed-row="speak-up" label="Speaking up" help="Important only: a reminder or Say you set, a job you asked for finishing while you’re at the Mac, and something due within ten minutes."
        control={<Select label="Speaking up" value={prefs?.speakUp ?? 'important'} options={SPEAK_OPTIONS} disabled={!prefs} onChange={(v: SpeakUp) => void save({ speakUp: v })} data-tai-allowed-select="speak-up" />} />
      <SettingRow data-tai-allowed-row="quiet-hours" label="Quiet hours" help="TIA doesn’t speak up between these times. What she would have said waits for you in Today."
        control={<Toggle label="Quiet hours" checked={!!hours} disabled={!prefs} onChange={on => void save({ quietHours: on ? (HHMM.test(quiet.start) && HHMM.test(quiet.end) ? quiet : { start: '22:00', end: '07:00' }) : null })} data-tai-allowed-toggle="quiet-hours" />} />
      {hours && <SettingRow data-tai-allowed-row="quiet-times" label="From and until" help="Twenty-four hour times, like 22:00 and 07:00."
        control={<ButtonRow><Field width="sm" aria-label="Quiet from" value={quiet.start} placeholder="22:00" onChange={e => saveHours({ ...quiet, start: e.target.value })} data-tai-allowed-quiet="start" />
          <Field width="sm" aria-label="Quiet until" value={quiet.end} placeholder="07:00" onChange={e => saveHours({ ...quiet, end: e.target.value })} data-tai-allowed-quiet="end" /></ButtonRow>} />}
      {hours && (!HHMM.test(quiet.start) || !HHMM.test(quiet.end)) && <p className="ui-note" role="status" data-tai-allowed-quiet-bad>Use hours and minutes like 22:00. The last good times are kept until then.</p>}
      <SettingRow data-tai-allowed-row="idle-work" label="Idle work" help="TIA’s own background work (her note about you, noticing, the brief) runs only when you’re away from the Mac for two minutes, memory is normal, and it’s on power or above 30% battery."
        control={<Toggle label="Idle work" checked={prefs?.idleWork !== false} disabled={!prefs} onChange={on => void save({ idleWork: on })} data-tai-allowed-toggle="idle-work" />} />
    </Surface>
  </>;
  return <PageColumns data-tai-allowed-page main={rows} />;
}
