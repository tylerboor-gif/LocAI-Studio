// ── TaiAllowed.tsx (v6.8.7.4 Gate 6) — "What TIA may do without asking" ──
// One row per thing TIA may do on her own, each bound to the setting that already exists (never a copy of it): the private
// cloud, looking at the desk, seeing running apps, reading for the brief, speaking up (and quiet hours), and idle work.
// Anything else, TIA asks first. Built from the shared blocks, one column.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Button, ButtonRow, Field, PageColumns, Select, SettingRow, Surface, SurfaceHead, Toggle } from './ui';
import { subscribeCloudPrefs } from '../utils/tai/cloudPrefs';
import { loadDeepBrain } from '../utils/tai/brains/deepSeat';
import { DESK_SEE_LABEL, deskSeeAllowed, setDeskSeeAllowed, subscribeDeskSee } from '../utils/tai/senses/deskSense';
import { setIdleWorkAllowed, standingPrefsGet, standingPrefsSave, type SpeakUp, type StandingPrefs } from '../utils/tai/standing/client';
import { forgetStandingPrefs } from '../utils/tai/standing/live';
import { nativeConsent, nativeConsentArm, nativeConsentDisarm, type NativeConsentCapability } from '../utils/tai/nativeClient';
import { hubLimitsRevision, loadHubLimits, parseUsd, saveHubLimits, subscribeHubLimits, usd } from '../utils/tai/controls/limits';

/** On TAI's host mounting: the saved "Idle work" choice applies to the jobs queue before anything asks (default on). */
export async function applyIdleWorkPref(): Promise<void> {
  try { const p = await standingPrefsGet(); setIdleWorkAllowed(p.idleWork !== false); } catch { /* the launcher is not reachable: the default (on) stands */ }
}

const SPEAK_OPTIONS = [{ value: 'off', label: 'Off (your own Say automations still speak)' }, { value: 'important', label: 'Important only' }, { value: 'chatty', label: 'Chatty' }] as const;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
type ConsentId = 'calendar-read' | 'reminders-read' | 'mail-read';
const READ_IDS: readonly ConsentId[] = ['calendar-read', 'reminders-read', 'mail-read'];

export function TaiAllowed({ onOpenReaders }: { onOpenReaders?: () => void }) {
  const deep = useSyncExternalStore(subscribeCloudPrefs, () => loadDeepBrain(), () => loadDeepBrain());   // saving Deep brain notifies cloud prefs
  const deskSee = useSyncExternalStore(subscribeDeskSee, deskSeeAllowed, deskSeeAllowed);
  const [prefs, setPrefs] = useState<StandingPrefs | null>(null);
  const [ledger, setLedger] = useState<Partial<Record<ConsentId, NativeConsentCapability>>>({});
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
    try { const c = await nativeConsent(); setLedger(Object.fromEntries(c.capabilities.filter(x => (READ_IDS as readonly string[]).includes(x.id)).map(x => [x.id, x]))); } catch { /* shown as not reachable below */ }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const save = async (patch: Partial<StandingPrefs>) => {
    try { const next = await standingPrefsSave(patch); setPrefs(next); setError(''); if ('idleWork' in patch) setIdleWorkAllowed(patch.idleWork !== false); forgetStandingPrefs(); }
    catch (e) { setError(`That couldn’t be saved: ${(e as Error).message}`); }
  };
  const consent = async (id: ConsentId, on: boolean) => {
    try { if (on) await nativeConsentArm(id, { standing: true, ...(id === 'reminders-read' && ledger[id]?.exclude?.length ? { exclude: ledger[id]!.exclude! } : {}) }); else await nativeConsentDisarm(id); setError(''); }
    catch (e) { setError(`That couldn’t be changed: ${(e as Error).message}`); }
    await refresh();
  };
  const reading = (id: ConsentId) => !!ledger[id]?.armed;
  const mailOn = reading('mail-read') && (ledger['mail-read']?.accounts?.length ?? 0) > 0;
  const hours = prefs?.quietHours ?? null;
  const saveHours = (next: { start: string; end: string }) => { setQuiet(next); if (hours && HHMM.test(next.start) && HHMM.test(next.end)) void save({ quietHours: next }); };

  const rows = <>
    <Surface aria-labelledby="tai-allowed-h" data-tai-allowed>
      <SurfaceHead id="tai-allowed-h" title="What TIA may do without asking" help="TIA asks before doing anything else." />
      {error && <p className="ui-alert" role="alert" data-tai-allowed-error>{error}</p>}
      {/* v6.8.8.2 B9 (Ty, 11-25): one control for Apple's private cloud, Deep brain in Qwen + Apple Intelligence. This row
          says where it is and what it is set to; it no longer switches anything itself (it was a second copy). */}
      <SettingRow data-tai-allowed-row="apple-cloud" label="Apple’s private cloud" help="TIA’s deep brain. Choose Private cloud or Qwen in TIA’s settings › Qwen + Apple Intelligence › Deep brain."
        control={<span className="tai-chip is-passive" data-tai-allowed-pointer="apple-cloud">{deep === 'pcc' ? 'Deep brain · Private cloud' : 'Deep brain · Qwen'}</span>} />
      <SettingRow data-tai-allowed-row="desk" label="Looking at the desk" help="TIA may look at your desk while the Desk Lab is on. Nothing is saved."
        control={<Toggle label={DESK_SEE_LABEL} checked={deskSee} onChange={on => setDeskSeeAllowed(on)} data-tai-allowed-toggle="desk" />} />
      <SettingRow data-tai-allowed-row="apps" label="Seeing running apps" help="TIA may see which apps are open and how much memory they use, so she can tell you what’s slowing the Mac."
        control={<Toggle label="Seeing running apps" checked={prefs?.seeApps !== false} disabled={!prefs} onChange={on => void save({ seeApps: on })} data-tai-allowed-toggle="apps" />} />
      <SettingRow data-tai-allowed-row="calendar" label="Reading your calendar" help={reading('calendar-read') ? 'On. TIA reads today’s events for the brief and to tell you what’s next.' : 'Off. TIA can’t see your calendar, so the brief leaves it out.'}
        control={<Toggle label="Reading your calendar" checked={reading('calendar-read')} disabled={!ledger['calendar-read']} onChange={on => void consent('calendar-read', on)} data-tai-allowed-toggle="calendar" />} />
      <SettingRow data-tai-allowed-row="reminders" label="Reading your reminders" help={reading('reminders-read') ? 'On. TIA reads what’s due for the brief.' : 'Off. TIA can’t see your reminders, so the brief leaves them out.'}
        control={<Toggle label="Reading your reminders" checked={reading('reminders-read')} disabled={!ledger['reminders-read']} onChange={on => void consent('reminders-read', on)} data-tai-allowed-toggle="reminders" />} />
      <SettingRow data-tai-allowed-row="mail" label="Counting your new email" help={mailOn ? 'On for the accounts you chose. TIA only counts new email; she never shows who it’s from.' : 'Off. Choose which Mail accounts TIA may count in What TIA can do.'}
        control={<ButtonRow><span className="ui-list-meta" data-tai-allowed-mail-state>{mailOn ? 'On' : 'Off'}</span>{onOpenReaders && <Button size="sm" variant="quiet" onClick={onOpenReaders} data-tai-allowed-mail-open>Choose accounts</Button>}</ButtonRow>} />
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
