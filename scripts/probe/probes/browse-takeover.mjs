// v6.8.7.1 browse-b: Ty takes over. An Interact step waits 6 s; Ty clicks once inside LocAI Browser's window; the step is
// refused (the look is stale: owner-input) and nothing is typed. Measures how long after the step began it stopped.
import { withBrowser } from './browse-lib.mjs';
export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  return withBrowser(ctx, async ({ call, fixtures, origin, taskId }) => {
    await call('open', { url: fixtures.url('form-get'), taskId });
    await call('show');
    const o = await call('observe');
    const field = o.ok ? o.result.elements.find(e => /^Search this site/.test(e.name)) : null;
    if (!field) return { status: 'fail', code: 'NO_FIELD' };
    const ready = await ctx.ask('LocAI Browser shows a search page. Press Enter here, then click once anywhere inside that window within 5 seconds.');
    if (ready == null) return { status: 'not-run', code: 'OWNER_SKIPPED' };
    const t0 = Date.now();
    const r = await call('act', { observationId: o.result.observationId, ref: field.ref, kind: 'type', value: 'takeover-check', telegraphMs: 6000, expectedOrigin: origin, taskId });
    const st = await call('status');
    const metrics = { refusedAfterMs: Date.now() - t0, ownerInputs: st.ok ? st.result.ownerInputs ?? 0 : 0, takeover: !r.ok && r.code === 'stale-observation' && /owner-input/.test(r.message) };
    if (!metrics.ownerInputs) return { status: 'not-run', code: 'NO_OWNER_CLICK', metrics };
    return metrics.takeover ? { status: 'pass', code: 'TAKEOVER_PAUSED_STEP', metrics } : { status: 'fail', code: r.ok ? 'ACTED_AFTER_TAKEOVER' : 'WRONG_CODE', metrics, detail: { result: r.ok ? 'acted' : `${r.code}: ${r.message}` } };
  });
}
