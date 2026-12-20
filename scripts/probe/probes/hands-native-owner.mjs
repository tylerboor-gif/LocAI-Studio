import { launcher } from './launcher-client.mjs';
import { sourceRows } from './hands-workspace-evidence.mjs';
import { ensureDummyWindow } from './rehearsal-window.mjs';
const answer = value => String(value ?? '').trim().toLowerCase().split(/\s+/)[0];
const unknown = code => ({ status: 'not-run', code: `UNKNOWN_${code}` });
/** Same order as src/utils/tai/hands/diagnostics.ts (telemetry carries the 1-based index). */
export const HANDS_FAILURES = ['WINDOW_MATCH', 'CHROME_WEB_AREA_MISSING', 'TREE_TRUNCATED', 'SENSITIVE_FIELD', 'MONITOR_SILENT', 'STALE_OBSERVATION', 'AX_ACTION_REFUSED', 'VERIFY_MISMATCH', 'OWNER_INPUT_PAUSE', 'OWNER_INPUT_WAIT_TIMEOUT', 'PRACTICE_CHROME_REQUIRED', 'HANDS_STEP_FAILED', /** v6.8.8.8 s10 (H2) */ 'CONTROL_NOT_FOUND', 'CONTROL_AMBIGUOUS', /** v6.8.8.9 s5 (H1) */ 'NOT_READY_FOR_TEXT'];
/** The most recent coded failure in these events: the failing step as a code, plus its numbers (no page text exists here). */
export function failureFrom(events) {
  const row = events.findLast(r => r.event === 'denied' && Number.isInteger(r.metrics?.failure) && HANDS_FAILURES[r.metrics.failure - 1]);
  if (!row) return null;
  const metrics = { sourceBound: true, denied: events.filter(r => r.event === 'denied').length };
  for (const [k, v] of Object.entries(row.metrics)) if (!['failure', 'native'].includes(k) && (typeof v === 'boolean' || Number.isFinite(v))) metrics[k] = v;
  return { status: 'fail', code: HANDS_FAILURES[row.metrics.failure - 1], metrics };
}
/** Owner verdict plus evidence: a pass needs both; a failure names its step when the app recorded one. */
function judged(a, events, classify, ownerFailCode) {
  const failure = failureFrom(events);
  if (a === 'n' || a === 'no') return failure ?? { status: 'fail', code: ownerFailCode, metrics: { sourceBound: true, events: events.length, denied: events.filter(r => r.event === 'denied').length } };
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  const verdict = classify(events);
  return verdict.status === 'pass' || !failure ? verdict : failure;
}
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
  const page = await ensureDummyWindow(ctx);
  if (page.code) return { status: 'not-run', code: page.code };
  const since = Date.now();
  const a = answer(await ctx.ask('The dummy page is open in LocAI\'s practice Chrome. In LocAI: Test Lab → Native capabilities → Select dummy page → Capture & ask TIA and check the answer. Capture again and press Stop & discard while it works. Answer right, and did Stop end it? (y/n/s)'));
  const events = (await collect(ctx, since)).filter(r => String(r.runId).startsWith('inspect-'));
  return judged(a, events, classifyInspection, 'OWNER_NATIVE_INSPECTION_FAILED');
}
export async function execution(ctx) {
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const page = await ensureDummyWindow(ctx);
  if (page.code) return { status: 'not-run', code: page.code };
  const since = Date.now();
  const a = answer(await ctx.ask('Same page: Select dummy page, then Approve five dummy steps & run and let go of the mouse (TIA waits until you do); press Stop once mid-run, then Inspect & resume. All 5 changes on the dummy page and nothing repeated? (y/n/s)'));
  const events = (await collect(ctx, since)).filter(r => !String(r.runId).startsWith('inspect-'));
  return judged(a, events, classifyExecution, 'OWNER_NATIVE_EXECUTION_FAILED');
}
