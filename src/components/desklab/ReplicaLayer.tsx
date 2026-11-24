// ── desklab/ReplicaLayer.tsx (v6.8.7.3 D7; Desk Lab rework D5–D7) — copies of desk objects on the Desk Lab stage ──
// `ReplicaLayer` mounts as children of DeskStage (the unflipped overlay over the picture): the scan line over the object,
// the copy that peels off where it lay and floats, its callouts, the magnifier, and the shelf of up to three.
// `ReplicaPanel` sits under the stage: the state chip (Free / Hover / Grabbed / Turning), one status line, buttons that do
// what the hands do (Magnifier is a button only), "Select another", and, while a copy is enlarged, the two questions Ty
// can ask TAI about it.
// v6.8.8 D1R: capture is from the hand, before any copy exists, and everything about it is ON THE PREVIEW, readable over
// a bright or a dark picture (styles/91-v688-d1r.css). From the start of a capture to its end nothing needs a click, a
// key or a scroll.
//   Start      the C key, whenever the camera runs and no capture is on. (Re-check, Ty 11-24: the "Capture what I’m
//              holding" button and its help are gone; hand capture stays frozen underneath.) `.replica-capture-start`,
//              top of the preview, keeps only the one line about the last capture when it made no copy.
//   Capture    `.replica-capture`, in the same place: that a capture has started, the current prompt in large text, a row
//              of dots (views kept in this set, of how many wanted) with the view kept last shown small beside them,
//              why the last try kept nothing, and an ✕ that discards it (Escape too).
//   Turntable  `.replica-turntable`, bottom of the preview, for any copy on the stage: dots for the set showing, "View 2
//              of 5", previous and next (on the enlarged copy itself when it is enlarged; the left and right arrow keys
//              go through every view, the rotate gesture through the set showing), Turn over, and an ✕ that lets the
//              copy go (Escape too; the same as "Let it go").
// It renders only when the store (senses/replicaStage.ts) changes; gestures and frames never touch React state here.
// v6.8.8.1 C2, C4: Scan. The copy's panel has a Scan button. While it scans, the copy shows the orb's magenta sweep over
// its picture and the bar at the bottom of the preview says SCAN_LINE (SCAN_FIRST_LINE when the model compiles); its ✕
// (Escape too) cancels the scan and the copy stays a photo.
// v6.8.8.1 Gate D: a 3D copy (its scan made) is drawn in the copy's own box (ShapeLayer: the photo hides under it once
// drawn) with its three tickers (ShapeTickers). It has no Flip or Turn over (its back does not exist); the bar on the
// preview says what is shown and, while drawn, its Gaussians and frames a second.
// Seam for keeping objects: `keepSlot` puts a control (a name and "Keep") beside the copy's buttons.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Surface, SurfaceHead, Button, ButtonRow } from '../ui';
import { CALLOUT_SLOTS, CAPTURE_HAND_LOST, CAPTURE_STARTED, LOOKING_LINE, QUESTIONS, SIDE_REASON_LINES, captureDots, captureLine, captureNewest, replicaWidth, shownSide, turntableLine, turntableOf, type Replica, type ReplicaStage } from '../../utils/tai/senses/replicaStage';
import { shelfSlot } from '../../utils/tai/senses/replicaShelf';
import { SCAN_FIRST_LINE, SCAN_LINE } from '../../utils/tai/senses/deskScan';
import type { PointZones } from '../../utils/tai/senses/pointZones';
import { shapeReadout, subscribeShapeReadout } from './shapeReadout';
import { ShapeSlot } from './ShapeSlot';
import { ShapeTickers } from './ShapeTickers';

const shapeKeyOf = (r: Replica) => r.shape?.phase === 'ready' ? `${r.id}:${r.shape.kept ?? r.shape.scan}` : null;
/** v6.8.8.1 D1: the 3D copy's line on the preview: what is shown, and its numbers while drawn. */
function ShapeLine({ failed }: { failed: string | null }) {
  const r = useSyncExternalStore(subscribeShapeReadout, shapeReadout, shapeReadout);
  if (failed) return <>{failed}</>;
  if (!r) return <>3D copy · drawing…</>;
  return <>3D copy{r.measure ? ' (measuring)' : ''} · {r.gaussians > 0 ? `${r.gaussians.toLocaleString('en-GB')} Gaussians · ` : ''}{r.fps} frames a second{r.trackerFps >= 0 ? ` · hands ${r.trackerFps} a second` : ''}</>;
}

