import { TaiWorkspaceFrame } from './TaiWorkspaceFrame';
import { Disclosure, PageColumns, SettingRow, Toggle } from './ui';
/**
 * v6.8.5 voice closure — TAI Tuning · Voice Calibration (GitHub #60). A full-width Test Lab workspace beside TAI
 * Companion: the same TAI (one controller, one LocAI Voice capture, one companion canvas, docked while this view is
 * open). It reads live scalar levels from LocAI Voice and changes only the allowlisted turn-engine values:
 *
 *   draft  (this view, kept by Test Lab across tab switches) → Apply → active (LocAI Voice, at a safe boundary)
 *   active → Save calibration → saved (the launcher's versioned calibration file, used again after restarts)
 *
 * It never starts LocAI Voice, opens the microphone, restarts capture, changes the input device or touches consent,
 * echo rejection or TIA's authority. Reads happen only while this view is open. It lives beside TaiNativeRail, outside
 * TAI's own component folder: those components never import launcher transports (tests/mounted-ui/tai-companion.tsx).
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { APP_VERSION } from '../types';
import { nativeStatus, smartTurnSet, smartTurnState, speechRetainedStats, voiceLevels, voiceTuning, voiceTuningChange, type RetainedVoiceStats, type SmartTurnState, type VoiceLevels, type VoiceTuningState } from '../utils/tai/nativeClient';
import { sessionModeName, type TaiSessionV1 } from '../utils/tai/sessionProtocol';
import { VOICE_TUNING_CONTROLS, VOICE_TUNING_DEFAULTS, VOICE_TUNING_GROUPS, clampTuning, formatTuning, isExperimental, milliToDbfs, tuningProblems, type VoiceTuningControl, type VoiceTuningValues } from '../utils/tai/tuning/voiceTuning';
import { CLOSURE_QUESTIONS, buildCalibrationReport, type OwnerAnswer, type TuningSession } from '../utils/tai/tuning/tuningSession';
import type { TaiSettingsArea } from '../utils/tai/hostBridge';
import { loadInterruptionPolicy, saveInterruptionPolicy, subscribeInterruptionPolicy, interruptionPolicyVersion, type LocalInterruptionPolicy } from '../utils/tai/interruptionPolicy';

const LIVE_MS = 250, IDLE_MS = 2000, STATE_MS = 2500, COUNTS_MS = 3000;
const LOCAL_MODES = new Set(['qwen-apple', 'apple-intelligence', 'qwen-local', 'apple-local', 'macgpt']);
/** v6.8.8.4 A5: the hybrid is named by its deep seat (sessionModeName); 'qwen-apple' is not listed here. */
const MODE_LABEL: Record<string, string> = { 'apple-intelligence': 'Apple Intelligence · on-device', 'qwen-local': 'Qwen + Apple voice (control)', 'apple-local': 'Local Apple voice', macgpt: 'MacGPT · Apple voice' };
/** v6.8.5.1 — the areas that exist. Each mounts only while it is open, so only the open area reads anything.
 *  v6.8.8 Gate A item 9 (Ty's ruling, 11-22): her spaces read TIA (TIA Voice, TIA Activity, "Test Lab · TIA settings").
 *  v6.8.8 Gate A2 (item 9, Ty 11-22): the talk-over help says "Saying “TIA…”": LocAI Voice's talk-over names
 *  (BargeIn.swift addressNames) now take her spellings from the persona record.
 *  v6.8.6.3 Stage 2 Gate C: the Test Lab header pills choose the area (TAI Voice · What TIA can do · TAI Activity · TAI
 *  Diagnostics · Native capabilities). This view no longer has its own area row: Personality is chosen from TAI's
 *  siderail (Conversation style), saved Appearance lives in the TAI Companion's graphics fold, and the "Senses" and
 *  "Intelligence" placeholder pills, which led nowhere, are gone. */
export type TuningArea = TaiSettingsArea;
/** The pages' names (their titles and ledes are the page header's, from TIA_PAGES; nothing is repeated in the body). */
const AREAS: Array<{ id: TuningArea; title: string }> = [
  { id: 'today', title: 'Today' }, { id: 'voice', title: 'Voice' }, { id: 'capabilities', title: 'Abilities' }, { id: 'activity', title: 'Activity' },
  { id: 'memory', title: 'Memory' }, { id: 'native', title: 'System & Remote' }, { id: 'desk-lab', title: 'Desk Lab' },
];

