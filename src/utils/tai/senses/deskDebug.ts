// ── senses/deskDebug.ts (v6.8.7.3 Desk Lab rework, D9) — "Save what the Desk Lab saw" ──
//
// One debug snapshot: the picture as the page shows it, with the work area, every object's outline and number drawn on
// it; beside it desk memory's own view at analysis size (its brightness grid, and each cell: calm, changed, hand near,
// not learned) and the last foreground-instance grid Apple's mask made; and the numbers. The launcher keeps it in
// .locai/tai/desk-debug/ on this Mac (at most 20, a Clear button): never in git, never sent anywhere.
import type { DeskObject } from './deskObjects';
import type { DeskSnapshot } from './deskProtocol';
import type { DeskWatchState } from './deskWatch';

const bytes = (b64?: string) => { if (!b64) return null; const bin = atob(b64), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
const CELL_COLOURS: Record<number, [number, number, number, number]> = { 1: [60, 200, 120, 60], 2: [255, 80, 60, 190], 3: [80, 150, 255, 150], 4: [160, 160, 160, 150] };
const INSTANCE_COLOURS: Array<[number, number, number]> = [[0, 0, 0], [255, 180, 60], [90, 200, 255], [190, 120, 255], [120, 230, 120], [255, 110, 150]];

/** The numbers a snapshot keeps (no picture, no name). */
export function snapshotNumbers(snap: DeskSnapshot, watch: DeskWatchState, extra: Record<string, number | boolean | string | null> = {}) {
  const { brightness: _b, cells: _c, labels: _l, ...numbers } = snap;
  return { savedAt: new Date().toISOString(), ...numbers, ...extra, selected: watch.selected, memory: watch.memory, referenceNoise: watch.noise,
    objects: watch.objects.map((o: DeskObject) => ({ number: o.number, state: o.state, agreement: o.agreement, instanceScore: o.instanceScore, outlineShare: o.share, dashed: o.dashed, picture: o.picture, signals: o.signals, box: o.box, outline: o.outline })) };
}

/** Draw the snapshot as one PNG (base64, no data: prefix), or null where there is no canvas. `picture`: the page's
 *  video or preview; `toPicture`: an analysed-frame point on that picture (not mirrored). */
export function composeSnapshot(o: { picture: CanvasImageSource | null; pictureAspect: number; snap: DeskSnapshot; watch: DeskWatchState; toPicture: (x: number, y: number) => [number, number] }): string | null {
  if (typeof document === 'undefined') return null;
  const W = 960, H = Math.round(W / (o.pictureAspect || 16 / 9)), gw = o.snap.w ?? 0, gh = o.snap.h ?? 0, panelH = gw ? Math.round((W / 3) * gh / gw) : 0;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H + panelH + 28;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  try { if (o.picture) ctx.drawImage(o.picture, 0, 0, W, H); } catch { /* a picture that can't be drawn leaves the overlays on black */ }
  const at = (x: number, y: number): [number, number] => { const [px, py] = o.toPicture(x, y); return [px * W, py * H]; };
  const poly = (pts: ReadonlyArray<readonly [number, number]>) => { ctx.beginPath(); pts.forEach((p, i) => { const [x, y] = at(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); };
  if (o.watch.corners) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); poly(o.watch.corners); ctx.stroke(); }
  ctx.font = 'bold 16px system-ui, sans-serif';
  for (const obj of o.watch.objects) {
    if (obj.state !== 'resting') continue;
    ctx.setLineDash(obj.dashed ? [6, 5] : []); ctx.lineWidth = obj.number === o.watch.selected ? 4 : 2; ctx.strokeStyle = obj.number === o.watch.selected ? '#ffd24a' : '#4ad6ff';
    poly(obj.outline); ctx.stroke();
    const [x, y] = at(obj.box.x, obj.box.y);
    ctx.setLineDash([]); ctx.fillStyle = '#000'; ctx.fillRect(x, y - 20, 26, 20); ctx.fillStyle = '#fff'; ctx.fillText(String(obj.number), x + 7, y - 5);
  }
  ctx.setLineDash([]);
  // desk memory's own view, at analysis size
  const panel = (index: number, title: string, paint: (img: ImageData) => void, w: number, h: number) => {
    if (!w || !h) return;
    const small = document.createElement('canvas'); small.width = w; small.height = h;
    const sctx = small.getContext('2d'); if (!sctx) return;
    const img = sctx.createImageData(w, h); paint(img); sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(small, index * W / 3, H + 28, W / 3, panelH);
    ctx.fillStyle = '#fff'; ctx.font = '13px system-ui, sans-serif'; ctx.fillText(title, index * W / 3 + 6, H + 19);
  };
  const luma = bytes(o.snap.brightness), cells = bytes(o.snap.cells), labels = bytes(o.snap.labels), cols = o.snap.cols ?? 0, rows = o.snap.rows ?? 0;
  if (luma && gw && gh) panel(0, 'What desk memory sees (brightness)', img => { for (let i = 0; i < gw * gh; i++) { const v = luma[i] ?? 0; img.data.set([v, v, v, 255], i * 4); } }, gw, gh);
  if (luma && cells && gw && gh && cols) panel(1, 'Cells: green calm · red changed · blue hand · grey not learned', img => {
    const cell = Math.floor(gw / cols);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const v = (luma[y * gw + x] ?? 0) * 0.6, c = CELL_COLOURS[cells[Math.min(rows - 1, Math.floor(y / cell)) * cols + Math.min(cols - 1, Math.floor(x / cell))] ?? 0];
      const a = c ? c[3] / 255 : 0;
      img.data.set([v * (1 - a) + (c ? c[0] * a : 0), v * (1 - a) + (c ? c[1] * a : 0), v * (1 - a) + (c ? c[2] * a : 0), 255], (y * gw + x) * 4);
    }
  }, gw, gh);
  const lw = o.snap.labelsWidth ?? 0, lh = o.snap.labelsHeight ?? 0;
  if (labels && lw && lh) panel(2, 'Apple’s foreground instances (last part looked at)', img => { for (let i = 0; i < lw * lh; i++) { const c = INSTANCE_COLOURS[(labels[i] ?? 0) % INSTANCE_COLOURS.length]!; img.data.set([c[0], c[1], c[2], 255], i * 4); } }, lw, lh);
  try { return canvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, ''); } catch { return null; }
}
