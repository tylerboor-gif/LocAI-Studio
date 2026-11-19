// ── desklab/ReplicaLayer.tsx (v6.8.7.3 D7; Desk Lab rework D5–D7) — copies of desk objects on the Desk Lab stage ──
// `ReplicaLayer` mounts as children of DeskStage (the unflipped overlay over the picture): the scan line over the object,
// the copy that peels off where it lay and floats, its callouts, the magnifier, and the shelf of up to three.
// `ReplicaPanel` sits under the stage: the state chip (Free / Hover / Grabbed / Turning), one status line, buttons that do
// what the hands do (Magnifier is a button only), "Select another", and, while a copy is enlarged, the two questions Ty
// can ask TAI about it.
// v6.8.8 D1, the turntable: the line "View 2 of 5" says how many views and which one; Previous view / Next view step
// through the set showing (the rotate gesture does the same) and Turn over goes to the turned-over set (the holding
// wrist rolled over does the same; with no such set the button is Flip, the picture mirrored). Guided capture: the
// enlarged copy offers "See more of it"; then one prompt at a time, why the last try kept nothing, "Next step" and "Done".
// It renders only when the store (senses/replicaStage.ts) changes; gestures and frames never touch React state here.
// Seam for keeping objects: `keepSlot` puts a control (a name and "Keep") beside the copy's buttons.
import { useRef, useSyncExternalStore, type ReactNode } from 'react';
import { Surface, SurfaceHead, Button, ButtonRow } from '../ui';
import { CALLOUT_SLOTS, CAPTURE_LINES, LOOKING_LINE, QUESTIONS, SIDE_REASON_LINES, VIEWS_MAX, canCapture, replicaViews, replicaWidth, shownSide, turntableLine, turntableOf, type Replica, type ReplicaStage } from '../../utils/tai/senses/replicaStage';
import { shelfSlot } from '../../utils/tai/senses/replicaShelf';

const LOUPE_ZOOM = 3, LOUPE_SHARE = 0.2;
const pct = (n: number) => `${Math.round(n * 10000) / 100}%`;
const shown = shownSide;
const nameOf = (r: Replica) => r.name ?? (r.objectNumber != null ? `Object ${r.objectNumber}` : 'The object you lifted');
export const MODE_WORDS = { free: 'Free', hover: 'Ready to grab', grabbed: 'Grabbed', turning: 'Turning' } as const;