/** The settings area the Test Lab header pill selected. The host renders it into Test Lab's settings slot. */
export function TaiTuningWorkspace({ session, tuningSession, today, memory, capabilities, activity, native, deskLab, voiceStudio, voiceEngines, voiceDelivery, area: requested, onInterruptionPolicy }: {
  session: TaiSessionV1; tuningSession: TuningSession; today?: ReactNode; memory?: ReactNode; capabilities?: ReactNode; activity?: ReactNode; native?: ReactNode; deskLab?: ReactNode; voiceStudio?: ReactNode; voiceEngines?: ReactNode;
  /** v6.8.6.4 Gate 5: "How TIA speaks", its own block in the side column (no longer inside Voice Studio). */
  voiceDelivery?: ReactNode; area?: TuningArea;
  /** v6.8.5.2 Gate D — the host re-sends the owner's interruption policy to a live local session. */
  onInterruptionPolicy?: () => void;
}) {
  const content: Partial<Record<TuningArea, ReactNode>> = { today, memory, capabilities, activity, native, 'desk-lab': deskLab };
  const area: TuningArea = requested && (requested === 'voice' || content[requested]) ? requested : content.today ? 'today' : 'voice';
  if (area === 'voice') return <TaiWorkspaceFrame key={area} area={area}><VoiceCalibration session={session} tuningSession={tuningSession} nav={null} voiceStudio={voiceStudio} voiceEngines={voiceEngines} voiceDelivery={voiceDelivery} onInterruptionPolicy={onInterruptionPolicy} /></TaiWorkspaceFrame>;
  const meta = AREAS.find(a => a.id === area)!;
  // v6.8.8.3 corrective G2: "Customize" only where a page has panels to arrange (This Mac's senses, Abilities' automations).
  return (
    <TaiWorkspaceFrame key={area} area={area} arrangeable={area === 'native' || area === 'capabilities'}><section className="ttune" aria-label={meta.title} data-tai-tuning data-ttune-view={area}>
      <div className={`ttune-${area}`}>{content[area]}</div>
    </section></TaiWorkspaceFrame>
  );
}

const sameValues = (a: VoiceTuningValues, b: VoiceTuningValues) => VOICE_TUNING_CONTROLS.every(c => Number(a[c.key]) === Number(b[c.key]));
const asValues = (v: Record<string, number> | null | undefined): VoiceTuningValues => ({ ...VOICE_TUNING_DEFAULTS, ...(v ?? {}) } as VoiceTuningValues);
/** −70 … −10 dBFS onto 0…100 % (speech levels on a desk microphone sit in the middle of this range). */
const meterPct = (milli: number | undefined) => {
  if (!milli || milli <= 0) return 0;
  const db = 20 * Math.log10(milli / 1000);
  return Math.max(0, Math.min(100, ((db + 70) / 60) * 100));
};
const fmtMilli = (m: number | undefined) => (m == null ? '—' : `${m.toFixed(1)} ‰`);
const formatLayout = (l?: { sampleRate: number; channels: number; interleaved: boolean; sampleFormat: string }) =>
  l ? `${(l.sampleRate / 1000).toFixed(l.sampleRate % 1000 ? 1 : 0)} kHz · ${l.channels} ch · ${l.sampleFormat} · ${l.interleaved ? 'interleaved' : 'non-interleaved'}` : '—';
const BUCKET_ORDER = ['0-5', '5-10', '10-15', '15-20', '20-30', '30-50', '50+'];
/** The bucket most of the owner's speech fell in, for a channel or the recognizer's signal (from LocAI Voice's counts). */
function modalBucket(counts: Record<string, number>, prefix: string): { bucket: string; n: number } | null {
  let best: { bucket: string; n: number } | null = null, total = 0;
  for (const b of BUCKET_ORDER) { const n = counts[`${prefix}${b}`] ?? 0; total += n; if (n > (best?.n ?? 0)) best = { bucket: b, n }; }
  return best && total ? { bucket: best.bucket, n: total } : null;
}

