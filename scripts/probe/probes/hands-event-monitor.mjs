import { invokeNative } from './native-client.mjs';
import { sleep } from './launcher-client.mjs';
// Does LocAI Senses' owner-input monitor (the native supervision guard) receive physical input in the agent's event
// loop? Counts only; nothing is captured and nothing is enabled. Pointer input is counted apart from keys, so the Enter
// press that answers the prompt cannot pass this step on its own.
export async function run(ctx) {
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const read = () => invokeNative(ctx, 'hands', 'supervision', {}, 5000);
  const before = await read();
  if (before.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (before.body?.t !== 'result') return { status: 'not-run', code: 'SUPERVISION_DIAGNOSTIC_UNAVAILABLE' };
  const b = before.body.result, metrics = { monitorInstalled: b.monitorInstalled === true, pointerEventsDelivered: 0, keyEventsDelivered: 0, ownerInputObserved: false };
  if (!metrics.monitorInstalled) return { status: 'fail', code: 'EVENT_MONITOR_NOT_INSTALLED', metrics };
  // Any answer except s measures: the movement is the evidence, not the typed reply.
  const a = String(await ctx.ask('Move the mouse around for a second (no click needed), then press Enter. (s to skip)') ?? '').trim().toLowerCase();
  if (a === 's' || a === 'skip') return { status: 'not-run', code: 'OWNER_SKIPPED', metrics };
  await (ctx.delayImpl ?? sleep)(300);
  const after = await read();
  if (after.body?.t !== 'result') return { status: 'not-run', code: 'SUPERVISION_DIAGNOSTIC_UNAVAILABLE', metrics };
  const r = after.body.result;
  metrics.pointerEventsDelivered = Math.max(0, (r.pointerInputEvents ?? 0) - (b.pointerInputEvents ?? 0));
  metrics.keyEventsDelivered = Math.max(0, (r.keyInputEvents ?? 0) - (b.keyInputEvents ?? 0));
  metrics.ownerInputObserved = r.ownerInputObserved === true;
  return metrics.pointerEventsDelivered > 0 && metrics.ownerInputObserved ? { status: 'pass', code: 'EVENT_MONITOR_DELIVERED', metrics } : { status: 'fail', code: 'EVENT_MONITOR_SILENT', metrics };
}
