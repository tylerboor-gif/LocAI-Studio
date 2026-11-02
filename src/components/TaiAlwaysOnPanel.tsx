// ── TaiAlwaysOnPanel.tsx (v6.8.5 M9) — Test Lab rail: ambient listening and background presence ──
// v6.8.5.3 Gate E: ambient listening is a switch in the same style as background presence (on = arm with the wake
// phrases and time below; off = disarm), and "Always on" is shown as "Background presence", which does not listen.
// Display copy only: the ids, capability keys and launcher routes stay `always-on` / `alwaysOn`; lifecycles are unchanged.
// Ambient listening is armed by the owner each time (Arm), shows TAI's ambient expression while armed, and ends on
// Disarm, when Test Lab is hidden, after its timeout, at the end of the day, or when LocAI closes. Always on keeps the
// selected local brain warm and lets the launcher's background layer queue calendar reminders, which TAI raises here
// the next time Test Lab is visible. Nothing is read from the launcher on render unless Always on was switched on in
// this browser (a remembered hint; the launcher stays the authority), and then once when shown; Refresh reads too.
// No polling.
import { useCallback, useEffect, useState } from 'react';
import type { AmbientState } from '../utils/tai/ambient/ambient';
import { DEFAULT_AMBIENT_MINUTES, DEFAULT_WAKE_PHRASES, armedPhrases } from '../utils/tai/ambient/ambient';
import { backgroundStatus, markReminderRaised, pendingReminders, setAlwaysOn, type BackgroundStatus, type TaiReminder } from '../utils/tai/ambient/background';

