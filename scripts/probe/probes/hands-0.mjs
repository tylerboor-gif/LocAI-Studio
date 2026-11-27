// v6.8.8.3 Gate 0 (G0.3), stage g0, step hands-0: can practice run unattended overnight? Ty at the keyboard; the local
// fixture only (house rule: no network, no real site, no credentials). The native executor (HandsExecutor.swift) acts only
// on handsFixtureURL's page, /hands-native-simulation.html, in LocAI's separate practice Chrome profile; its rehearsal is
// one five-step flow (nativeExecution.ts NATIVE_DUMMY_PLAN). The three parking scenarios (standard, owner hand-off, lost
// confirmation) exist only in the page's own pilot (pilot.ts), which the native executor does not drive: so this step runs
// the native flow three times, with its window visible, minimised, and behind another window, and says per run whether it
// completed, how many steps were verified, how long it took and how many owner-input pauses it met (GATE_0.md asks Ty
// whether .3 should give the native fixture the three scenarios). Counts and codes only, from the app's own hands-native
// rows for this exact commit.
import { launcher } from './launcher-client.mjs';
import { sourceRows } from './hands-workspace-evidence.mjs';
import { ensureDummyWindow } from './rehearsal-window.mjs';
import { askOwner } from './onit-a-parts-lib.mjs';
import { HANDS_FAILURES } from './hands-native-owner.mjs';

export const STATES = Object.freeze([
  ['visible', 'Leave the practice Chrome window (LocAI native rehearsal — SIMULATION) visible and do not touch the mouse or keyboard.'],
  ['minimised', 'Minimise the practice Chrome window (the yellow button) first, then do not touch the mouse or keyboard.'],
  ['behind', 'Put another window (Finder, say) in front of the practice Chrome window first, so it is covered, then do not touch the mouse or keyboard.'],
]);
const OWNER_PAUSE = [HANDS_FAILURES.indexOf('OWNER_INPUT_PAUSE') + 1, HANDS_FAILURES.indexOf('OWNER_INPUT_WAIT_TIMEOUT') + 1];
const yes = (a) => ['y', 'yes'].includes(String(a ?? '').trim().toLowerCase());
const nowOf = (ctx) => (ctx.now ?? Date.now)();

/** One window state's run from its hands-native rows (the newest run that started after the question). Pure. */
export function runMetrics(rows) {
  const runs = [...new Set(rows.map((r) => r.runId))].map((id) => rows.filter((r) => r.runId === id).sort((a, b) => a.at - b.at));
  const run = runs.filter((r) => r.some((x) => x.event === 'started' || x.event === 'dispatch')).at(-1) ?? runs.at(-1) ?? [];
  const end = run.findLast((r) => r.event === 'result' && r.metrics?.confirmed);
  const denied = run.findLast((r) => r.event === 'denied');
  const steps = new Set(run.filter((r) => ['receipt', 'reconciled'].includes(r.event) && r.metrics?.persisted && r.metrics?.verified).map((r) => r.metrics.step)).size;
  const first = run[0]?.at, last = (end ?? denied ?? run.at(-1))?.at;
  return {
    ran: run.length > 0, completed: !!end, steps, ms: first != null && last != null ? Math.max(0, last - first) : -1,
    ownerPauses: run.filter((r) => (r.event === 'denied' || r.event === 'paused') && OWNER_PAUSE.includes(Number(r.metrics?.failure))).length,
    failure: !end && Number.isInteger(denied?.metrics?.failure) ? denied.metrics.failure : 0,
  };
}
async function rowsSince(ctx, since) {
  const r = await launcher(ctx, '/tai/telemetry/bench?suite=hands-native&limit=500');
  return r.ok ? sourceRows(r.body.runs, ctx.identity, since, 'hands-native').filter((x) => !String(x.runId).startsWith('inspect-')) : [];
}
export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const page = await ensureDummyWindow(ctx);
  if (page.code) return { status: 'not-run', code: page.code };
  const metrics = { nativeFlowOnly: true, scenariosInNativeFixture: 1 }, codes = [];
  for (const [state, how] of STATES) {
    const since = nowOf(ctx);
    const a = await askOwner(ctx, `hands-0, window ${state}: in LocAI, Test Lab › Native capabilities › Select dummy page. ${how} Then press Approve five dummy steps & run and wait until it ends or stops (up to a minute). Answer y when it has ended, s to skip this one. [y/s]`);
    if (!yes(a)) { metrics[`${state}Skipped`] = true; codes.push('SKIPPED'); continue; }
    const m = runMetrics(await rowsSince(ctx, since));
    for (const [k, v] of Object.entries(m)) metrics[`${state}${k[0].toUpperCase()}${k.slice(1)}`] = v;
    codes.push(!m.ran ? 'NO_RUN' : m.completed ? 'COMPLETED' : 'STOPPED');
  }
  if (codes.every((c) => c === 'SKIPPED')) return { status: 'not-run', code: 'OWNER_SKIPPED', metrics };
  const unattended = metrics.minimisedCompleted === true && metrics.behindCompleted === true;
  return { status: codes.includes('NO_RUN') ? 'fail' : 'pass', code: codes.includes('NO_RUN') ? 'A_RUN_LEFT_NO_ROWS' : unattended ? 'RUNS_UNATTENDED' : metrics.visibleCompleted ? 'NEEDS_A_VISIBLE_WINDOW' : 'DID_NOT_COMPLETE', metrics };
}
