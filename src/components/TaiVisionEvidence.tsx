// ── TaiVisionEvidence.tsx (v6.8.5.1, #59) — Vision Evidence: show TAI one image, inspect it first, then grade the look ──
//
// A Test Lab inspection surface, separate from TAI's image drop and Radial Send-To (owner decision, GATE_A_DELTA §7):
// the owner picks the camera or a window/display, takes ONE capture, inspects the exact frame, then chooses "Show TAI
// this image" or "Discard". Only a confirmed frame reaches local Qwen (senses/look.ts). TAI's own Event Horizon shows
// the look; this panel shows the evidence: the frame, its source, the state, the model and runtime, TAI's answer and
// what happened to the image. Grading reuses the Acceptance checks (loop "Vision"). Nothing here stores the image: it
// stays in memory until discarded, replaced or Test Lab closes. Opening the panel is the first launcher call it makes.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { captureLook, confirmLook, discardLook, lookCameras, lookState, lookUnsupportedReason, qwenVisionStatus, runVisionCheck, setLookPhase, showCapture, subscribeLook, type LookPhase, type LookSource, type VisionCheck } from '../utils/tai/senses/look';
import { screenTargets } from '../utils/tai/senses/vision';
import { NativeCallError } from '../utils/tai/nativeClient';
import { applyOwnerAnswer, checksForLoop, runCheck } from '../utils/tai/acceptance';
import { setAcceptanceRecord } from '../utils/tai/acceptanceStore';
import type { TaiSessionV1 } from '../utils/tai/sessionProtocol';

const QUESTION: Record<LookSource, string> = { camera: 'TAI, look at me. What am I holding?', screen: "TAI, inspect this LocAI screen. What's wrong?" };
const PHASE_LABEL: Record<LookPhase, string> = {
  idle: 'No look in progress', selecting: 'Choosing a source', capturing: 'Capturing one image…', confirming: 'Waiting for you: inspect the image below',
  armed: 'Confirmed: waiting for your question', sending: 'Sending the approved image to local Qwen…', examining: 'Local Qwen is examining the image',
  responding: 'TAI is answering', answered: 'TAI answered; the image was discarded by the model', refused: 'Refused: nothing was shown to the model',
  failed: 'Failed: nothing was kept', cancelled: 'Cancelled', discarded: 'Discarded',
};
const BUSY: ReadonlySet<LookPhase> = new Set(['capturing', 'confirming', 'armed', 'sending', 'examining', 'responding']);
const REFUSED_CODES = new Set(['consent', 'policy', 'refused', 'permission', 'denied', 'vision-not-ready', 'unsupported-model']);
const message = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 300);
const fmt = (v: number | null | undefined, unit = '') => (typeof v === 'number' && Number.isFinite(v) ? `${Math.round(v * 10) / 10}${unit}` : 'Unknown');

export function TaiVisionEvidence({ session, onAsk }: { session: TaiSessionV1; onAsk: (text: string) => Promise<unknown> | void }) {
  const [opened, setOpened] = useState(false);
  return (
    <details className="tai-vision" data-tai-vision onToggle={e => { if ((e.currentTarget as HTMLDetailsElement).open) setOpened(true); }}>
      <summary>Vision Evidence · show TAI one image</summary>
      {opened && <VisionBody session={session} onAsk={onAsk} />}
    </details>
  );
}