const ENDED: Record<string, string> = { owner: 'you disarmed it', 'test-lab-hidden': 'Test Lab was hidden', timeout: 'its time ran out', 'end-of-day': 'the day ended', 'launcher-closed': 'LocAI closed', 'session-ended': 'the session ended', disarmed: 'it was turned off' };
const HINT = 'locai.tai.alwaysOn';
const alwaysOnHint = () => { try { return localStorage.getItem(HINT) === '1'; } catch { return false; } };
const rememberAlwaysOn = (on: boolean) => { try { if (on) localStorage.setItem(HINT, '1'); else localStorage.removeItem(HINT); } catch { /* a convenience only */ } };
// v6.8.5 Gate D: Apple's recognizer writes "TAI" as "Ty" in the owner's voice (loop C re-check: 5 of 6 rejected
// utterances began "Hey Ty"; configuring "Hey Ty" woke TAI). The owner opts in per browser; "Ty" alone never wakes TAI.
const HEY_TY = 'locai.tai.ambientHeyTy';
const heyTyHint = () => { try { return localStorage.getItem(HEY_TY) === '1'; } catch { return false; } };
const rememberHeyTy = (on: boolean) => { try { if (on) localStorage.setItem(HEY_TY, '1'); else localStorage.removeItem(HEY_TY); } catch { /* a convenience only */ } };
const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export function TaiAlwaysOnPanel({ ambient, modeLabel, canArm, onArm, onDisarm, onWarm, error }: {
  ambient: AmbientState; modeLabel: string; canArm: boolean; error?: string;
  onArm: (o: { wakePhrases: string[]; minutes: number }) => void; onDisarm: () => void; onWarm: () => void;
}) {
  const [phrases, setPhrases] = useState(DEFAULT_WAKE_PHRASES.join(', ')), [minutes, setMinutes] = useState(DEFAULT_AMBIENT_MINUTES);
  const [heyTy, setHeyTy] = useState(heyTyHint);
  const [status, setStatus] = useState<BackgroundStatus | null>(null), [reminders, setReminders] = useState<TaiReminder[]>([]), [bgError, setBgError] = useState('');
  const refresh = useCallback(async () => {
    try { const [s, r] = await Promise.all([backgroundStatus(), pendingReminders()]); setStatus(s); setReminders(r); rememberAlwaysOn(s.alwaysOn); setBgError(''); }
    catch (e) { setBgError(`The LocAI launcher is not reachable: ${(e as Error).message}`); }
  }, []);
  useEffect(() => { if (!alwaysOnHint()) return; const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);   // shown = Test Lab visible
  const toggle = async (on: boolean) => { try { const s = await setAlwaysOn(on); setStatus(s); rememberAlwaysOn(s.alwaysOn); if (on) onWarm(); setBgError(''); } catch (e) { setBgError((e as Error).message); } void refresh(); };
  return (
    <section className="tn-rail" data-tai-always-on aria-label="TAI ambient listening and background presence">
      <header className="tn-head"><h3>Ambient listening · background presence</h3></header>
      {reminders.map(r => <div key={r.id} className="tn-panel" role="status" data-tai-reminder={r.id}><strong>TAI:</strong> “{r.title}” starts at {time(r.start)}{r.location ? ` (${r.location})` : ''}.
        <button type="button" className="tai-pill" onClick={() => void markReminderRaised(r.id).then(refresh)}>Got it</button></div>)}
      <div className="tn-panel" data-ambient={ambient.armed ? 'armed' : 'off'}>
        <label className="gp-switch tn-switch" data-switch-on={ambient.armed} data-tai-ambient-switch><input type="checkbox" role="switch" aria-label="Ambient listening" checked={ambient.armed} disabled={!ambient.armed && !canArm}
          onChange={e => { if (e.target.checked) onArm({ wakePhrases: armedPhrases(phrases, heyTy), minutes }); else onDisarm(); }} /><span className="gp-switch-track" aria-hidden /><span><strong>Ambient listening <span className="tn-switch-state" data-switch-state>{ambient.armed ? 'On' : 'Off'}</span></strong>
          <small>{ambient.armed ? <>Listening for “{ambient.wakePhrases[0]}” <span className="tn-ambient-until">until {ambient.until ? new Date(ambient.until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '—'}</span>.</> : `Call TAI by name while you work. Uses ${modeLabel}.`}</small></span></label>
        {ambient.armed
          ? <p className="tai-fine">TAI answers only when you start with “{ambient.wakePhrases[0]}”. Anything else is dropped inside LocAI Voice as you finish speaking: never sent, stored or recorded. Music and TAI's own voice wake nothing.</p>
          : <><p className="tai-fine">You switch it on each time; it turns off after its time, when you leave Test Lab, at the end of the day and when LocAI closes. It uses {modeLabel}.</p>
              {ambient.endedBy && <p className="tai-fine" role="status">Ambient listening ended: {ENDED[ambient.endedBy] ?? ambient.endedBy}.</p>}
              {!canArm && <p className="tai-fine">Choose a local voice option (Qwen + Apple Intelligence, Apple Intelligence or the control) and stop any live session first.</p>}
              <details className="tn-fold" data-tai-ambient-setup><summary>Wake phrases and time</summary>
              <label className="tn-row">Wake phrases<input aria-label="Wake phrases" value={phrases} onChange={e => setPhrases(e.target.value)} /></label>
              <label className="gp-switch tn-switch" data-switch-on={heyTy}><input type="checkbox" role="switch" aria-label="Also wake on Hey Ty" checked={heyTy} onChange={e => { setHeyTy(e.target.checked); rememberHeyTy(e.target.checked); }} /><span className="gp-switch-track" aria-hidden /><span><strong>Also answer to “Hey Ty” <span className="tn-switch-state" data-switch-state>{heyTy ? 'On' : 'Off'}</span></strong><small>Apple’s recognizer writes “TAI” as your name in your voice. With this on, anyone saying “Hey Ty” to you also wakes TAI. “Ty” on its own never does.</small></span></label>
              <label className="tn-row">Turn off after (minutes)<input aria-label="Ambient minutes" type="number" min={1} max={240} value={minutes} onChange={e => setMinutes(Math.max(1, Math.min(240, Number(e.target.value) || DEFAULT_AMBIENT_MINUTES)))} /></label>
              </details></>}
        {error && <p className="tn-error" role="alert">{error}</p>}
      </div>
      <div className="tn-panel" data-background={status?.watch ?? 'unknown'}>
        <label className="gp-switch tn-switch" data-switch-on={!!status?.alwaysOn}><input type="checkbox" role="switch" aria-label="Background presence" checked={!!status?.alwaysOn} onChange={e => void toggle(e.target.checked)} /><span className="gp-switch-track" aria-hidden /><span><strong>Background presence <span className="tn-switch-state" data-switch-state>{status?.alwaysOn ? 'On' : 'Off'}</span></strong><small>Keeps TAI's brain warm and lets him queue calendar reminders while LocAI is open. Does not listen: ambient listening is the switch above. Optional: TAI reads your calendar when you ask without it (v6.8.6.2 BG-01); off unless you turn it on.</small></span></label>
        {!status && <p className="tai-fine">Click Refresh to read the background layer.</p>}
        {status && <p className="tai-fine">{status.reason}{status.upcoming ? ` ${status.upcoming} reminder(s) queued.` : ''}</p>}
        {bgError && <p className="tn-error" role="alert">{bgError}</p>}
        <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button>
      </div>
    </section>
  );
}
