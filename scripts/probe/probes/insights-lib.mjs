// v6.8.7.2 insights-b: shared steps for the check-up probes. Numbers, codes and fixed words only (house rule 1);
// an empty value is written "(empty)" (rule 15). Nothing here changes Ty's settings or models.
import { launcher, sleep as realSleep } from './launcher-client.mjs';

export const empty = (v) => (v === undefined || v === null || v === '' ? '(empty)' : String(v));
export const pollMs = (ctx) => ctx.pollMs ?? 2000;
export const sleepFor = (ctx, ms) => (ctx.sleep ?? realSleep)(ms);
export const q = encodeURIComponent;

/** Starts a run. Returns {runId, body} or {out: <probe result>} when it could not start (never cancels someone else's run). */
export async function startRun(ctx, body, prefix = '') {
  const r = await launcher(ctx, '/tai/evals/run', body);
  if (r.notRunning) return { out: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (r.status === 409 && r.body?.code === 'busy') return { out: { status: 'not-run', code: 'RUN_BUSY', detail: { error: empty(r.body?.error) } } };
  if (r.status === 409 && r.body?.code === 'voice-active') return { out: { status: 'not-run', code: 'VOICE_ACTIVE', detail: { error: empty(r.body?.error) } } };
  if (!r.ok) return { out: { status: 'fail', code: `${prefix}RUN_HTTP_${r.status || 'ERROR'}`, detail: { error: empty(r.body?.error).slice(0, 200) } } };
  return { runId: r.body.runId, body: r.body };
}
export const progress = (ctx, runId) => launcher(ctx, `/tai/evals/progress?runId=${q(runId)}`);

/** Polls until `until(p)` is true or the deadline; returns the last progress body (or null when it never answered). */
export async function pollUntil(ctx, runId, until, deadlineMs, everyMs = pollMs(ctx)) {
  const t0 = Date.now(); let last = null;
  for (;;) {
    const r = await progress(ctx, runId);
    if (r.ok) last = r.body;
    if (last && until(last)) return { p: last, ms: Date.now() - t0 };
    if (Date.now() - t0 >= deadlineMs) return { p: last, ms: Date.now() - t0, timedOut: true };
    await sleepFor(ctx, everyMs);
  }
}
export async function cancelRun(ctx, runId) { try { await launcher(ctx, '/tai/evals/cancel', { runId }); } catch { /* best effort */ } }

/** Stored samples via the telemetry store's read route: {count, samples} or {out}. */
export async function storedSamples(ctx) {
  const r = await launcher(ctx, '/tai/telemetry/samples?since=0&limit=5000');
  if (r.notRunning) return { out: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (!r.ok) return { out: { status: 'fail', code: `SAMPLES_HTTP_${r.status || 'ERROR'}`, detail: { error: empty(r.body?.error).slice(0, 200) } } };
  if (!Array.isArray(r.body?.samples)) return { out: { status: 'fail', code: 'SAMPLES_SHAPE', detail: { keys: Object.keys(r.body ?? {}).join(',') || '(empty)' } } };
  return { count: r.body.samples.length, samples: r.body.samples };
}