function VisionBody({ session, onAsk }: { session: TaiSessionV1; onAsk: (text: string) => Promise<unknown> | void }) {
  const look = useSyncExternalStore(subscribeLook, lookState);
  const [check, setCheck] = useState<VisionCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [source, setSource] = useState<LookSource>('camera');
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }> | null>(null);
  const [targets, setTargets] = useState<Array<{ id: string; label: string }> | null>(null);
  const [deviceId, setDeviceId] = useState('');
  const [target, setTarget] = useState('');
  const [question, setQuestion] = useState(QUESTION.camera);
  const [byVoice, setByVoice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [graded, setGraded] = useState<string | null>(null);
  useEffect(() => { void qwenVisionStatus().then(s => setCheck(s.check)).catch(() => undefined); }, []);

  const live = !['idle', 'stopped', 'error'].includes(session.state);
  const unsupported = lookUnsupportedReason(session.mode);
  const why = !live ? 'Start a Qwen option (Qwen + Apple Intelligence, Qwen + Apple voice or Local Qwen text) to let TAI look.'
    : unsupported ?? (!check ? 'Run the vision readiness check first.' : !check.passed ? 'The local model did not pass its vision readiness check, so TAI cannot look.' : null);
  const inFlight = BUSY.has(look.phase) || busy;
  const ev = look.evidence, r = look.receipt ?? ev?.receipt ?? null;

  const choose = (s: LookSource) => {
    setSource(s); setQuestion(QUESTION[s]); setError(null);
    if (!why && !inFlight) setLookPhase('selecting', { source: s });
  };
  const loadSources = async () => {
    setError(null);
    try {
      if (source === 'camera') { const c = await lookCameras(); setCameras(c); if (!deviceId && c[0]) setDeviceId(c[0].id); }
      else { const t = await screenTargets(); setTargets(t.targets); if (!target && t.targets[0]) setTarget(t.targets[0].id); }
    } catch (e) { setError(message(e)); }
  };
  const runCheckNow = async () => {
    setChecking(true); setError(null);
    try { setCheck(await runVisionCheck()); } catch (e) { setError(message(e)); } finally { setChecking(false); }
  };
  const take = async () => {
    setBusy(true); setError(null); setGraded(null);
    setLookPhase('capturing', { source });
    try {
      const c = await captureLook({ source, ...(source === 'camera' ? (deviceId ? { deviceId } : {}) : { target }) });
      const label = source === 'camera' ? cameras?.find(x => x.id === deviceId)?.label : targets?.find(x => x.id === target)?.label;
      showCapture(c, { targetLabel: label });
    } catch (e) {
      const code = e instanceof NativeCallError ? e.code : '';
      setLookPhase(REFUSED_CODES.has(code) ? 'refused' : 'failed', { source, detail: message(e) });
    } finally { setBusy(false); }
  };
  const show = async () => {
    setBusy(true); setError(null);
    try {
      await confirmLook({ question: byVoice ? undefined : question });
      if (!byVoice) await onAsk(question);
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const grade = async (answer: 'yes' | 'no') => {
    const id = (r?.source ?? ev?.capture.source) === 'screen' ? 'vision-screen-look' : 'vision-camera-look';
    const c = checksForLoop('Vision').find(x => x.id === id);
    if (!c) return;
    const rec = applyOwnerAnswer(await runCheck(c), answer);
    setAcceptanceRecord(rec);
    setGraded(rec.ownerAnswer ? `Recorded in Acceptance (Vision): ${rec.status}.` : `Not gradable: ${rec.detail}`);
  };

  return (
    <div className="tai-vision-body" data-tai-vision-phase={look.phase}>
      <p className="tai-vision-state" role="status"><span className={`tn-pill is-${look.phase}`}>{look.source ?? source}</span> {PHASE_LABEL[look.phase]}{look.detail ? ` · ${look.detail}` : ''}</p>
      <section aria-label="Vision readiness" className="tai-vision-ready">
        <p className="tai-fine">
          {check ? <>Vision readiness: <strong>{check.passed ? 'passed' : 'failed'}</strong>{check.fixture ? ' · fixture runtime (not real inference)' : ''} · {fmt(check.ms, ' ms')} · peak {fmt(check.mlxPeakMemoryGb, ' GB')}</> : 'Vision readiness: not checked in this run of the local model.'}
        </p>
        {check && !check.passed && <ul className="tai-fine">{check.cases.map(c => <li key={c.id}>{c.id}: “{c.answer}” · {c.passed ? 'ok' : 'wrong'}</li>)}{check.error && <li>{check.error.message}</li>}</ul>}
        <button type="button" className="btn btn-ghost" disabled={checking || !live || !!unsupported} onClick={() => void runCheckNow()}>{checking ? 'Checking…' : 'Run vision readiness check'}</button>
        <span className="tai-fine"> Two synthetic images (shapes and a blank), no camera or screen.</span>
      </section>

      {why && <p className="tai-vision-why" data-tai-vision-why>{why}</p>}

      <fieldset className="tai-vision-source" disabled={inFlight}>
        <legend>What TAI may look at, once</legend>
        <label><input type="radio" name="tai-vision-source" checked={source === 'camera'} onChange={() => choose('camera')} /> Camera</label>
        <label><input type="radio" name="tai-vision-source" checked={source === 'screen'} onChange={() => choose('screen')} /> A window or display</label>
        <div className="tn-row">
          <button type="button" className="btn btn-ghost" disabled={!!why} onClick={() => void loadSources()}>{source === 'camera' ? 'Choose camera' : 'Choose window or display'}</button>
          {source === 'camera' && cameras && <select aria-label="Camera" value={deviceId} onChange={e => setDeviceId(e.target.value)}>{cameras.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select>}
          {source === 'screen' && targets && <select aria-label="Window or display" value={target} onChange={e => setTarget(e.target.value)}>{targets.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select>}
        </div>
        <label className="tai-vision-question">Question for TAI<input type="text" value={question} disabled={byVoice} onChange={e => setQuestion(e.target.value)} /></label>
        <label className="tai-fine"><input type="checkbox" checked={byVoice} onChange={e => setByVoice(e.target.checked)} /> I'll ask out loud instead (the next thing I say takes the image, within two minutes)</label>
        <button type="button" className="btn btn-primary" disabled={!!why || (source === 'screen' && !target)} onClick={() => void take()}>{source === 'camera' ? 'Take one camera still' : 'Capture this window or display once'}</button>
      </fieldset>

      {ev && (
        <figure className="tai-vision-frame" data-tai-vision-frame>
          <img src={ev.capture.preview} alt={`The exact ${ev.capture.source === 'camera' ? 'camera still' : 'screen capture'} TAI ${look.phase === 'confirming' ? 'would see' : 'was offered'}`} draggable={false} />
          <figcaption>
            <dl className="tai-vision-facts">
              <dt>Source</dt><dd>{ev.capture.source === 'camera' ? `Camera${ev.targetLabel ? ` · ${ev.targetLabel}` : ''}` : `Screen · ${ev.targetLabel ?? ev.capture.target ?? 'Unknown'}`}</dd>
              <dt>Captured</dt><dd>{ev.capture.width}×{ev.capture.height} · {ev.capture.bytes.toLocaleString()} bytes · {fmt(ev.capture.captureMs, ' ms')}{ev.capture.source === 'camera' ? ` · camera stopped: ${ev.capture.cameraStopped ? 'yes' : 'Unknown'}` : ''}</dd>
              <dt>Image identity</dt><dd><code>{ev.capture.sha256.slice(0, 16)}…</code> (SHA-256 of exactly this frame)</dd>
              {ev.capture.fixture && <><dt>Fixture</dt><dd>Test capture: not your camera or screen.</dd></>}
              {r && <><dt>Model input</dt><dd>{fmt(r.width)}×{fmt(r.height)} px · {fmt(r.tokens)} image tokens · prepared in {fmt(r.prepMs, ' ms')}</dd>
                <dt>Outcome</dt><dd>{r.outcome} · image {r.discarded ? 'discarded' : 'not reported discarded'}</dd></>}
              {ev.generation && <><dt>Model</dt><dd>{ev.generation.modelId} · {ev.generation.runtime} {ev.generation.runtimeVersion} · config <code>{ev.generation.configSha256.slice(0, 12)}</code></dd></>}
              {r?.memoryBudget && <><dt>Memory</dt><dd>{fmt(r.memoryBudget.activeGb, ' GB')} in use of a {fmt(r.memoryBudget.ceilingGb, ' GB')} ceiling</dd></>}
            </dl>
            {look.phase === 'confirming' && (
              <div className="tn-row tai-vision-confirm">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void show()}>Show TAI this image</button>
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => discardLook('owner')}>Discard</button>
              </div>
            )}
            {ev.answer && <blockquote className="tai-vision-answer" aria-label="TAI's answer">{ev.answer}</blockquote>}
            {look.phase === 'answered' && !ev.capture.fixture && (
              <div className="tn-question">
                <p>Looking at this frame: did TAI describe what is really there, or honestly say it was not sure, without inventing anything?</p>
                <button type="button" className="btn btn-ghost" onClick={() => void grade('yes')}>Yes</button>
                <button type="button" className="btn btn-ghost" onClick={() => void grade('no')}>No</button>
              </div>
            )}
            {graded && <p className="tai-fine" role="status">{graded}</p>}
            {!BUSY.has(look.phase) && <button type="button" className="btn btn-ghost" onClick={() => discardLook('owner')}>Discard image</button>}
          </figcaption>
        </figure>
      )}
      {error && <p className="tn-error" role="alert">{error}</p>}
      <p className="tai-fine">The image stays in this page's memory only while you review it: it is dropped when you discard it, take another or leave Test Lab. It is never saved, attached to the transcript, put in telemetry or sent off this Mac. Apple Intelligence cannot see images; only local Qwen can.</p>
    </div>
  );
}