export function ReplicaLayer({ stage }: { stage: ReplicaStage }) {
  const s = useSyncExternalStore(stage.subscribe, stage.state, stage.state);
  const rep = s.stage, side = rep ? shown(rep) : null, width = rep ? replicaWidth(rep, s.expanded) : 0;
  const arriving = !!rep && s.moment?.id === rep.id;
  // The flip turn plays when the face shown changes (a wrist roll or the Flip button), never when a copy first arrives:
  // the face is keyed, so a change remounts it and replays the short turn.
  const face = rep ? `${rep.showing}:${rep.showing === 'back' ? rep.overIndex : rep.sideIndex}:${rep.mirrored ? 'm' : 'f'}` : '', faces = useRef(new Map<string, string>()), flipped = useRef(new Set<string>());
  if (rep) { const was = faces.current.get(rep.id); if (was !== undefined && was !== face) flipped.current.add(rep.id); faces.current.set(rep.id, face); }
  return <>
    {s.moment && <div className="replica-scan" data-replica-scan style={{ left: pct(s.moment.box.x), top: pct(s.moment.box.y), width: pct(s.moment.box.w), height: pct(s.moment.box.h) }} />}
    {rep && side && <div className={`replica${arriving ? ' is-arriving' : ''}`} data-replica={rep.id} data-replica-side={rep.showing} data-replica-view={turntableOf(rep).index} data-replica-views={turntableOf(rep).views} data-replica-expanded={s.expanded ? 'yes' : 'no'} data-replica-mode={s.mode}
      style={{ left: pct(s.expanded ? 0.5 : rep.x), top: pct(s.expanded ? 0.5 : rep.y), width: pct(width), aspectRatio: `${Math.max(1, side.width)} / ${Math.max(1, side.height)}` }}>
      <div className="replica-turn" style={{ transform: `rotate(${rep.rotation}deg)` }}><div key={face} className={`replica-face${flipped.current.has(rep.id) ? ' is-flipping' : ''}`} data-replica-face={face}>
        <img className={`replica-image${rep.mirrored ? ' is-mirrored' : ''}`} data-replica-mirrored={rep.mirrored ? 'yes' : 'no'} src={side.dataUri} alt={nameOf(rep)} draggable={false} /></div></div>
      {s.expanded && rep.callouts.map((c, i) => { const [cx, cy] = CALLOUT_SLOTS[i % CALLOUT_SLOTS.length]!; return <Button key={c.id} size="sm" variant="quiet" className="replica-callout" data-replica-callout={c.kind}
        style={{ left: pct(0.5 + cx), top: pct(0.5 + cy) }} title="Have TAI say more about this" onClick={() => stage.sayMore(c.id)}>{c.label}</Button>; })}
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
  const looking = s.expanded && look.phase === 'looking', table = rep ? turntableOf(rep) : null, capture = rep && s.capture?.replicaId === rep.id ? s.capture : null;
  const why = capture?.why ? SIDE_REASON_LINES[capture.why] : null;
  return <div data-replica-controls>
    {s.line && <p className="ui-note" role="status" data-replica-line>{s.line}</p>}
    {rep && table && <p className="ui-note" role="status" data-replica-turntable={`${table.index}/${table.of}`} data-replica-turntable-over={table.over ? 'yes' : 'no'}>{turntableLine(rep)}</p>}
    {capture && <p className="ui-note" role="status" data-replica-capture={capture.step}><strong>{CAPTURE_LINES[capture.step]}</strong> {table!.views} of {VIEWS_MAX} views kept.</p>}
    {capture && why && <p className="ui-note" role="status" data-replica-capture-why={capture.why ?? ''}>{why}</p>}
    {looking && <p className="ui-note" role="status" data-replica-looking><strong>{LOOKING_LINE}</strong></p>}
    {rep && <ButtonRow>
      <Button variant="quiet" onClick={onSelectAnother} data-replica-select-another>Select another</Button>
      {!s.expanded && <Button variant="quiet" onClick={() => stage.expand()} data-replica-enlarge>Enlarge</Button>}
      {s.expanded && <Button variant="quiet" onClick={() => stage.collapse()} data-replica-shrink>Shrink</Button>}
      {(rep.scale !== 1 || rep.rotation !== 0) && <Button variant="quiet" onClick={() => stage.resetSize()} data-replica-normal-size>Normal size</Button>}
      <Button variant="quiet" aria-pressed={!!s.loupe} onClick={() => stage.apply({ type: 'loupe', on: !s.loupe })} data-replica-magnifier>Magnifier</Button>
      {replicaViews(rep).length > 1 && <Button variant="quiet" onClick={() => stage.apply({ type: 'step', dir: -1 })} data-replica-view-previous title="You can also turn your wrist while you hold it.">Previous view</Button>}
      {replicaViews(rep).length > 1 && <Button variant="quiet" onClick={() => stage.apply({ type: 'step', dir: 1 })} data-replica-view-next title="You can also turn your wrist while you hold it.">Next view</Button>}
      <Button variant="quiet" onClick={() => stage.apply({ type: 'flip' })} data-replica-flip title={table?.hasOver ? 'You can also roll your wrist over while you hold it.' : 'Shows the other side, mirrored. You can also roll your wrist over while you hold it.'}>{table?.hasOver ? (table.over ? 'Turn back' : 'Turn over') : 'Flip'}</Button>
      <Button variant="quiet" onClick={() => stage.dock()} data-replica-dock>Put on the shelf</Button>
      <Button variant="quiet" onClick={() => stage.dismiss(rep.id)} data-replica-dismiss>Let it go</Button>
      <span data-replica-keep-slot>{keepSlot?.(stage)}</span>
    </ButtonRow>}
    {rep && s.expanded && <Surface level={2} data-replica-panel aria-label="This object, enlarged">
      <SurfaceHead level={4} title={nameOf(rep)} help={look.phase === 'looking' ? LOOKING_LINE : look.phase === 'unavailable' || look.phase === 'failed' ? look.detail
        : rep.notes ? 'TAI’s notes on it.' : 'Enlarged for you. TAI looks when you ask about it, hand it to him, or press a button below.'} />
      {rep.notes && rep.notes.split(/\n{2,}/).map((p, i) => <p key={i} className="ui-note" data-replica-notes>{p}</p>)}
      <ButtonRow>
        {!capture && canCapture(rep) && <Button size="sm" variant="secondary" onClick={() => stage.startCapture()} data-replica-capture-start title="Pick it up, and LocAI keeps views of it as you turn it.">See more of it</Button>}
        {capture && capture.step !== 'over' && <Button size="sm" variant="secondary" onClick={() => stage.captureNext()} data-replica-capture-next>Next step</Button>}
        {capture && <Button size="sm" variant="secondary" onClick={() => stage.endCapture('done')} data-replica-capture-done>Done</Button>}
        <Button size="sm" disabled={look.phase === 'looking'} onClick={() => onAsk ? onAsk(QUESTIONS.what) : void stage.ask(QUESTIONS.what)} data-replica-ask="what">Ask TAI what this is</Button>
        <Button size="sm" disabled={look.phase === 'looking'} onClick={() => onAsk ? onAsk(QUESTIONS.label) : void stage.ask(QUESTIONS.label)} data-replica-ask="label">Ask TAI to read the label</Button>
      </ButtonRow>
    </Surface>}
  </div>;
}
