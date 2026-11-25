/* ── TAI event horizon V4 — the mini TAI ring ───────────────────────────────
 *
 * The dock floats over panels (fixed, z-index 55), so anything drawn in a
 * backdrop layer would be hidden by — or seen through — the panel beneath it.
 * Mini TAI's ring is therefore a small element INSIDE the dock: a 2D sprite
 * (≈ 300 px, drawn on size/theme/state changes only) whose breath is a Web
 * Animation on opacity, and which flashes on real playback marks. It never
 * lenses anything.
 */
import { horizon, subscribeHorizon, subscribeMarks, ringTint, ambientHot, liveMicMarker, GEOMETRY, STATE_PROFILES, VISION_PROFILES, LENS_TIGHTEN, lookMorph } from './horizonBus';

/** v6.8.8.1 re-check (Ty, 11-24: "Mini TIA's orb itself morphs"): the Mini ring takes the full horizon's box in a
 *  screen look (horizonBus lookMorph). The ring's distance at a point, in horizon radii (1 is on the ring), with the shader's own morph:
 *  vr = 1 + mix(vr − 1, boxDistance, morph), the box half 0.97 × 0.58 with corners rounded by 0.12. */
export function ringDistance(dx: number, dy: number, rh: number, morph: number): number {
  const vr = Math.hypot(dx, dy) / rh;
  if (!(morph > 0)) return vr;
  const bx = Math.abs(dx / rh) - 0.97, by = Math.abs(dy / rh) - 0.58;
  const box = Math.hypot(Math.max(bx, 0), Math.max(by, 0)) + Math.min(Math.max(bx, by), 0) - 0.12;
  return 1 + (vr - 1) + (box - (vr - 1)) * Math.min(1, morph);
}
/** One step of the morph toward its target (a few redraws of the sprite, ~40 ms apart). */
export const MORPH_STEP = 0.25, MORPH_STEP_MS = 40;
export const morphToward = (from: number, to: number) => Math.abs(to - from) <= MORPH_STEP ? to : from + Math.sign(to - from) * MORPH_STEP;

export class DockRing {
  private wrap = document.createElement('div');
  private base = document.createElement('canvas');
  private flash = document.createElement('canvas');
  private breath: Animation | null = null;
  private fade: Animation | null = null;
  private pulse: Animation | null = null;
  private observer: ResizeObserver | null = null;
  private visibility = () => this.sync();
  private key = ''; private animKey = ''; private visible = false;
  private morph = 0; private morphTimer: ReturnType<typeof setTimeout> | null = null;
  private unsub: Array<() => void> = [];