const LOUPE_ZOOM = 3, LOUPE_SHARE = 0.2;
const pct = (n: number) => `${Math.round(n * 10000) / 100}%`;
const shown = shownSide;
const nameOf = (r: Replica) => r.name ?? (r.objectNumber != null ? `Object ${r.objectNumber}` : r.origin === 'capture' ? 'The object you captured' : 'The object you lifted');
export const MODE_WORDS = { free: 'Free', hover: 'Ready to grab', grabbed: 'Grabbed', turning: 'Turning' } as const;
/** A row of dots: `filled` of `total` (the one at `current`, from 0, is marked when given). */
function Dots({ total, filled, current }: { total: number; filled: number; current?: number }) {
  return <span className="replica-dots" aria-hidden="true">{Array.from({ length: total }, (_, i) => <span key={i} className={`replica-dot${i < filled ? ' is-filled' : ''}${i === current ? ' is-current' : ''}`} />)}</span>;
}
/** Typing somewhere, or a control that uses the arrow keys itself: the turntable leaves the key alone. */
const typingIn = (t: EventTarget | null) => { const e = t as HTMLElement | null; return !!e?.closest?.('input, textarea, select, [contenteditable="true"], [role="listbox"], [role="option"], [role="slider"], [role="menu"], dialog:not(.desk-lab-expanded)'); };

