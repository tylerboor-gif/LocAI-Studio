// ── desklab/ShapeLayer.tsx (v6.8.8.1 Gate D, D1) — a 3D copy drawn where its copy sits on the stage ──
// Mounted inside the copy's own box (ReplicaLayer `.replica`), so it moves, stretches, enlarges, shelves and comes back
// with the copy: grab, two-hand resize, shelf, shove and dismiss act on it unchanged. The photo copy hides under it only
// once the 3D copy is drawn; if it can't be drawn (no WebGL, a file that won't load) the photo stays and one line says so.
// It reads the copy's orientation (replicaStage) and never writes it. While shown it records the frame rate beside the
// hand tracker's rate (`desk-shape`, numbers only), so a 3D copy that slows the page is seen.
import { useEffect, useRef } from 'react';
import { MEASURE_GAUSSIANS, ShapeView, syntheticPly } from '../../utils/tai/senses/shapeView';
import { shapeBytes } from '../../utils/tai/senses/deskScan';
import { canvasBox, photoAlphaBox, plyFacts, shapeFrame } from '../../utils/tai/senses/shapeFit';
import { shownSide, type Replica } from '../../utils/tai/senses/replicaStage';
import { setShapeReadout, shapeFailedLine } from './shapeReadout';

export const SHAPE_FPS_EVERY_MS = 5000, READOUT_EVERY_MS = 1000;
export { SHAPE_DRAW_FAILED } from './shapeReadout';

export interface ShapeCanvasProps { rep: Replica; width: number;
  /** measuring only (the Desk Lab's measuring switch): draw MEASURE_GAUSSIANS made here instead of the scan, for the frame rate */ measure?: boolean;
  /** the 3D copy is drawn (true) or could not be (false: the photo stays) */ onShown: (shown: boolean, why?: string) => void;
  record?: (metrics: Record<string, number | boolean>) => void; trackerFps?: () => number }

export function ShapeCanvas({ rep, width, onShown, record, trackerFps, measure = false }: ShapeCanvasProps) {
  const canvas = useRef<HTMLCanvasElement | null>(null), view = useRef<ShapeView | null>(null);
  const sh = rep.shape?.phase === 'ready' ? rep.shape : null, key = sh ? (measure ? `measure:${MEASURE_GAUSSIANS}` : sh.kept ? `kept:${sh.kept}` : `scan:${sh.scan}`) : '';
  const shownRef = useRef(onShown); shownRef.current = onShown;
  const recordRef = useRef(record); recordRef.current = record;
  const trackerRef = useRef(trackerFps); trackerRef.current = trackerFps;
  useEffect(() => {
    const c = canvas.current;
    if (!sh || !c) return;
    const v = new ShapeView(c), ac = new AbortController();
    view.current = v;
    let timer: ReturnType<typeof setInterval> | null = null, tick: ReturnType<typeof setInterval> | null = null;
    void (async () => {
      try {
        const bytes = measure ? syntheticPly(MEASURE_GAUSSIANS) : await shapeBytes({ scan: sh.scan, kept: sh.kept }, ac.signal);
        // re-check: drawn through SHARP's own camera, over the window of its picture that the photo copy shows (shapeFit.ts)
        const facts = plyFacts(bytes), side = shownSide(rep);
        const frame = facts ? shapeFrame(facts, await photoAlphaBox(side.dataUri), side.width / Math.max(1, side.height)) : null;
        if (ac.signal.aborted) return;
        if (frame) Object.assign(c.style, canvasBox(frame.margin));
        const info = await v.show(bytes, sh.orientation, frame);
        if (ac.signal.aborted) return;
        shownRef.current(true);
        recordRef.current?.({ shown: true, measure, gaussians: info.gaussians, loadMs: info.loadMs, bytes: bytes.byteLength, fps: -1, trackerFps: trackerRef.current?.() ?? -1, fitted: !!frame });
        tick = setInterval(() => setShapeReadout({ gaussians: info.gaussians, fps: v.fps(), trackerFps: Math.round(trackerRef.current?.() ?? -1), measure }), READOUT_EVERY_MS);
        timer = setInterval(() => recordRef.current?.({ shown: true, measure, gaussians: info.gaussians, loadMs: -1, bytes: bytes.byteLength, fps: v.fps(), trackerFps: trackerRef.current?.() ?? -1 }), SHAPE_FPS_EVERY_MS);
      } catch (e) {
        if (ac.signal.aborted) return;
        shownRef.current(false, shapeFailedLine(e));
        recordRef.current?.({ shown: false, gaussians: -1, loadMs: -1, bytes: -1, fps: -1, trackerFps: -1, noWebgl: /webgl/i.test(String((e as Error)?.message ?? e)) });
      }
    })();
    return () => { ac.abort(); if (timer) clearInterval(timer); if (tick) clearInterval(tick); setShapeReadout(null); v.dispose(); if (view.current === v) view.current = null; };
    // a new file (scanned again, or kept) is a new view; orientation and size changes are not
  }, [key]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (sh) view.current?.orient(sh.orientation); }, [sh?.orientation]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { view.current?.resize(); }, [width]);
  if (!sh) return null;
  return <canvas ref={canvas} className="replica-shape" aria-hidden="true" data-replica-shape={key} />;
}
