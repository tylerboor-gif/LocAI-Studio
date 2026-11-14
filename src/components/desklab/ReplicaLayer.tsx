// ── desklab/ReplicaLayer.tsx (v6.8.7.3 D7) — the replicator on the Desk Lab stage ──
// `ReplicaLayer` mounts as children of DeskStage (the unflipped overlay over the picture): the scan line over the object,
// the copy that peels off and floats, its callouts, the loupe, the shelf of up to three, and the iPhone's close-up as a
// small inset (only during a lift and while a copy is enlarged). `ReplicaPanel` sits under the stage: one status line,
// buttons that do what the gestures do, and, while a copy is enlarged, what TAI says about it.
// It renders only when the store (senses/replicaStage.ts) changes; gestures and frames never touch React state here.
// Seam for keeping objects (Gate 6): `keepSlot` puts a control (a name and "Keep") beside the copy's buttons, whenever a
// copy is on the stage (Owner Checkpoint B: Ty couldn't find it while it showed only on an enlarged copy).
import { useSyncExternalStore, type ReactNode } from 'react';
import { Surface, SurfaceHead, Button, ButtonRow } from '../ui';
import { CALLOUT_SLOTS, LOOKING_LINE, QUESTIONS, replicaWidth, type Replica, type ReplicaStage } from '../../utils/tai/senses/replicaStage';

const LOUPE_ZOOM = 3, LOUPE_SHARE = 0.2;
const pct = (n: number) => `${Math.round(n * 10000) / 100}%`;
const shown = (r: Replica) => r.showing === 'back' && r.back ? r.back : r.front;
const nameOf = (r: Replica) => r.name ?? 'The object you lifted';

export function ReplicaLayer({ stage }: { stage: ReplicaStage }) {
  const s = useSyncExternalStore(stage.subscribe, stage.state, stage.state);
  const rep = s.stage, side = rep ? shown(rep) : null, width = rep ? replicaWidth(rep, s.expanded) : 0;
  const arriving = !!rep && s.moment?.id === rep.id;
  return <>
    {s.spot && !s.moment && <div className="replica-spot" data-replica-spot={s.spot.mode} style={{ left: pct(s.spot.box.x), top: pct(s.spot.box.y), width: pct(s.spot.box.w), height: pct(s.spot.box.h) }}>
      <span className="replica-spot-label">{s.spot.mode === 'held' ? 'Raise it to lift' : 'Widen your hands to lift'}</span>
    </div>}
    {s.moment && <div className="replica-scan" data-replica-scan style={{ left: pct(s.moment.box.x), top: pct(s.moment.box.y), width: pct(s.moment.box.w), height: pct(s.moment.box.h) }} />}
    {rep && side && <div className={`replica${arriving ? ' is-arriving' : ''}`} data-replica={rep.id} data-replica-side={rep.showing} data-replica-expanded={s.expanded ? 'yes' : 'no'} data-replica-mode={s.mode ?? ''}
      style={{ left: pct(s.expanded ? 0.5 : rep.x), top: pct(s.expanded ? 0.5 : rep.y), width: pct(width), aspectRatio: `${Math.max(1, side.width)} / ${Math.max(1, side.height)}` }}>
      <div className="replica-turn" style={{ transform: `rotate(${rep.rotation}deg)` }}><img className="replica-image" src={side.dataUri} alt={nameOf(rep)} draggable={false} /></div>
      {s.expanded && rep.callouts.map((c, i) => { const [cx, cy] = CALLOUT_SLOTS[i % CALLOUT_SLOTS.length]!; return <Button key={c.id} size="sm" variant="quiet" className="replica-callout" data-replica-callout={c.kind}
        style={{ left: pct(0.5 + cx), top: pct(0.5 + cy) }} title="Have TAI say more about this" onClick={() => stage.sayMore(c.id)}>{c.label}</Button>; })}
    </div>}
    {rep && side && s.loupe && <div className="replica-loupe" data-replica-loupe style={{ left: pct(s.loupe.x), top: pct(s.loupe.y), width: pct(LOUPE_SHARE) }}>
      <img src={side.dataUri} alt="" draggable={false} style={{ width: pct(width * LOUPE_ZOOM / LOUPE_SHARE), left: pct(0.5 - s.loupe.u * width * LOUPE_ZOOM / LOUPE_SHARE), top: pct(0.5 - s.loupe.v * (width * LOUPE_ZOOM / LOUPE_SHARE) * (side.height / Math.max(1, side.width))) }} />
    </div>}
    {s.shelf.length > 0 && <div className="replica-shelf" data-replica-shelf role="group" aria-label="Shelf">
      {s.shelf.map(r => <Button key={r.id} variant="quiet" className="replica-shelf-item" data-replica-docked={r.id} aria-label={`Bring ${nameOf(r).toLowerCase()} back to the stage`} onClick={() => stage.undock(r.id)}><img src={shown(r).dataUri} alt="" draggable={false} /></Button>)}
    </div>}
    {s.inset && <figure className="replica-inset" data-replica-inset>{s.inset.dataUri ? <img src={s.inset.dataUri} alt="" draggable={false} /> : null}<figcaption>{s.inset.label}</figcaption></figure>}
  </>;
}

