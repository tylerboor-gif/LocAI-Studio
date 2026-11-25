// ── desklab/DeskObjectsLayer.tsx (v6.8.7.3 Desk Lab rework, D1, D3, D4, D7) — the desk drawn over the preview ──
// Mounts in DeskStage's unflipped overlay. Shows, from the store (senses/deskWatch.ts):
//   • the marked work area, outlined at all times;
//   • every object the desk knows, outlined with its NUMBER tag (dashed when fewer than two signals agree), the selected
//     one stronger, with a "Lift" button on its tag; a ring fills on the outline while a pointing finger rests on it;
//   • while Ty is marking the corners: the clicks so far and which corner comes next.
// With a copy held, turned or enlarged there are no outlines and no hints (one state at a time).
// It renders when the store changes, never per frame; the ring's fill is a CSS animation.
// v6.8.8.1 C2: the selected object's tag also shows Scan beside Lift. A click scans; so does pointing at it and holding
// still (the same ring fills, with Lift's hold time): its copy lifts exactly as Lift lifts it, then that copy is scanned.
import { useRef, useSyncExternalStore, type CSSProperties, type MouseEvent } from 'react';
import { Button } from '../ui';
import type { DeskSession } from '../../utils/tai/senses/deskSession';
import type { DeskWatch } from '../../utils/tai/senses/deskWatch';
import type { ReplicaStage } from '../../utils/tai/senses/replicaStage';
import { CORNER_ASKS } from '../../utils/tai/senses/deskGeometry';
import { LIFT_HOLD_MS } from '../../utils/tai/senses/deskObjects';
import type { PointZones } from '../../utils/tai/senses/pointZones';
import { HoldRing, usePointZone } from './PointZone';

/** The Scan chip: a click, or a pointing finger held on it for Lift's hold time. */
function ScanChip({ zones, disabled, onScan }: { zones?: PointZones | null; disabled: boolean; onScan: () => void }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  usePointZone(zones, 'scan-chip', ref, disabled ? null : { kind: 'hold', holdMs: LIFT_HOLD_MS, onHold: onScan });
  return <span ref={ref} className="desk-chip" data-desk-scan-chip>
    <Button size="sm" variant="primary" disabled={disabled} title="Make a 3D copy of it on this Mac (point at this and hold, or click)" onClick={onScan} data-desk-scan>Scan</Button>
    <HoldRing zones={zones} id="scan-chip" />
  </span>;
}

const pct = (n: number) => `${Math.round(n * 10000) / 100}%`;
const tagName = (o: { number: number; name: string | null }) => o.name ? `${o.number} · ${o.name}` : String(o.number);

export function DeskObjectsLayer({ session, watch, stage, mirror, marking, onMark, zones, onScan }: {
  session: DeskSession; watch: DeskWatch; stage: ReplicaStage; mirror: boolean;
  /** v6.8.8.1 C2: the run's pointing controls, and what Scan on the selected object does */
  zones?: PointZones | null; onScan?: (number: number) => void;
  /** the corners clicked so far while marking the work area (stage coordinates as shown), or null when not marking */
  marking: Array<[number, number]> | null; onMark: (x: number, y: number) => void;
}) {
  const w = useSyncExternalStore(watch.subscribe, watch.state, watch.state);
  const r = useSyncExternalStore(stage.subscribe, stage.state, stage.state);
  // frame coordinates → the stage as shown (the picture's own shape, flipped with the view)
  const at = (p: readonly [number, number]) => session.toStage(p[0], p[1]);
  const points = (pts: ReadonlyArray<readonly [number, number]>) => pts.map(p => { const [x, y] = at(p); return `${Math.round(x * 10000) / 10}, ${Math.round(y * 10000) / 10}`; }).join(' ');
  const handling = r.expanded || r.mode === 'grabbed' || r.mode === 'turning', copy = !!r.stage;
  const resting = w.objects.filter(o => o.state === 'resting');
  const click = (e: MouseEvent<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(); if (b.width > 0 && b.height > 0) onMark((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height); };
  return <>
    <svg className="desk-objects" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" data-desk-objects data-desk-mirrored={mirror ? 'yes' : 'no'}>
      {w.corners && !marking && <polygon className="desk-area" points={points(w.corners)} data-desk-area />}
      {!handling && !marking && resting.map(o => <polygon key={o.number} className={`desk-outline${o.dashed ? ' is-unsure' : ''}${o.number === w.selected ? ' is-selected' : ''}${o.number === w.highlight?.number ? ' is-highlighted' : copy ? ' is-quiet' : ''}`} points={points(o.outline)} data-desk-outline={o.number} data-desk-agreement={o.agreement} data-desk-highlighted={o.number === w.highlight?.number ? 'yes' : undefined} />)}
      {!handling && !marking && !copy && w.ring && resting.filter(o => o.number === w.ring!.number).map(o => <polygon key={`ring-${o.number}-${w.ring!.lift ? 'lift' : 'select'}`} className="desk-ring" pathLength={100} points={points(o.outline)}
        style={{ animationDuration: `${w.ring!.durationMs}ms` } as CSSProperties} data-desk-ring={w.ring!.lift ? 'lift' : 'select'} />)}
      {marking && marking.length > 1 && <polyline className="desk-area is-marking" points={marking.map(p => `${p[0] * 1000}, ${p[1] * 1000}`).join(' ')} />}
    </svg>
    {!handling && !marking && resting.map(o => { const [x, y] = at([o.box.x + (mirror ? o.box.w : 0), o.box.y]); const selected = o.number === w.selected;
      return <span key={o.number} className={`desk-tag${selected ? ' is-selected' : ''}`} style={{ left: pct(x), top: pct(y) }} data-desk-tag={o.number}>
        <Button size="sm" variant="quiet" disabled={copy} aria-pressed={selected} aria-label={`Object ${tagName(o)}${o.dashed ? ', outline not certain' : ''}`} onClick={() => watch.selectByTag(o.number)}>{tagName(o)}</Button>
        {w.suggestions[o.number] && !o.name && <Button size="sm" variant="quiet" title="TIA’s suggestion. Tap to accept the name." aria-label={`Name object ${o.number} ${w.suggestions[o.number]}`} onClick={() => watch.acceptSuggestion(o.number)} data-desk-suggestion={o.number}>{w.suggestions[o.number]}?</Button>}
        {o.number === w.highlight?.number && w.highlight.label && <span className="desk-tag-label" data-desk-highlight-label>{w.highlight.label}</span>}
        {selected && !copy && <Button size="sm" variant="primary" disabled={r.busy} onClick={() => watch.liftSelected(mirror)} data-desk-lift>{r.busy ? 'Lifting…' : 'Lift'}</Button>}
        {selected && !copy && onScan && <ScanChip zones={zones} disabled={r.busy || stage.scanRunning} onScan={() => onScan(o.number)} />}
      </span>; })}
    {marking && <div className="desk-marking" role="application" aria-label="Mark your desk’s corners" onClick={click} data-desk-marking={marking.length}>
      {marking.map((p, i) => <span key={i} className="desk-corner" style={{ left: pct(p[0]), top: pct(p[1]) }}>{i + 1}</span>)}
      <p className="desk-marking-ask" role="status">Click {CORNER_ASKS[Math.min(marking.length, 3)]} of your work area ({Math.min(marking.length + 1, 4)} of 4).</p>
    </div>}
  </>;
}
