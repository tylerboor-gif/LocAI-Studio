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
// v6.8.8 Gate T (item 3): the wake phrases and the time are saved (they were component state: the defaults on every open).
// A third card, Wake test: Ty arms it with one phrase ("Hey TIA"), says it ten times with ordinary talk in between, and
// sees wakes and misses counted; each miss shows the first letters of the first heard word. On screen only (wakeTest.ts).
import { taiPrefGet, taiPrefSet } from '../utils/tai/prefsStore';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { CapabilitySwitch } from './CapabilitySwitch';
import { CapabilityCard } from './CapabilityCard';
import { Field, Toggle, Button } from './ui';
import type { AmbientState } from '../utils/tai/ambient/ambient';
import { DEFAULT_AMBIENT_MINUTES, armedPhrases, loadWakeSetup, saveWakeSetup } from '../utils/tai/ambient/ambient';
import { beginWakeTest, missLabel, subscribeWakeTest, wakeTestRevision, wakeTestSummary, wakeTestTally } from '../utils/tai/ambient/wakeTest';
import { PERSONA_RECORD } from '../utils/tai/personaRecord';
import { backgroundPresenceWasOn, BACKGROUND_PRESENCE_RETIRED_NOTICE, dismissBackgroundPresenceNotice } from '../utils/tai/ambient/backgroundRetired';

const ENDED: Record<string, string> = { owner: 'you disarmed it', 'test-lab-hidden': 'Test Lab was hidden', timeout: 'its time ran out', 'end-of-day': 'the day ended', 'launcher-closed': 'LocAI closed', 'session-ended': 'the session ended', disarmed: 'it was turned off' };
// v6.8.5 Gate D: Apple's recognizer writes "TAI" as "Ty" in the owner's voice (loop C re-check: 5 of 6 rejected
// utterances began "Hey Ty"; configuring "Hey Ty" woke TAI). The owner opts in per browser; "Ty" alone never wakes TAI.
const HEY_TY = 'locai.tai.ambientHeyTy';
const HER = PERSONA_RECORD.writtenName;
/** v6.8.8 Gate T (item 3): a wake test listens for this long at most; Finish or the switch ends it sooner. */
const WAKE_TEST_MINUTES = 5;
const heyTyHint = () => { try { return taiPrefGet(HEY_TY) === '1'; } catch { return false; } };
const rememberHeyTy = (on: boolean) => { try { if (on) taiPrefSet(HEY_TY, '1'); else taiPrefSet(HEY_TY, null); } catch { /* a convenience only */ } };

