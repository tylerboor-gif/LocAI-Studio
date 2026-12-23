// Native Look inspection reuses the shared bounded HubSheet. Pixels stay transient; the host owns every operation.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Select } from './ui';
import { HubSheet } from './HubMissionControlUI';
import { CapabilitySwitch } from './CapabilitySwitch';
import { captureLook, confirmLook, discardLook, ensureVisionReady, lookCameras, lookOperationCurrent, lookOperationSignal, lookState, lookUnsupportedReason, qwenVisionStatus, requestLook, runVisionCheck, setLookPhase, showCapture, subscribeLook, type LookPhase, type LookSource, type CaptureSource, type VisionCheck } from '../utils/tai/senses/look';
import { screenTargets } from '../utils/tai/senses/vision';
import { lookPreferredTarget, lookRetainPreference, setLookRetainPreference, subscribeLookPreferred, subscribeLookRetain } from '../utils/tai/senses/lookDirect';
import { NativeCallError } from '../utils/tai/nativeClient';
import { applyOwnerAnswer, checksForLoop, runCheck } from '../utils/tai/acceptance';
import { setAcceptanceRecord } from '../utils/tai/acceptanceStore';
import { LOOK_MEDIA_LIMITS, lookMediaUsage, lookImageStatus, loadLookImage, deleteLookImages, subscribeLookMedia, lookMediaVersion, type LookImageStatus } from '../utils/tai/lookMedia';
import type { TaiAssistantTurnV1 } from '../utils/tai/sessionProtocol';
import type { TaiSessionV1 } from '../utils/tai/sessionProtocol';
import { paidModelOf } from '../utils/tai/brains/paidChoice';

const QUESTION: Record<LookSource, string> = { camera: 'TIA, look at me. What am I holding?', screen: "TIA, inspect this LocAI screen. What's wrong?", given: 'TIA, what is in this picture?' };
const PHASE_LABEL: Record<LookPhase, string> = {
  idle: 'Ready for one Look', clarifying: 'Waiting for you to say screen or camera', requested: 'Choose and approve a source', selecting: 'Choosing a source', capturing: 'One-shot capture in progress…',
  confirming: 'Inspect this exact image, then Show TIA or Discard', armed: 'Confirmed: waiting for your question', sending: 'Sending the approved image to the deep brain…',
  examining: 'The deep brain is examining the image', responding: 'TIA is answering', answered: 'TIA answered; the model discarded its image',
  refused: 'The Look was refused', failed: 'The Look failed', cancelled: 'Cancelled', discarded: 'Look ended',
};
const BUSY: ReadonlySet<LookPhase> = new Set(['capturing', 'confirming', 'armed', 'sending', 'examining', 'responding']);
const REFUSED_CODES = new Set(['consent', 'policy', 'refused', 'permission', 'denied', 'vision-not-ready', 'unsupported-model']);
const message = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 300);
const fmtMiB = (n: number) => `${(n / 1048576).toFixed(n < 1048576 ? 2 : 1)} MiB`;
const fmt = (v: number | null | undefined, unit = '') => typeof v === 'number' && Number.isFinite(v) ? `${Math.round(v * 10) / 10}${unit}` : 'Unknown';
type Props = { session: TaiSessionV1; onAsk: (text: string) => Promise<unknown> | void; onStartLocal?: () => Promise<unknown> | void;
  /** v6.8.5.3 Gate B — TAI Tuning › Diagnostics: the manual one-still pane (readiness check, explicit source, preview). */
  diagnostics?: boolean };

/**
 * v6.8.5.2 (#69 binding UX): there is no permanent Vision Evidence entry on TAI's stage any more. A look starts in
 * conversation ("TAI, visual analysis" → "Screen or camera?", or a direct camera/screen request), which opens this pane
 * for source selection, the one capture and the owner's confirmation. Afterwards the evidence lives on its own turn
 * ("View vision evidence", TaiVisionInspect). The status line appears only while a look is in progress.
 */
