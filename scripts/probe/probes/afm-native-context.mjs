import { LAUNCHER } from './launcher-client.mjs';
export async function run(ctx) {
 const invoke=async(op,args)=>{
  try {
   const response=await (ctx.fetchImpl??fetch)(LAUNCHER+'/tai/native/invoke',{method:'POST',headers:{'x-locai-client':'locai-app','content-type':'application/json'},body:JSON.stringify({app:'senses',module:'appleModel',op,args,deadlineMs:60000}),signal:AbortSignal.timeout(65000),redirect:'error'});
   const text=await response.text();
   if(text.length>1048576)return {body:{t:'error'}};
   const frames=text.trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
   return {body:frames.findLast(frame=>frame.t==='result'||frame.t==='error')??{}};
  }catch(error){return {notRunning:error?.cause?.code==='ECONNREFUSED',body:{}};}
 };
 const ready=await invoke('availability',{});
 if(ready.notRunning)return {status:'not-run',code:'LOCAI_NOT_RUNNING'};
 if(ready.body?.result?.state!=='available')return {status:'not-run',code:'AFM_UNAVAILABLE'};
 const sessionId='probe-context-'+Date.now();
 try {
  const opened=await invoke('open',{sessionId,instructions:''});
  if(opened.body?.t!=='result')return {status:'fail',code:'AFM_OPEN_FAILED'};
  const reply=await invoke('respond',{sessionId,prompt:'What is 2 plus 2? Reply with only the number.',stream:false,maxTokens:16});
  const data=reply.body?.result, c=data?.contextAccounting;
  const metrics={nativeCounts:c?.basis==='native-components',contextTokens:c?.contextTokens??0,promptTokens:c?.promptTokens??0,instructionTokens:c?.instructionTokens??0,toolTokens:c?.toolTokens??0,countMs:c?.countMs??0,replyMatches:/^4[.!]?$/.test(String(data?.text??'').trim()),retainedHistoryKnown:false,imageUsageKnown:false};
  if(reply.body?.t!=='result')return {status:'fail',code:'AFM_RESPONSE_FAILED'};
  return {status:metrics.nativeCounts&&metrics.contextTokens>0&&metrics.promptTokens>0?'pass':'not-run',code:metrics.nativeCounts?'NATIVE_COMPONENT_COUNTS':'NATIVE_COUNTS_UNAVAILABLE',metrics};
 }finally{await invoke('close',{sessionId});}
}
