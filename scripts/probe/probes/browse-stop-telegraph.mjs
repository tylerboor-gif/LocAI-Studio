// v6.8.7.1 browse-b: Stop during the telegraph delay cancels the step in the real LocAI Browser: an Interact step with a
// 1.5 s delay is cancelled after 300 ms, and the field is still empty afterwards. Loopback fixture page only.
import { withBrowser } from './browse-lib.mjs';
export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  return withBrowser(ctx, async ({ call, fixtures, origin, taskId }) => {
    await call('open', { url: fixtures.url('form-get'), taskId });
    const o = await call('observe');
    const field = o.ok ? o.result.elements.find(e => /^Search this site/.test(e.name)) : null;
    if (!field) return { status: 'fail', code: 'NO_FIELD' };
    const ac = new AbortController(), t0 = Date.now();
    setTimeout(() => ac.abort(), 300);
    ctx.event?.('acting with a 1.5 s telegraph delay, Stop at 300 ms');
    const r = await call('act', { observationId: o.result.observationId, ref: field.ref, kind: 'type', value: 'stop-check', telegraphMs: 1500, expectedOrigin: origin, taskId }, { signal: ac.signal });
    const stopMs = Date.now() - t0;
    await new Promise(res => setTimeout(res, 1600));
    const after = await call('observe');
    const value = after.ok ? after.result.elements.find(e => /^Search this site/.test(e.name))?.value ?? '' : null;
    const metrics = { stopToAnswerMs: stopMs, cancelled: !r.ok && r.code === 'cancelled', fieldEmpty: value === '' };
    return metrics.cancelled && metrics.fieldEmpty ? { status: 'pass', code: 'STOP_CANCELLED_STEP', metrics } : { status: 'fail', code: !metrics.cancelled ? 'STEP_NOT_CANCELLED' : 'FIELD_CHANGED', metrics, detail: { result: r.ok ? 'acted' : `${r.code}: ${r.message}` } };
  });
}