export function TaiVisionEvidence(props: Props) {
  const [opened, setOpened] = useState(false);
  const look = useSyncExternalStore(subscribeLook, lookState);
  // v6.8.5.3 Gate B: a conversational look runs directly (no selection pane, no approval card); this pane is diagnostics.
  useEffect(() => { if (look.phase === 'requested' && !look.direct) setOpened(true); }, [look.operationId, look.phase, look.direct]);
  const close = () => { discardLook('owner'); setOpened(false); };
  const active = look.phase !== 'idle' && look.phase !== 'discarded';
  const retainPref = useSyncExternalStore(subscribeLookRetain, lookRetainPreference, lookRetainPreference);
  /* v6.8.5.3 Gate E reissue (F): two grouped cards in TAI Tuning › Diagnostics (no controls left on the background). */
  if (props.diagnostics) return <>
    <section className="ttune-card ttune-diag-card" aria-labelledby="ttune-vision-prefs" data-tai-vision-preferences>
      <header className="ttune-card-head"><h3 id="ttune-vision-prefs">Vision Preferences</h3><p>How conversational looks behave. Images stay on this Mac; macOS permission and each look's capture grant always apply.</p></header>
      <CapabilitySwitch glyph="◉" label="Save look images with the conversation" blurb="On this Mac only, within the saved-image quota" hint="Applies to looks you ask for in conversation. Off by default." on={retainPref} onToggle={setLookRetainPreference} />
      <PreferredSourcesSummary />
    </section>
    <section className="ttune-card ttune-diag-card" aria-labelledby="ttune-vision-diag" data-tai-vision-diagnostics>
      <header className="ttune-card-head"><h3 id="ttune-vision-diag">Vision Diagnostics</h3><p>Readiness checks and explicit one-shot source tests. Conversation (“look at my screen…”) is the normal control.</p></header>
      <button type="button" className="btn btn-ghost" onClick={() => setOpened(true)} disabled={opened}>Open manual Look diagnostics</button>
      <p className="tai-fine">Local only: one still per test, shown to you before anything reaches local Qwen. Nothing is captured until you choose a source.</p>
      {opened && <VisionBody {...props} onClose={close} />}
    </section>
  </>;
  return <div className="tai-vision" data-tai-vision data-tai-vision-phase={look.phase}>
    {active && <span className="tai-fine" role="status" data-tai-vision-status>{look.phase === 'clarifying' ? 'TIA asked: screen or camera? Nothing is selected or captured.' : PHASE_LABEL[look.phase]}</span>}
    {opened && <VisionBody {...props} onClose={close} />}
  </div>;
}

/**
 * v6.8.6.6 — the look sources left Diagnostics (Ty: the wrong home); v6.8.8.11 Gate Z.0: Abilities › Permissions & Sources › Where TIA looks.
 * Diagnostics keeps one read-only line with what is chosen now.
 */
function PreferredSourcesSummary() {
  const camera = useSyncExternalStore(subscribeLookPreferred, () => lookPreferredTarget('camera'), () => null);
  const display = useSyncExternalStore(subscribeLookPreferred, () => lookPreferredTarget('screen'), () => null);
  const desk = useSyncExternalStore(subscribeLookPreferred, () => lookPreferredTarget('desk'), () => null);
  return <p className="tai-fine" data-tai-look-preferred-sources>
    Look sources: desk look {desk ? `Desk View, then ${desk.label}` : 'Desk View only'} · camera {camera ? camera.label : 'ask each time'} · display {display ? display.label : 'ask each time'}. Change them in Abilities › Permissions & Sources › Where TIA looks.
  </p>;
}

