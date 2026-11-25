// ── desklab/KeptObjects.tsx (v6.8.7.3 D8) — keeping objects in the Desk Lab ──
// `KeepControl` mounts beside the copy's buttons whenever a copy is on the stage (DeskLab `keepSlot`): one Field for
// the name (TAI's, or a plain default) and "Keep". It says "Kept" only after the store answered, or the store's own words when it refused.
// `KeptObjectsDrawer` mounts right under the camera (DeskLab `drawerSlot`): what is kept on this Mac (name, date, small
// picture), "Put on the stage", a delete on each and "Clear all" behind a confirm. While a run is on it also takes the
// owner's spoken object turns ("keep this object", "show me my capo", "forget this object") through objectTurns.ts.
// Shared blocks only (Surface, Disclosure, Field, Button).
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Surface, SurfaceHead, Button, ButtonRow, Disclosure, Field } from '../ui';
import type { ReplicaStage } from '../../utils/tai/senses/replicaStage';
import { defaultObjectName, keptDeskFor } from '../../utils/tai/objects/objectDesk';
import { setObjectTurnHandler } from '../../utils/tai/objects/objectTurns';

export function KeepControl({ stage }: { stage: ReplicaStage }) {
  const desk = keptDeskFor(stage);
  const s = useSyncExternalStore(stage.subscribe, stage.state, stage.state);
  const d = useSyncExternalStore(desk.subscribe, desk.state, desk.state);
  const rep = s.stage;
  const [typed, setTyped] = useState<{ id: string; name: string } | null>(null);
  if (!rep) return null;
  const kept = d.kept[rep.id], keeping = d.keeping === rep.id, error = d.keepError[rep.id];
  const value = typed?.id === rep.id ? typed.name : kept?.name ?? rep.name ?? defaultObjectName();
  const changed = !!kept && value.trim() !== '' && value.trim() !== kept.name;
  return <span className="kept-keep" data-kept-keep={kept ? 'kept' : keeping ? 'keeping' : 'not-kept'}>
    <Field width="sm" aria-label="Name to keep it under" value={value} onChange={e => setTyped({ id: rep.id, name: e.target.value })} data-kept-name />
    {kept ? <>
      <span className="ui-note" role="status" data-kept-state>Kept</span>
      {rep.shape?.phase === 'ready' && rep.shape.scan && <Button size="sm" disabled={keeping} onClick={() => void desk.keep(rep.id)} data-kept-keep-shape>{keeping ? 'Keeping…' : 'Keep the 3D copy'}</Button>}
      {changed && <Button size="sm" variant="quiet" onClick={() => void desk.rename(rep.id, value).then(r => { if (r.ok) setTyped(null); })} data-kept-rename>Rename</Button>}
    </> : <Button size="sm" disabled={keeping} onClick={() => void desk.keep(rep.id, value)} data-kept-keep-button>{keeping ? 'Keeping…' : 'Keep'}</Button>}
    {error ? <span className="ui-note" role="status" data-kept-error>Not kept: {error}</span> : null}
  </span>;
}

const when = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function KeptObjectsDrawer({ stage, running }: { stage: ReplicaStage; running: boolean }) {
  const desk = keptDeskFor(stage);
  const d = useSyncExternalStore(desk.subscribe, desk.state, desk.state);
  const [open, setOpen] = useState(false), [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false);
  // Spoken object turns reach this stage only while the Desk Lab is running.
  useEffect(() => running ? setObjectTurnHandler(desk.handleTurn) : undefined, [running, desk]);
  useEffect(() => { if (open) void desk.refresh(true); }, [open, desk]);
  const list = d.objects ?? [];
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); } finally { setBusy(false); } };
  return <Surface data-kept-objects aria-labelledby="kept-objects-h">
    <SurfaceHead id="kept-objects-h" level={3} title="Kept objects" help="Objects you kept stay on this Mac until you delete them. Say “show me my …” during a run to bring one back." />
    <Disclosure title="What’s kept on this Mac" hint={d.objects ? `${list.length} kept` : undefined} open={open} onOpenChange={setOpen} data-kept-drawer>
      {d.line && <p className="ui-note" role="status" data-kept-line>{d.line}</p>}
      {d.error && <p className="ui-note" role="status" data-kept-list-error>Couldn’t list kept objects: {d.error}</p>}
      {d.loading && !d.objects && <p className="ui-note">Looking…</p>}
      {d.objects && !list.length && <p className="ui-note" data-kept-empty>Nothing kept yet. Lift a copy and press Keep, or say “keep this object”.</p>}
      {!running && list.length > 0 && <p className="ui-note">Start the camera to put one on the stage.</p>}
      {list.length > 0 && <ul className="kept-objects-list" aria-label="Kept objects">
        {list.map(o => <li key={o.id} className="kept-object" data-kept-object={o.id}>
          {d.thumbs[o.id] ? <img className="kept-object-thumb" src={d.thumbs[o.id]} alt="" draggable={false} /> : <span className="kept-object-thumb" />}
          <span><span className="kept-object-name" data-kept-object-name>{o.name}</span><br /><span className="ui-note">Kept {when(o.keptAt)}</span></span>
          <ButtonRow>
            <Button size="sm" variant="quiet" disabled={!running || busy} onClick={() => void act(() => desk.putBack(o.id))} data-kept-put-back>Put on the stage</Button>
            <Button size="sm" variant="quiet" disabled={busy} aria-label={`Delete ${o.name}`} onClick={() => void act(() => desk.remove(o.id))} data-kept-delete>Delete</Button>
          </ButtonRow>
        </li>)}
      </ul>}
      {list.length > 0 && !confirming && <ButtonRow><Button variant="danger" size="sm" disabled={busy} onClick={() => setConfirming(true)} data-kept-clear>Clear all</Button></ButtonRow>}
      {confirming && <Surface level={2} role="alertdialog" aria-labelledby="kept-clear-h" data-kept-clear-confirm>
        <SurfaceHead id="kept-clear-h" level={4} title={`Delete all ${list.length} kept object${list.length === 1 ? '' : 's'}?`} help="Their pictures and TIA’s notes are removed from this Mac. This can’t be undone." />
        <ButtonRow>
          <Button variant="danger" size="sm" disabled={busy} onClick={() => void act(async () => { await desk.clearAll(); setConfirming(false); })} data-kept-clear-yes>Delete all</Button>
          <Button variant="quiet" size="sm" disabled={busy} onClick={() => setConfirming(false)} data-kept-clear-no>Cancel</Button>
        </ButtonRow>
      </Surface>}
    </Disclosure>
  </Surface>;
}

/** What the host passes to the Desk Lab so it can keep objects. */
export const KEPT_OBJECT_SLOTS = {
  keepSlot: (stage: ReplicaStage) => <KeepControl stage={stage} />,
  drawerSlot: (stage: ReplicaStage, running: boolean) => <KeptObjectsDrawer stage={stage} running={running} />,
};