  constructor(private container: HTMLElement) {
    this.wrap.className = 'tai-hz-dock-ring';
    this.wrap.setAttribute('aria-hidden', 'true');
    this.flash.style.opacity = '0';
    this.wrap.append(this.base, this.flash);
    this.wrap.style.opacity = '0';
    container.prepend(this.wrap);
    this.unsub.push(subscribeHorizon(() => this.sync()), subscribeMarks(s => this.onMark(s)));
    this.observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.sync());
    this.observer?.observe(container);
    document.addEventListener('visibilitychange', this.visibility);
    this.sync();
  }

  private sync(): void {
    const st = horizon.state;
    if (document.hidden) {
      if (this.breath?.playState === 'running') this.breath.pause();
      if (this.fade?.playState === 'running') this.fade.pause();
      this.pulse?.cancel(); return;
    }
    const want = st.settings.enabled && st.settings.opacity > 0 && st.settings.intensity > 0 && st.mode === 'minimized' && !horizon.transitioning;
    if (want !== this.visible) {
      this.visible = want;
      this.fade?.cancel(); this.wrap.style.opacity = want ? '1' : '0';
      this.fade = this.wrap.animate?.([{ opacity: want ? 0 : 1 }, { opacity: want ? 1 : 0 }],
        { duration: st.reduced ? 0 : want ? 320 : 120, easing: 'ease-out' }) ?? null;
    } else if (this.fade?.playState === 'paused') {
      // Resume a background-paused transition only; finished one-shot fades must stay finished.
      this.fade.play();
    }
    if (!want) { this.breath?.cancel(); this.breath = null; this.animKey = ''; return; }
    if (!st.reduced && this.breath?.playState === 'paused') this.breath.play();
    const a = horizon.anchor(); const box = this.container.getBoundingClientRect();
    if (!a || !box.width) return;
    const Rh = a.radius * GEOMETRY.horizonToShell * st.settings.size;
    const size = Math.ceil(Rh * 2.4);
    Object.assign(this.wrap.style, { left: `${a.x - box.left - size / 2}px`, top: `${a.y - box.top - size / 2}px`, width: `${size}px`, height: `${size}px` });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // re-check: a screen look (a scan) morphs her ring into the box, in a few steps (at once with reduced motion)
    const morphTo = lookMorph(st.visionKind, st.visionStage);
    if (this.morph !== morphTo) {
      this.morph = st.reduced ? morphTo : morphToward(this.morph, morphTo);
      if (this.morph !== morphTo && !this.morphTimer) this.morphTimer = setTimeout(() => { this.morphTimer = null; this.sync(); }, MORPH_STEP_MS);
    }
    const key = [size, dpr, st.dark, st.state, st.micOn, st.visionKind, st.visionStage, this.morph, st.settings.ring, st.settings.depth, st.settings.blackPoint, st.settings.opacity, st.settings.intensity].join('|');
    if (key !== this.key) { this.draw(size, dpr, Rh); this.key = key; }
    const ak = `${st.state}|${st.reduced}`;
    if (ak !== this.animKey) {
      this.animKey = ak; this.breath?.cancel(); this.breath = null;
      const p = STATE_PROFILES[st.state];
      if (!st.reduced && this.base.animate) this.breath = this.base.animate([{ opacity: 1 }, { opacity: 0.86 }, { opacity: 1 }], { duration: p.breathMs, iterations: Infinity, easing: 'ease-in-out' });
    }
  }

  private draw(size: number, dpr: number, Rh: number): void {
    const st = horizon.state, W = Math.round(size * dpr), c = W / 2, rh = Rh * dpr;
    const tint = ringTint(st.state, st.micOn), hot = ambientHot(st.state, st.micOn), mic = liveMicMarker(st.state, st.micOn);
    // v6.8.5.3 Gate E reissue (E): a hot ambient microphone turns the Mini's ring a restrained red (the core stays calm).
    const col = hot ? (st.dark ? [1.0, 0.30, 0.32] : [0.86, 0.16, 0.20]) : st.dark ? [0.86 * tint[0], 0.89 * tint[1], tint[2]] : [0.62 * tint[0], 0.76 * tint[1], tint[2]];
    const w = 0.02 * STATE_PROFILES[st.state].ringWidth;
    for (const [cv, gain] of [[this.base, 0.8], [this.flash, 1.6]] as const) {
      cv.width = cv.height = W; cv.style.width = cv.style.height = `${size}px`;
      let ctx: CanvasRenderingContext2D | null; try { ctx = cv.getContext('2d'); } catch { continue; } if (!ctx) continue;
      const img = ctx.createImageData(W, W);
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - c, dy = y + 0.5 - c, vr = ringDistance(dx, dy, rh, this.morph);
        if (vr > 1.2) continue;
        // Local soft gravitational depth behind the restored neural structure. No rectangular fill.
        if (cv === this.base && vr < 0.98) {
          const t = Math.max(0, Math.min(1, (vr - 0.70) / 0.28));
          const alpha = st.settings.depth * (0.45 + 0.55 * st.settings.blackPoint) * st.settings.opacity * Math.min(1, st.settings.intensity) * 0.95 * (1 - t*t*(3-2*t));
          const o = (y * W + x) * 4;
          img.data[o]=1*(1-st.settings.blackPoint);img.data[o+1]=1*(1-st.settings.blackPoint);img.data[o+2]=4*(1-st.settings.blackPoint);img.data[o+3]=alpha*255;
        }
        if (vr < 0.85) continue;
        const a1 = (vr - 1) / w, a2 = (vr - 1.03) / (w * 0.6), a3 = (vr - 1) / (w * 4);
        const beam = 0.55 + 0.45 * Math.cos(Math.atan2(dy, dx) + 0.6);
        const al = Math.min(1, (Math.exp(-a1 * a1) + 0.4 * Math.exp(-a2 * a2) + 0.25 * Math.exp(-a3 * a3)) * (0.45 + 0.55 * beam) * gain * st.settings.ring * st.settings.opacity * Math.min(1, st.settings.intensity));
        const o = (y * W + x) * 4;
        if (al <= 0.001) continue;
        const behind = img.data[o + 3] / 255, alpha = al + behind * (1 - al);
        for (let channel=0;channel<3;channel++) img.data[o+channel]=(col[channel]*al + img.data[o+channel]/255*behind*(1-al))/alpha*255;
        img.data[o + 3] = alpha * 255;
      }
      ctx.putImageData(img, 0, 0);
      if (cv === this.base && (hot || mic)) {
        // …with one clear red dot ON the ring at 12 o'clock while the ambient microphone is capturing.
        ctx.save(); ctx.globalAlpha = st.settings.opacity; ctx.fillStyle = st.dark ? '#ff4d52' : '#db2a33';
        ctx.beginPath(); ctx.arc(c, c - rh, Math.max(3 * dpr, rh * 0.06), 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      // Same sight state, drawn once into the EXISTING sprite on a state change. No extra canvas or animation loop.
      const vp = VISION_PROFILES[st.visionStage];
      if (cv === this.base && st.visionKind && (vp.aperture || vp.frame)) {
        ctx.save(); ctx.globalAlpha = st.settings.opacity;
        ctx.strokeStyle = st.visionKind === 'camera' ? '#62bd9a' : st.visionKind === 'desk' ? '#e0a050' : '#ce7bce';
        ctx.lineWidth = Math.max(1, dpr);
        if (st.visionKind === 'camera') {
          // v6.8.5.3 Gate E: TIA is the lens — a tightened, crisp ring, never blades over the core. Reissue: the same bold
          // optics as the full horizon, in the ring's inner edge only — a focus scale (every 5th tick long), a fixed index
          // at 12 o'clock and six iris-blade edges in the rim band. The sensor tally shows only during the native request.
          ctx.globalAlpha *= vp.aperture;
          const R = rh * (1 - LENS_TIGHTEN);
          ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = st.dark ? '#d9f5ea' : '#1f5e4c';
          const rack = st.visionStage === 'requested' || st.visionStage === 'selecting' ? 0.06 : 0;   // racked until the still is taken
          for (let i = 0; i < 60; i++) {
            const a = i / 60 * Math.PI * 2 + rack - Math.PI / 2, major = i % 5 === 0, r0 = R * (major ? 0.865 : 0.915), r1 = R * 0.962;
            ctx.globalAlpha = st.settings.opacity * vp.aperture * (major ? 0.95 : 0.6); ctx.lineWidth = Math.max(1, dpr) * (major ? 1.3 : 0.9);
            ctx.beginPath(); ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); ctx.stroke();
          }
          ctx.globalAlpha = st.settings.opacity * vp.aperture; ctx.fillStyle = st.dark ? '#ffffff' : '#123c31';
          ctx.beginPath(); ctx.moveTo(c, c - R * 0.872); ctx.lineTo(c - R * 0.02, c - R * 0.835); ctx.lineTo(c + R * 0.02, c - R * 0.835); ctx.closePath(); ctx.fill();
          ctx.globalAlpha = st.settings.opacity * vp.aperture * 0.55; ctx.lineWidth = Math.max(1, dpr);
          const rA = R * 0.80, rOut = R * 0.85, len = Math.sqrt(rOut * rOut - rA * rA);
          for (let i = 0; i < 6; i++) {
            const th = i * Math.PI / 3 + 0.32, nx = Math.cos(th), ny = Math.sin(th), tx = -ny, ty = nx;
            ctx.beginPath(); ctx.moveTo(c + nx * rA, c + ny * rA); ctx.lineTo(c + nx * rA + tx * len, c + ny * rA + ty * len); ctx.stroke();
          }
          ctx.globalAlpha = st.settings.opacity;
          if (st.visionStage === 'capturing') { ctx.fillStyle = '#40de84'; ctx.beginPath(); ctx.arc(c, c - rh * .94, 2 * dpr, 0, Math.PI * 2); ctx.fill(); }
        } else if (st.visionKind === 'desk') {
          // v6.8.6.6 — the desk: a tabletop in perspective with round object markers once Qwen examines it.
          ctx.globalAlpha *= vp.frame;
          ctx.beginPath(); ctx.moveTo(c - rh * .62, c - rh * .40); ctx.lineTo(c + rh * .62, c - rh * .40); ctx.lineTo(c + rh * .92, c + rh * .44); ctx.lineTo(c - rh * .92, c + rh * .44); ctx.closePath(); ctx.stroke();
          if (st.visionStage === 'examining' || st.visionStage === 'responding') {
            ctx.globalAlpha *= .55;
            for (const [x, y, r] of [[-.42, -.18, .13], [.12, -.20, .16], [-.20, .18, .17], [.42, .20, .14]] as const) { ctx.beginPath(); ctx.ellipse(c + rh * x, c + rh * y, rh * r, rh * r * .62, 0, 0, Math.PI * 2); ctx.stroke(); }
          }
        } else {
          ctx.globalAlpha *= vp.frame;
          ctx.beginPath(); ctx.roundRect(c - rh * .88, c - rh * .56, rh * 1.76, rh * 1.12, rh * .10); ctx.stroke();
          if (st.visionStage === 'examining' || st.visionStage === 'responding') {
            ctx.globalAlpha *= .55;
            ctx.strokeRect(c - rh * .74, c - rh * .40, rh * .26, rh * .76);
            ctx.strokeRect(c - rh * .36, c - rh * .40, rh * .95, rh * .30);
            ctx.strokeRect(c - rh * .36, c, rh * .95, rh * .36);
          }
        }
        ctx.restore();
      }
    }
  }

  private onMark(s: number): void {
    if (!this.visible || document.hidden || horizon.state.reduced) return;
    this.pulse?.cancel(); this.pulse = this.flash.animate?.([{ opacity: 0 }, { opacity: Math.min(0.7, 0.25 + 0.45 * s), offset: 0.25 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' }) ?? null;
  }

  dispose(): void { if (this.morphTimer) clearTimeout(this.morphTimer); this.morphTimer = null; for (const u of this.unsub) u(); this.breath?.cancel(); this.fade?.cancel(); this.pulse?.cancel(); this.observer?.disconnect(); document.removeEventListener('visibilitychange', this.visibility); this.wrap.remove(); }
}
