// ── TaiAlwaysOnPanel.tsx (v6.8.5 M9) — ambient listening's setting, and the Background presence retirement notice ──
// v6.8.5.3 Gate E: ambient listening is a switch (on = arm with the wake phrases and time below; off = disarm). It is armed
// by the owner each time and ends on Disarm, when Test Lab is hidden, after its timeout, at the end of the day, or when
// LocAI closes.
// v6.8.6.3 Gate S round 2 (CORR-07): Ambient listening lives in TAI's settings, directly beneath Apple Cloud and Escalate
// automatically, in the same CapabilitySwitch card (AmbientListeningSetting below); its wake phrases and time stay one
// fold away.
// v6.8.6.5 Gate 1b: Background presence is removed. Its only real job (a calendar watch queueing reminders shown in Test
// Lab) is done by calendar-relative triggers (v6.8.6.3 Gate G), which also reach the remote page, TAI's next conversation
// and Mac notifications; and its switch claimed to keep TAI's brain warm, which the background layer never did (house
// rule 4). If the owner had it on, a one-time notice says what replaced it. No trigger is created for him.
// v6.8.8 Gate C: Wake phrases and time is no longer a caret fold. While ambient listening is off it is a second card of the
// same family directly under the Ambient listening card (CapabilityCard: the same surface), with the shared Toggle for
// "Also answer to Hey Ty" (it was a raw checkbox) and the two fields in the shared Field style. What the phrases do and how
// they reach onArm are unchanged.
import { taiPrefGet, taiPrefSet } from '../utils/tai/prefsStore';
import { useEffect, useState } from 'react';
import { CapabilitySwitch } from './CapabilitySwitch';
import { CapabilityCard } from './CapabilityCard';
import { Field, Toggle } from './ui';
import type { AmbientState } from '../utils/tai/ambient/ambient';
import { DEFAULT_AMBIENT_MINUTES, DEFAULT_WAKE_PHRASES, armedPhrases } from '../utils/tai/ambient/ambient';
import { backgroundPresenceWasOn, BACKGROUND_PRESENCE_RETIRED_NOTICE, dismissBackgroundPresenceNotice } from '../utils/tai/ambient/backgroundRetired';

const ENDED: Record<string, string> = { owner: 'you disarmed it', 'test-lab-hidden': 'Test Lab was hidden', timeout: 'its time ran out', 'end-of-day': 'the day ended', 'launcher-closed': 'LocAI closed', 'session-ended': 'the session ended', disarmed: 'it was turned off' };
// v6.8.5 Gate D: Apple's recognizer writes "TAI" as "Ty" in the owner's voice (loop C re-check: 5 of 6 rejected
// utterances began "Hey Ty"; configuring "Hey Ty" woke TAI). The owner opts in per browser; "Ty" alone never wakes TAI.
const HEY_TY = 'locai.tai.ambientHeyTy';
const heyTyHint = () => { try { return taiPrefGet(HEY_TY) === '1'; } catch { return false; } };
const rememberHeyTy = (on: boolean) => { try { if (on) taiPrefSet(HEY_TY, '1'); else taiPrefSet(HEY_TY, null); } catch { /* a convenience only */ } };

/** Ambient listening, in TAI's settings (CapabilitySwitch card; wake phrases and time in a card under it). On = arm, Off = disarm. */
export function AmbientListeningSetting({ ambient, modeLabel, canArm, onArm, onDisarm, error }: {
  ambient: AmbientState; modeLabel: string; canArm: boolean; error?: string;
  onArm: (o: { wakePhrases: string[]; minutes: number }) => void; onDisarm: () => void;
}) {
  const [phrases, setPhrases] = useState(DEFAULT_WAKE_PHRASES.join(', ')), [minutes, setMinutes] = useState(DEFAULT_AMBIENT_MINUTES);
  const [heyTy, setHeyTy] = useState(heyTyHint);
  const until = ambient.until ? new Date(ambient.until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '—';
  return <div className="taui-model-section" data-tai-ambient-setting data-ambient={ambient.armed ? 'armed' : 'off'}>
    <CapabilitySwitch glyph="◎" label="Ambient listening" blurb={ambient.armed ? `Listening for “${ambient.wakePhrases[0]}” until ${until}. Anything else is dropped inside LocAI Voice: never sent, stored or recorded.` : `Call TAI by name while you work. Uses ${modeLabel}.`}
      hint={ambient.armed ? `TAI answers only when you start with “${ambient.wakePhrases[0]}”. Music and TAI's own voice wake nothing.` : canArm ? 'You switch it on each time; it turns off after its time, when you leave Test Lab, at the end of the day and when LocAI closes.' : 'Choose a local voice option (Qwen + Apple Intelligence, Apple Intelligence or the control) and stop any live session first.'}
      on={ambient.armed} disabled={!ambient.armed && !canArm} onToggle={on => { if (on) onArm({ wakePhrases: armedPhrases(phrases, heyTy), minutes }); else onDisarm(); }} />
    {!ambient.armed && ambient.endedBy && <p className="tai-fine" role="status">Ambient listening ended: {ENDED[ambient.endedBy] ?? ambient.endedBy}.</p>}
    {!ambient.armed && <CapabilityCard glyph="✎" label="Wake phrases and time" data-tai-ambient-setup>
      <label className="capsw-field"><span className="capsw-field-label">Wake phrases</span><Field width="full" aria-label="Wake phrases" value={phrases} onChange={e => setPhrases(e.target.value)} /></label>
      <div className="capsw-row" data-switch-on={heyTy}>
        <div className="capsw-row-text"><span className="capsw-field-label">Also answer to “Hey Ty”</span><small>Apple’s recognizer writes “TAI” as your name in your voice. With this on, anyone saying “Hey Ty” to you also wakes TAI. “Ty” on its own never does.</small></div>
        <Toggle label="Also wake on Hey Ty" checked={heyTy} onChange={on => { setHeyTy(on); rememberHeyTy(on); }} />
      </div>
      <label className="capsw-field"><span className="capsw-field-label">Turn off after (minutes)</span><Field width="sm" aria-label="Ambient minutes" type="number" min={1} max={240} value={minutes} onChange={e => setMinutes(Math.max(1, Math.min(240, Number(e.target.value) || DEFAULT_AMBIENT_MINUTES)))} /></label>
    </CapabilityCard>}
    {error && <p className="tn-error" role="alert">{error}</p>}
  </div>;
}

/** v6.8.6.5 Gate 1b: shown once, only when the owner had Background presence switched on, until he dismisses it. */
export function BackgroundPresenceRetiredNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let live = true;
    void backgroundPresenceWasOn().then(on => { if (live) setShow(on); });
    return () => { live = false; };
  }, []);
  if (!show) return null;
  return <div className="tn-panel" role="status" data-tai-background-presence-retired>
    <p className="tai-fine">{BACKGROUND_PRESENCE_RETIRED_NOTICE}</p>
    <button type="button" className="btn btn-ghost" onClick={() => { dismissBackgroundPresenceNotice(); setShow(false); }}>Got it</button>
  </div>;
}
