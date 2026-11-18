import { MissionActionButton } from './MissionHeader';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { openCounter, isFirstOpen, probeRowWriter, HUB_OPEN_SUITE, OPEN_WINDOW_MS, type OpenRow } from '../utils/hubProbeRows';
import { subscribeReplay, currentReplay, continueReplay, stopReplay, replayProgram, replayStepText, type ReplayProgress } from '../utils/artifactReplay';
import { emitHubEvent, artifactPreviewAllowed } from '../utils/hub';
import { RUNTIME_GUEST_SHIM } from '../utils/artifactRuntimeGuest';
import { ARTIFACT_SANDBOX } from '../utils/interactiveArtifact';
import { ArtifactHostLine } from './ArtifactHostLine';
import { openRuntimeSession, endRuntimeSession, runtimeSession } from '../utils/artifactRuntimeHost';
import { connectRuntimePort, denyPendingForSession, productionRuntimeDeps, setRuntimeLifecycleReporter } from '../utils/runtimeDeps';
import { RuntimeSessionPanel, RuntimePermissionOverlay } from './RuntimePanel';
import { loadArtifactSnapshot } from '../utils/artifactSnapshots';
import { ownerPlayLedgerRow } from '../utils/runtimeSpendRow';
import { recordLedger } from '../utils/ledger';
import { useEscape, usePinnedArtifactFiles } from '../utils/hubUiHelpers';
import type { ChatProject } from '../utils/projectChat';
import { standaloneInteractiveRecords, type HubJob } from '../utils/hub';
import {
  composeSrcdoc, filesForManifest, manifestFromNote, projectInteractiveArtifacts,
  type InteractiveArtifactRecord,
} from '../utils/interactiveArtifact';
import {
  ARTIFACT_GUEST_BRIDGE, artifactMessageSourceAuthorized, handleArtifactBridgeRequest, handleArtifactStateRequest, ARTIFACT_BRIDGE_PROTOCOL,
} from '../utils/artifactRuntimeState';
import { artifactPackage } from '../utils/artifactPackage';
import { fmtUsd } from '../utils/hubCost';

/** Sandboxed in-LocAI runtime. Same rule as chat HTML preview: scripts allowed,
 *  same-origin forbidden, srcdoc not a blob URL. */
const MIN_STAGE = 360;
const MAX_EXPANDED = 4000;
/** Dimensions-only reporter appended to the sandboxed document. */
const SIZE_REPORTER = `<script data-locai-reporter>(function(){var last=-1;function send(){var b=document.body;if(!b)return;var cs=getComputedStyle(b);var h=Math.ceil(b.getBoundingClientRect().height+parseFloat(cs.marginTop||'0')+parseFloat(cs.marginBottom||'0'));if(Math.abs(h-last)>2){last=h;parent.postMessage({type:'artifact:content-size',height:h},'*');}}try{new ResizeObserver(send).observe(document.documentElement);}catch(e){}addEventListener('load',send);setTimeout(send,50);})();</script>`;

/* ── v6.6.6.9 final recovery C1/C2 — ONE stage-height rule (pure) ────────────────
   Collapsed: the content height, capped to the usable Mission Control area.
   Expanded: FILL the central workspace (never "content height again"), and the
   artifact is the single scroll owner inside its frame. */
export function artifactStageHeight(a: { contentH: number | null; viewportH: number; expanded: boolean; availableH?:number|null }): { height: number; overflowing: boolean } {
  if (a.availableH != null && a.availableH > 0) {
    const fill = Math.max(120, a.availableH);
    const cap = Math.max(120, Math.floor(fill * .55));
    return {height:a.expanded?fill:Math.min(cap,Math.max(120,a.contentH??cap)),overflowing:(a.contentH??0)>cap};
  }
  const cap = Math.max(MIN_STAGE, a.viewportH - 260);
  const fill = Math.max(MIN_STAGE, a.viewportH - 150);
  const want = a.contentH ?? cap;
  return { height: a.expanded ? fill : Math.max(MIN_STAGE, Math.min(cap, want)), overflowing: (a.contentH ?? 0) > cap };
}
/** C3 — revealed once: loaded + (runtime handshake when a manifest exists) + a first stable size. */
export function isArtifactBootReady(b: { loaded: boolean; handshake: boolean; sized: boolean }, runtime: boolean): boolean {
  return b.loaded && b.sized && (!runtime || b.handshake);
}
setRuntimeLifecycleReporter(e => {
  const jobId = runtimeSession(e.sessionId)?.jobId;
  if (jobId) emitHubEvent(jobId, e.type, { artifactId: e.artifactId, revision: e.revision, reason: `owner preview · ${e.reason}` });
});