function VoiceCalibration({ session, tuningSession, nav, voiceStudio, voiceEngines, voiceDelivery, onInterruptionPolicy }: { session: TaiSessionV1; tuningSession: TuningSession; nav: ReactNode; voiceStudio?: ReactNode; voiceEngines?: ReactNode; voiceDelivery?: ReactNode; onInterruptionPolicy?: () => void }) {
  useSyncExternalStore(tuningSession.subscribe, tuningSession.version);
  const [tuning, setTuning] = useState<VoiceTuningState | null>(null);
  const [levels, setLevels] = useState<VoiceLevels | null>(null);
  const [retained, setRetained] = useState<RetainedVoiceStats | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [readError, setReadError] = useState('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);   // StrictMode re-runs effects: set it again on every mount

  // Reads only while this view is open; levels at 4 Hz while LocAI Voice runs, slowly otherwise. Never starts anything.
  const voiceRunning = !!(levels?.voiceRunning ?? tuning?.voiceRunning);
  useEffect(() => {
    let stop = false, timer = 0;
    const tick = async () => {
      if (stop) return;
      if (typeof document === 'undefined' || !document.hidden) {
        try { const l = await voiceLevels(); if (!stop) { setLevels(l); setReadError(''); } } catch (e) { if (!stop) setReadError(String((e as Error).message ?? e)); }
      }
      if (!stop) timer = window.setTimeout(tick, voiceRunning ? LIVE_MS : IDLE_MS);
    };
    void tick();
    return () => { stop = true; window.clearTimeout(timer); };
  }, [voiceRunning]);
  const refreshTuning = useCallback(async () => { try { const t = await voiceTuning(); if (mounted.current) setTuning(t); } catch (e) { if (mounted.current) setReadError(String((e as Error).message ?? e)); } }, []);
  useEffect(() => {
    let stop = false, a = 0, b = 0;
    const st = async () => { await refreshTuning(); if (!stop) a = window.setTimeout(st, STATE_MS); };
    const counts = async () => { try { const r = await speechRetainedStats(); if (!stop) setRetained(r); } catch { /* counts are optional */ } if (!stop) b = window.setTimeout(counts, COUNTS_MS); };
    void st(); void counts();
    return () => { stop = true; window.clearTimeout(a); window.clearTimeout(b); };
  }, [refreshTuning]);

  const legacy = tuning?.path === 'legacy';
  const active = asValues(tuning?.active ?? null);
  const draft = tuningSession.draft();
  const values = draft ?? active;
  const dirty = !!draft && !sameValues(draft, active);
  const problems = tuningProblems(values);
  const setValue = (c: VoiceTuningControl, v: number) => tuningSession.setDraft({ ...values, [c.key]: clampTuning(c, v) });
  const pending = tuning?.native?.pending;

  const run = async (action: 'apply' | 'revert' | 'defaults' | 'save') => {
    setBusy(action); setNotice(null);
    try {
      const next = await voiceTuningChange(action, action === 'apply' ? values : undefined);
      if (!mounted.current) return;
      setTuning(next);
      if (action === 'apply' || action === 'defaults' || action === 'revert') tuningSession.setDraft(null);
      const uses = next.native ? ` LocAI Voice now uses revision ${next.native.appliedRevision}${next.native.pending ? ' once you pause' : ''}.` : ' LocAI Voice is not running; it receives these values when a local voice session starts.';
      setNotice({ kind: 'ok', text: action === 'save' ? 'Calibration saved. LocAI uses it again after a restart.' : action === 'revert' ? `Previous values restored.${uses}` : action === 'defaults' ? `Recommended values restored.${uses}` : `Applied without restarting TIA or the microphone.${uses}` });
    } catch (e) { if (mounted.current) setNotice({ kind: 'error', text: String((e as Error).message ?? e) }); }
    finally { if (mounted.current) setBusy(null); }
  };

  const exportReport = async () => {
    const native = await nativeStatus().catch(() => null);
    // v6.8.8.9 s1 Gate V (V2): the Pocket worker's numbers, with its length guard's count (null when the launcher cannot say).
    const pocket = await fetch('/launcher/tai/pocket/status', { headers: { 'X-LocAI-Client': 'locai-app' } }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    const report = buildCalibrationReport({ at: Date.now(), locaiVersion: APP_VERSION, session, tuning, levels, retained, native, evidence: tuningSession.evidence(), answers: tuningSession.answers(), pocket });
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `locai-voice-calibration-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const sourceBadge = legacy ? { cls: 'is-off', text: 'Legacy helper · fixed values' }
    : dirty ? { cls: 'is-draft', text: 'Unapplied changes' }
    : tuning?.source === 'saved' ? { cls: 'is-saved', text: 'Saved calibration' }
    : tuning?.source === 'applied' ? { cls: 'is-applied', text: 'Applied · not saved' }
    : { cls: 'is-default', text: 'Recommended values' };
  const sessionLive = !['idle', 'stopped', 'error'].includes(session.state);
  const localSession = LOCAL_MODES.has(session.mode);

  return (
    <section className="ttune" aria-label="TIA Voice" data-tai-tuning data-ttune-view="voice">
      {nav}
        <dl className="ttune-status" aria-label="Status">
          <div><dt>TIA session</dt><dd data-ttune-session>{sessionLive ? `${sessionModeName(session) ?? MODE_LABEL[session.mode] ?? session.mode} · ${session.state}` : 'Not running'}</dd></div>
          <div><dt>LocAI Voice</dt><dd data-ttune-voice>{legacy ? 'Legacy helper (comparison path)' : voiceRunning ? (levels?.capturing ? 'Running · microphone on' : levels?.ambient ? 'Running · ambient listening' : 'Running · microphone off') : 'Not running'}</dd></div>
          <div><dt>Calibration</dt><dd><span className={`ttune-badge ${sourceBadge.cls}`} data-ttune-source={tuning?.source ?? 'loading'}>{sourceBadge.text}</span>{tuning?.activeHash && <code className="ttune-hash" title="Fingerprint of the values in use">{tuning.activeHash}</code>}</dd></div>
        </dl>

      {readError && <p className="ttune-banner is-error" role="alert">LocAI could not be read: {readError}</p>}
      {legacy && <p className="ttune-banner" role="status">LocAI is running the legacy speech helper (LOCAI_TAI_VOICE_PATH=legacy). It keeps its fixed v6.8.3 values for comparison, so nothing here can be adjusted.</p>}
      {tuning?.saved?.source === 'unreadable' && <p className="ttune-banner is-warn" role="status">{tuning.saved.note}</p>}
      {sessionLive && !localSession && <p className="ttune-banner" role="status">The current session is not a local voice option, so LocAI Voice is not listening. Calibration applies to Apple Intelligence · on-device, Qwen + Apple voice and Qwen + Apple Intelligence.</p>}

      {/* v6.8.6.4 Gate 5: one layout top to bottom (DESIGN_RULES): the main column holds the instruments, the side column
          the settings; "How TIA speaks" is its own block sized to its content. On narrow windows the two become one column. */}
      <PageColumns data-ttune-layout="columns"
        main={<>
          <LiveReadings levels={levels} retained={retained} running={voiceRunning} tuningSession={tuningSession} />
          {voiceStudio && <div className="ttune-studio" aria-label="Voice Studio workbench">{voiceStudio}</div>}
          <section className="ttune-card ttune-accept" aria-labelledby="ttune-accept-title">
        <div className="ttune-card-head">
          <h3 id="ttune-accept-title">Mac acceptance · voice closure</h3>
          <p>Answer as you test. Unanswered items export as “not tested”. The report holds numbers and your answers only, no audio or words.</p>
        </div>
        <ol className="ttune-questions">
          {CLOSURE_QUESTIONS.map(q => {
            const a = tuningSession.answers()[q.id];
            return (
              <li key={q.id} data-ttune-question={q.id}>
                <span>{q.text}</span>
                <span className="ttune-answer" role="radiogroup" aria-label={q.text}>
                  {(['yes', 'no', 'not-tested'] as OwnerAnswer[]).map(x => (
                    <button key={x} type="button" role="radio" aria-checked={a === x} className={`ttune-chip${a === x ? ' is-on' : ''}`} onClick={() => tuningSession.setAnswer(q.id, x)}>{x === 'not-tested' ? 'Not tested' : x === 'yes' ? 'Yes' : 'No'}</button>
                  ))}
                </span>
              </li>
            );
          })}
        </ol>
        <div className="ttune-actions"><button type="button" className="btn btn-primary" data-ttune-action="export" onClick={() => void exportReport()}>Export calibration report</button></div>
      </section>
        </>}
        side={<>
          {voiceDelivery}
          <div className="ttune-voice-settings">{voiceEngines}<InterruptionPolicyCard session={session} live={sessionLive && localSession} onChange={onInterruptionPolicy} /><SmartTurnCard /></div>
          <section className="ttune-card ttune-controls" aria-labelledby="ttune-controls-title">
          <div className="ttune-card-head">
            <h3 id="ttune-controls-title">Calibration</h3>
            <p>Move a value, then Apply. TIA keeps talking; LocAI Voice takes the new values at the next pause in your speech.</p>
          </div>
          <div className="ttune-toolbar">
            <div className="ttune-actions" role="group" aria-label="Calibration actions">
              <button type="button" className="btn btn-primary" data-ttune-action="apply" disabled={legacy || !dirty || problems.length > 0 || !!busy} onClick={() => void run('apply')}>{busy === 'apply' ? 'Applying…' : 'Apply'}</button>
              <button type="button" className="btn btn-ghost" data-ttune-action="discard" disabled={!dirty || !!busy} onClick={() => tuningSession.setDraft(null)}>Discard changes</button>
              <button type="button" className="btn btn-ghost" data-ttune-action="revert" disabled={legacy || !tuning?.previous || !!busy} title={tuning?.previous ? 'Return to the values in use before the last change' : 'Nothing applied yet in this LocAI session'} onClick={() => void run('revert')}>Revert</button>
              <button type="button" className="btn btn-ghost" data-ttune-action="defaults" disabled={legacy || !!busy || (!!tuning?.activeIsDefault && !dirty)} onClick={() => void run('defaults')}>Restore defaults</button>
              <button type="button" className="btn btn-ghost" data-ttune-action="save" disabled={legacy || !tuning || dirty || !!busy || !!tuning?.activeIsSaved} title={dirty ? 'Apply first: Save keeps the values TIA is using' : tuning?.activeIsSaved ? 'Already saved' : 'Use these values again after LocAI restarts'} onClick={() => void run('save')}>{busy === 'save' ? 'Saving…' : 'Save calibration'}</button>
            </div>
            <p className="ttune-applied" role="status" data-ttune-applied>
              {notice ? <span className={notice.kind === 'error' ? 'is-error' : 'is-ok'}>{notice.text}</span>
                : pending ? 'Waiting for a pause in your speech before LocAI Voice uses the new values.'
                : tuning?.native ? `LocAI Voice uses revision ${tuning.native.appliedRevision}${tuning.native.appliedAgoMs != null ? `, applied ${Math.round(tuning.native.appliedAgoMs / 1000)} s ago` : ''}.`
                : tuning && !legacy ? 'LocAI Voice is not running. The active values are given to it when a local voice session starts.' : ''}
              {tuning?.saved?.source === 'saved' && tuning.saved.savedAt ? <span className="ttune-fine"> Saved {new Date(tuning.saved.savedAt).toLocaleString()}{tuning.activeIsSaved ? '' : ' · the values in use differ from the saved ones'}.</span> : null}
            </p>
          </div>
          {problems.length > 0 && <ul className="ttune-problems" role="alert">{problems.map(p => <li key={p}>{p}</li>)}</ul>}
          {VOICE_TUNING_GROUPS.map(g => (
            <fieldset key={g.id} className="ttune-group" disabled={legacy || !tuning}>
              <legend>{g.title}<span>{g.summary}</span></legend>
              {VOICE_TUNING_CONTROLS.filter(c => c.group === g.id).map(c => {
                const v = values[c.key], changed = dirty && Number(v) !== Number(active[c.key]), exp = isExperimental(c, v);
                const id = `ttune-${c.key}`;
                return (
                  <div key={c.key} className={`ttune-control${changed ? ' is-changed' : ''}${exp ? ' is-experimental' : ''}`} data-ttune-control={c.key}>
                    <div className="ttune-control-head">
                      <label htmlFor={id}>{c.label}</label>
                      <output htmlFor={id} data-ttune-value>{formatTuning(c, v)}</output>
                    </div>
                    <input id={id} type="range" min={c.min} max={c.max} step={c.step} value={v} aria-describedby={`${id}-help`}
                      onChange={e => setValue(c, Number(e.target.value))} />
                    <div className="ttune-control-foot">
                      <span className="ttune-scale">{formatTuning(c, c.min)}</span>
                      <span className="ttune-tags">
                        {exp ? <span className="ttune-tag is-experimental">Experimental</span> : <span className="ttune-tag">Recommended range</span>}
                        {Number(v) !== c.default && <button type="button" className="ttune-link" onClick={() => setValue(c, c.default)} aria-label={`${c.label}: use the recommended ${formatTuning(c, c.default)}`}>Recommended {formatTuning(c, c.default)}</button>}
                      </span>
                      <span className="ttune-scale">{formatTuning(c, c.max)}</span>
                    </div>
                    <p id={`${id}-help`} className="ttune-help">{c.description} <span>{c.hint}</span></p>
                  </div>
                );
              })}
            </fieldset>
          ))}
          <Disclosure title="What tuning cannot change" className="ttune-fold">
            <ul>
              <li>Needs a new capture, so not adjustable here: the microphone or input device, its sample rate and format, the buffer size. Change the device in macOS Sound settings; LocAI never changes it.</li>
              <li>Never adjustable: microphone consent, echo rejection, the two-word rule, “stop” commands, ambient privacy, tool approval and TIA’s authority. Talking over TIA is still decided by the same session controller.</li>
            </ul>
          </Disclosure>
        </section>
        </>} />
    </section>
  );
}

function LiveReadings({ levels, retained, running, tuningSession }: { levels: VoiceLevels | null; retained: RetainedVoiceStats | null; running: boolean; tuningSession: TuningSession }) {
  const capturing = !!levels?.capturing;
  const c = useMemo(() => retained?.bargeIn ?? {}, [retained]);
  const ev = tuningSession.evidence();
  const heardBy = useMemo(() => {
    const asr = modalBucket(c, 'input.speechMilli.asr.');
    const channels = Array.from({ length: 8 }, (_, i) => modalBucket(c, `input.speechMilli.ch${i}.`)).map((m, i) => (m ? { ch: i + 1, ...m } : null)).filter(Boolean) as Array<{ ch: number; bucket: string; n: number }>;
    return { asr, channels };
  }, [c]);
  const hold = levels?.holdMs ?? 0, holdNeeded = levels?.holdNeededMs ?? 200;
  const thresholdBasis = levels?.ownerLevelKnown ? 'relative to your measured level' : 'starting threshold · your level is not measured yet';
  return (
    <section className="ttune-card ttune-live" aria-labelledby="ttune-live-title" data-ttune-live={capturing ? 'on' : 'off'}>
      <div className="ttune-card-head">
        <h3 id="ttune-live-title">Live readings</h3>
        <p>{capturing ? 'What LocAI Voice measured in the last second, four times a second. Nothing is recorded.' : running ? 'LocAI Voice is running but not capturing. Start a local voice session to see your levels.' : 'No live readings: LocAI Voice is not running. Start a local voice session from TIA Companion; this view never starts it.'}</p>
      </div>

      <div className="ttune-meter" data-ttune-meter aria-label="Recognizer signal level">
        <div className="ttune-meter-label"><span>Recognizer signal</span><strong data-ttune-level>{capturing ? `${fmtMilli(levels?.levelMilli)} · ${milliToDbfs(levels?.levelMilli ?? 0)}` : '—'}</strong></div>
        <div className="ttune-track" role="meter" aria-valuemin={-70} aria-valuemax={-10} aria-valuenow={capturing && levels?.levelMilli ? Math.round(20 * Math.log10(levels.levelMilli / 1000)) : -70} aria-label="Level in dBFS">
          <div className="ttune-fill" style={{ width: `${capturing ? meterPct(levels?.levelMilli) : 0}%` }} />
          {capturing && <div className="ttune-mark is-peak" style={{ left: `${meterPct(levels?.levelPeakMilli)}%` }} title="Peak, last second" />}
          {capturing && <div className="ttune-mark is-floor" style={{ left: `${meterPct(levels?.noiseFloorMilli)}%` }} title="Noise floor" />}
          {capturing && <div className="ttune-mark is-threshold" style={{ left: `${meterPct(levels?.thresholdMilli)}%` }} title="Threshold" />}
          {capturing && levels?.ownerLevelKnown && <div className="ttune-mark is-owner" style={{ left: `${meterPct(levels?.ownerLevelMilli)}%` }} title="Your speaking level" />}
        </div>
        <div className="ttune-scale-row" aria-hidden="true"><span>−70</span><span>−55</span><span>−40</span><span>−25</span><span>−10 dBFS</span></div>
        <ul className="ttune-legend">
          <li><i className="is-floor" />Room floor {fmtMilli(levels?.noiseFloorMilli)}</li>
          <li><i className="is-threshold" />Threshold {fmtMilli(levels?.thresholdMilli)}</li>
          <li><i className="is-owner" />Your level {levels?.ownerLevelKnown ? fmtMilli(levels?.ownerLevelMilli) : 'not measured yet'}</li>
          <li><i className="is-peak" />Peak {fmtMilli(levels?.levelPeakMilli)}</li>
        </ul>
      </div>

      {capturing && (levels?.channelsMilli?.length ?? 0) > 0 && (
        <div className="ttune-channels" aria-label="Device channels (diagnostic only)">
          <p className="ttune-sub">Device channels <span>diagnostic only; the gate measures the recognizer’s signal</span></p>
          {levels!.channelsMilli!.map((m, i) => (
            <div key={i} className="ttune-channel" data-ttune-channel={i + 1}>
              <span>Ch {i + 1}</span>
              <div className="ttune-track is-thin"><div className="ttune-fill" style={{ width: `${meterPct(m)}%` }} /></div>
              <span className="ttune-num">{fmtMilli(m)}{levels?.channelDcMilli?.[i] ? ` · DC ${levels.channelDcMilli[i].toFixed(1)}` : ''}</span>
            </div>
          ))}
        </div>
      )}

      <div className="ttune-hold" aria-label="Interruption hold">
        <p className="ttune-sub">Talking over TIA <span>{levels?.playback ? 'TIA is speaking' : 'TIA is quiet'}{levels?.ownerSpeaking ? ' · you are speaking' : ''}{levels?.turnHeld ? ' · words held until confirmed' : ''}</span></p>
        <div className="ttune-track is-thin"><div className="ttune-fill is-hold" style={{ width: `${Math.min(100, (hold / Math.max(1, holdNeeded)) * 100)}%` }} /></div>
        <p className="ttune-fine">{capturing ? `Sustained voice ${hold} of ${holdNeeded} ms needed${levels?.energyQualifiedAgoMs != null && levels.energyQualifiedAgoMs >= 0 ? ` · qualified ${levels.energyQualifiedAgoMs} ms ago` : ''}${levels?.lastStopLatencyMs != null ? ` · last stop took ${levels.lastStopLatencyMs} ms` : ''}` : 'Shown during a local voice session.'}</p>
      </div>

      <dl className="ttune-facts">
        <div><dt>Input format</dt><dd data-ttune-device>{formatLayout(levels?.device)}</dd></div>
        <div><dt>Recognizer hears</dt><dd>{formatLayout(levels?.analyzer)}</dd></div>
        <div><dt>Threshold basis</dt><dd>{capturing ? thresholdBasis : '—'}</dd></div>
        <div><dt>Input device</dt><dd>The macOS default input (LocAI never changes it). Select it in System Settings → Sound.</dd></div>
      </dl>

      <div className="ttune-counts">
        <p className="ttune-sub">Since LocAI started <span>LocAI Voice’s own counts</span></p>
        <dl className="ttune-count-grid">
          <div><dt>Replies</dt><dd>{c.episodes ?? 0}</dd></div>
          <div><dt>Barge-ins</dt><dd data-ttune-bargeins>{(c.bargeIn ?? 0) + (c.bargeInBetweenSentences ?? 0)}</dd></div>
          <div><dt>Energy qualified</dt><dd>{c.energyQualified ?? 0}</dd></div>
          <div><dt>Too quiet</dt><dd>{c['decision.energy-not-qualified'] ?? 0}</dd></div>
          <div><dt>Too few words</dt><dd>{c['decision.too-few-words'] ?? 0}</dd></div>
          <div><dt>Echo rejected</dt><dd>{c.echoSuppressed ?? 0}</dd></div>
          <div><dt>Words held</dt><dd>{c.partialsHeldDuringPlayback ?? 0}</dd></div>
          <div><dt>Stops confirmed</dt><dd>{c['stop.acknowledged'] ?? 0}</dd></div>
        </dl>
        <p className="ttune-fine" data-ttune-heard-by>{heardBy.asr
          ? `While you spoke, the recognizer’s signal was mostly ${heardBy.asr.bucket} ‰${heardBy.channels.length ? `; ${heardBy.channels.map(x => `channel ${x.ch} ${x.bucket} ‰`).join(', ')}` : ''} (${heardBy.asr.n} buffers).`
          : 'Your speaking levels appear here after you talk to TIA in a local voice session.'}</p>
      </div>

      <div className="ttune-counts">
        <p className="ttune-sub">This TIA session <span>from the session controller</span></p>
        <dl className="ttune-count-grid">
          <div><dt>Reached TIA</dt><dd data-ttune-speech-started>{ev.speechStarted}</dd></div>
          <div><dt>Interrupted</dt><dd>{ev.interruptions}</dd></div>
          <div><dt>Replies stopped</dt><dd>{ev.repliesStoppedBySpeech}</dd></div>
        </dl>
      </div>
    </section>
  );
}

/** v6.8.5.2 Gate D — how TIA treats speech over her in the local voice options. Not speaker identification: only the
 *  words decide whether TIA is being addressed. Explicit Stop is immediate under both choices. */
/* v6.8.8.6 session 3 (Gate C1): Smart Turn in the close, one switch beside the voice timing controls, on by default. Off is
   exactly the close as before. It applies at once (the launcher tells LocAI Voice; the model loads in the background). */
function SmartTurnCard() {
  const [st, setSt] = useState<SmartTurnState | null>(null), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; void smartTurnState().then(v => { if (live) setSt(v); }, e => { if (live) setErr(String((e as Error)?.message ?? e)); }); return () => { live = false; }; }, []);
  const set = (on: boolean) => { setBusy(true); setErr(null); void smartTurnSet(on).then(setSt, e => setErr(String((e as Error)?.message ?? e))).finally(() => setBusy(false)); };
  const on = st?.enabled ?? true;
  const status = err ? `LocAI could not read this setting: ${err}`
    : !st ? 'Reading…'
    : !on ? 'Off: a turn closes after your pause, as before.'
    : st.available ? `On: when you sound unfinished, TIA waits up to ${(st.holdMs / 1000).toFixed(1)} s more or until you speak again. Scoring adds at most ${st.waitMs} ms.`
    : st.reasonWords ?? 'On: the model loads when you next start a conversation; until then turns close as before.';
  return <section className="ttune-card ttune-smart-turn" aria-labelledby="ttune-smart-turn-title" data-ttune-smart-turn={on ? 'on' : 'off'}>
    <div className="ttune-card-head"><h3 id="ttune-smart-turn-title">Ending your turn</h3></div>
    <SettingRow label="Wait if I sound unfinished" help="Smart Turn listens to how your last words ended, on this Mac. Nothing is saved or sent."
      control={<Toggle label="Wait if I sound unfinished" checked={on} disabled={busy || !st} onChange={set} />} />
    <p className="ttune-fine" role="status" data-ttune-smart-turn-status>{status}</p>
  </section>;
}
function InterruptionPolicyCard({ session, live, onChange }: { session: TaiSessionV1; live: boolean; onChange?: () => void }) {
  useSyncExternalStore(subscribeInterruptionPolicy, interruptionPolicyVersion);
  const policy = loadInterruptionPolicy();
  const choose = (p: LocalInterruptionPolicy) => { saveInterruptionPolicy(p); if (live) onChange?.(); };
  const confirmed = session.interruptionPolicy;
  return <section className="ttune-card ttune-policy" aria-labelledby="ttune-policy-title" data-ttune-interruption={policy}>
    <div className="ttune-card-head"><h3 id="ttune-policy-title">Talking over TIA</h3>
      <p>Local voice options only. Grok, Gemini Live and GPT Live keep their own turn-taking.</p></div>
    <div className="locai-pill-group" role="radiogroup" aria-label="Talking over TIA">
      {(['conversational', 'immediate'] as const).map(p => <button key={p} type="button" role="radio" aria-checked={policy === p} data-ttune-policy={p} className={`locai-pill${policy === p ? ' on' : ''}`} onClick={() => choose(p)}>{p === 'conversational' ? 'Conversational' : 'Immediate cutoff'}</button>)}
    </div>
    <p className="ttune-fine">{policy === 'conversational'
      ? 'Speech TIA cannot tell is for her (someone nearby, an aside) makes TIA finish her sentence and wait, then continue where she paused. Saying "TIA…", "wait", "no", "hold on", "actually…" or "stop" interrupts at once. If the other speech goes on for more than 8 seconds, TIA stops that answer.'
      : 'Any clear speech over TIA stops her answer, as in v6.8.5.'}</p>
    <Disclosure title="Decisions on the latest reply"><p className="ttune-fine">Detection and a temporary pause do not mean an interruption was accepted. These decisions belong to this reply; no audio or recognized words are stored here.</p><ol>{session.turns.filter(t => t.role === 'assistant').slice(-1).flatMap(t => t.role === 'assistant' ? (t.interruptions ?? []).map((m, i) => <li key={i}>{m.kind}{m.cause ? ` · ${m.cause}` : ''}{m.ms != null ? ` · ${m.ms} ms` : ''} · {new Date(m.at).toLocaleTimeString()}</li>) : [])}</ol></Disclosure>
    <p className="ttune-fine" data-ttune-policy-confirmed={confirmed ?? 'none'}>{live ? confirmed === 'unavailable' ? 'This LocAI Voice build has no conversational pause; it behaves as Immediate cutoff until rebuilt.' : confirmed ? `LocAI Voice confirmed: ${confirmed === 'conversational' ? 'Conversational' : 'Immediate cutoff'}.` : 'Sent when the session starts.' : 'Applies when a local voice session starts, and right away to one that is running.'}</p>
  </section>;
}
