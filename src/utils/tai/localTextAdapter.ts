/** The existing responder without a microphone or speech backend. Same session/controller/history contract. */
import type { TaiResponder } from './responder';
import { seatedName } from './localModels';   // v6.8.8.9 s6 (0b.6): the seat's name
import { bindSignalToTurn } from './origin/turnOrigin';
import { beginTurnFloor, endTurnFloor } from './floor/turnFloor';   // v6.9.1 s1 (0.2)
import { replyTurnIdOf, turnsBefore } from './sessionProtocol';   // v6.8.8.9 s2 (A3)
import type { TaiVoiceAdapter, TaiAdapterConnectContext } from './voiceAdapter';
export function createLocalTextAdapter(responder:TaiResponder):TaiVoiceAdapter {
  let ctx:TaiAdapterConnectContext|null=null,job:AbortController|null=null,active:string|null=null,turn=0,stopped=false;
  const emit:TaiAdapterConnectContext['sink']['emit']=e=>{if(ctx&&!stopped&&!ctx.signal.aborted)ctx.sink.emit(e);};
  return{mode:'qwen-text',get label(){return `Local ${seatedName()} · text only`;},
    capabilities:{capture:false,playback:false,responder:'qwen-local',remoteCancel:false,serverTruncate:'unsupported',voiceSelection:false,onDevice:true,bargeIn:'stop-control-only'},
    disclosure:{egress:'none',provider:'local-qwen',costClass:'local-zero',billingModality:'none',get billing(){return `${seatedName()} runs locally. No provider model charge; read-only retrieval requires separate exact approval.`;},privacy:'No microphone is opened; typed conversation stays on this Mac except a separately approved read-only retrieval.',ratePerMinuteUsd:null,rateSource:null,rateAsOf:null},
    availability:()=>responder.availability?.()??Promise.resolve({available:false,reason:'No local responder installed'}),async voices(){return[];},
    async connect(c){ctx=c;await responder.prepare?.(c.signal);if(c.signal.aborted)throw new DOMException('Cancelled','AbortError');emit({type:'session.connected',at:Date.now(),model:responder.model});},
    async startCapture(){},async stopCapture(){},
    async sendText(turnId,text){const c=ctx;if(!c||stopped||c.signal.aborted)throw new Error('Start local text intelligence first');job?.abort();const mine=new AbortController();job=mine;
      const deliveries:Array<()=>void>=[];
      const signal=AbortSignal.any([mine.signal,c.signal]),id=`local-text-${++turn}`;active=id;
      emit({type:'response.started',at:Date.now(),responseId:id,source:'qwen-local',model:responder.model,speechSource:'none'});
      beginTurnFloor(turnId);   // v6.9.1 s1 (0.2): a typed turn holds the floor as a spoken one does
      bindSignalToTurn(signal,turnId);try{const answer=await responder.respond(text,{turnIndex:turn,origin:'typed',currentTurnId:turnId,replyTurnId:replyTurnIdOf(id),sessionId:c.sessionId,onDelivery:(_text,delivered)=>{deliveries.push(()=>delivered('text-shown'));},history:turnsBefore(c.getConversation?.(),replyTurnIdOf(id)),behaviorText:(c.getBehavior?.()??c.behavior)?.text,signal,
        onText:delta=>{if(!signal.aborted&&job===mine)emit({type:'response.generated',at:Date.now(),responseId:id,text:delta,cumulative:false});},
        onThought:delta=>{if(!signal.aborted&&job===mine&&delta)emit({type:'response.thought',at:Date.now(),responseId:id,text:delta});},   // v6.8.8.10 s1 (A3)
        onReceipt:receipt=>{if(!signal.aborted&&job===mine)emit({type:'response.local-receipt',at:Date.now(),responseId:id,receipt});},
        onEvidence:(receipts,recommendation)=>{if(!signal.aborted&&job===mine)emit({type:'response.evidence',at:Date.now(),responseId:id,receipts,recommendation});},
      });if(signal.aborted||job!==mine)return;if(!responder.streaming)emit({type:'response.generated',at:Date.now(),responseId:id,text:answer,cumulative:true});emit({type:'response.completed',at:Date.now(),responseId:id,audible:false});for(const delivered of deliveries)delivered();}
      catch(e){if(signal.aborted||(e as Error)?.name==='AbortError')emit({type:'response.cancelled',at:Date.now(),responseId:id,remote:false});else emit({type:'error',at:Date.now(),reason:e instanceof Error?e.message:String(e),retryable:true});}
      finally{if(job===mine){job=null;active=null;}endTurnFloor(turnId);}
    },
    async interrupt(id){job?.abort();if(id??active)emit({type:'response.cancelled',at:Date.now(),responseId:(id??active)!,remote:false});},
    async stop(){if(stopped)return;stopped=true;job?.abort();await responder.close?.();ctx=null;},dispose(){job?.abort();},
  };
}
