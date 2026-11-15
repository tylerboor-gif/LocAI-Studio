// v6.8.7.3 D6 (Gate 4) — shared by the pickup-b Desk Lab probes. While the Desk Lab runs, the page records one
// numbers-only summary a second (`gesture-sample` with `summary: true`, suite hands-workspace) in LocAI's local telemetry
// store: pageVideoLive, sensesTracking, previewFallback, fps (analysed frames that second), analysisRate, videoFps,
// delayMs, visionMs, cpuPercent, hands, and a reason* flag when the page's own video failed. A probe cannot open a
// browser camera itself, so it asks Ty to run the Desk Lab and reads those summaries back for this exact commit.
import { launcher } from './launcher-client.mjs';
import { sourceRows } from './hands-workspace-evidence.mjs';

export const REASONS = ['reasonNoBrowserCamera', 'reasonDenied', 'reasonNotFound', 'reasonBusy', 'reasonUnmatched', 'reasonEnded', 'reasonBlack', 'reasonStalled', 'reasonError'];
export const median = xs => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
export const p95 = xs => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)] : null; };
const r1 = x => x == null ? -1 : Math.round(x * 10) / 10;

/** The Desk Lab's per-second summaries since `since`, for this commit, from the latest run only. */
export async function deskSummaries(ctx, since) {
  const r = await launcher(ctx, '/tai/telemetry/bench?suite=hands-workspace&limit=500');
  if (r.notRunning) return { notRunning: true, rows: [] };
  if (!r.ok) return { rows: [] };
  const rows = sourceRows(r.body.runs, ctx.identity, since).filter(x => x.event === 'gesture-sample' && x.metrics?.summary === true).sort((a, b) => a.at - b.at);
  const last = rows.at(-1)?.runId;
  return { rows: rows.filter(x => x.runId === last).map(x => x.metrics) };
}

/** Did the page's video and LocAI Senses use the desk webcam at the same time? Numbers and codes only. */
export function classifyShare(rows) {
  const n = rows.length, count = f => rows.filter(f).length;
  const both = count(m => m.pageVideoLive && m.sensesTracking), senses = count(m => m.sensesTracking), page = count(m => m.pageVideoLive), preview = count(m => m.previewFallback);
  const metrics = { seconds: n, bothSeconds: both, pageVideoSeconds: page, sensesSeconds: senses, previewSeconds: preview,
    videoFps: r1(median(rows.filter(m => m.pageVideoLive && m.videoFps >= 0).map(m => m.videoFps))), previewFps: r1(median(rows.filter(m => m.previewFallback && m.videoFps >= 0).map(m => m.videoFps))),
    analysisFps: r1(median(rows.filter(m => m.sensesTracking).map(m => m.fps))) };
  for (const k of REASONS) if (rows.some(m => m[k] === true)) metrics[k] = true;
  const shareWorks = both >= 3 && preview === 0;
  metrics.shareWorks = shareWorks;
  if (!n) return { status: 'not-run', code: 'NO_DESK_LAB_STATUS', metrics };
  if (!senses) return { status: 'fail', code: 'SENSES_NOT_TRACKING', metrics };
  if (shareWorks) return { status: 'pass', code: 'SHARE_WORKS', metrics };
  // They could not share: the fallback must have taken over, with pictures arriving.
  if (preview && metrics.previewFps > 0) return { status: 'pass', code: 'NO_SHARE_PREVIEW_FALLBACK', metrics };
  if (preview) return { status: 'fail', code: 'PREVIEW_NO_PICTURES', metrics };
  if (!page) return { status: 'fail', code: 'PAGE_VIDEO_NEVER_LIVE', metrics };
  return { status: 'fail', code: 'SHARE_TOO_SHORT', metrics };
}

/** Frames per second, delay and processor use over one Desk Lab run. "Before" is not measured here (see GATE_4.md). */
export function performanceOf(rows) {
  const tracked = rows.filter(m => m.sensesTracking), withHand = tracked.filter(m => m.hands > 0), live = rows.filter(m => m.videoFps >= 0);
  const metrics = {
    seconds: rows.length, trackedSeconds: tracked.length, handSeconds: withHand.length, previewFallback: rows.some(m => m.previewFallback),
    videoFps: r1(median(live.map(m => m.videoFps))), analysisFpsWithHand: r1(median(withHand.map(m => m.fps))), analysisFpsNoHand: r1(median(tracked.filter(m => !(m.hands > 0)).map(m => m.fps))),
    delayMs: r1(median(tracked.map(m => m.delayMs).filter(x => x >= 0))), delayMsP95: r1(p95(tracked.map(m => m.delayMs).filter(x => x >= 0))),
    visionMs: r1(median(tracked.map(m => m.visionMs).filter(x => x >= 0))), cpuPercent: r1(median(tracked.map(m => m.cpuPercent).filter(x => x >= 0))), cpuPercentP95: r1(p95(tracked.map(m => m.cpuPercent).filter(x => x >= 0))),
    beforeMeasured: false,
  };
  return metrics;
}