function VisionBody({ session, onAsk, onStartLocal, onClose }: Props & { onClose: () => void }) {
  const look = useSyncExternalStore(subscribeLook, lookState);
  const body = useRef<HTMLDivElement>(null);
  const [check, setCheck] = useState<VisionCheck | null>(null), [checking, setChecking] = useState(false);
  const [source, setSource] = useState<CaptureSource>(look.source === 'screen' ? 'screen' : 'camera');
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }> | null>(null);
  const [targets, setTargets] = useState<Array<{ id: string; label: string }> | null>(null);
  const [deviceId, setDeviceId] = useState(''), [target, setTarget] = useState('');
  const [question, setQuestion] = useState(look.question ?? QUESTION[look.source ?? 'camera']);
  const [byVoice, setByVoice] = useState(false), [busyOp, setBusyOp] = useState<number | null>(null);
  // The choice belongs to this capture: a new capture starts with it off again.
  const [retainFor, setRetainFor] = useState<number | null>(null), [usage, setUsage] = useState<{ images: number; bytes: number } | null>(null);
  const retain = retainFor === look.operationId, setRetain = (on: boolean) => setRetainFor(on ? look.operationId : null);
  useEffect(() => { if (look.phase !== 'confirming') return; let on = true; void lookMediaUsage().then(u => { if (on) setUsage(u); }).catch(() => { if (on) setUsage(null); }); return () => { on = false; }; }, [look.phase, look.operationId]);
  const [error, setError] = useState<string | null>(null), [graded, setGraded] = useState<string | null>(null);
  useEffect(() => { let mounted = true; void qwenVisionStatus().then(s => { if (mounted) setCheck(s.check); }).catch(() => undefined); return () => { mounted = false; }; }, []);
  useEffect(() => { if (look.phase === 'requested') { setSource(look.source === 'screen' ? 'screen' : 'camera'); setQuestion(look.question ?? QUESTION[look.source ?? 'camera']); setError(null); } }, [look.operationId, look.phase, look.question, look.source]);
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
  const why = !live ? 'Start a local Qwen voice session to let TIA look. Opening this pane never starts the microphone.' : unsupported;
  const inFlight = BUSY.has(look.phase) || busyOp === look.operationId;
  const ev = look.evidence, r = look.receipt ?? ev?.receipt;
  const choose = (s: CaptureSource) => { setSource(s); setQuestion(QUESTION[s]); setError(null); if (!why) { const id = requestLook(s); setLookPhase('selecting', { source: s }, id); } };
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
      // v6.8.5.3 Gate E reissue (2.5): a capture that returns after this look ended (session stopped, pane closed, a newer
      // look) is discarded unseen — say so instead of leaving a silent, frameless pane after the capture sound.
      if (!showCapture(c, { targetLabel: label, operationId: id })) setError('The capture finished after this look had ended (the session stopped or a newer look replaced it), so it was discarded unseen. Nothing was shown to TIA. Start a local session and take a new still.');
    } catch (e) { if (lookOperationCurrent(id)) setLookPhase(e instanceof NativeCallError && REFUSED_CODES.has(e.code) ? 'refused' : 'failed', { source, detail: message(e) }, id); }
    finally { setBusyOp(v => v === id ? null : v); }
  };
  const show = async () => {
    const id = look.operationId; setBusyOp(id); setError(null);
    try { await confirmLook({ question: byVoice ? undefined : question, retain }); if (!byVoice && lookOperationCurrent(id)) await onAsk(question); }
    catch (e) { if (lookOperationCurrent(id)) setError(message(e)); }
    finally { setBusyOp(v => v === id ? null : v); }
  };
  const grade = async (answer: 'yes' | 'no') => {
    const c = checksForLoop('Vision').find(x => x.id === ((r?.source ?? ev?.capture.source) === 'screen' ? 'vision-screen-look' : 'vision-camera-look')); if (!c) return;
    const rec = applyOwnerAnswer(await runCheck(c), answer); setAcceptanceRecord(rec); setGraded(`Recorded in Acceptance (Vision): ${rec.status}.`);
  };
  const footer = <>
    {look.phase === 'confirming' && <button type="button" className="btn btn-primary" disabled={busyOp === look.operationId || !question.trim() && !byVoice || !!why} onClick={() => void show()}>Show TIA this image</button>}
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
          {source === 'camera' && cameras && <Select label="Camera" value={deviceId} options={cameras.map(c => ({ value: c.id, label: c.label }))} onChange={setDeviceId} />}
          {source === 'screen' && targets && <Select label="Window or display" value={target} options={targets.map(t => ({ value: t.id, label: t.label }))} onChange={setTarget} />}
        </div>
        <label className="tai-vision-question">Question for TIA<input type="text" value={question} disabled={byVoice} onChange={e => setQuestion(e.target.value)} /></label>
        <CapabilitySwitch glyph="◉" label="Ask out loud after approval" blurb="Use the next spoken or typed turn" hint="The image expires after two minutes. The existing session keeps ownership of speech." on={byVoice} onToggle={setByVoice} />
        <button type="button" className="btn btn-primary" disabled={source === 'screen' && !target} onClick={() => void take()}>{source === 'camera' ? 'Take one camera still' : 'Capture this window or display once'}</button>
      </fieldset>}
      {ev && <p className="tai-vision-question-summary"><strong>Question</strong> · {byVoice ? 'Waiting for your next spoken question' : question}</p>}
      {ev && <figure className="tai-vision-frame" data-tai-vision-frame>
        <img src={ev.capture.preview} alt={`Exact ${ev.capture.source} still ${look.phase === 'confirming' ? 'awaiting your approval' : 'offered to TIA'}`} draggable={false} />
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
      {look.phase === 'confirming' && ev && <section className="tai-vision-retain" data-tai-vision-retain>
        <CapabilitySwitch glyph="◫" label="Save image with conversation" blurb="This exact frame, on this Mac only" hint="Off unless you turn it on. Kept in LocAI's local browser storage with this conversation turn, within the image limits; deleting the conversation deletes it. Never exported, synced or sent anywhere." on={retain} onToggle={setRetain} />
        <p className="tai-fine" data-tai-vision-usage>{usage ? `Saved images: ${usage.images} of ${LOOK_MEDIA_LIMITS.maxImages} · ${fmtMiB(usage.bytes)} of ${fmtMiB(LOOK_MEDIA_LIMITS.maxTotalBytes)}` : 'Saved image usage unavailable.'} · up to {LOOK_MEDIA_LIMITS.maxPerConversation} per conversation · this frame {fmtMiB(ev.capture.bytes)}{ev.capture.bytes > LOOK_MEDIA_LIMITS.maxImageBytes ? ' · over the 32 MiB archival limit, so it would not be kept' : ''}</p>
      </section>}
      {ev?.retain && <p className="tai-fine" role="status" data-tai-vision-retention={ev.retention?.state ?? 'pending'}>{!ev.retention ? 'Save image with conversation: on · saved when TIA has answered.' : ev.retention.state === 'saving' ? 'Saving this frame with the conversation…' : ev.retention.state === 'retained' ? `Saved with this conversation on this Mac (${fmtMiB(ev.retention.bytes)}).` : ev.retention.reason ?? 'Not retained.'}</p>}
      {ev?.answer && <section aria-label="TIA response"><h3>Response</h3><blockquote className="tai-vision-answer" aria-label="TIA's answer">{ev.answer}</blockquote></section>}
      {look.phase === 'answered' && ev && !ev.capture.fixture && <section className="tn-question"><h3>Owner acceptance</h3><p>Did TIA describe what is really in this frame, or honestly admit uncertainty, without inventing details?</p><div className="locai-pill-group"><button type="button" className="locai-pill" onClick={() => void grade('yes')}>Yes</button><button type="button" className="locai-pill" onClick={() => void grade('no')}>No</button></div></section>}
      {graded && <p className="tai-fine" role="status">{graded}</p>}{error && <p className="tn-error" role="alert">{error}</p>}
      <p className="tai-fine">The preview stays in memory only while reviewed. Discard, close, session Stop or leaving TIA’s pages removes it. It is saved only if you turn on "Save image with conversation" (local, bounded); it is never exported, put in telemetry or sent to a cloud model. Apple Intelligence does not receive pixels.</p>
    </div>
  </HubSheet>;
}


