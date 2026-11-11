import { invokeNative } from './native-client.mjs';
// Two short synthetic turns, same session. The answer must reflect the native profile,
// not just self-reported bridge metadata. No tools, speech, capture or private history.
export async function run(ctx) {
  const ready=await invokeNative(ctx,'appleModel','availability');
  if(ready.notRunning)return {status:'not-run',code:'LOCAI_NOT_RUNNING'};
  if(ready.body?.result?.state!=='available'||ready.body?.result?.workingProfiles!==true)return {status:'not-run',code:'NATIVE_WORKING_PROFILES_UNAVAILABLE'};
  const sessionId=`probe-working-${Date.now()}`,metrics={turns:0,modesMatched:0,nativeProfiles:0,retainedHistoryKnown:false,imageUsageKnown:false};
  try {
    const open=await invokeNative(ctx,'appleModel','open',{sessionId,instructions:'Report the current working state stated in your instructions. If none is stated, reply unknown.'});
    if(open.body?.t!=='result')return {status:'fail',code:'WORKING_PROFILE_OPEN_FAILED'};
    for(const workingMode of ['planning','verification']){
      const r=await invokeNative(ctx,'appleModel','respond',{sessionId,workingMode,prompt:'Name your current working state using just its lowercase name.',maxTokens:16,temperature:0,stream:false});
      if(r.body?.t!=='result')return {status:'fail',code:'WORKING_PROFILE_RESPONSE_FAILED',metrics};
      metrics.turns++;
      if(r.body.result.workingProfile==='native-dynamic-profile')metrics.nativeProfiles++;
      if(String(r.body.result.text).trim().toLowerCase().replace(/[.!]$/,'')===workingMode)metrics.modesMatched++;
      if(r.body.result.turn!==metrics.turns)return {status:'fail',code:'WORKING_PROFILE_SESSION_RESET',metrics};
    }
    return {status:metrics.modesMatched===2&&metrics.nativeProfiles===2?'pass':'fail',code:'SAME_SESSION_NATIVE_WORKING_TRANSITIONS',metrics};
  } finally {await invokeNative(ctx,'appleModel','close',{sessionId});}
}