export function ReplicaLayer({ stage, zones, recordShape, trackerFps, aspect, measure = false, pinControls = false }: { stage: ReplicaStage;
  /** re-check (Ty): "Pin the controls" on: the tickers stay where they are on screen while the copy is grabbed or moved */ pinControls?: boolean;
  /** v6.8.8.1 Gate D: the run's pointing controls (the tickers), the `desk-shape` record, the hand tracker's rate, the stage's shape */
  zones?: PointZones | null; recordShape?: (m: Record<string, number | boolean>) => void; trackerFps?: () => number; aspect?: () => number;
  /** measuring switch on: a 3D copy is drawn with MEASURE_GAUSSIANS made here, for the frame rate at the size limit */ measure?: boolean }) {
  const s = useSyncExternalStore(stage.subscribe, stage.state, stage.state);
  const [drawn, setDrawn] = useState<{ key: string; shown: boolean; why: string | null } | null>(null);
  const rep = s.stage, side = rep ? shown(rep) : null, width = rep ? replicaWidth(rep, s.expanded) : 0;
  const arriving = !!rep && s.moment?.id === rep.id;
  // The flip turn plays when the face shown changes (a wrist roll or the Flip button), never when a copy first arrives:
  // the face is keyed, so a change remounts it and replays the short turn.
  const face = rep ? `${rep.showing}:${rep.showing === 'back' ? rep.overIndex : rep.sideIndex}:${rep.mirrored ? 'm' : 'f'}` : '', faces = useRef(new Map<string, string>()), flipped = useRef(new Set<string>());
  if (rep) { const was = faces.current.get(rep.id); if (was !== undefined && was !== face) flipped.current.add(rep.id); faces.current.set(rep.id, face); }
  const capture = s.capture, table = rep ? turntableOf(rep) : null, three = rep?.shape?.phase === 'ready', several = !!table && table.views > 1 && !three;
  const shapeKey = rep ? shapeKeyOf(rep) : null, shapeDrawn = !!shapeKey && drawn?.key === shapeKey && drawn.shown, shapeFailed = !!shapeKey && drawn?.key === shapeKey && !drawn.shown ? drawn.why : null;
  const why = capture ? (capture.handLost ? CAPTURE_HAND_LOST : capture.why ? SIDE_REASON_LINES[capture.why] : null) : null, dots = capture ? captureDots(capture) : null, newest = capture ? captureNewest(capture) : null;
  // Keys, while the Desk Lab is showing (never out of a field being typed in, and never with a modifier):
  //   C                 start a capture of what Ty is holding;
  //   Escape            discard: the capture in progress, or else the copy on the stage;
  //   left, right       go through every view of the copy on the stage (not while a capture is on).
  const canStart = s.live && !capture, canDiscard = !!capture || !!rep, stepKeys = several && !capture;
  useEffect(() => {
    if (!canStart && !canDiscard && !stepKeys) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || typingIn(e.target)) return;
      if (stepKeys && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); stage.apply({ type: 'step', dir: e.key === 'ArrowRight' ? 1 : -1 }); }
      else if (canStart && !e.repeat && !e.shiftKey && (e.key === 'c' || e.key === 'C')) { e.preventDefault(); stage.startCapture('key'); }
      // (in the view enlarged 2×, Escape returns to the lab: that dialog's own key)
      else if (canDiscard && e.key === 'Escape' && !(e.target as HTMLElement | null)?.closest?.('dialog')) { e.preventDefault(); stage.discard(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, canStart, canDiscard, stepKeys]);
  return <>
    {s.moment && <div className="replica-scan" data-replica-scan style={{ left: pct(s.moment.box.x), top: pct(s.moment.box.y), width: pct(s.moment.box.w), height: pct(s.moment.box.h) }} />}
    {rep && side && <div className={`replica${arriving ? ' is-arriving' : ''}${shapeDrawn ? ' has-shape' : ''}`} data-replica-3d={three ? (shapeDrawn ? 'drawn' : shapeFailed ? 'failed' : 'drawing') : 'no'} data-replica={rep.id} data-replica-side={rep.showing} data-replica-view={turntableOf(rep).index} data-replica-views={turntableOf(rep).views} data-replica-expanded={s.expanded ? 'yes' : 'no'} data-replica-mode={s.mode} data-replica-capturing={capture ? 'yes' : 'no'}
      style={{ left: pct(s.expanded ? 0.5 : rep.x), top: pct(s.expanded ? 0.5 : rep.y), width: pct(width), aspectRatio: `${Math.max(1, side.width)} / ${Math.max(1, side.height)}` }}>
      <div className="replica-turn" style={{ transform: `rotate(${rep.rotation}deg)` }}><div key={face} className={`replica-face${flipped.current.has(rep.id) ? ' is-flipping' : ''}`} data-replica-face={face}>
        <img className={`replica-image${rep.mirrored ? ' is-mirrored' : ''}`} data-replica-mirrored={rep.mirrored ? 'yes' : 'no'} src={side.dataUri} alt={nameOf(rep)} draggable={false} /></div></div>
      {rep.shape?.phase === 'scanning' && <div className="replica-shape-sweep" aria-hidden="true" data-replica-scanning={rep.shape.first ? 'first' : 'yes'} />}
      {three && shapeKey && <ShapeSlot key={shapeKey} rep={rep} width={width} measure={measure} trackerFps={trackerFps} record={recordShape} onShown={(shown, why) => setDrawn({ key: shapeKey, shown, why: why ?? null })} />}
      {s.expanded && rep.callouts.map((c, i) => { const [cx, cy] = CALLOUT_SLOTS[i % CALLOUT_SLOTS.length]!; return <Button key={c.id} size="sm" variant="quiet" className="replica-callout" data-replica-callout={c.kind}
        style={{ left: pct(0.5 + cx), top: pct(0.5 + cy) }} title="Have TIA say more about this" onClick={() => stage.sayMore(c.id)}>{c.label}</Button>; })}
      {s.expanded && several && !capture && <>
        <Button size="sm" variant="quiet" className="replica-step replica-step-previous" aria-label="Previous view" title="Previous view (left arrow key)" onClick={() => stage.apply({ type: 'step', dir: -1 })} data-replica-view-previous>‹</Button>
        <Button size="sm" variant="quiet" className="replica-step replica-step-next" aria-label="Next view" title="Next view (right arrow key)" onClick={() => stage.apply({ type: 'step', dir: 1 })} data-replica-view-next>›</Button>
      </>}
    </div>}
    {rep && three && !capture && <ShapeTickers stage={stage} rep={rep} expanded={s.expanded} zones={zones} aspect={aspect?.()} pinned={pinControls} />}
    {canStart && s.note && <div className="replica-capture-start" data-replica-capture-offer>
      <p className="replica-capture-note" role="status" data-replica-capture-note>{s.note}</p>
    </div>}
    {capture && dots && <div className="replica-capture" data-replica-capture={capture.step} data-replica-capture-following={capture.following ? 'yes' : 'no'}>
      <div role="status" aria-live="polite">
        <p className="replica-capture-started" data-replica-capture-started>{CAPTURE_STARTED}</p>
        <p className="replica-capture-prompt" data-replica-capture-prompt>{captureLine(capture)}</p>
        <p className="replica-capture-dots" data-replica-capture-dots={`${dots.kept}/${dots.wanted}`}><Dots total={dots.wanted} filled={dots.kept} /> <span>{dots.kept} of {dots.wanted}</span>
          {newest && <img className="replica-capture-kept" data-replica-capture-kept={capture.kept} src={newest.dataUri} alt="The view kept last" draggable={false} />}</p>
        <p className="replica-capture-why" data-replica-capture-why={capture.handLost ? 'hand-lost' : capture.why ?? ''}>{why ?? '\u00a0'}</p>
      </div>
      <Button size="sm" variant="quiet" className="replica-dismiss" aria-label="Discard this capture" title="Discard this capture, keeping nothing (Escape)" onClick={() => stage.discard()} data-replica-capture-discard>✕</Button>
    </div>}
    {rep && table && !capture && <div className="replica-turntable" data-replica-turntable={`${table.index}/${table.of}`} data-replica-turntable-over={table.over ? 'yes' : 'no'}>
      {s.captured?.replicaId === rep.id && <span className="replica-turntable-done" role="status" data-replica-captured={s.captured.views}>Captured · {s.captured.views} view{s.captured.views === 1 ? '' : 's'}</span>}
      {several && !s.expanded && <Button size="sm" variant="quiet" className="replica-step" aria-label="Previous view" title="Previous view (left arrow key)" onClick={() => stage.apply({ type: 'step', dir: -1 })} data-replica-view-previous>‹</Button>}
      {table.of > 1 && <Dots total={table.of} filled={table.of} current={table.index - 1} />}
      <span role="status" data-replica-turntable-line>{rep.shape?.phase === 'scanning' ? (rep.shape.first ? SCAN_FIRST_LINE : SCAN_LINE) : three ? <ShapeLine failed={shapeFailed} /> : turntableLine(rep)}</span>
      {several && !s.expanded && <Button size="sm" variant="quiet" className="replica-step" aria-label="Next view" title="Next view (right arrow key)" onClick={() => stage.apply({ type: 'step', dir: 1 })} data-replica-view-next>›</Button>}
      {table.hasOver && !three && <Button size="sm" variant="quiet" className="replica-turntable-over" onClick={() => stage.apply({ type: 'flip' })} data-replica-turn-over>{table.over ? 'Turn back' : 'Turn over'}</Button>}
      {rep.shape?.phase === 'scanning'
        ? <Button size="sm" variant="quiet" className="replica-dismiss" aria-label="Cancel the scan" title="Cancel the scan; the copy stays a photo (Escape)" onClick={() => stage.discard()} data-replica-scan-cancel>✕</Button>
        : <Button size="sm" variant="quiet" className="replica-dismiss" aria-label="Let it go" title="Let this copy go (Escape)" onClick={() => stage.discard()} data-replica-discard>✕</Button>}
    </div>}
    {rep && side && s.loupe && <div className="replica-loupe" data-replica-loupe style={{ left: pct(s.loupe.x), top: pct(s.loupe.y), width: pct(LOUPE_SHARE) }}>
      <img src={side.dataUri} alt="" draggable={false} style={{ width: pct(width * LOUPE_ZOOM / LOUPE_SHARE), left: pct(0.5 - s.loupe.u * width * LOUPE_ZOOM / LOUPE_SHARE), top: pct(0.5 - s.loupe.v * (width * LOUPE_ZOOM / LOUPE_SHARE) * (side.height / Math.max(1, side.width))) }} />
    </div>}
    {s.shelf.length > 0 && <div className="replica-shelf" data-replica-shelf role="group" aria-label="Shelf">
      {s.shelf.map((r, i) => { const b = shelfSlot(i); return <Button key={r.id} variant="quiet" className={`replica-shelf-item${s.shelfHover === r.id ? ' is-hovered' : ''}`} data-replica-docked={r.id} data-replica-shelf-hover={s.shelfHover === r.id ? 'yes' : undefined}
        style={{ left: pct(b.x), top: pct(b.y), width: pct(b.w), height: pct(b.h) }} aria-label={`Bring ${nameOf(r).toLowerCase()} back to the stage`} onClick={() => stage.undock(r.id)}><img className={r.mirrored ? 'is-mirrored' : undefined} src={shown(r).dataUri} alt="" draggable={false} /></Button>; })}
    </div>}
    {s.inset && <figure className="replica-inset" data-replica-inset>{s.inset.dataUri ? <img src={s.inset.dataUri} alt="" draggable={false} /> : null}<figcaption>{s.inset.label}</figcaption></figure>}
  </>;
}

