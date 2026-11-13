// ── senses/deskPicture.ts (v6.8.7.3 D6) — what the Desk Lab shows: the browser's own live video, or Senses' preview ──
//
// The picture and the analysis are separate. The page opens the chosen camera itself (getUserMedia → <video>), and LocAI
// Senses sends only hand joints. The page's camera ids differ from Senses' (`deviceId` vs `uniqueID`), so the two are
// matched by name; Ty can pick the page's camera himself, and when nothing matches the page says so plainly.
// Fallback, decided at run time and never assumed: when the page can't open the camera (no permission, not found, busy),
// or its video ends, goes black or stops delivering frames while Senses is tracking, the Desk Lab asks Senses for a
// preview instead (`preview: true`): one low-quality JPEG overwritten in place on the Mac, fetched here as raw bytes
// (nativeDeskPreview) and decoded with createImageBitmap. Nothing is saved; nothing leaves the Mac.
import { nativeDeskPreview } from '../nativeClient';
import type { DeskPictureReason, DeskPictureStatus } from './deskTracker';

/* ── matching cameras by name ── */
export interface PageCamera { deviceId: string; label: string }
/** Lower case, without the USB id Chrome appends ("(046d:0825)"), "(Built-in)" and punctuation. */
export function normaliseCameraLabel(label: string): string {
  return label.toLowerCase().replace(/\([0-9a-f]{4}:[0-9a-f]{4}\)/g, ' ').replace(/\((built-in|built in|virtual)\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}
export type CameraMatch = { deviceId: string; label: string; how: 'chosen' | 'exact' | 'name' };
/** The page camera for Senses' camera `sensesLabel`, or null. Never an arbitrary camera: an owner's choice that is still
 *  connected wins, then the same label, then the same name once normalised, then the one camera whose name contains the
 *  other (only when exactly one does). */
export function matchPageCamera(sensesLabel: string, cams: readonly PageCamera[], chosen?: string | null): CameraMatch | null {
  const listed = cams.filter(c => c.deviceId && c.label);
  if (chosen) { const c = listed.find(x => x.deviceId === chosen); if (c) return { ...c, how: 'chosen' }; }
  const want = sensesLabel.trim().toLowerCase();
  const exact = listed.filter(c => c.label.trim().toLowerCase() === want);
  if (exact.length === 1) return { ...exact[0], how: 'exact' };
  const n = normaliseCameraLabel(sensesLabel);
  if (!n) return null;
  const same = listed.filter(c => normaliseCameraLabel(c.label) === n);
  if (same.length === 1) return { ...same[0], how: 'name' };
  const near = listed.filter(c => { const m = normaliseCameraLabel(c.label); return !!m && (m.includes(n) || n.includes(m)); });
  return near.length === 1 ? { ...near[0], how: 'name' } : null;
}

/* ── when to fall back ── */
export interface VideoHealth { error: DeskPictureReason | null; trackEnded: boolean; darkSamples: number; framesLast2s: number | null; liveForMs: number; sensesTracking: boolean }
export const DARK_SAMPLES = 3;
/** Is the page's own video still a usable picture? Pure: `null` means yes, otherwise why not. A black or frozen picture
 *  counts only while Senses is delivering frames (the camera is running; the page just isn't getting it). */
export function pictureFailure(h: VideoHealth): DeskPictureReason | null {
  if (h.error) return h.error;
  if (h.trackEnded) return 'ended';
  if (!h.sensesTracking) return null;
  if (h.darkSamples >= DARK_SAMPLES) return 'black';
  if (h.framesLast2s === 0 && h.liveForMs >= 2500) return 'stalled';
  return null;
}
/** What getUserMedia's error means. */
export function reasonForMediaError(e: unknown): DeskPictureReason {
  const name = (e as { name?: string })?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'not-found';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'error';
}
export const PICTURE_WORDS: Record<DeskPictureReason, string> = {
  'no-browser-camera': 'This browser can’t show the camera itself, so LocAI Senses is sending the picture.',
  denied: 'The browser isn’t allowed to use the camera, so LocAI Senses is sending the picture.',
  'not-found': 'The browser couldn’t open that camera, so LocAI Senses is sending the picture.',
  busy: 'The camera is busy for the browser, so LocAI Senses is sending the picture.',
  unmatched: 'The browser has no camera with that name, so LocAI Senses is sending the picture. You can choose the browser’s camera under Picture.',
  ended: 'The browser’s video ended while LocAI Senses was using the camera, so LocAI Senses is sending the picture.',
  black: 'The browser’s video went black while LocAI Senses was using the camera, so LocAI Senses is sending the picture.',
  stalled: 'The browser’s video stopped while LocAI Senses was using the camera, so LocAI Senses is sending the picture.',
  error: 'The browser couldn’t show the camera, so LocAI Senses is sending the picture.',
};

/* ── the page's own camera list and choice ── */
const mediaDevices = (): MediaDevices | null => (globalThis.navigator as Navigator | undefined)?.mediaDevices ?? null;
/** The browser's cameras with their names. Names appear only once the page may use a camera; listing asks nothing. */
export async function listPageCameras(): Promise<PageCamera[]> {
  const md = mediaDevices();
  if (!md?.enumerateDevices) return [];
  try { return (await md.enumerateDevices()).filter(d => d.kind === 'videoinput').map(d => ({ deviceId: d.deviceId, label: d.label })); } catch { return []; }
}
const CHOICE_KEY = 'locai.deskLab.pageCamera';
/** Ty's own pick of the browser camera for one Senses camera (by Senses id); null = match by name. */
export function pageCameraChoice(sensesId: string): string | null { try { const v = JSON.parse(globalThis.localStorage?.getItem(CHOICE_KEY) ?? '{}'); return typeof v?.[sensesId] === 'string' ? v[sensesId] : null; } catch { return null; } }
export function setPageCameraChoice(sensesId: string, deviceId: string | null): void {
  try { const v = JSON.parse(localStorage.getItem(CHOICE_KEY) ?? '{}') ?? {}; if (deviceId) v[sensesId] = deviceId; else delete v[sensesId]; localStorage.setItem(CHOICE_KEY, JSON.stringify(v)); } catch { /* a convenience */ }
}

/* ── the picture for one run ── */
type Bitmap = { width: number; height: number; close?: () => void };
export interface PictureSource { video: HTMLVideoElement | null; bitmap: Bitmap | null; aspect: number | null }
export class PagePicture {
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private frameTimes: number[] = [];
  private vfcHandle: number | null = null;
  private health: VideoHealth = { error: null, trackEnded: false, darkSamples: 0, framesLast2s: null, liveForMs: 0, sensesTracking: false };
  private openedAt = 0;
  private previewAc: AbortController | null = null;
  private bitmap: Bitmap | null = null;
  private previewTimes: number[] = [];
  private probe: HTMLCanvasElement | null = null;
  private lastQuality: { at: number; frames: number } | null = null;
  status: DeskPictureStatus = { pageVideoLive: false, previewFallback: false, videoFps: null, reason: null };
  match: CameraMatch | null = null;
  constructor(private o: { onFailure: (reason: DeskPictureReason) => void; now?: () => number; previewGapMs?: number }) {}
  private now() { return (this.o.now ?? Date.now)(); }

  /** Try the browser's own video for Senses' camera. Resolves true when it is playing (or ready to, once attached). */
  async open(senses: { id: string; label: string }, chosen: string | null, timeoutMs = 4000): Promise<boolean> {
    const md = mediaDevices();
    if (!md?.getUserMedia) return this.fail('no-browser-camera');
    let cams = await listPageCameras();
    if (cams.length && cams.every(c => !c.label)) {
      // Names appear only after the browser may use a camera (the first time it asks). Ask once, release at once.
      try { const s = await md.getUserMedia({ video: true, audio: false }); s.getTracks().forEach(t => t.stop()); } catch (e) { return this.fail(reasonForMediaError(e)); }
      cams = await listPageCameras();
    }
    this.match = matchPageCamera(senses.label, cams, chosen);
    if (!this.match) return this.fail('unmatched');
    try {
      const stream = await Promise.race([
        md.getUserMedia({ video: { deviceId: { exact: this.match.deviceId }, width: { ideal: 1280 }, frameRate: { ideal: 30 } }, audio: false }),
        new Promise<never>((_, reject) => setTimeout(() => reject(Object.assign(new Error('timeout'), { name: 'AbortError' })), timeoutMs)),
      ]);
      this.stream = stream;
      for (const t of stream.getVideoTracks()) t.addEventListener('ended', () => { this.health.trackEnded = true; this.check(); });
    } catch (e) { return this.fail(reasonForMediaError(e)); }
    this.openedAt = this.now();
    this.status = { pageVideoLive: true, previewFallback: false, videoFps: null, reason: null };
    if (this.video) this.bindVideo(this.video);
    return true;
  }
  private fail(reason: DeskPictureReason): false { this.status = { pageVideoLive: false, previewFallback: false, videoFps: null, reason }; return false; }

  /** The stage mounts (or moves) its <video>; the stream follows it. */
  attachVideo(video: HTMLVideoElement | null) {
    if (this.video && this.video !== video) { this.cancelVfc(); try { this.video.srcObject = null; } catch { /* jsdom */ } }
    this.video = video;
    if (video && this.stream) this.bindVideo(video);
  }
  private bindVideo(video: HTMLVideoElement) {
    try { video.srcObject = this.stream; video.muted = true; void video.play?.()?.catch?.(() => undefined); } catch { /* jsdom */ }
    this.cancelVfc();
    const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
    if (typeof v.requestVideoFrameCallback === 'function') {
      const onFrame = () => { this.frameTimes.push(this.now()); this.vfcHandle = v.requestVideoFrameCallback!(onFrame); };
      this.vfcHandle = v.requestVideoFrameCallback(onFrame);
    }
  }
  private cancelVfc() {
    const v = this.video as (HTMLVideoElement & { cancelVideoFrameCallback?: (h: number) => void }) | null;
    if (v && this.vfcHandle !== null) v.cancelVideoFrameCallback?.(this.vfcHandle);
    this.vfcHandle = null;
  }

  /** Called twice a second by the session: frame rate, darkness, whether to fall back. */
  sample(sensesTracking: boolean) {
    const now = this.now();
    if (this.status.previewFallback) {
      this.previewTimes = this.previewTimes.filter(t => now - t <= 2000);
      this.status = { ...this.status, videoFps: Math.round(this.previewTimes.length / 2 * 10) / 10 };
      return;
    }
    if (!this.status.pageVideoLive) return;
    // Video frame rate: requestVideoFrameCallback where the browser has it, else the playback-quality frame counter.
    this.frameTimes = this.frameTimes.filter(t => now - t <= 2000);
    let fps: number | null = null, framesLast2s: number | null = null;
    if (this.vfcHandle !== null) { framesLast2s = this.frameTimes.length; fps = framesLast2s / 2; }
    else {
      const q = (this.video as (HTMLVideoElement & { getVideoPlaybackQuality?: () => { totalVideoFrames: number } }) | null)?.getVideoPlaybackQuality?.();
      if (q) {
        if (this.lastQuality && now > this.lastQuality.at) { fps = (q.totalVideoFrames - this.lastQuality.frames) / ((now - this.lastQuality.at) / 1000); framesLast2s = Math.round(fps * 2); }
        this.lastQuality = { at: now, frames: q.totalVideoFrames };
      }
    }
    this.status = { ...this.status, videoFps: fps === null ? null : Math.round(fps * 10) / 10 };
    const dark = this.darkness();
    this.health = { ...this.health, sensesTracking, liveForMs: now - this.openedAt, framesLast2s, darkSamples: dark === null ? 0 : dark ? this.health.darkSamples + 1 : 0 };
    this.check();
  }
  /** Mean brightness of a tiny copy of the video: true when black, null when it can't be read. */
  private darkness(): boolean | null {
    const v = this.video;
    if (!v || !v.videoWidth || typeof document === 'undefined') return null;
    try {
      this.probe ??= document.createElement('canvas');
      this.probe.width = 16; this.probe.height = 9;
      const ctx = this.probe.getContext('2d', { willReadFrequently: true } as CanvasRenderingContext2DSettings);
      if (!ctx) return null;
      ctx.drawImage(v, 0, 0, 16, 9);
      const d = ctx.getImageData(0, 0, 16, 9).data;
      let sum = 0, max = 0;
      for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; sum += l; max = Math.max(max, l); }
      return sum / (d.length / 4) < 4 && max < 10;
    } catch { return null; }
  }
  private check() {
    if (!this.status.pageVideoLive) return;
    const reason = pictureFailure(this.health);
    if (!reason) return;
    this.releaseStream();
    this.status = { pageVideoLive: false, previewFallback: false, videoFps: null, reason };
    this.o.onFailure(reason);
  }
  private releaseStream() { this.cancelVfc(); this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; if (this.video) try { this.video.srcObject = null; } catch { /* jsdom */ } }

  /** Show Senses' preview instead (the session has restarted Senses with `preview: true`). */
  startPreview() {
    this.releaseStream();
    this.previewAc?.abort();
    const ac = new AbortController(); this.previewAc = ac;
    this.status = { pageVideoLive: false, previewFallback: true, videoFps: null, reason: this.status.reason };
    const gap = this.o.previewGapMs ?? 70;
    void (async () => {
      while (!ac.signal.aborted) {
        const t0 = this.now();
        try {
          const blob = await nativeDeskPreview(ac.signal);
          if (blob && !ac.signal.aborted) {
            this.previewTimes.push(this.now());
            const decode = (globalThis as { createImageBitmap?: (b: Blob) => Promise<Bitmap> }).createImageBitmap;
            if (decode) { const bmp = await decode(blob); if (ac.signal.aborted) bmp.close?.(); else { this.bitmap?.close?.(); this.bitmap = bmp; } }
          }
        } catch { /* a missed preview is a skipped picture */ }
        await new Promise(r => setTimeout(r, Math.max(10, gap - (this.now() - t0))));
      }
    })();
  }
  /** What the renderer draws under the joints. */
  source(): PictureSource {
    if (this.status.previewFallback) return { video: null, bitmap: this.bitmap, aspect: this.bitmap ? this.bitmap.width / this.bitmap.height : null };
    const v = this.video;
    return { video: this.status.pageVideoLive ? v : null, bitmap: null, aspect: v && v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : null };
  }
  close() {
    this.releaseStream();
    this.previewAc?.abort(); this.previewAc = null;
    this.bitmap?.close?.(); this.bitmap = null;
    this.status = { pageVideoLive: false, previewFallback: false, videoFps: null, reason: null };
  }
}
