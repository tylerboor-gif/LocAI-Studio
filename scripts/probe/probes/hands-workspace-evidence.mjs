import { launcher } from './launcher-client.mjs';
const boundaries = new Map();
const unknown = code => ({ status: 'not-run', code: `UNKNOWN_${code}` });
const answer = value => String(value ?? '').trim().toLowerCase().split(/\s+/)[0]; // optional notes never leave the Mac
/** v6.8.7.4 D0: the Desk Lab stores its once-a-second readings ten seconds at a time (one `sample-batch` row). A batch is
 *  unpacked here into the per-second rows the probes have always read. */
export const unpackSamples = r => r?.event === 'sample-batch' && Array.isArray(r.samples)
  ? r.samples.filter(s => s && typeof s.event === 'string' && Number.isFinite(s.at)).map(s => ({ id: `${r.id}:${s.at}:${s.event}`, kind: r.kind, suiteId: r.suiteId, runId: r.runId, source: r.source, event: s.event, at: s.at, metrics: s.metrics ?? {} }))
  : [r];
/** How long a probe waits before reading, so the page's current ten-second batch has reached the store. */
export const SAMPLE_SETTLE_MS = 11_500;
export function sourceRows(rows, identity, since, suite = 'hands-workspace') {
  return (Array.isArray(rows) ? rows : []).filter(r => r.suiteId === suite && r.source?.commit === identity.commit && r.source?.tree === identity.tree && r.source?.dirty === false)
    .flatMap(unpackSamples).filter(r => r.at >= since && r.at <= Date.now() + 1000);
}
async function rows(ctx) {
  const response = await launcher(ctx, '/tai/telemetry/bench?suite=hands-workspace&limit=500');
  if (!response.ok) return null;
  return sourceRows(response.body.runs, ctx.identity, boundaries.get(ctx.identity.commit) ?? Date.now());
}
const has = (rows, event) => rows.some(r => r.event === event);
export function classifyDemo(rows, claim) {
  if (!rows?.length) return unknown('APP_EVIDENCE');
  // One task identity must supply the chain; receipts from different runs cannot be combined.
  const groups = [...new Set(rows.map(r => r.runId))].map(id => rows.filter(r => r.runId === id));
  const run = groups.find(rs => has(rs, 'started') && rs.some(r => r.event === 'result' && r.metrics?.confirmed));
  if (!run) return unknown('COMPLETED_RUN');
  const metrics = { events: run.length, sourceBound: true };
  if (claim === 'progression') return ['observed', 'proposed', 'dispatch', 'result'].every(event => has(run, event)) ? { status: 'pass', code: 'OBSERVED_LOCAL_DOM', metrics } : unknown('PROGRESSION');
  if (claim === 'stop') return has(run, 'paused') ? { status: 'pass', code: 'STOP_RECORDED', metrics } : unknown('STOP');
  if (claim === 'approval') {
    const approval = run.find(r => r.event === 'approved'), result = run.find(r => r.event === 'result');
    const dispatched = run.filter(r => r.event === 'dispatch' && r.metrics?.commitment);
    if (dispatched.some(r => !approval || r.at < approval.at) || dispatched.length > 1) return { status: 'fail', code: 'INVALID_COMMITMENT_CHAIN', metrics };
    return approval && result && dispatched.length === 1 && approval.at <= result.at ? { status: 'pass', code: 'EXPLICIT_APPROVAL_RECORDED', metrics } : unknown('APPROVAL');
  }
  if (claim === 'persistence') return run.some(r => r.event === 'receipt' && r.metrics?.result && r.metrics?.persisted && r.metrics?.confirmed) ? { status: 'pass', code: 'ACTIVITY_RECEIPT_PERSISTED', metrics } : unknown('PERSISTENCE');
  if (claim === 'recovery') return run.some(r => r.event === 'restored' && r.metrics?.confirmed) ? { status: 'pass', code: 'CONFIRMED_STATE_RESTORED', metrics } : unknown('RECOVERY');
  return unknown('CLAIM');
}
export async function demo(ctx) {
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  boundaries.set(ctx.identity.commit, Date.now());
  const a = answer(await ctx.ask('In TIA Activity → Parking simulation: Start a normal demo; press Pause once while it advances, then Resume. Watch the visible webpage/target and TIA, approve the exact dummy terms, view its single history run, then reload LocAI. Was the visible flow clear and the restored result correct? (y/n/s; optional notes stay local)'));
  if (a === 'n' || a === 'no') return { status: 'fail', code: 'OWNER_WORKSPACE_FAILED' };
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  return classifyDemo(await rows(ctx), 'progression');
}
export async function claim(ctx, name) { return classifyDemo(await rows(ctx), name); }
export async function camera(ctx) {
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const since = Date.now();
  const a = answer(await ctx.ask('In Desk Lab, Start your camera. Try right/left swipes, Expand, Collapse, pointer and 10 seconds of ordinary motion, then middle-finger Stop. Restart and press Stop. Did intended actions work, ordinary motion stay safe, and the actual camera indicator turn off? (y/n/s; optional notes stay local)'));
  if (a === 'n' || a === 'no') return { status: 'fail', code: 'OWNER_CAMERA_FAILED' };
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  const response = await launcher(ctx, '/tai/telemetry/bench?suite=hands-workspace&limit=500');
  const events = response.ok ? sourceRows(response.body.runs, ctx.identity, since) : [];
  const accepted = events.filter(r => r.event === 'gesture-accepted'), samples = events.filter(r => r.event === 'gesture-sample');
  const metrics = { events: events.length, accepted: accepted.length, notDispatched: samples.length, cameraStarts: events.filter(r => r.event === 'camera-on').length, cameraStops: events.filter(r => r.event === 'camera-off').length, ownerObserved: true };
  const diagnostic = samples.find(r => r.metrics?.fps > 0)?.metrics;
  if (diagnostic) Object.assign(metrics, { fps: diagnostic.fps, delayMs: diagnostic.delayMs, visionMs: diagnostic.visionMs, confidence: diagnostic.confidence });
  if (!has(events, 'camera-on') || !has(events, 'camera-off') || !diagnostic || !['swipeRight', 'swipeLeft', 'expand', 'collapse', 'middleStop'].every(key => accepted.some(r => r.metrics?.[key]))) return { ...unknown('CAMERA_EVIDENCE'), metrics };
  return { status: 'pass', code: 'MEASURED_AND_OWNER_OBSERVED', metrics };
}
