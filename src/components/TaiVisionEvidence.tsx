// Native Look inspection reuses the shared bounded HubSheet. Pixels stay transient; the host owns every operation.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { HubSheet } from './HubMissionControlUI';
import { CapabilitySwitch } from './CapabilitySwitch';
import { captureLook, confirmLook, discardLook, ensureVisionReady, lookCameras, lookOperationCurrent, lookOperationSignal, lookState, lookUnsupportedReason, qwenVisionStatus, requestLook, runVisionCheck, setLookPhase, showCapture, subscribeLook, type LookPhase, type LookSource, type VisionCheck } from '../utils/tai/senses/look';
import { screenTargets } from '../utils/tai/senses/vision';
import { NativeCallError } from '../utils/tai/nativeClient';
import { applyOwnerAnswer, checksForLoop, runCheck } from '../utils/tai/acceptance';
import { setAcceptanceRecord } from '../utils/tai/acceptanceStore';
import type { TaiSessionV1 } from '../utils/tai/sessionProtocol';

const QUESTION: Record<LookSource, string> = { camera: 'TAI, look at me. What am I holding?', screen: "TAI, inspect this LocAI screen. What's wrong?" };
const PHASE_LABEL: Record<LookPhase, string> = {
  idle: 'Ready for one Look', requested: 'Choose and approve a source', selecting: 'Choosing a source', capturing: 'One-shot capture in progress…',
  confirming: 'Inspect this exact image, then Show TAI or Discard', armed: 'Confirmed: waiting for your question', sending: 'Sending the approved image to local Qwen…',
  examining: 'Local Qwen is examining the image', responding: 'TAI is answering', answered: 'TAI answered; the model discarded its image',
  refused: 'The Look was refused', failed: 'The Look failed', cancelled: 'Cancelled', discarded: 'Look ended',
};
const BUSY: ReadonlySet<LookPhase> = new Set(['capturing', 'confirming', 'armed', 'sending', 'examining', 'responding']);
const REFUSED_CODES = new Set(['consent', 'policy', 'refused', 'permission', 'denied', 'vision-not-ready', 'unsupported-model']);
const message = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 300);
const fmt = (v: number | null | undefined, unit = '') => typeof v === 'number' && Number.isFinite(v) ? `${Math.round(v * 10) / 10}${unit}` : 'Unknown';
type Props = { session: TaiSessionV1; onAsk: (text: string) => Promise<unknown> | void; onStartLocal?: () => Promise<unknown> | void };

export function TaiVisionEvidence(props: Props) {
  const [opened, setOpened] = useState(false);
  const look = useSyncExternalStore(subscribeLook, lookState);
  useEffect(() => { if (look.phase === 'requested') setOpened(true); }, [look.operationId, look.phase]);
  const close = () => { discardLook('owner'); setOpened(false); };
  return <div className="tai-vision" data-tai-vision>
    <button type="button" className="locai-pill" aria-haspopup="dialog" aria-expanded={opened} onClick={() => setOpened(true)}>◉ Vision Evidence / Look Results</button>
    <span className="tai-fine" role="status">{look.phase === 'idle' ? 'One still · local Qwen' : PHASE_LABEL[look.phase]}</span>
    {opened && <VisionBody {...props} onClose={close} />}
  </div>;
}

