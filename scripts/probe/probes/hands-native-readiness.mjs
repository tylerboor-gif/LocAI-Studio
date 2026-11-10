import { launcher } from './launcher-client.mjs';
// This candidate binds execution only to the fake site. Native/model gates must
// stay visibly incomplete even if every deterministic and owner UI check passes.
export async function run(ctx) {
  const response = await launcher(ctx, '/tai/native/capabilities');
  if (response.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!response.ok || !response.body?.apps) return { status: 'fail', code: 'NATIVE_CAPABILITIES_UNREADABLE' };
  const modules = response.body.apps.senses?.modules ?? [];
  const metrics = {
    sensesReady: response.body.apps.senses?.state === 'ready',
    appleModelListed: modules.some(m => m.id === 'appleModel'),
    handPoseListed: modules.some(m => m.id === 'handPose'),
    nativeExecutorWired: false, afmImageProfilesWired: false, liveSiteEvaluated: false,
  };
  return { status: 'not-run', code: 'NATIVE_MODEL_GATES_PENDING', metrics };
}