/* v6.8.2.1 Lane C §artifact_viewer_readability_controls — the sandboxed iframe is transparent, so UNSTYLED valid HTML
   inherited LocAI's dark stage and its default black text became unreadable. A browser-like baseline (light canvas, dark
   text) is placed FIRST in <head>, so any style the artifact declares wins the cascade. The artifact's bytes are unchanged
   and the node is marked LocAI-injected (acceptance never counts it as user content). */
export const PREVIEW_BASELINE_STYLE = '<style data-locai-injected="preview-baseline">:root{color-scheme:light;background:#fff;color:#111}</style>';
export function ArtifactViewer({
  project, job, artifactId, onClose, spendUsd, spendLabel, showPackageExport=true, hideClose=false, headerSummary,
}: {
  /** The artifact's owner: a Project, or (v6.6.6.4 Gate N) a Standalone job. Exactly one. */
  project?: ChatProject | null;
  job?: HubJob;
  artifactId: string;
  onClose: () => void;
  /** v6.8.2.1 — the host stage owns the ONE close control (Esc still closes). */
  hideClose?: boolean;
  spendUsd?: number;
  /** Complete spend semantics supplied by the owner surface. */
  spendLabel?: string;
  showPackageExport?: boolean;
  /** Hub supplies the one existing title/status/action card; detailed revision evidence stays inspectable. */
  headerSummary?: import('react').ReactNode;
}) {
  const records = project ? projectInteractiveArtifacts(project) : job ? standaloneInteractiveRecords(job) : [];
  const record: InteractiveArtifactRecord | undefined = records.find(r => r.id === artifactId);
  const ownerArtifacts = project ? (project.artifacts ?? []) : (job?.artifacts ?? []);
  const artifact = record ? ownerArtifacts.find(a => a.id === record.id) : undefined;
  const manifest = artifact ? manifestFromNote(artifact.note) : null;
  /* v6.6.3 §2.1 — THIS revision's pinned bytes, never whatever the Project
     holds now under the same filenames. v6.6.6.4 Gate N — a Standalone
     artifact has NO fallback at all: only its pinned revision bytes render. */
  const pinnedView = usePinnedArtifactFiles(record?.id, record?.revision, () => (manifest && project ? filesForManifest(project, manifest) : []));
  const files = pinnedView.files;
  const unpinnedStandalone = !project && !pinnedView.loading && !pinnedView.pinned;
  /* v6.6.6.9 reissue — the durable output checkpoint precedes ANY artifact execution. */
  const gate = record ? artifactPreviewAllowed(job ?? undefined, record.id, record.revision) : { allowed: true };
  /* v6.6.6.8 AR2 — the host-owned window.locai v2 shim is injected into every artifact page. */
  /* v6.8.7.5 Gate 5 — "Watch this check": a replay requested from the conversation for THIS artifact reloads the page
     with the check's steps driven at human speed (artifactReplay.ts). A look, not a verdict. */
  const replayNow = useSyncExternalStore(subscribeReplay, currentReplay, currentReplay);
  const replay = replayNow && replayNow.artifactId === artifactId ? replayNow : null;
  const [replayProgress, setReplayProgress] = useState<ReplayProgress | null>(null);
  useEffect(() => () => stopReplay(), [artifactId]);
  const srcdoc = useMemo(() => manifest && gate.allowed && !pinnedView.loading && !unpinnedStandalone ? `${composeSrcdoc(files, manifest.entry).replace(/<head[^>]*>/i, m => `${m}${PREVIEW_BASELINE_STYLE}${RUNTIME_GUEST_SHIM}`)}${ARTIFACT_GUEST_BRIDGE}${SIZE_REPORTER}${replay ? replayProgram(replay) : ''}` : '', [files, manifest, pinnedView.loading, unpinnedStandalone, gate.allowed, replay]);
  /* v6.6.6.8 AR2-01/07 — ONE runtime session per iframe load of THIS revision.
     A reload (iframe replaced), a revision change or closing ends it: late
     results are recorded but never delivered, pending prompts are denied. */
  const [runtimeSessionId, setRuntimeSessionId] = useState<string | null>(null);
  const sessionRef = useRef<string | null>(null);
  const endSession = (reason: 'iframe-replaced' | 'revision-changed' | 'closed') => {
    if (!sessionRef.current) return;
    if (job?.id && record) emitHubEvent(job.id, 'runtime.session-closed', { artifactId: record.id, revision: record.revision, reason: `owner preview session closed · ${reason}` });
    endRuntimeSession(sessionRef.current, reason); denyPendingForSession(sessionRef.current); sessionRef.current = null;
  };
  useEffect(() => () => endSession('revision-changed'), [artifactId, record?.revision]);
  const onFrameLoad = () => {
    setFrameError('');setBoot(b => ({ ...b, loaded: true }));
    const win = frame.current?.contentWindow;
    if (!win || !manifest || !record) return;
    endSession('iframe-replaced');
    const session = openRuntimeSession({ artifactId: record.id, revision: record.revision, request: manifest.runtimeRequest, stateCapabilities: manifest.capabilities ?? [], title: record.title, jobId: job?.id, benchmarkId: job?.benchmarkId });
    sessionRef.current = session.id; setRuntimeSessionId(session.id);
    /* reissue A7 — the preview bootstrap is a recorded seam step. */
    if (job?.id) emitHubEvent(job.id, 'preview.bootstrap', { artifactId: record.id, revision: record.revision, reason: `owner preview · ${manifest.runtimeRequest ? 'runtime II session opened (owner permission required)' : 'static preview'}` });
    const { port1, port2 } = new MessageChannel();
    connectRuntimePort(session, port1, liveRuntimeDeps(manifest), (msg, transfer) => win.postMessage(msg, '*', transfer), port2);
    setBoot(b => ({ ...b, handshake: true }));
  };
  /* v6.8.7.5 Gate 3b — Expand is a full-window sheet; Esc (or Collapse) closes it and focus returns to Expand. */
  const expandButton = useRef<HTMLButtonElement>(null);
  const collapse = () => { setExpanded(false); window.setTimeout(() => expandButton.current?.focus({ preventScroll: true }), 0); };
  const [frameError,setFrameError] = useState('');
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [loaderVisible, setLoaderVisible] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => { if (replay) { setReplayProgress(null); setBoot({ loaded: false, handshake: false, sized: false }); setTick(n => n + 1); } }, [replay?.nonce]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEscape(onClose);
  /* v6.6.2 — responsive stage height. The sandbox reports its content height
     (dimensions only); LocAI clamps it between a sensible minimum and the
     usable Mission Control area. Expand lifts the cap, still bounded. */
  const frame = useRef<HTMLIFrameElement>(null);
  const openCounts = useRef<ReturnType<typeof openCounter> | null>(null);
  const writeOpen = useMemo(() => probeRowWriter<OpenRow>(HUB_OPEN_SUITE), []);
  const viewer = useRef<HTMLElement>(null);
  const [availableH,setAvailableH]=useState<number|null>(null);
  const [contentH, setContentH] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  /* v6.6.6.9 final recovery C3 — boot/settling: reveal ONCE when bytes, iframe load, the
     Runtime-II handshake (if any) and a first stable layout report are all in. */
  const [boot, setBoot] = useState({ loaded: false, handshake: false, sized: false });
  useEffect(() => { setBoot({ loaded: false, handshake: false, sized: false }); }, [artifactId, record?.revision]);
  const [viewportH, setViewportH] = useState(() => (typeof window === 'undefined' ? 900 : window.innerHeight));
  useEffect(() => {
    const onMsg = async (e: MessageEvent) => {
      if (!frame.current || !artifactMessageSourceAuthorized(e.source, frame.current.contentWindow)) return;
      const d = e.data as { type?: unknown; height?: unknown } | null;
      const live = currentReplay();
      if (d?.type === 'locai-replay' && live && (d as { token?: unknown }).token === live.token) {
        const m = d as unknown as { state: 'running' | 'done' | 'stopped' | 'reload'; step?: number; next?: number; detail?: string };
        if (m.state === 'reload' && typeof m.next === 'number') { continueReplay(live.token, m.next); return; }
        const index = typeof m.step === 'number' && m.step >= 0 ? m.step : live.steps.length - 1;
        setReplayProgress({ step: index + 1, total: live.steps.length, text: replayStepText(live, index), state: m.state === 'reload' ? 'running' : m.state, detail: m.detail });
        return;
      }
      if (d?.type === 'artifact:content-size' && typeof d.height === 'number' && Number.isFinite(d.height)) {
        openCounts.current?.sizeReport();
        setContentH(Math.max(0, Math.min(MAX_EXPANDED, Math.round(d.height))));
        setBoot(b => (b.sized ? b : { ...b, sized: true }));
        return;
      }
      if (!manifest || !record || record.id !== artifactId || record.revision !== manifest.revision) return;
      /* v6.6.6.6 Gate M2 — one neutral entry: every addressable request gets a
         response (structured denial for reserved/unknown/undeclared) + a receipt. */
      const handled = await handleArtifactBridgeRequest({ data: e.data, manifest, artifactId: record.id, revision: record.revision });
      if (!handled) return;
      const { response } = handled;
      if (!response.ok) console.warn('[artifact bridge]', response.denial?.code ?? 'error', response.error);
      frame.current?.contentWindow?.postMessage(response, '*');
    };
    const onResize = () => setViewportH(window.innerHeight);
    window.addEventListener('message', onMsg);
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('message', onMsg); window.removeEventListener('resize', onResize); };
  }, [artifactId, manifest, record]);
  useEffect(()=>{
    const node=viewer.current,owner=node?.closest('.hub-main') as HTMLElement|null;
    if(!node||!owner||typeof ResizeObserver==='undefined')return;
    const stage=node.closest('.hub-stage') as HTMLElement|null;
    const toolbar=owner.querySelector('[data-job-sticky-header]') as HTMLElement|null;
    const measure=()=>{
      // The existing expanded stage is absolute inside this owner. Its origin must follow the
      // measured job toolbar, rather than sharing top:8px with Team/Board/Crew/Ledger.
      const top=toolbar ? toolbar.offsetTop+toolbar.offsetHeight+8 : 8;
      if(stage)stage.style.setProperty('--artifact-stage-top',`${top}px`);
      const stageHead=stage?.querySelector('.hub-stage-head')?.getBoundingClientRect().height??0;
      const head=node.querySelector('.artifact-viewer-head')?.getBoundingClientRect().height??0;
      const summary=node.querySelector('.artifact-viewer-summary')?.getBoundingClientRect().height??0;
      const foot=node.querySelector('.artifact-viewer-files')?.getBoundingClientRect().height??0;
      const workspaceH=expanded ? owner.clientHeight-top-8 : owner.clientHeight;
      setAvailableH(Math.max(120,workspaceH-stageHead-head-summary-foot-60));
    };
    const observer=new ResizeObserver(measure);
    for(const el of [owner,node,toolbar,stage?.querySelector('.hub-stage-head'),node.querySelector('.artifact-viewer-head'),node.querySelector('.artifact-viewer-summary'),node.querySelector('.artifact-viewer-files')])if(el)observer.observe(el);
    measure();return()=>observer.disconnect();
  },[artifactId,expanded]);
  const { height, overflowing } = artifactStageHeight({ contentH, viewportH, expanded, availableH });
  /* v6.8.7.5 Gate 5 — MEASURE ONLY (the Gate 3b Hold, first-open flicker): in the first five seconds of an open, count the
     stage's height changes, the frame's size reports and the page scrollbar's toggles, and write one row. Nothing here
     changes what the viewer does. */
  useEffect(() => {
    const counter = openCounter(); openCounts.current = counter;
    const first = isFirstOpen(`${artifactId}:r${record?.revision ?? 0}`);
    const t = setTimeout(() => { writeOpen({ ...counter.row(first) }); }, OPEN_WINDOW_MS + 200);
    return () => { clearTimeout(t); if (openCounts.current === counter) openCounts.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifactId, record?.revision]);
  useEffect(() => {
    openCounts.current?.stageHeight(height);
    const owner = viewer.current?.closest('.hub-main');
    if (owner) openCounts.current?.scrollbar(owner.scrollHeight > owner.clientHeight + 1);
  });
  const ready = isArtifactBootReady(boot, !!manifest?.runtimeRequest);
  useEffect(() => {
    if (ready) { const t = setTimeout(() => setLoaderVisible(false), 150); return () => clearTimeout(t); }
    const t = setTimeout(() => setLoaderVisible(true), 120); return () => clearTimeout(t);
  }, [ready, artifactId, record?.revision, tick]);
  if (!artifact || !manifest) {
    return (
      <section className="artifact-viewer" role="dialog" aria-label="Artifact">
        <header className="artifact-viewer-head">
          <strong>No artifact available</strong>
          {!hideClose && <button className="btn btn-ghost" onClick={onClose} aria-label="Close artifact">Close</button>}
        </header>
        <p className="hub-fine">{project ? 'This artifact has no files left in the Project.' : 'This artifact is not registered on this job.'}</p>
      </section>
    );
  }
  const Evidence = headerSummary ? 'details' : 'div';
  return (
    <section ref={viewer} className={`artifact-viewer${expanded ? ' is-expanded' : ''}`} role="dialog" aria-modal={expanded || undefined} data-artifact-sheet={expanded ? 'full-window' : undefined} aria-label={manifest.title} data-artifact-expanded={expanded} data-artifact-ready={ready} data-artifact-preview-state={frameError?'render-error':ready?'ready':'loading'}>
      {/* v6.8.7.5 Gate 6a — the full-window sheet is the artifact. In it the frame was the only part allowed to shrink, so the
          revision summary, the Runtime II panel (up to eight receipts) and the file list kept their height and the page got
          what was left: 168 px of a 900 px window, measured with the app's CSS in Chromium. They stay on the stage; the sheet
          keeps only the header (Collapse, Reload) and the one-line host status, and the frame fills the rest. */}
      {headerSummary && !expanded && <div className="artifact-viewer-summary">{headerSummary}</div>}
      <header className={`artifact-viewer-head${headerSummary ? ' has-summary' : ''}`}>
        <Evidence className={headerSummary ? 'artifact-viewer-evidence' : undefined}>
          {headerSummary && <summary>Revision evidence · r{manifest.revision}</summary>}
          <div>
          <div className="hub-kicker">Interactive artifact</div>
          <strong>{manifest.title}</strong>
          <div className="hub-fine">
            revision {manifest.revision}
            {record?.model ? ` · built by ${record.model}` : ''}
            {/* v6.8.2.1 — explicit verification state; never implies success. */}
            {record?.verification === 'pass' ? ' · verification passed' : record?.verification === 'fail' ? ' · verification failed' : ' · HTML unverified'}
            {spendLabel ? ` · ${spendLabel}` : spendUsd != null ? ` · ${fmtUsd(spendUsd)}` : ''}
            {record?.acceptance === 'accepted' ? ' · accepted' : ' · candidate'}
            {pinnedView.loading ? ' · loading pinned files…'
              : pinnedView.pinned ? (record?.sealStatus === 'sealed' ? ' · sealed legacy revision (hash-verified bytes)' : ' · pinned bytes')
              : record?.sealStatus === 'pending' ? ' · ⚠ bytes verified but not stored durably yet — not sealed (retry from the Hub)'
              : record?.sealStatus === 'unprovable' ? ' · ⚠ historical bytes cannot be proven: current Project files differ from the recorded revision'
              : ' · legacy revision: showing current Project files'}
          </div>
          </div>
        </Evidence>
        <div className="artifact-viewer-actions">
          {showPackageExport&&<button className="btn btn-ghost" disabled={!pinnedView.pinned || exporting} data-artifact-download onClick={async () => { if (!record) return; setExporting(true); setExportError(''); try { const blob = await artifactPackage(record); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `${record.title.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0,80) || 'LocAI-artifact'}-r${record.revision}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (e) { setExportError(String(e)); } finally { setExporting(false); } }}>Download package</button>}
          {/* C1 — Expand is always available: it FILLS the workspace (overflow or not). */}
          {<button ref={expandButton} className="btn btn-ghost" data-artifact-expand data-artifact-overflowing={overflowing} aria-expanded={expanded} onClick={() => { if (expanded) { collapse(); return; } const owner=viewer.current?.closest('.hub-main'); if(owner) owner.scrollTop=0; setExpanded(true); }} title={expanded?"Back to the stage (Esc)":"Open the artifact in a full-window sheet"}>{expanded ? 'Collapse' : 'Expand'}</button>}
          <button className="btn btn-ghost" onClick={() => { setBoot({ loaded: false, handshake: false, sized: false }); setContentH(null); setFrameError(''); setTick(n => n + 1); }} title="Reload the sandboxed document">Reload</button>
          {!hideClose && <button className="btn btn-ghost" onClick={onClose} title="Close artifact (Esc)">✕ Close</button>}
        </div>
      </header>
      {!gate.allowed && <div className="hub-fine" role="status" data-preview-gated>{gate.reason}</div>}
      {frameError && <p role="alert" data-artifact-render-error>{frameError} Reload the preview to try again; saved output and verification are retained.</p>}
      {loaderVisible && srcdoc && <div className="artifact-boot" role="status" aria-live="polite" data-artifact-boot>Loading artifact…</div>}
      {expanded && <ExpandedEscape onCollapse={collapse} />}
      {replay && <div className="artifact-replay" role="status" aria-live="polite" data-replay-status={replayProgress?.state ?? 'running'}>
        <strong>Watching: {replay.title}</strong>
        <span data-replay-step>{replayProgress ? `Step ${replayProgress.step} of ${replayProgress.total} · ${replayProgress.text}${replayProgress.state === 'done' ? ' · finished' : replayProgress.state === 'stopped' ? ` · stopped here. ${replayProgress.detail ?? ''}` : ''}` : 'Loading the page…'}</span>
        <button type="button" className="btn btn-ghost" data-replay-stop onClick={() => { stopReplay(); setReplayProgress(null); }}>{replayProgress && replayProgress.state !== 'running' ? 'Close' : 'Stop watching'}</button>
      </div>}
      <div className="artifact-stage-box" data-artifact-stage-box>
      {/* v6.8.7.5 Gate 3b — a permission request from the page sits at the stage's top edge, over the artifact. */}
      <RuntimePermissionOverlay sessionId={runtimeSessionId} />
      <iframe
        ref={frame}
        style={{ height: expanded ? undefined : height, opacity: ready ? 1 : 0, pointerEvents: ready ? 'auto' : 'none' }}
        inert={!ready}
        tabIndex={ready ? 0 : -1}
        aria-hidden={!ready}
        data-artifact-frame
        key={tick}
        title={manifest.title}
        srcDoc={srcdoc}
        onLoad={onFrameLoad}
        onError={()=>setFrameError('Artifact render error.')}
        sandbox={ARTIFACT_SANDBOX}
        referrerPolicy="no-referrer"
        className="artifact-frame"
      />
      </div>
      {exportError && <p role="alert">{exportError}</p>}
      <ArtifactHostLine sessionId={runtimeSessionId} />
      {!expanded && <RuntimeSessionPanel sessionId={runtimeSessionId} prompts={false} />}
      {!expanded && <footer className="artifact-viewer-files">
        {manifest.files.map(name => <span key={name}>{name}</span>)}
      </footer>}
    </section>
  );
}

/** While the full-window sheet is open, Esc collapses it (the newest Escape handler wins) instead of closing the artifact. */
function ExpandedEscape({ onCollapse }: { onCollapse: () => void }) {
  useEscape(onCollapse);
  return null;
}

export function ArtifactResultCard({
  title, revision, builder, verifier, spend, state, runnable = true, onOpen, onInspect, onVerify, onLineage, onAccept, onRevise, extra, actionsOnly = false, hideActions = false,
}: {
  title: string;
  actionsOnly?: boolean;
  hideActions?: boolean;
  revision: number;
  builder?: string;
  verifier?: string;
  spend?: string;
  state: string;
  runnable?: boolean;
  onOpen?: () => void;
  onInspect?: () => void;
  onVerify?: () => void;
  onLineage?: () => void;
  onAccept?: () => void;
  onRevise?: () => void;
  extra?: import('react').ReactNode;
}) {
  const actions = (
      <div className="artifact-card-actions" role="group" aria-label="Artifact actions" data-artifact-primary={onAccept ? 'accept' : runnable && onOpen ? 'open' : 'none'}>
          {onAccept
            ? <MissionActionButton className="btn btn-primary" onClick={onAccept}>Accept</MissionActionButton>
            : runnable && onOpen && <MissionActionButton className="btn btn-primary" onClick={onOpen}>Open artifact</MissionActionButton>}
          {onAccept && runnable && onOpen && <MissionActionButton className="btn btn-ghost" onClick={onOpen}>Open artifact</MissionActionButton>}
          {onRevise && <MissionActionButton className="btn btn-ghost" onClick={onRevise}>Request revision</MissionActionButton>}
          {extra && <span className="artifact-card-contextual">{extra}</span>}
          {onInspect && <MissionActionButton className="btn btn-ghost" onClick={onInspect}>Inspect files</MissionActionButton>}
          {onVerify && <MissionActionButton className="btn btn-ghost" onClick={onVerify}>Verification</MissionActionButton>}
          {onLineage && <MissionActionButton className="btn btn-ghost" onClick={onLineage}>Lineage</MissionActionButton>}
      </div>
  );
  if (actionsOnly) return actions;
  return (
    <article className="artifact-card">
      <div>
        <strong>{title}</strong>
        <div className="hub-fine">{state} · revision {revision}{builder ? ` · built by ${builder}` : ''}{verifier ? ` · verified by ${verifier}` : ''}{spend ? ` · ${spend}` : ''}</div>
      </div>
      {/* v6.8.3.1 D-03 — ONE primary action chosen by state (Accept while the owner's decision is pending, otherwise
          Open artifact); everything else is a quieter contextual action. Same handlers, same availability rules. */}
      {!hideActions && actions}
    </article>
  );
}

/* v6.6.6.8 AR2 — live edges for the viewer's runtime sessions. State reuses the
   existing per-revision state handler; spend is FINANCIAL evidence only
   (surface 'artifact-runtime'), never model-competence evidence. */
function liveRuntimeDeps(manifest: import('../utils/interactiveArtifact').InteractiveWebManifest) {
  return productionRuntimeDeps({
    readArtifactFile: async (id, rev, path) => (await loadArtifactSnapshot(id, rev))?.find(f => f.name === path) ?? null,
    readWorkspaceFile: async (jobId, path) => { if (!jobId) return null; const { listJobFiles } = await import('../utils/jobFiles'); return (await listJobFiles(jobId)).find(f => f.name === path && f.role !== 'input') ?? null; },
    state: async a => {
      const r = await handleArtifactStateRequest({ request: { protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'request', requestId: `rt${Date.now().toString(36)}`, capability: a.capability, payload: a.payload } as never, manifest, artifactId: a.artifactId, revision: a.revision });
      return { ok: r.ok, value: r.value, error: r.error };
    },
    /* v6.8.7.5 Gate 6a — a ledger row (which also records telemetry), filed under the job that made the artifact. */
    recordSpend: r => { recordLedger(ownerPlayLedgerRow(r)); },
  });
}