export function ReplicaPanel({ stage, running, mirror, keepSlot }: { stage: ReplicaStage; running: boolean; mirror: boolean; keepSlot?: (stage: ReplicaStage) => ReactNode }) {
  const s = useSyncExternalStore(stage.subscribe, stage.state, stage.state);
  const rep = s.stage, look = rep?.look ?? { phase: 'none' as const };
  const looking = s.expanded && look.phase === 'looking';
  return <div data-replica-controls>
    {s.line && <p className="ui-note" role="status" data-replica-line>{s.line}</p>}
    {looking && <p className="ui-note" role="status" data-replica-looking><strong>{LOOKING_LINE}</strong></p>}
    <ButtonRow>
      <Button variant="quiet" disabled={!running || s.busy} onClick={() => void stage.liftHeld({ mirror })} data-replica-lift>{s.busy ? 'Lifting…' : rep && !rep.back ? 'Lift the other side' : 'Lift what I’m holding'}</Button>
      {rep && !s.expanded && <Button variant="quiet" onClick={() => void stage.expand()} data-replica-enlarge>Enlarge for TAI</Button>}
      {rep && s.expanded && <Button variant="quiet" onClick={() => stage.collapse()} data-replica-shrink>Shrink</Button>}
      {rep?.back && <Button variant="quiet" onClick={() => stage.apply({ type: 'flip' })} data-replica-flip>Flip</Button>}
      {rep && <Button variant="quiet" onClick={() => stage.dock()} data-replica-dock>Put on the shelf</Button>}
      {rep && <Button variant="quiet" onClick={() => stage.dismiss(rep.id)} data-replica-dismiss>Let it go</Button>}
      {rep && <span data-replica-keep-slot>{keepSlot?.(stage)}</span>}
    </ButtonRow>
    {rep && s.expanded && <Surface level={2} data-replica-panel aria-label="What TAI says about this object">
      <SurfaceHead level={4} title={nameOf(rep)} help={look.phase === 'looking' ? LOOKING_LINE : look.phase === 'unavailable' || look.phase === 'failed' ? look.detail
        : look.phase === 'answered' && look.listening ? 'TAI can see it. Ask out loud: “what is this?” or “read the label”.' : rep.notes ? 'TAI’s notes on it.' : 'Enlarged. TAI hasn’t looked at it.'} />
      {rep.notes && rep.notes.split(/\n{2,}/).map((p, i) => <p key={i} className="ui-note" data-replica-notes>{p}</p>)}
      <ButtonRow>
        <Button size="sm" disabled={look.phase === 'looking'} onClick={() => void stage.ask(QUESTIONS.what)} data-replica-ask="what">What is this?</Button>
        <Button size="sm" disabled={look.phase === 'looking'} onClick={() => void stage.ask(QUESTIONS.label)} data-replica-ask="label">Read the label</Button>
      </ButtonRow>
    </Surface>}
  </div>;
}
