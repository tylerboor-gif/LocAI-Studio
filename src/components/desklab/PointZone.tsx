// ── desklab/PointZone.tsx (v6.8.8.1 Gates C and D) — a control on the preview that a pointing finger works ──
// `usePointZone` measures one element against the Desk Lab's overlay (`data-desk-overlay`, the stage as shown) after each
// render and registers it with the run's PointZones (senses/pointZones.ts); it is removed when the element goes.
// `HoldRing`: the ring that fills while a finger holds a `hold` zone, drawn with the outline ring's own animation
// (`desk-ring`, the same as Lift's), so pointing at Scan looks and times like pointing to lift.
import { useEffect, useLayoutEffect, useSyncExternalStore, type CSSProperties, type RefObject } from 'react';
import type { PointZone, PointZones } from '../../utils/tai/senses/pointZones';

export function usePointZone(zones: PointZones | null | undefined, id: string, ref: RefObject<HTMLElement | null>, zone: Omit<PointZone, 'rect'> | null) {
  useLayoutEffect(() => {
    if (!zones) return;
    const el = ref.current, overlay = el?.closest('[data-desk-overlay]');
    if (!zone || !el || !overlay) { zones.setZone(id, null); return; }
    const a = el.getBoundingClientRect(), b = overlay.getBoundingClientRect();
    if (!(b.width > 0 && b.height > 0 && a.width > 0 && a.height > 0)) { zones.setZone(id, null); return; }
    zones.setZone(id, { ...zone, rect: { x: (a.left - b.left) / b.width, y: (a.top - b.top) / b.height, w: a.width / b.width, h: a.height / b.height } });
  });
  useEffect(() => () => { zones?.setZone(id, null); }, [zones, id]);
}

/** Which zone a finger is on now (`engaged` for a slide), or null. Re-renders only when that changes. */
export function useActiveZone(zones: PointZones | null | undefined) {
  const none = () => null;
  return useSyncExternalStore(zones ? zones.subscribe : () => () => {}, zones ? () => zones.state().active : none, zones ? () => zones.state().active : none);
}

export function HoldRing({ zones, id }: { zones: PointZones | null | undefined; id: string }) {
  const a = useActiveZone(zones);
  if (!a || a.id !== id || a.kind !== 'hold') return null;
  return <svg className="desk-chip-ring" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" data-desk-chip-ring={id}>
    <rect key={a.since} className="desk-ring" x="2" y="2" width="96" height="96" rx="12" pathLength={100} style={{ animationDuration: `${a.holdMs}ms` } as CSSProperties} />
  </svg>;
}