/**
 * v6.8.5.2 — "View vision evidence" for ONE look turn, from the live conversation or a retained one. Read-only: the
 * turn's own receipts (source, times, question and answer, model, approval hash, local generation and memory facts),
 * and the exact original frame only if the owner chose to keep it and it is still retained; otherwise it says so.
 */
/* v6.8.8.10 s5 (0.4). Cause (Ty's 12-21 tai-mxxfsjgx, image_fe5ade): Claude Sonnet 5.5 answered from the webcam
   (pictureBy 'paid') while this sheet said "On this Mac only. Pixels were never sent to a cloud model.", "Model input:
   Unknown×Unknown px" and "model copy discard not verified": it read only the local worker's facts. Where the picture went
   is the turn's own record (route.pictureBy, and for a paid brain the picture it was sent, generationReceipt.paid.image);
   "On this Mac only" is said only when a brain on this Mac looked. Pure. */
export interface VisionDestination { where: 'mac' | 'paid' | 'pcc'; /** the Sent to row */ to: string; line: string; input: { width?: number; height?: number; bytes?: number; format?: string } | null; discard: string | null }
export function visionDestination(turn: Pick<TaiAssistantTurnV1, 'route' | 'generationReceipt'> | undefined): VisionDestination {
  const by = turn?.route?.pictureBy, paid = turn?.generationReceipt?.paid, img = paid?.image;
  if (by === 'paid' || (!by && img)) {
    const name = turn?.route?.paidModel ?? (paid ? paidModelOf(paid.model)?.label ?? paid.model : null) ?? 'the paid brain';
    return { where: 'paid', to: `${name} on your paid key`, line: `Sent to ${name} on your paid key; local capture slot discarded. Receipts stay with the conversation even when an image is removed.`,
      input: img ? { ...(img.width != null ? { width: img.width } : {}), ...(img.height != null ? { height: img.height } : {}), ...(img.bytes != null ? { bytes: img.bytes } : {}), ...(img.mimeType ? { format: img.mimeType } : {}) } : null,
      discard: 'local capture slot discarded once sent' };
  }
  if (by === 'pcc') return { where: 'pcc', to: "Apple's private cloud", line: "Sent to Apple's private cloud (Private Cloud Compute) for this turn only. Receipts stay with the conversation even when an image is removed.", input: null, discard: null };
  return { where: 'mac', to: 'A model on this Mac', line: 'On this Mac only. Pixels were never sent to a cloud model. Receipts stay with the conversation even when an image is removed.', input: null, discard: null };
}
export function TaiVisionInspect({ session, responseId, onClose }: { session: TaiSessionV1; responseId: string; onClose: () => void }) {
  const index = session.turns.findIndex(t => t.role === 'assistant' && t.responseId === responseId);
  const turn = session.turns[index] as TaiAssistantTurnV1 | undefined;
  const question = [...session.turns.slice(0, Math.max(0, index))].reverse().find(t => t.role === 'user');
  const g = turn?.generationReceipt, r = g?.image, dest = visionDestination(turn);
  const media = useSyncExternalStore(subscribeLookMedia, lookMediaVersion);
  // Per turn: a frame the owner did not ask to keep is "not retained" for this turn, even if identical bytes were kept for another.
  const kept = !!r?.sha256 && r.retainRequested === true, loadKey = kept ? `${session.sessionId}:${r!.sha256}:${media}` : '';
  const [loaded, setLoaded] = useState<{ key: string; status: LookImageStatus; url: string | null } | null>(null), [error, setError] = useState('');
  useEffect(() => {
    if (!kept) return;
    let on = true, made: string | null = null;
    const sha = r!.sha256!;
    void (async () => {
      const s = await lookImageStatus(session.sessionId, sha);
      if (!on) return;
      const blob = s.state === 'retained' ? await loadLookImage(session.sessionId, sha) : null;   // lazy: read only when inspected
      if (!on) return;
      if (s.state === 'retained' && !blob) { setLoaded({ key: loadKey, status: { state: 'evicted', reason: 'Image removed under retention policy.', at: Date.now() }, url: null }); return; }
      made = blob ? URL.createObjectURL(blob) : null; setLoaded({ key: loadKey, status: s, url: made });
    })().catch(e => { if (on) setError(message(e)); });
    return () => { on = false; if (made) URL.revokeObjectURL(made); };
  }, [kept, loadKey, session.sessionId, r]);
  const current = kept && loaded?.key === loadKey ? loaded : null;
  const status: LookImageStatus | null = kept ? current?.status ?? null : { state: 'never-saved' }, url = current?.url ?? null;
  const when = (t?: number | null) => typeof t === 'number' ? new Date(t).toLocaleString() : 'Unknown';
  // v6.8.5.3 Gate E reissue (2.3): say WHY truthfully. A look that never completed (failed / cancelled) is not kept by
  // design — that is neither a failed save nor a full quota.
  const incomplete = r?.outcome === 'failed' || r?.outcome === 'cancelled';
  const gone = status && status.state !== 'retained' ? (status.state === 'never-saved'
    ? (!r?.retainRequested ? 'Original image not retained. You did not choose to save it.'
      : incomplete ? `Original image not retained: this look ${r!.outcome === 'cancelled' ? 'was cancelled' : 'did not complete'}, and only completed looks are saved. No storage limit was involved.`
      : 'Original image not retained (the save did not complete).')
    : status.reason) : null;
  return <HubSheet title="Vision evidence" subtitle="One look · read-only · local evidence" anchor="topbar" className="tai-vision-sheet" onClose={onClose}
    footer={status?.state === 'retained' ? <button type="button" className="btn btn-ghost danger" onClick={() => { if (window.confirm('Delete this saved image? The conversation and its receipts are kept.')) void deleteLookImages({ sessionId: session.sessionId, sha256: r!.sha256! }).catch(e => setError(message(e))); }}>Delete saved image</button> : undefined}>
    <div className="tai-vision-body" data-tai-vision-inspect={responseId}>
      {!turn || !r ? <p>This turn has no vision evidence.</p> : <>
        {url ? <figure className="tai-vision-frame" data-tai-vision-original><img src={url} alt={`The exact ${r.source} still TIA was shown`} draggable={false} /><figcaption className="tai-fine">Original approved bytes · retained locally · SHA-256 matches the receipt</figcaption></figure>
          : <p className="tai-vision-gone" role="status" data-tai-vision-original-state={status?.state ?? 'loading'}>{status ? gone : 'Checking for a retained original…'}</p>}
        <dl className="tai-vision-facts">
          <dt>Source</dt><dd>{r.source === 'camera' ? `${r.subject === 'desk' ? 'Desk' : 'Camera'}${r.target ? ` · ${r.target}` : ''}` : `Screen · ${r.target ?? 'display'}`}</dd>
          <dt>Captured</dt><dd>{when(r.capturedAt)}{r.captureMs != null ? ` · ${fmt(r.captureMs, ' ms')} capture` : ''}</dd>
          <dt>Approval</dt><dd>{r.origin ? `Your ${r.origin === 'typed' ? 'typed' : r.origin === 'active-speech' ? 'spoken' : 'ambient (confirmed)'} request authorized one look; the exact captured bytes were verified automatically at ${r.confirmedAt ? when(r.confirmedAt) : 'an unrecorded time'}`
            : r.confirmedAt ? `You confirmed the exact preview at ${when(r.confirmedAt)}` : 'Confirmation time not recorded'} · {r.consent}</dd>
          <dt>Image identity</dt><dd>{r.sha256 ? <><code>{r.sha256}</code> · SHA-256 of the approved frame</> : 'Not recorded (earlier version)'}</dd>
          {r.captureGeometry && (() => { const c = r.captureGeometry; return <><dt>Capture framing</dt><dd data-tai-vision-geometry>
            {c.contentWidthPt != null ? `${c.targetKind ?? r.source} ${fmt(c.contentWidthPt)}×${fmt(c.contentHeightPt)} pt at ${fmt(c.pointPixelScale)}× → ${fmt(c.imageWidth)}×${fmt(c.imageHeight)} px · ` : ''}
            encoded {fmt(c.encodedWidth)}×{fmt(c.encodedHeight)} · content fills {c.contentX1 != null && c.contentX0 != null ? Math.round((c.contentX1 - c.contentX0) / 10) : '?'}% × {c.contentY1 != null && c.contentY0 != null ? Math.round((c.contentY1 - c.contentY0) / 10) : '?'}% of the frame</dd></>; })()}
          <dt>Sent to</dt><dd data-tai-vision-destination={dest.where}>{dest.to}</dd>
          {dest.where === 'paid' ? (() => { const c = r.captureGeometry, i = dest.input, w = i?.width ?? c?.encodedWidth, h = i?.height ?? c?.encodedHeight;
            return <><dt>Model input</dt><dd data-tai-vision-input="paid">{fmt(w)}×{fmt(h)} px · {i?.format ?? r.format ?? 'Unknown'} · {i?.bytes != null ? `${i.bytes.toLocaleString()} bytes` : r.bytes != null ? `${r.bytes.toLocaleString()} bytes` : 'size Unknown'} · encoded as sent</dd></>; })()
            : <><dt>Model input</dt><dd>{fmt(r.width)}×{fmt(r.height)} px of {fmt(r.sourceWidth)}×{fmt(r.sourceHeight)} · {fmt(r.tokens)} image tokens · {r.format ?? 'Unknown'} · {r.bytes != null ? `${r.bytes.toLocaleString()} bytes` : 'size Unknown'}</dd></>}
          <dt>Outcome</dt><dd>{r.outcome} · {dest.discard ?? `model copy ${r.discarded ? 'discarded' : 'discard not verified'}`}</dd>
          {g && <><dt>Model</dt><dd>{g.modelId} · {g.runtime} {g.runtimeVersion} · config <code>{g.configSha256.slice(0, 12)}</code>{g.sampling ? ` · temperature ${g.sampling.temperature} · top-P ${g.sampling.topP} · ≤${g.sampling.maxTokens} tokens` : ''}</dd>
            <dt>Local generation</dt><dd>{g.promptTokens ?? 'Unknown'} prompt / {g.outputTokens ?? 'Unknown'} output tokens · first text {g.firstUserVisibleTextMs != null ? `${Math.round(g.firstUserVisibleTextMs)} ms` : 'Unknown'} · {g.completionMs != null ? `${Math.round(g.completionMs)} ms total` : 'total Unknown'} · request <code>{g.requestId}</code></dd></>}
          {r.memoryBudget && <><dt>Memory</dt><dd>{fmt(r.memoryBudget.activeGb, ' GB')} active of {fmt(r.memoryBudget.ceilingGb, ' GB')} ceiling · {fmt(r.memoryBudget.physicalGb, ' GB')} physical{g?.mlxPeakMemoryGb != null ? ` · MLX peak ${fmt(g.mlxPeakMemoryGb, ' GB')}` : ''}</dd></>}
        </dl>
        <section aria-label="Question"><h3>Your question</h3><blockquote className="tai-vision-answer">{question?.role === 'user' ? question.text : 'Not recorded'}</blockquote></section>
        <section aria-label="TIA response"><h3>TIA's answer</h3><blockquote className="tai-vision-answer" aria-label="TIA's answer">{turn.generatedText || '(No answer text)'}</blockquote></section>
      </>}
      {error && <p className="tn-error" role="alert">{error}</p>}
      <p className="tai-fine" data-tai-vision-where={dest.where}>{dest.line}</p>
    </div>
  </HubSheet>;
}
