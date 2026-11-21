import { invokeNative } from './native-client.mjs';
import { bundleApp } from './pickup-lib.mjs';
// Two short synthetic turns, same session. The answer must reflect the native profile,
// not just self-reported bridge metadata. No tools, speech, capture or private history.
// v6.8.8 P1a (item 3): LocAI Senses no longer has wording of its own for the working state; it places the line LocAI
// sends (`workingLine`). The probe sends the app's own line (workingMode.ts workingGuidance), as TAI does.
const appLine = async (root) => (await bundleApp(root, "export { workingGuidance } from './src/utils/tai/workingMode';", 'working-line')).workingGuidance;
export async function run(ctx) {
  const ready=await invokeNative(ctx,'appleModel','availability');
  if(ready.notRunning)return {status:'not-run',code:'LOCAI_NOT_RUNNING'};
  if(ready.body?.result?.state!=='available'||ready.body?.result?.workingProfiles!==true)return {status:'not-run',code:'NATIVE_WORKING_PROFILES_UNAVAILABLE'};
  const sessionId=`probe-working-${Date.now()}`,metrics={turns:0,modesMatched:0,nativeProfiles:0,retainedHistoryKnown:false,imageUsageKnown:false};
  let line;
  try { line=ctx.workingGuidance??await appLine(ctx.root??process.cwd()); } catch { return {status:'fail',code:'APP_CODE_NOT_READ'}; }
  try {
    const open=await invokeNative(ctx,'appleModel','open',{sessionId,instructions:'Report the current working state stated in your instructions. If none is stated, reply unknown.'});
    if(open.body?.t!=='result')return {status:'fail',code:'WORKING_PROFILE_OPEN_FAILED'};
    for(const workingMode of ['planning','verification']){
      const r=await invokeNative(ctx,'appleModel','respond',{sessionId,workingMode,workingLine:line(workingMode),prompt:'Name your current working state using just its lowercase name.',maxTokens:16,temperature:0,stream:false});
      if(r.body?.t!=='result')return {status:'fail',code:'WORKING_PROFILE_RESPONSE_FAILED',metrics};
      metrics.turns++;
      if(r.body.result.workingProfile==='native-dynamic-profile')metrics.nativeProfiles++;
      if(String(r.body.result.text).trim().toLowerCase().replace(/[.!]$/,'')===workingMode)metrics.modesMatched++;
      if(r.body.result.turn!==metrics.turns)return {status:'fail',code:'WORKING_PROFILE_SESSION_RESET',metrics};
    }
    return {status:metrics.modesMatched===2&&metrics.nativeProfiles===2?'pass':'fail',code:'SAME_SESSION_NATIVE_WORKING_TRANSITIONS',metrics};
  } finally {await invokeNative(ctx,'appleModel','close',{sessionId});}
}