/** Ambient listening, in TAI's settings (CapabilitySwitch card; wake phrases and time in a card under it). On = arm, Off = disarm. */
export function AmbientListeningSetting({ ambient, modeLabel, canArm, onArm, onDisarm, error }: {
  ambient: AmbientState; modeLabel: string; canArm: boolean; error?: string;
  onArm: (o: { wakePhrases: string[]; minutes: number; wakeTest?: boolean }) => void; onDisarm: () => void;
}) {
  const [phrases, setPhrasesState] = useState(() => loadWakeSetup().phrases), [minutes, setMinutesState] = useState(() => loadWakeSetup().minutes);
  const setPhrases = (v: string) => { setPhrasesState(v); saveWakeSetup({ phrases: v, minutes }); };
  const setMinutes = (v: number) => { setMinutesState(v); saveWakeSetup({ phrases, minutes: v }); };
  useSyncExternalStore(subscribeWakeTest, wakeTestRevision, wakeTestRevision);
  const [testPhrase, setTestPhrase] = useState<string>(PERSONA_RECORD.wakeTestPhrase), [copied, setCopied] = useState(false);
  const tally = wakeTestTally(), testing = ambient.armed && ambient.wakeTest === true;
  const startTest = () => { const p = testPhrase.trim() || PERSONA_RECORD.wakeTestPhrase; setCopied(false); beginWakeTest(p); onArm({ wakePhrases: armedPhrases(p, false), minutes: WAKE_TEST_MINUTES, wakeTest: true }); };
  const copy = () => { if (!tally) return; void navigator.clipboard?.writeText(wakeTestSummary(tally)).then(() => setCopied(true)).catch(() => setCopied(false)); };
  const [heyTy, setHeyTy] = useState(heyTyHint);
  const until = ambient.until ? new Date(ambient.until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '—';
  return <div className="taui-model-section" data-tai-ambient-setting data-ambient={ambient.armed ? 'armed' : 'off'}>
    <CapabilitySwitch glyph="◎" label="Ambient listening" blurb={testing ? `Wake test: counting “${ambient.wakePhrases[0]}” until ${until}. Nothing you say is answered, sent, stored or recorded.` : ambient.armed ? `Listening for “${ambient.wakePhrases[0]}” until ${until}. Anything else is dropped inside LocAI Voice: never sent, stored or recorded.` : `Call ${HER} by name while you work. Uses ${modeLabel}.`}
      hint={testing ? 'Switch it off, or press Finish below, when you are done.' : ambient.armed ? `${HER} answers only when you start with “${ambient.wakePhrases[0]}”. Music and ${HER}'s own voice wake nothing.` : canArm ? 'You switch it on each time; it turns off after its time, when you leave Test Lab, at the end of the day and when LocAI closes.' : 'Choose a local voice option (Qwen + Apple Intelligence, Apple Intelligence or the control) and stop any live session first.'}
      on={ambient.armed} disabled={!ambient.armed && !canArm} onToggle={on => { if (on) onArm({ wakePhrases: armedPhrases(phrases, heyTy), minutes }); else onDisarm(); }} />
    {!ambient.armed && ambient.endedBy && <p className="tai-fine" role="status">Ambient listening ended: {ENDED[ambient.endedBy] ?? ambient.endedBy}.</p>}
    {!ambient.armed && <CapabilityCard glyph="✎" label="Wake phrases and time" data-tai-ambient-setup>
      <label className="capsw-field"><span className="capsw-field-label">Wake phrases</span><Field width="full" aria-label="Wake phrases" value={phrases} onChange={e => setPhrases(e.target.value)} /></label>
      <div className="capsw-row" data-switch-on={heyTy}>
        <div className="capsw-row-text"><span className="capsw-field-label">Also answer to “Hey Ty”</span><small>Apple’s recognizer writes “TAI” as your name in your voice. With this on, anyone saying “Hey Ty” to you also wakes {HER}. “Ty” on its own never does.</small></div>
        <Toggle label="Also wake on Hey Ty" checked={heyTy} onChange={on => { setHeyTy(on); rememberHeyTy(on); }} />
      </div>
      <label className="capsw-field"><span className="capsw-field-label">Turn off after (minutes)</span><Field width="sm" aria-label="Ambient minutes" type="number" min={1} max={240} value={minutes} onChange={e => setMinutes(Math.max(1, Math.min(240, Number(e.target.value) || DEFAULT_AMBIENT_MINUTES)))} /></label>
    </CapabilityCard>}
    {(!ambient.armed || testing) && <CapabilityCard glyph="◔" label="Wake test" data-tai-wake-test data-wake-test={testing ? 'running' : tally ? 'done' : 'idle'}>
      {!testing && <>
        <small>Say the phrase ten times, with some ordinary talk in between. While the test runs nothing you say is answered, sent, stored or recorded. For each time it did not wake, only the first letters of the first word heard are shown here, on this screen.</small>
        <label className="capsw-field"><span className="capsw-field-label">Phrase to test</span><Field width="full" aria-label="Wake test phrase" value={testPhrase} onChange={e => setTestPhrase(e.target.value.slice(0, 40))} /></label>
        <div className="capsw-row"><Button size="sm" variant="secondary" disabled={!canArm} data-wake-test-start onClick={startTest}>Start wake test</Button></div>
      </>}
      {testing && <div className="capsw-row"><small role="status">Listening for “{ambient.wakePhrases[0]}”. Say it ten times, with ordinary talk in between.</small><Button size="sm" variant="secondary" data-wake-test-finish onClick={onDisarm}>Finish</Button></div>}
      {tally && <div className="capsw-field" data-wake-test-result role="status">
        <span className="capsw-field-label">“{tally.phrase}”: woke <b data-wake-test-wakes>{tally.wakes}</b> · did not wake <b data-wake-test-misses>{tally.misses.length}</b></span>
        {tally.misses.length > 0 && <small data-wake-test-stubs>First letters heard when it did not wake: {tally.misses.map(missLabel).join(', ')}</small>}
        {!testing && <div className="capsw-row"><small>{copied ? 'Copied. Paste it to the builder.' : 'Counts and first letters only. Not saved: it is gone when LocAI restarts.'}</small><Button size="sm" variant="quiet" data-wake-test-copy onClick={copy}>Copy results</Button></div>}
      </div>}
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
