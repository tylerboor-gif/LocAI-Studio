// v6.8.7.1 browse-b: Ty takes over. TAI's step waits in its telegraph delay; Ty clicks once inside LocAI Browser's window;
// the step is refused (the look is stale: owner-input) and nothing is typed.
//
// v6.8.7.1.1 (Checkpoint B receipt: ownerInputs 0, refusedAfterMs 3). The look was taken before the "press Enter"
// question, so it had expired (10 s) by the time Ty answered and the step was refused at once, before he could click; the
// app also caps the delay at 2 s (the probe asked for 6). Now: the launcher's own LocAI Browser is quit first (one window
// on screen), the look is taken after Enter, and TAI's step is retried with the real 2 s delay for up to 10 s until a
// click lands. Counts at each layer name where a click went missing:
//   monitorEventsSeen   events LocAI Browser's local monitor saw (any window) — 0: the app never received the click;
//   ownerInputs         of those, in TAI's window — 0 with events seen: the click went to another window;
//   ownerEventsSent     owner-input events LocAI Browser sent to its launcher;
//   launcherReceived    owner-input events the launcher (here the probe's supervisor) received;
//   takeover            TAI's step was refused because Ty took over (the task pauses).
import { withBrowser } from './browse-lib.mjs';
const WINDOW_MS = 10_000;
export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  return withBrowser(ctx, async ({ call, fixtures, origin, taskId, sup }) => {
    let launcherReceived = 0;
    const off = sup.onEvent((e) => { if (e.app === 'browser' && e.event?.type === 'owner-input') launcherReceived++; });
    try {
      await call('open', { url: fixtures.url('form-get'), taskId });
      await call('show');
      const ready = await ctx.ask(`LocAI Browser shows a search page. Press Enter here, then click once anywhere inside that window within ${WINDOW_MS / 1000} seconds.`);
      if (ready == null) return { status: 'not-run', code: 'OWNER_SKIPPED' };
      const t0 = Date.now();
      let r = null, acts = 0, actedBeforeClick = 0;
      ctx.twin?.click?.(call);   // tests only: the twin's stand-in for Ty's click
      while (Date.now() - t0 < WINDOW_MS) {
        const o = await call('observe');   // a fresh look each round (taken after Ty pressed Enter)
        const field = o.ok ? o.result.elements.find(e => /^Search this site/.test(e.name)) : null;
        if (!field) return { status: 'fail', code: 'NO_FIELD' };
        acts++;
        r = await call('act', { observationId: o.result.observationId, ref: field.ref, kind: 'type', value: 'takeover-check', telegraphMs: 2000, expectedOrigin: origin, taskId });
        if (!r.ok) break;
        actedBeforeClick++;   // no click during this step's delay: TAI typed (fixture page); look again and retry
      }
      const st = await call('status');
      const s = st.ok ? st.result : {};
      const metrics = {
        refusedAfterMs: Date.now() - t0, acts, actedBeforeClick,
        monitorInstalled: s.monitorInstalled === true, monitorEventsSeen: Number(s.monitorEventsSeen ?? 0), monitorEventsOtherWindow: Number(s.monitorEventsOtherWindow ?? 0),
        ownerInputs: Number(s.ownerInputs ?? 0), ownerEventsSent: Number(s.ownerEventsSent ?? 0), launcherReceived,
        appActive: s.appActive === true, windowVisible: s.windowVisible === true,
        takeover: !!r && !r.ok && r.code === 'stale-observation' && /owner-input/.test(r.message),
      };
      const detail = { lastStep: r ? (r.ok ? 'acted' : `${r.code}: ${r.message}`) : 'none', where: !metrics.monitorEventsSeen ? 'APP_SAW_NO_EVENT' : !metrics.ownerInputs ? 'EVENTS_IN_ANOTHER_WINDOW' : !metrics.ownerEventsSent ? 'NOT_SENT_TO_LAUNCHER' : !metrics.launcherReceived ? 'LAUNCHER_DID_NOT_RECEIVE' : !metrics.takeover ? 'STEP_NOT_PAUSED' : 'OK' };
      if (!metrics.ownerInputs && !metrics.monitorEventsSeen) return { status: 'not-run', code: 'NO_OWNER_CLICK', metrics, detail };
      if (metrics.takeover) return { status: 'pass', code: 'TAKEOVER_PAUSED_STEP', metrics };
      return { status: 'fail', code: !metrics.ownerInputs ? 'CLICK_NOT_IN_TAI_WINDOW' : !metrics.launcherReceived ? 'OWNER_EVENT_NOT_RECEIVED' : r?.ok ? 'ACTED_AFTER_TAKEOVER' : 'WRONG_CODE', metrics, detail };
    } finally { off(); }
  });
}