function VisionBody({ session, onAsk, onStartLocal, onClose }: Props & { onClose: () => void }) {
  const look = useSyncExternalStore(subscribeLook, lookState);
  const body = useRef<HTMLDivElement>(null);
  const [check, setCheck] = useState<VisionCheck | null>(null), [checking, setChecking] = useState(false);
  const [source, setSource] = useState<LookSource>(look.source ?? 'camera');
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }> | null>(null);
  const [targets, setTargets] = useState<Array<{ id: string; label: string }> | null>(null);
  const [deviceId, setDeviceId] = useState(''), [target, setTarget] = useState('');
  const [question, setQuestion] = useState(look.question ?? QUESTION[look.source ?? 'camera']);
  const [byVoice, setByVoice] = useState(false), [busyOp, setBusyOp] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null), [graded, setGraded] = useState<string | null>(null);
  useEffect(() => { let mounted = true; void qwenVisionStatus().then(s => { if (mounted) setCheck(s.check); }).catch(() => undefined); return () => { mounted = false; }; }, []);
  useEffect(() => { if (look.phase === 'requested') { setSource(look.source ?? 'camera'); setQuestion(look.question ?? QUESTION[look.source ?? 'camera']); setError(null); } }, [look.operationId, look.phase, look.question, look.source]);
  useEffect(() => {
    const panel = body.current?.closest('[role="dialog"]'); if (!panel) return;
    const trap = (event: Event) => {
      const e = event as KeyboardEvent; if (e.key !== 'Tab') return;
      const items = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')];
      const first = items[0], last = items.at(-1); if (!first) return;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || document.activeElement === panel)) { e.preventDefault(); first.focus(); }
    };
    panel.addEventListener('keydown', trap); return () => panel.removeEventListener('keydown', trap);
  }, []);
  const live = !['idle', 'stopped', 'error'].includes(session.state), unsupported = lookUnsupportedReason(session.mode);
  const why = !live ? 'Start a local Qwen voice session to let TAI look. Opening this pane never starts the microphone.' : unsupported;
  const inFlight = BUSY.has(look.phase) || busyOp === look.operationId;
  const ev = look.evidence, r = look.receipt ?? ev?.receipt;
  const choose = (s: LookSource) => { setSource(s); setQuestion(QUESTION[s]); setError(null); if (!why) { const id = requestLook(s); setLookPhase('selecting', { source: s }, id); } };
  const loadSources = async () => {
    const id = requestLook(source, question); setLookPhase('selecting', { source }, id); setError(null); setBusyOp(id);
    try {
      if (source === 'camera') { const c = await lookCameras(); if (lookOperationCurrent(id)) { setCameras(c); if (!deviceId && c[0]) setDeviceId(c[0].id); } }
      else { const t = await screenTargets(); if (lookOperationCurrent(id)) { setTargets(t.targets); if (!target && t.targets[0]) setTarget(t.targets[0].id); } }
    } catch (e) { if (lookOperationCurrent(id)) setError(message(e)); }
    finally { setBusyOp(v => v === id ? null : v); }
  };
  const take = async () => {
    const id = requestLook(source, question); const signal = lookOperationSignal(); setBusyOp(id); setError(null); setGraded(null);
    try {
      setCheck(await ensureVisionReady()); if (!lookOperationCurrent(id)) return;
      setLookPhase('capturing', { source }, id);
      const c = await captureLook({ source, signal, ...(source === 'camera' ? (deviceId ? { deviceId } : {}) : { target }) });
      const label = source === 'camera' ? cameras?.find(x => x.id === deviceId)?.label : targets?.find(x => x.id === target)?.label;
      showCapture(c, { targetLabel: label, operationId: id });
    } catch (e) { if (lookOperationCurrent(id)) setLookPhase(e instanceof NativeCallError && REFUSED_CODES.has(e.code) ? 'refused' : 'failed', { source, detail: message(e) }, id); }
    finally { setBusyOp(v => v === id ? null : v); }
  };
  const show = async () => {
    const id = look.operationId; setBusyOp(id); setError(null);
    try { await confirmLook({ question: byVoice ? undefined : question }); if (!byVoice && lookOperationCurrent(id)) await onAsk(question); }
    catch (e) { if (lookOperationCurrent(id)) setError(message(e)); }
    finally { setBusyOp(v => v === id ? null : v); }
  };
  const grade = async (answer: 'yes' | 'no') => {
    const c = checksForLoop('Vision').find(x => x.id === ((r?.source ?? ev?.capture.source) === 'screen' ? 'vision-screen-look' : 'vision-camera-look')); if (!c) return;
    const rec = applyOwnerAnswer(await runCheck(c), answer); setAcceptanceRecord(rec); setGraded(`Recorded in Acceptance (Vision): ${rec.status}.`);
  };
  const footer = <>
    {look.phase === 'confirming' && <button type="button" className="btn btn-primary" disabled={busyOp === look.operationId || !question.trim() && !byVoice || !!why} onClick={() => void show()}>Show TAI this image</button>}
    <button type="button" className="btn btn-ghost" onClick={() => discardLook('owner')}>{ev ? 'Discard image' : 'Cancel Look'}</button>
  </>;
  return <HubSheet title="Vision Evidence / Look Results" subtitle="One still · local Qwen · closing this pane ends the Look" anchor="topbar" className="tai-vision-sheet" onClose={onClose} footer={footer}>
    <div ref={body} className="tai-vision-body" data-tai-vision-body data-tai-vision-phase={look.phase}>
      <p className="tai-vision-state" role="status"><span className={`tn-pill is-${look.phase}`}>{look.source ?? source}</span> {PHASE_LABEL[look.phase]}{look.detail && ` · ${look.detail}`}</p>
      {look.phase === 'capturing' && source === 'camera' && <p className="tai-vision-privacy">● Camera access requested for one still; no live feed or recording.</p>}
      {ev?.capture.source === 'camera' && <p className="tai-fine">Camera stopped: {ev.capture.cameraStopped ? 'confirmed by LocAI Senses' : 'not yet verified'} · preview is a still.</p>}
      {why && <div className="tai-vision-why"><p data-tai-vision-why>{why}</p>{onStartLocal && <button type="button" className="btn btn-primary" onClick={() => void onStartLocal()}>Start local Qwen + Apple voice</button>}</div>}
      <section className="tai-vision-ready" aria-label="Vision readiness"><p className="tai-fine">{check ? <>Vision readiness: <strong>{check.passed ? 'passed' : 'failed'}</strong>{check.fixture && ' · fixture, not real inference'} · {fmt(check.ms, ' ms')} · peak {fmt(check.mlxPeakMemoryGb, ' GB')}</> : 'Readiness is checked automatically before capture; a valid check in this running model is reused.'}</p>
        {!ev && <button type="button" className="btn btn-ghost" disabled={checking || !!why || inFlight} onClick={() => { setChecking(true); void runVisionCheck().then(setCheck).catch(e => setError(message(e))).finally(() => setChecking(false)); }}>{checking ? 'Checking…' : 'Run vision readiness check'}</button>}
        {check?.error && <p className="tn-error">{check.error.message}</p>}
      </section>
      {!ev && look.phase !== 'capturing' && <fieldset className="tai-vision-source" disabled={inFlight || !!why}>
        <legend>Source · one still per approval</legend>
        <div className="locai-pill-group" aria-label="Image source">{(['camera', 'screen'] as const).map(s => <button type="button" key={s} className={`locai-pill${source === s ? ' on' : ''}`} aria-pressed={source === s} onClick={() => choose(s)}>{s === 'camera' ? 'Camera' : 'Window / display'}</button>)}</div>
        <div className="tn-row"><button type="button" className="btn btn-ghost" onClick={() => void loadSources()}>{source === 'camera' ? 'Choose camera' : 'Choose window or display'}</button>
          {source === 'camera' && cameras && <select aria-label="Camera" value={deviceId} onChange={e => setDeviceId(e.target.value)}>{cameras.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select>}
          {source === 'screen' && targets && <select aria-label="Window or display" value={target} onChange={e => setTarget(e.target.value)}>{targets.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select>}
        </div>
        <label className="tai-vision-question">Question for TAI<input type="text" value={question} disabled={byVoice} onChange={e => setQuestion(e.target.value)} /></label>
        <CapabilitySwitch glyph="◉" label="Ask out loud after approval" blurb="Use the next spoken or typed turn" hint="The image expires after two minutes. The existing session keeps ownership of speech." on={byVoice} onToggle={setByVoice} />
        <button type="button" className="btn btn-primary" disabled={source === 'screen' && !target} onClick={() => void take()}>{source === 'camera' ? 'Take one camera still' : 'Capture this window or display once'}</button>
      </fieldset>}
      {ev && <p className="tai-vision-question-summary"><strong>Question</strong> · {byVoice ? 'Waiting for your next spoken question' : question}</p>}
      {ev && <figure className="tai-vision-frame" data-tai-vision-frame>
        <img src={ev.capture.preview} alt={`Exact ${ev.capture.source} still ${look.phase === 'confirming' ? 'awaiting your approval' : 'offered to TAI'}`} draggable={false} />
        <figcaption><dl className="tai-vision-facts">
          <dt>Source</dt><dd>{ev.capture.source} · {ev.targetLabel ?? ev.capture.target ?? 'Selected camera'}</dd>
          <dt>Capture</dt><dd>{ev.capture.width}×{ev.capture.height} · {ev.capture.bytes.toLocaleString()} bytes · {fmt(ev.capture.captureMs, ' ms')}</dd>
          <dt>Image identity</dt><dd><code>{ev.capture.sha256}</code> · SHA-256 of exactly this frame</dd>
          {ev.capture.fixture && <><dt>Fixture</dt><dd>Test image, not your camera or screen.</dd></>}
          {r && <><dt>Model input</dt><dd>{fmt(r.width)}×{fmt(r.height)} px · {fmt(r.tokens)} image tokens · {fmt(r.prepMs, ' ms')}</dd><dt>Outcome</dt><dd>{r.outcome} · image {r.discarded ? 'discarded' : 'discard not yet verified'}</dd></>}
          {ev.generation && <><dt>Model</dt><dd>{ev.generation.modelId} · {ev.generation.runtime} {ev.generation.runtimeVersion} · config <code>{ev.generation.configSha256.slice(0, 12)}</code></dd></>}
          {r?.memoryBudget && <><dt>Memory</dt><dd>{fmt(r.memoryBudget.activeGb, ' GB')} of {fmt(r.memoryBudget.ceilingGb, ' GB')} ceiling</dd></>}
        </dl></figcaption>
      </figure>}
      {ev?.answer && <section aria-label="TAI response"><h3>Response</h3><blockquote className="tai-vision-answer" aria-label="TAI's answer">{ev.answer}</blockquote></section>}
      {look.phase === 'answered' && ev && !ev.capture.fixture && <section className="tn-question"><h3>Owner acceptance</h3><p>Did TAI describe what is really in this frame, or honestly admit uncertainty, without inventing details?</p><div className="locai-pill-group"><button type="button" className="locai-pill" onClick={() => void grade('yes')}>Yes</button><button type="button" className="locai-pill" onClick={() => void grade('no')}>No</button></div></section>}
      {graded && <p className="tai-fine" role="status">{graded}</p>}{error && <p className="tn-error" role="alert">{error}</p>}
      <p className="tai-fine">The preview stays in memory only while reviewed. Discard, close, session Stop or leaving Test Lab removes it. It is never saved, exported, put in telemetry or sent to a cloud model. Apple Intelligence does not receive pixels.</p>
    </div>
  </HubSheet>;
}