export function ReplicaPanel({ stage, onSelectAnother, keepSlot, onAsk }: { stage: ReplicaStage; onSelectAnother: () => void; keepSlot?: (stage: ReplicaStage) => ReactNode;
  /** D11: Ty asks TAI about this copy with a button (a look at that object, with or without a conversation) */ onAsk?: (text: string) => void }) {
  const s = useSyncExternalStore(stage.subscribe, stage.state, stage.state);
  const rep = s.stage, look = rep?.look ?? { phase: 'none' as const };
  const looking = s.expanded && look.phase === 'looking', table = rep ? turntableOf(rep) : null;
  return <div data-replica-controls>
    {s.line && <p className="ui-note" role="status" data-replica-line>{s.line}</p>}
    {looking && <p className="ui-note" role="status" data-replica-looking><strong>{LOOKING_LINE}</strong></p>}
    {rep && <ButtonRow>
      <Button variant="quiet" onClick={onSelectAnother} data-replica-select-another>Select another</Button>
      {!s.expanded && <Button variant="quiet" onClick={() => stage.expand()} data-replica-enlarge>Enlarge</Button>}
      {s.expanded && <Button variant="quiet" onClick={() => stage.collapse()} data-replica-shrink>Shrink</Button>}
      {(rep.scale !== 1 || rep.rotation !== 0) && <Button variant="quiet" onClick={() => stage.resetSize()} data-replica-normal-size>Normal size</Button>}
      <Button variant="quiet" aria-pressed={!!s.loupe} onClick={() => stage.apply({ type: 'loupe', on: !s.loupe })} data-replica-magnifier>Magnifier</Button>
      {rep.shape?.phase !== 'ready' && <Button variant="quiet" onClick={() => stage.apply({ type: 'flip' })} data-replica-flip title={table?.hasOver ? 'You can also roll your wrist over while you hold it.' : 'Shows the other side, mirrored. You can also roll your wrist over while you hold it.'}>{table?.hasOver ? (table.over ? 'Turn back' : 'Turn over') : 'Flip'}</Button>}
      <Button variant={rep.shape ? 'quiet' : 'primary'} disabled={rep.shape?.phase === 'scanning' || stage.scanRunning} title="Make a 3D copy of it on this Mac from its picture at rest" onClick={() => void stage.scan()} data-replica-scan>{rep.shape?.phase === 'scanning' ? 'Scanning…' : 'Scan'}</Button>
      <Button variant="quiet" onClick={() => stage.dock()} data-replica-dock>Put on the shelf</Button>
      <Button variant="quiet" onClick={() => stage.dismiss(rep.id)} data-replica-dismiss>Let it go</Button>
      <span data-replica-keep-slot>{keepSlot?.(stage)}</span>
    </ButtonRow>}
    {rep && s.expanded && <Surface level={2} data-replica-panel aria-label="This object, enlarged">
      <SurfaceHead level={4} title={nameOf(rep)} help={look.phase === 'looking' ? LOOKING_LINE : look.phase === 'unavailable' || look.phase === 'failed' ? look.detail
        : rep.notes ? 'TIA’s notes on it.' : 'Enlarged for you. TIA looks when you ask about it, hand it to her, or press a button below.'} />
      {rep.notes && rep.notes.split(/\n{2,}/).map((p, i) => <p key={i} className="ui-note" data-replica-notes>{p}</p>)}
      <ButtonRow>
        <Button size="sm" disabled={look.phase === 'looking'} onClick={() => onAsk ? onAsk(QUESTIONS.what) : void stage.ask(QUESTIONS.what)} data-replica-ask="what">Ask TAI what this is</Button>
        <Button size="sm" disabled={look.phase === 'looking'} onClick={() => onAsk ? onAsk(QUESTIONS.label) : void stage.ask(QUESTIONS.label)} data-replica-ask="label">Ask TAI to read the label</Button>
      </ButtonRow>
    </Surface>}
  </div>;
}
