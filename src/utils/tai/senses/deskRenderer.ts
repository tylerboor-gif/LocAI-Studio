// ── senses/deskRenderer.ts (v6.8.7.3 D6) — draws the Desk Lab's stage outside React ──
//
// One requestAnimationFrame loop while a run is on and a stage is mounted. The browser's <video> shows itself; this draws
// the hand skeleton on a <canvas> laid over it, from HandSmoother (so it glides between analysis frames), mapped from
// the analysed frame's shape onto the picture's (pictureMap). In the fallback it first draws Senses' preview picture.
// The stage's shape (CSS aspect-ratio) is set here on the element, never through React state. Mirroring is a CSS flip
// of the whole stage, so video, preview and skeleton flip together and Vision's frames are never changed.
import { HAND_BONES, JOINT_NAMES } from './deskLab';
import { pictureMap, type HandSmoother } from './deskTracker';
import type { PictureSource } from './deskPicture';

export interface DeskStageElements { stage: HTMLElement | null; video: HTMLVideoElement | null; canvas: HTMLCanvasElement | null }
type Raf = (cb: (t: number) => void) => number;
export class DeskRenderer {
  private els: DeskStageElements = { stage: null, video: null, canvas: null };
  private handle: number | null = null;
  private on = false;
  private aspect = '';
  private sourceAspect = 16 / 9;
  framesDrawn = 0;
  private pictureAspect = 16 / 9;
  constructor(private o: { smoother: HandSmoother; picture: () => PictureSource; now?: () => number; raf?: Raf; cancelRaf?: (h: number) => void;
    /** v6.8.7.3 Desk Lab rework D6: the small hand cursor, in frame coordinates as analysed (not mirrored) */ cursor?: () => { x: number; y: number; shape: 'open' | 'closed' | 'other' } | null }) {}
  /** A point of the analysed frame (0–1) on the picture as laid out on the stage (not mirrored), and back. */
  frameToPicture(x: number, y: number): [number, number] { return pictureMap(this.sourceAspect, this.pictureAspect)(x, y); }
  pictureToFrame(x: number, y: number): [number, number] { return pictureMap(this.pictureAspect, this.sourceAspect)(x, y); }
  private raf(): Raf { return this.o.raf ?? (globalThis.requestAnimationFrame?.bind(globalThis) as Raf | undefined) ?? (cb => setTimeout(() => cb(Date.now()), 16) as unknown as number); }
  private cancel(h: number) { (this.o.cancelRaf ?? globalThis.cancelAnimationFrame?.bind(globalThis) ?? ((x: number) => clearTimeout(x as unknown as ReturnType<typeof setTimeout>)))(h); }
  attach(els: DeskStageElements) { this.els = els; this.aspect = ''; this.loop(); }
  detach(stage: HTMLElement | null) { if (this.els.stage === stage) this.els = { stage: null, video: null, canvas: null }; }
  get stage() { return this.els.stage; }
  /** The analysed frame's shape (Senses' sourceWidth / sourceHeight). */
  setSourceAspect(a: number) { if (a > 0 && Number.isFinite(a)) this.sourceAspect = a; }
  start() { this.on = true; this.loop(); }
  stop() { this.on = false; if (this.handle !== null) this.cancel(this.handle); this.handle = null; this.draw((this.o.now ?? Date.now)(), true); }
  private loop() {
    if (!this.on || this.handle !== null || !this.els.canvas) return;
    // Keeps going only while there is a 2D surface to draw on (a DOM without canvas support stops the loop).
    const tick = () => { this.handle = null; if (!this.on || !this.els.canvas) return; if (this.draw((this.o.now ?? Date.now)())) this.handle = this.raf()(tick); };
    this.handle = this.raf()(tick);
  }
  /** One frame (public for tests). `blank` clears the overlay. False when there is nothing to draw on. */
  draw(now: number, blank = false): boolean {
    const { stage, video, canvas } = this.els;
    const src = this.o.picture();
    const pictureAspect = src.aspect ?? this.sourceAspect;
    this.pictureAspect = pictureAspect;
    const ar = `${Math.round(pictureAspect * 1000)} / 1000`;
    if (stage && ar !== this.aspect) { stage.style.aspectRatio = ar; this.aspect = ar; }
    if (video && video.hidden !== !src.video) video.hidden = !src.video;
    const ctx = canvas?.getContext?.('2d');
    const hands = blank ? [] : this.o.smoother.step(now);
    if (!canvas || !ctx) return false;
    const cw = Math.max(1, Math.round((canvas.clientWidth || 640) * (globalThis.devicePixelRatio || 1))), ch = Math.max(1, Math.round(cw / pictureAspect));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    ctx.clearRect(0, 0, cw, ch);
    if (blank) return true;
    if (src.bitmap) ctx.drawImage(src.bitmap as CanvasImageSource, 0, 0, cw, ch);
    const map = pictureMap(this.sourceAspect, pictureAspect), scale = cw / 640;
    for (const h of hands) {
      const p = (n: (typeof JOINT_NAMES)[number]) => { const j = h.joints[n]; if (!j) return null; const [x, y] = map(j[0], j[1]); return [x * cw, y * ch, j[2]] as const; };
      ctx.globalAlpha = h.alpha;
      ctx.lineWidth = 2 * Math.max(1, scale); ctx.strokeStyle = h.chirality === 'left' ? '#7cc4ff' : '#ffb86b';
      for (const [a, b] of HAND_BONES) { const pa = p(a), pb = p(b); if (pa && pb) { ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke(); } }
      for (const n of JOINT_NAMES) { const pj = p(n); if (!pj) continue; ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.65 * pj[2]})`; ctx.beginPath(); ctx.arc(pj[0], pj[1], 3.5 * Math.max(1, scale), 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    const c = this.o.cursor?.();
    if (c) {
      const [x, y] = map(c.x, c.y), r = (c.shape === 'closed' ? 7 : 10) * Math.max(1, scale);
      ctx.lineWidth = 2.5 * Math.max(1, scale); ctx.strokeStyle = '#ffffff'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(x * cw, y * ch, r, 0, Math.PI * 2);
      if (c.shape === 'closed') ctx.fill(); else ctx.stroke();
    }
    this.framesDrawn++;
    return true;
  }
}
