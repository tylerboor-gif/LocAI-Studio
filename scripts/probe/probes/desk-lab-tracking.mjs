// Probe (v6.8.6.6 Gate 6, ready-b): the Desk Lab's hand tracking on Ty's Mac, for each camera LocAI Senses lists (the
// webcam, Desk View when the iPhone offers it, any USB camera): frame rate, end-to-end delay, Vision time, how often a
// hand was found, and Senses' CPU. Each camera is turned on for SECONDS with a per-use `desk-lab` grant, one at a time,
// after Ty says yes; nothing is saved or posted except these numbers (house rule 1). Hold a hand in view to get a
// detection rate. With --no-ask it does not turn any camera on (NOT RUN).
// v6.8.6.6 corrective: a camera that is not in position can be skipped (asked per camera), the first frame gets a longer wait
// than the 4 s measuring window (Desk View and USB cameras start slowly), and each failure carries its own code per camera:
// CAMn_NO_FRAMES, CAMn_NO_HANDS_IN_VIEW, CAMn_PERMISSION, CAMn_DEVICE_BUSY, CAMn_CAMERA_GONE, CAMn_GRANT_REFUSED.
import { launcher, LAUNCHER } from './launcher-client.mjs';

const SECONDS = 4;
export const FIRST_FRAME_WAIT_MS = 15_000;
const H = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** What Senses' error code means for the owner, as a stable probe code. */
export function errorCodeFor(senses) {
  const c = String(senses ?? '').toLowerCase();
  if (c === 'permission' || c === 'denied') return 'PERMISSION';
  if (c === 'busy') return 'DEVICE_BUSY';
  if (c === 'camera-gone') return 'CAMERA_GONE';
  if (c === 'camera') return 'DEVICE_BUSY';   // the capture session would not start: the camera is in use elsewhere or not ready
  return null;
}

async function trackOnce(ctx, deviceId) {
  const g = await launcher(ctx, '/tai/native/consent/grant', { capability: 'desk-lab', purpose: 'desk-lab' });
  if (!g.ok || !g.body?.consentRef) return { error: 'GRANT_REFUSED', frames: 0 };
  const f = ctx.fetchImpl ?? fetch, ac = new AbortController(), t0 = Date.now();
  const rows = [];
  // The wait for the FIRST frame is long; the measuring window of SECONDS starts when it arrives.
  let timer = setTimeout(() => ac.abort(), FIRST_FRAME_WAIT_MS);
  let ended = 'stopped', sensesError = null, firstFrameMs = null;
  try {
    const r = await f(`${LAUNCHER}/tai/native/invoke`, { method: 'POST', headers: H, signal: ac.signal, body: JSON.stringify({ app: 'senses', module: 'handPose', op: 'track', args: { deviceId, fps: 15, width: 320 }, deadlineMs: (SECONDS + FIRST_FRAME_WAIT_MS / 1000 + 5) * 1000, consentRef: g.body.consentRef }) });
    const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let e; try { e = JSON.parse(line); } catch { continue; }
        if (e.t === 'stream') {
          const c = e.chunk;
          if (firstFrameMs === null) { firstFrameMs = Date.now() - t0; clearTimeout(timer); timer = setTimeout(() => ac.abort(), SECONDS * 1000); }
          rows.push({ at: Date.now(), delay: Number(c.captureToSendMs) + Math.max(0, Date.now() - Number(c.sentAt)), analyze: Number(c.analyzeMs), cpu: Number(c.cpuPercent), hands: Array.isArray(c.hands) ? c.hands.length : 0 });
        }
        if (e.t === 'error') { ended = String(e.code ?? 'error'); sensesError = ended; }
      }
    }
  } catch { /* the abort after the window ends the run */ }
  finally { clearTimeout(timer); }
  const n = rows.length, span = n > 1 ? (rows[n - 1].at - rows[0].at) / 1000 : 0;
  const mean = (k) => n ? Math.round(rows.reduce((a, r) => a + r[k], 0) / n) : null;
  return { frames: n, fps: span ? Math.round((n - 1) / span * 10) / 10 : 0, delayMs: mean('delay'), analyzeMs: mean('analyze'), cpu: mean('cpu'), detectPct: n ? Math.round(rows.filter(r => r.hands > 0).length / n * 100) : 0, ended, sensesError, firstFrameMs, ms: Date.now() - t0 };
}

/** One camera: retry a few times while an earlier run is still releasing the device ("busy"), then name what went wrong. */
async function measure(ctx, deviceId) {
  let r = await trackOnce(ctx, deviceId);
  for (let i = 0; i < 3 && r.sensesError === 'busy' && !r.frames; i++) { await sleep(ctx.settleMs ?? 1500); r = await trackOnce(ctx, deviceId); }
  return r;
}

/** The probe code for one camera's result: null when it measured fine. */
export function cameraCode(r) {
  if (r.error) return r.error;
  const named = errorCodeFor(r.sensesError);
  if (named) return named;
  if (!r.frames) return 'NO_FRAMES';
  if (!r.detectPct) return 'NO_HANDS_IN_VIEW';
  return null;
}

export async function run(ctx) {
  const cams = await launcher(ctx, '/tai/native/invoke', { app: 'senses', module: 'imageSource', op: 'cameras', args: {}, deadlineMs: 8000 });
  if (cams.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const list = cams.body?.result?.cameras ?? [];
  if (!list.length) return { status: 'not-run', code: 'NO_CAMERA' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED', metrics: { cameras: list.length } };
  const a = String(await ctx.ask(`Desk Lab check: each of your ${list.length} camera(s) turns on for ${SECONDS} seconds, one at a time, to measure hand tracking. Hold one hand in view. Nothing is saved. Go ahead? (y/n)`) ?? '').trim().toLowerCase();
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED', metrics: { cameras: list.length } };
  const metrics = { cameras: list.length };
  let firstFailure = null, measured = 0, skipped = 0;
  for (const [i, c] of list.slice(0, 4).entries()) {
    const p = `cam${i + 1}`;
    const label = typeof c.name === 'string' && c.name ? c.name : c.kind === 'desk-view' ? 'Desk View' : `camera ${i + 1}`;
    const go = String(await ctx.ask(`Camera ${i + 1} of ${list.length} (${label}): is it in position, with a hand in view? Answer y to measure it, or s to skip it. (y/s)`) ?? '').trim().toLowerCase();
    if (go !== 'y' && go !== 'yes') { skipped++; metrics[`${p}Skipped`] = true; continue; }
    const r = await measure(ctx, c.id);
    measured++;
    Object.assign(metrics, { [`${p}DeskView`]: c.kind === 'desk-view', [`${p}Fps`]: r.fps ?? 0, ...(r.firstFrameMs != null ? { [`${p}FirstFrameMs`]: r.firstFrameMs } : {}), ...(r.delayMs != null ? { [`${p}DelayMs`]: r.delayMs } : {}), ...(r.analyzeMs != null ? { [`${p}VisionMs`]: r.analyzeMs } : {}), [`${p}HandsFoundPct`]: r.detectPct ?? 0 });
    const code = cameraCode(r);
    if (code) { metrics[`${p}Failed`] = true; firstFailure ??= `CAM${i + 1}_${code}`; }
  }
  metrics.measured = measured; metrics.skipped = skipped;
  if (!measured) return { status: 'not-run', code: 'OWNER_SKIPPED_ALL', metrics };
  return firstFailure ? { status: 'fail', code: firstFailure, metrics } : { status: 'pass', code: 'MEASURED', metrics };
}
