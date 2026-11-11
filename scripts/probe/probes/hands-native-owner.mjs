import { launcher } from './launcher-client.mjs';
import { sourceRows } from './hands-workspace-evidence.mjs';
const answer = value => String(value ?? '').trim().toLowerCase().split(/\s+/)[0];
const unknown = code => ({ status: 'not-run', code: `UNKNOWN_${code}` });
export function classifyInspection(events) {
  const image = events.find(r => r.event === 'observed' && r.metrics?.standaloneInspection && r.metrics?.imageInterpreted && r.metrics?.controls > 0 && r.metrics?.ocrLines > 0);
  const cancelled = events.some(r => r.event === 'paused' && r.metrics?.inspectionCancelled && r.metrics?.imageInspection);
  if (!image) return unknown('NATIVE_IMAGE_OBSERVATION');
  const metrics = { sourceBound: true, controls: image.metrics.controls, ocrLines: image.metrics.ocrLines, inferenceMs: image.metrics.inferenceMs ?? 0, imageTokensKnown: false, inspectionCancellationSeen: cancelled };
  return cancelled ? { status: 'pass', code: 'OWNER_OBSERVED_AX_OCR_AFM_AND_CANCEL', metrics } : { ...unknown('IMAGE_CANCELLATION'), metrics };
}
export function classifyExecution(events) {
  const groups = [...new Set(events.map(r => r.runId))].map(id => events.filter(r => r.runId === id));
  for (const run of groups) {
    const end = run.findLast(r => r.event === 'result' && r.metrics?.confirmed && r.metrics?.verifiedSteps === 5);
    if (!end) continue;
    const steps = new Set(run.filter(r => ['receipt','reconciled'].includes(r.event) && r.metrics?.persisted && r.metrics?.verified).map(r => r.metrics.step));
    const stop = run.find(r => r.event === 'paused' && r.metrics?.stopAcknowledged);
    const resumed = run.some(r => r.event === 'started' && r.metrics?.resumed && stop && r.at >= stop.at && r.at <= end.at);
    const invalid = run.some(r => r.event === 'dispatch' && (!r.metrics?.intentSaved || !run.some(o => o.event === 'observed' && o.metrics?.step === r.metrics.step && o.at <= r.at && r.at - o.at <= 8000)));
    const metrics = { sourceBound: true, events: run.length, verifiedSteps: steps.size, stopAcknowledged: !!stop, resumed, stopAckMs: stop?.metrics?.stopAckMs ?? 0 };
    const dispatched = run.filter(r => r.event === 'dispatch');
    const duplicate = new Set(dispatched.map(r => r.metrics?.step)).size !== dispatched.length;
    if (invalid || duplicate) return { status: 'fail', code: 'NATIVE_DISPATCH_WITHOUT_OBSERVATION_INTENT', metrics };
    if (steps.size !== 5 || ![0,1,2,3,4].every(i => steps.has(i))) return { ...unknown('PERSISTED_NATIVE_STEPS'), metrics };
    if (!stop || !resumed) return { ...unknown('NATIVE_STOP_RESUME'), metrics };
    return { status: 'pass', code: 'NATIVE_EFFECTS_VERIFIED_WITH_OWNER_STOP', metrics };
  }
  return unknown('COMPLETED_NATIVE_TASK');
}
async function collect(ctx, since) {
  const response = await launcher(ctx, '/tai/telemetry/bench?suite=hands-native&limit=500');
  return response.ok ? sourceRows(response.body.runs, ctx.identity, since, 'hands-native') : [];
}
export async function inspection(ctx) {
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const since = Date.now();
  const a = answer(await ctx.ask('Native capabilities → Inspect one window: open the dummy page in Chrome, refresh and choose that window. Inspect its controls, then Capture & ask TAI. Check the exact text/selected option against the page. Start another Capture & ask TAI and press Stop & discard while it is working. Were AX/OCR and the image answer accurate, with Stop ending the pending answer? (y/n/s; notes stay local)'));
  if (a === 'n' || a === 'no') return { status: 'fail', code: 'OWNER_NATIVE_INSPECTION_FAILED' };
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  return classifyInspection(await collect(ctx, since));
}
export async function execution(ctx) {
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const since = Date.now();
  const a = answer(await ctx.ask('Reset/open the local Chrome dummy page, refresh and select it. Expand Supervised native rehearsal; review and approve the five dummy steps. Press Stop native rehearsal once during the run, then Inspect & resume approved steps. Keep mouse/keyboard still after resuming. Check all five effects, TAI/Mini status and the grouped Activity receipts. Did Stop halt queued work, resume avoid repeats, and only the local dummy controls change? (y/n/s; notes stay local)'));
  if (a === 'n' || a === 'no') return { status: 'fail', code: 'OWNER_NATIVE_EXECUTION_FAILED' };
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  return classifyExecution(await collect(ctx, since));
}
