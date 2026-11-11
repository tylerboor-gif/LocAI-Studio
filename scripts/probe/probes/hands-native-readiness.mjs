import { launcher } from './launcher-client.mjs';
// Interface readiness only. Owner native execution, image/profile and model-quality
// acceptance are separate source-bound hands-b probes; live sites remain deferred.
export async function run(ctx) {
  const response = await launcher(ctx, '/tai/native/capabilities');
  if (response.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!response.ok || !response.body?.apps) return { status: 'fail', code: 'NATIVE_CAPABILITIES_UNREADABLE' };
  const modules = response.body.apps.senses?.modules ?? [];
  const metrics = {
    sensesReady: response.body.apps.senses?.state === 'ready',
    appleModelListed: modules.some(m => m.id === 'appleModel'),
    handPoseListed: modules.some(m => m.id === 'handPose'),
    nativeInspectionWired: modules.some(m => m.id === 'hands'),
    nativeExecutorWired: modules.some(m => m.id === 'handsExecutor' && m.scope === 'local-rehearsal-only'),
    afmImageProfilesWired: modules.some(m => m.id === 'hands' && m.imageProfile === true), liveSiteEvaluated: false,
  };
  const wired=metrics.nativeInspectionWired&&metrics.nativeExecutorWired&&metrics.afmImageProfilesWired;
  return { status: wired?'pass':'not-run', code: wired?'NATIVE_PILOT_INTERFACES_REPORTED':'NATIVE_MODEL_GATES_PENDING', metrics:{...metrics,runtimeAcceptanceProven:false} };
}
