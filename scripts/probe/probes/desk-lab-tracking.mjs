// Probe (v6.8.6.6 Gate 6, ready-b): the Desk Lab's hand tracking on Ty's Mac, for each camera LocAI Senses lists (the
// webcam, Desk View when the iPhone offers it, any USB camera): frame rate, end-to-end delay, Vision time, how often a
// hand was found, and Senses' CPU. Each camera is turned on for SECONDS with a per-use `desk-lab` grant, one at a time,
// after Ty says yes; nothing is saved or posted except these numbers (house rule 1). Hold a hand in view to get a
// detection rate. With --no-ask it does not turn any camera on (NOT RUN).
import { launcher, LAUNCHER } from './launcher-client.mjs';

const SECONDS = 4;
const H = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };

async function trackOnce(ctx, deviceId) {
  const g = await launcher(ctx, '/tai/native/consent/grant', { capability: 'desk-lab', purpose: 'desk-lab' });
  if (!g.ok || !g.body?.consentRef) return { error: 'GRANT_REFUSED' };
  const f = ctx.fetchImpl ?? fetch, ac = new AbortController(), t0 = Date.now();
  const rows = [];
  const timer = setTimeout(() => ac.abort(), SECONDS * 1000);
  let ended = 'stopped';
  try {
    const r = await f(`${LAUNCHER}/tai/native/invoke`, { method: 'POST', headers: H, signal: ac.signal, body: JSON.stringify({ app: 'senses', module: 'handPose', op: 'track', args: { deviceId, fps: 15, width: 320 }, deadlineMs: (SECONDS + 10) * 1000, consentRef: g.body.consentRef }) });
    const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let e; try { e = JSON.parse(line); } catch { continue; }
        if (e.t === 'stream') { const c = e.chunk; rows.push({ at: Date.now(), delay: Number(c.captureToSendMs) + Math.max(0, Date.now() - Number(c.sentAt)), analyze: Number(c.analyzeMs), cpu: Number(c.cpuPercent), hands: Array.isArray(c.hands) ? c.hands.length : 0 }); }
        if (e.t === 'error') ended = String(e.code ?? 'error');
      }
    }
  } catch { /* the abort after SECONDS ends the run */ }
  finally { clearTimeout(timer); }
  const n = rows.length, span = n > 1 ? (rows[n - 1].at - rows[0].at) / 1000 : 0;
  const mean = (k) => n ? Math.round(rows.reduce((a, r) => a + r[k], 0) / n) : null;
  return { frames: n, fps: span ? Math.round((n - 1) / span * 10) / 10 : 0, delayMs: mean('delay'), analyzeMs: mean('analyze'), cpu: mean('cpu'), detectPct: n ? Math.round(rows.filter(r => r.hands > 0).length / n * 100) : 0, ended, ms: Date.now() - t0 };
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
  let failed = 0;
  for (const [i, c] of list.slice(0, 4).entries()) {
    const r = await trackOnce(ctx, c.id), p = `cam${i + 1}`;
    Object.assign(metrics, { [`${p}DeskView`]: c.kind === 'desk-view', [`${p}Fps`]: r.fps ?? 0, ...(r.delayMs != null ? { [`${p}DelayMs`]: r.delayMs } : {}), ...(r.analyzeMs != null ? { [`${p}VisionMs`]: r.analyzeMs } : {}), [`${p}HandsFoundPct`]: r.detectPct ?? 0 });
    if (r.error || !r.frames) failed++;
  }
  return failed ? { status: 'fail', code: 'CAMERA_GAVE_NO_FRAMES', metrics } : { status: 'pass', code: 'MEASURED', metrics };
}
