import {personaFor} from './persona';
import {BRAIN_MANIFESTS} from './brains/manifests';
/** Google native Live protocol; one selected credential, one explicit connection, no retry/fallback. */
import type { TaiVoiceAdapter, TaiAdapterConnectContext } from './voiceAdapter';
import type { MinimalSocket, RealtimeAudioIO } from './xaiRealtimeAdapter';
import type { GeminiLiveProfile } from './geminiLiveProfiles';
import { recordGeminiLiveValidation } from './geminiLiveProfiles';
import { geminiLiveTerms } from '../exactPricing';
import { GEMINI_LIVE_TOOL_MODELS } from '../../../scripts/gemini-live-wire.mjs';   // v6.8.8.10 s3 (Gate B2)
import type { RealtimeToolDeclaration } from '../../../scripts/tai-native/realtime-tools.d.mts';
import { GEMINI_LIVE_MODEL, GEMINI_LIVE_LABELS, GEMINI_LIVE_SOCKET, geminiLiveSetup, googlePcmEncode, googlePcmDecode, geminiLiveUsageEstimate, googleUsageFacts, geminiLiveRatesLabel, GEMINI_LIVE_VOICES } from './geminiLiveProtocol';
import { settleGeminiLiveToken, markGeminiLiveActive, type GeminiLiveToken } from './geminiLiveBroker';
import { geminiLiveConsentProblem } from './geminiLiveConsent';

/** v6.8.8.10 s3 (Gate A3): a handle names the model it was given under (absent: 3.8 Live, the only model before). */
export interface GeminiLiveResumption { handle:string;profileId:string;revision:number;at:number;voiceId?:string|null;model?:string }
export function compatibleGeminiResumption(r:GeminiLiveResumption|null|undefined,p:GeminiLiveProfile,at=Date.now(),voiceId?:string|null,model:string=GEMINI_LIVE_MODEL):r is GeminiLiveResumption {
  // s3 (A3): a 3.8 Live handle is never replayed onto Live 1, nor the other way
  return !!r && r.profileId===p.id && r.revision===p.revision && r.at<=at && at-r.at<2*3600000 && !!r.handle && (voiceId===undefined||(r.voiceId??null)===voiceId) && (r.model??GEMINI_LIVE_MODEL)===model;
}
export function createGeminiLiveAdapter(opts:{profile:GeminiLiveProfile;hasCredential:()=>boolean;
  readiness:()=>ReturnType<typeof import('./geminiLiveBroker').geminiLiveBrokerStatus>;
  mint:(ctx:TaiAdapterConnectContext,resumeHandle:string,tools?:readonly RealtimeToolDeclaration[])=>Promise<GeminiLiveToken>;
  /** v6.8.8.10 s3 (Gate B2): the functions this session may be offered (brains/realtimeTools.ts realtimeToolList; none with his
   *  switch off), and how a call runs (runRealtimeTool). Only on a model in GEMINI_LIVE_TOOL_MODELS, and only names the
   *  session's consent carries. */
  toolList?:()=>readonly RealtimeToolDeclaration[];
  /** v6.8.8.10 s3 (Gate C1): one camera snapshot for look_camera (senses/cloudPicture.ts: the confirmed frame, never kept). */
  look?:(o:{what:string;signal:AbortSignal;sessionId?:string})=>Promise<{ok:true;picture:{mimeType:string;data:string;bytes:number};discard:()=>Promise<unknown>}|{ok:false;said:string;code:string}>;
  runTool?:(call:{id:string;name:string;args:unknown},o:{offered:readonly string[];text:string;sessionId?:string;turnId?:string;signal?:AbortSignal;look?:(what:string)=>Promise<{ok:boolean;output:string;outcome:string}>})=>Promise<{ok:boolean;output:string;outcome:string;route:Record<string,unknown>}>;
  socket:(url:string)=>MinimalSocket;audio:RealtimeAudioIO;now?:()=>number;connectTimeoutMs?:number;
  getResumption?:()=>GeminiLiveResumption|null;setResumption?:(r:GeminiLiveResumption|null)=>void;
  /** v6.8.5.2 — this session's activity-detection settings (fixed at session start) and their receipt for the session record. */
  activity?:Record<string,string|number>;config?:import('./sessionProtocol').TaiConfigReceiptV1;
  /** v6.8.8.10 s3 (Gate A3): the session's Live model (GEMINI_LIVE_MODELS; default 3.8 Live) and Live 1's thinking level. */
  model?:string;thinkingLevel?:string;
}):TaiVoiceAdapter {
  const now=opts.now??Date.now,p=opts.profile,model=opts.model??GEMINI_LIVE_MODEL,terms=geminiLiveTerms(p.tier,model);   // s4 (0.3): the chosen model's record and date
  const thinkingLevel=opts.thinkingLevel??'',modelLabel=(GEMINI_LIVE_LABELS as Record<string,string>)[model]??model;
  // Gate B2: the functions declared this session, calls still running (by Google's call id), what he last said, and the
  // tool records each reply carries (route.realtimeTools accumulates).
  let offered:readonly RealtimeToolDeclaration[]=[],interaction:'IN_PROGRESS'|'IDLE'|null=null,lastUserText='',lastUserTurn:string|null=null;
  const pendingTools=new Map<string,AbortController>(),toolRecords=new Map<string,Array<Record<string,unknown>>>();
  let ctx:TaiAdapterConnectContext|null=null,ws:MinimalSocket|null=null,token:GeminiLiveToken|null=null;
  let closing=false,attempted=false,setupAccepted=false,capture=false,active:string|null=null,outputTurn:string|null=null,seq=0,inputId:string|null=null,inputText='';
  let stopTask:Promise<void>|null=null, cancelSetup:(()=>void)|null=null;
  let lifetime:ReturnType<typeof setTimeout>|null=null,observations=0,settled=false;
  const responses=new Map<string,{text:string;receivedMs:number;cancelled:boolean;generatedDone:boolean;playing:boolean}>();
  const emit:TaiAdapterConnectContext['sink']['emit']=e=>{if(ctx&&!ctx.signal.aborted)ctx.sink.emit(e);};
  const send=(e:unknown)=>{if(ws?.readyState===1&&!closing)ws.send(JSON.stringify(e));};
  const heard=(r:{text:string;receivedMs:number},ms:number)=>r.receivedMs>0?r.text.slice(0,Math.floor(r.text.length*Math.min(1,ms/r.receivedMs))).replace(/\s+\S*$/,''):'';
  /* v6.8.8.10 s4 (0.3): his spoken turn ends when her answer, a tool call, the provider's turn end or Stop comes, not only on
     `inputTranscription.finished` (Gemini Live 1 never sends it: every turn of a session ran into one partial, and a tool
     call was handed no words). One final per turn, as xaiRealtimeAdapter.ts flushUser; nothing is emitted for an empty one. */
  const flushInput=(onAbort=false)=>{
    if(!inputId||!inputText.trim())return;
    const e={type:'user.final' as const,at:now(),turnId:inputId,text:inputText,source:'gemini-transcribed' as const};
    // Stop: the controller aborts the session's signal before it stops the adapter, so the abort itself carries his last
    // words (onAbort: the sink is told while the session still holds the turn; emit() drops anything after the abort).
    if(onAbort){if(ctx&&!closing)ctx.sink.emit(e);}else emit(e);
    lastUserText=inputText;lastUserTurn=inputId;inputId=null;inputText='';
  };
  const ensureResponse=()=>{
    if(outputTurn)return outputTurn;
    flushInput();   // s4 (0.3): a new answer starts, so what he said before it is one finished turn
    // Provider turn completion is not proof that this browser drained its audio queue.
    // A new response supersedes unfinished local playback; never overlap two responses or invent remote truncation.
    if(active&&responses.has(active))clearResponse(active,false);
    if(responses.size>=200)throw new Error('Google response count bound reached');
    const id=`google-${++seq}`;outputTurn=id;active=id;
    responses.set(id,{text:'',receivedMs:0,cancelled:false,generatedDone:false,playing:false});
    emit({type:'response.started',at:now(),responseId:id,source:'gemini-live',model:{requested:model,resolved:model,...(opts.config?{config:opts.config}:{})}});return id;
  };
  const clearResponse=(id:string,remote:boolean)=>{
    const r=responses.get(id);if(!r||r.cancelled)return;
    const ms=opts.audio.clear(id);r.cancelled=true;r.playing=false;
    emit({type:'playback.ended',at:now(),responseId:id,completed:false,heardText:heard(r,ms),heardMs:ms,basis:'proportional-estimate'});
    emit({type:'response.cancelled',at:now(),responseId:id,remote});if(active===id)active=null;
  };
  const fail=(reason:string,retryable=true)=>{if(closing)return;emit({type:'error',at:now(),reason,retryable,hint:'Google session ended. No automatic reconnect or Free-to-Paid fallback; review and deliberately Start again.'});void stop(reason);};
  opts.audio.onPlayback(e=>{
    const r=responses.get(e.responseId);if(!r||r.cancelled)return;
    if(e.type==='started'){r.playing=true;emit({type:'playback.started',at:now(),responseId:e.responseId});}
    else if(e.type==='progress')emit({type:'playback.progress',at:now(),responseId:e.responseId,heardMs:e.playedMs,heardText:heard(r,e.playedMs),basis:'proportional-estimate'});
    else{r.playing=false;if(active===e.responseId)active=null;emit({type:'playback.ended',at:now(),responseId:e.responseId,heardMs:e.playedMs,heardText:e.completed?r.text:heard(r,e.playedMs),completed:!!e.completed,basis:e.completed?'played-to-completion':'proportional-estimate'});}
  });
  /** B2: one function call: run through LocAI (brains/realtimeTools.ts), its result sent back with no `scheduling` (Google
   *  refuses one under deeper thinking), its use recorded on the reply it came in. Never a name the session did not declare. */
  function runCall(c:TaiAdapterConnectContext,rid:string,call:{id?:unknown;name?:unknown;args?:unknown}){
    const id=String(call.id??'').slice(0,128),name=String(call.name??'').slice(0,64);
    if(!id||pendingTools.has(id))return;
    const ac=new AbortController(),onAbort=()=>ac.abort();c.signal.addEventListener('abort',onAbort,{once:true});pendingTools.set(id,ac);
    /* C1, s4 (0.4): look_camera: one frame, attached to this call's own result as a FunctionResponsePart (inline base64,
       displayName camera_snapshot, referenced from the response as {$ref}), so the picture and the result arrive as ONE
       message: Google gives realtimeInput no ordering against toolResponse, and a separate video frame was answered
       before it landed ("The photo didn't come through"). Never a File API reference, never a second frame; the launcher's
       slot is discarded once the result is sent (or the call ends without one). The reply keeps counts only (route.liveLook). */
    let snapshot:{mimeType:string;data:string;bytes:number;discard:()=>Promise<unknown>}|null=null;
    const look=async(what:string)=>{
      if(!opts.look)return{ok:false,output:'LocAI cannot take a photo in this session.',outcome:'no-camera'};
      const r=await opts.look({what,signal:ac.signal,sessionId:c.sessionId});
      if(!r.ok){emit({type:'response.route',at:now(),responseId:rid,route:{liveLook:{ok:false,code:r.code.slice(0,40)}} as never});return{ok:false,output:r.said,outcome:r.code};}
      if(closing||ac.signal.aborted){void r.discard().catch(()=>undefined);return{ok:false,output:'',outcome:'cancelled'};}
      snapshot={mimeType:r.picture.mimeType,data:r.picture.data,bytes:r.picture.bytes,discard:r.discard};
      return{ok:true,output:'LocAI took one photo with his camera; it is attached to this result as camera_snapshot. Answer from what it shows; say so if it is unclear.',outcome:'sent'};
    };
    const dropSnapshot=()=>{const s=snapshot;snapshot=null;if(s)void s.discard().catch(()=>undefined);};
    const run=opts.runTool?opts.runTool({id,name,args:call.args},{offered:offered.map(t=>t.name),text:lastUserText,sessionId:c.sessionId,...(lastUserTurn?{turnId:lastUserTurn}:{}),signal:ac.signal,look})
      :Promise.resolve({ok:false,output:'LocAI could not run that here.',outcome:'no-runner',route:{realtimeTools:[{name,ok:false,outcome:'no-runner',ms:0}]}});
    void run.catch(()=>({ok:false,output:'LocAI could not run that just now.',outcome:'error',route:{realtimeTools:[{name,ok:false,outcome:'error',ms:0}]}})).then(r=>{
      c.signal.removeEventListener('abort',onAbort);
      if(closing||ac.signal.aborted||pendingTools.get(id)!==ac){dropSnapshot();return;}
      pendingTools.delete(id);
      const pic=r.ok?snapshot:null;
      send({toolResponse:{functionResponses:[pic
        ?{id,name,response:{output:r.output,image:{$ref:'camera_snapshot'}},parts:[{inlineData:{mimeType:pic.mimeType,data:pic.data,displayName:'camera_snapshot'}}]}
        :{id,name,response:{output:r.output}}]}});
      if(pic)emit({type:'response.route',at:now(),responseId:rid,route:{liveLook:{ok:true,bytes:pic.bytes}} as never});
      dropSnapshot();
      const list=[...(toolRecords.get(rid)??[]),...(((r.route as {realtimeTools?:Array<Record<string,unknown>>}).realtimeTools)??[]).map(x=>({...x,...(interaction==='IDLE'?{afterIdle:true}:{})}))].slice(-12);toolRecords.set(rid,list);   // afterIdle: her interaction had ended; Google speaks the result as a new utterance
      emit({type:'response.route',at:now(),responseId:rid,route:{...r.route,realtimeTools:list,} as never});
    });
  }
  function stop(reason:string):Promise<void>{
    if(stopTask)return stopTask;
    flushInput();   // s4 (0.3): what he said before Stop is kept as his turn
    closing=true;capture=false;cancelSetup?.();cancelSetup=null;for(const a of pendingTools.values())a.abort();pendingTools.clear();
    stopTask=(async()=>{
    if(lifetime)clearTimeout(lifetime);lifetime=null;
    opts.audio.stopCapture();emit({type:'mic.stopped',at:now(),reason:'stop'});
    for(const [id,r]of responses)if(!r.cancelled&&(r.playing||!r.generatedDone))clearResponse(id,false);
    opts.audio.clear(null);const mine=ws;ws=null;if(mine){mine.onmessage=null;mine.onclose=null;mine.onerror=null;mine.onopen=null;try{mine.close(1000,'LocAI session stopped');}catch{/* closed */}}
    await settleGeminiLiveToken(token,p,observations,!attempted);settled=true;token=null;
    void reason;
    })();return stopTask;
  }
  return {
    mode:p.tier==='free'?'gemini-live-free':'gemini-live-paid',label:`Gemini ${modelLabel} · ${p.tier} profile`,
    capabilities:{capture:true,playback:true,responder:'gemini-live',remoteCancel:false,serverTruncate:'unsupported',voiceSelection:true,onDevice:false,bargeIn:'natural'},
    disclosure:{egress:'google-live',costClass:p.tier==='free'?'conditional-free':'paid',provider:'gemini',profileId:p.id,profileRevision:p.revision,tier:p.tier,billingModality:'tokens',tokenRatesLabel:geminiLiveRatesLabel(p.tier,model),
      billing:p.tier==='free'?'Eligible Free model input/output is $0. LocAI can\'t verify this project\'s billing tier (unverified), so usage is recorded as Unknown, never as a free invoice.': 'Paid token session, billed at the published rates below. The session total is unbounded until Google reports usage, so Hard Stop cannot admit it.',
      privacy:`Audio and conversation go to Google. ${terms.privacy} Profile: ${p.label}. Billing tier is owner-declared, not independently verified.`,
      ratePerMinuteUsd:null,rateSource:terms.source,rateAsOf:terms.asOf,
      takes:{tools:(GEMINI_LIVE_TOOL_MODELS as readonly string[]).includes(model),pictures:(GEMINI_LIVE_TOOL_MODELS as readonly string[]).includes(model)}},   // s4 (0.2): Live 1 takes both; 3.8 Live neither
    async availability(){if(!opts.hasCredential())return{available:false,state:'credential-missing',reason:'Configure this exact profile in Gemini Accounts; no default/fallback key.'};return opts.readiness();},
    resumptionAvailable(voiceId=null){const r=opts.getResumption?.();return compatibleGeminiResumption(r,p,now(),voiceId,model)?{expiresAt:r.at+2*3600000}:null;},
    async voices(){return GEMINI_LIVE_VOICES.map(v=>({...v}));}, // Official prebuilt roster; no live/provider request.
    async connect(c){
      if(ctx)throw new Error('Live adapter is single-use; explicitly Start a new connection');
      const approval=c.consent;
      const problem=geminiLiveConsentProblem(approval,{profileId:p.id,tier:p.tier});if(problem)throw new Error(`Exact Live profile approval required: ${problem}`);
      ctx=c;closing=false;c.signal.addEventListener('abort',()=>flushInput(true),{once:true});   // s4 (0.3): Stop keeps what he just said
      const abort=()=>{void stop('setup/session aborted');};c.signal.addEventListener('abort',abort,{once:true});
      if(c.signal.aborted){await stop('cancelled before setup');throw new DOMException('Cancelled','AbortError');}
      try{
        let resume='';
        if(approval!.resume){const r=opts.getResumption?.();if(!compatibleGeminiResumption(r,p,now(),c.voiceId,model))throw new Error('No compatible current resumption handle; start a fresh approved session.');resume=r.handle;}
        // B2: no more than the consent names, and only on a model that takes functions (the wire refuses any other)
        offered=(GEMINI_LIVE_TOOL_MODELS as readonly string[]).includes(model)?(opts.toolList?.()??[]).filter(t=>approval!.tools.includes(t.name)):[];
        const expected=geminiLiveSetup({persona:personaFor(BRAIN_MANIFESTS['gemini-live'],c.behavior?.text).text,resumeHandle:resume,voiceName:c.voiceId??'',activity:opts.activity??{},model,thinkingLevel,tools:[...offered]});
        token=await opts.mint(c,resume,offered);
        if(c.signal.aborted||closing){await settleGeminiLiveToken(token,p,0,true);token=null;throw new DOMException('Cancelled','AbortError');}
        if(token.newSessionExpiresAt<=now()||token.expiresAt<=now())throw new Error('Ephemeral token expired before connection; deliberate new Start required');
        if(JSON.stringify(token.setup)!==JSON.stringify(expected))throw new Error('Broker Live configuration does not match this approved session');
        await markGeminiLiveActive(token);
        if(c.signal.aborted||closing)throw new DOMException("Cancelled","AbortError");
        emit({type:"session.economic",at:now(),economicRequestId:token.economicRequestId??null});
        attempted=true;
        await new Promise<void>((resolve,reject)=>{
          const mine=opts.socket(`${GEMINI_LIVE_SOCKET}?access_token=${encodeURIComponent(token!.value)}`);ws=mine;
          let ready=false,chain=Promise.resolve();
          const finish=(err?:Error)=>{if(ready)return;ready=true;cancelSetup=null;clearTimeout(timeout);c.signal.removeEventListener('abort',cancel);err?reject(err):resolve();};
          const cancel=()=>finish(new DOMException('Cancelled','AbortError'));cancelSetup=cancel;
          const timeout=setTimeout(()=>finish(new Error('Google Live setup timed out; no fallback')),opts.connectTimeoutMs??20000);
          c.signal.addEventListener('abort',cancel,{once:true});if(c.signal.aborted)cancel();
          mine.onopen=()=>{if(c.signal.aborted||closing)return;send({setup:token!.setup});};
          mine.onerror=()=>{finish(new Error('Google Live socket failed'));fail('Google Live socket failed; billing completeness unknown.');};
          mine.onclose=e=>{finish(new Error(`Google Live closed before setup (code ${e.code})`));if(!closing)fail(`Google Live connection closed (code ${e.code}); quota/authorization/network outcome needs review.`);};
          mine.onmessage=e=>{chain=chain.then(async()=>{
            if(closing||c.signal.aborted||mine!==ws)return;
            const raw=e.data instanceof Blob?await e.data.text():typeof e.data==='string'?e.data:null;
            if(!raw||raw.length>1024*1024)throw new Error('Invalid or oversized Google Live frame');
            const message=JSON.parse(raw);
            if(message.error){finish(new Error('Google Live provider error'));fail('Google Live provider error; no fallback.');return;}
            if(message.setupComplete){if(setupAccepted)return;setupAccepted=true;recordGeminiLiveValidation(p.id,p.revision);
              emit({type:'session.connected',at:now(),inputFormat:{channels:1,sampleRateHz:16000,encoding:'pcm16'},outputFormat:{channels:1,sampleRateHz:24000,encoding:'pcm16'},model:{requested:model,resolved:model,...(opts.config?{config:opts.config}:{})}});
              lifetime=setTimeout(()=>fail('Google ephemeral token connection lifetime reached'),Math.max(1,token!.expiresAt-now()));finish();}
            if(!setupAccepted)return;
            if(message.sessionResumptionUpdate){const r=message.sessionResumptionUpdate;
              const valid=r.resumable===true&&typeof r.newHandle==='string'&&r.newHandle.length>0&&r.newHandle.length<=4096;
              opts.setResumption?.(valid?{handle:r.newHandle,profileId:p.id,revision:p.revision,at:now(),voiceId:c.voiceId,model}:null);
              emit({type:'session.recovery',at:now(),canResume:valid,reason:valid?'Provider supplied a resumable state. A new connection requires fresh explicit approval; no automatic reconnect.':'Provider state is not resumable.'});}
            if(message.goAway){emit({type:'session.recovery',at:now(),canResume:!!opts.getResumption?.(),reason:'Google GoAway received; connection stopped. Resume only with deliberate approval and a compatible handle.'});fail('Google requested connection renewal (GoAway); stopped without reconnect.');return;}
            if(message.toolCall){if(!offered.length){fail('Google requested a tool despite tools being disabled. Nothing executed.');return;}
              flushInput();   // s4 (0.3): his words before the call are the turn it answers (runTool's text)
              const calls=Array.isArray(message.toolCall.functionCalls)?message.toolCall.functionCalls:[];
              if(!calls.length||calls.length>4)throw new Error('Google Live tool call out of bounds');
              const rid=outputTurn??active??ensureResponse();
              for(const call of calls)runCall(c,rid,call);   // B2: never awaited here: under NON_BLOCKING she goes on speaking
              return;}
            // B2: Google withdrew calls (he spoke over her, or the interaction moved on): their results are never sent
            if(message.toolCallCancellation){for(const id of Array.isArray(message.toolCallCancellation.ids)?message.toolCallCancellation.ids:[]){pendingTools.get(String(id))?.abort();pendingTools.delete(String(id));}return;}
            const content=message.serverContent;
            if(content){
              /* B2: with tools that do not block her, one interaction can hold several utterances: Google says IN_PROGRESS until
                 it is IDLE. Each utterance stays its own reply; a call's record and result belong to the reply it came in. */
              if(content.interactionStatus==='IN_PROGRESS'||content.interactionStatus==='IDLE')interaction=content.interactionStatus;
              
              if(content.interimInputTranscription?.text){inputId??=`google-user-${++seq}`;emit({type:'user.partial',at:now(),turnId:inputId,text:String(content.interimInputTranscription.text),source:'gemini-transcribed',cumulative:true});}
              if(content.inputTranscription){inputId??=`google-user-${++seq}`;const t=content.inputTranscription;if(typeof t.text==='string')inputText+=t.text;
                if(inputText.length>16000)throw new Error('Google input transcript exceeded bound');
                if(t.finished===true)flushInput();
                else if(inputText)emit({type:'user.partial',at:now(),turnId:inputId,text:inputText,source:'gemini-transcribed',cumulative:true});
              }
              if(content.outputTranscription?.text){const id=ensureResponse(),r=responses.get(id)!;if(!r.cancelled){r.text+=String(content.outputTranscription.text);if(r.text.length>16000)throw new Error('Google output transcript exceeded bound');emit({type:'response.generated',at:now(),responseId:id,text:r.text,cumulative:true});}}
              for(const part of content.modelTurn?.parts??[]){if(part.thought)continue;
                if(part.inlineData){const b=part.inlineData;if(typeof b.data!=='string'||!/^audio\/pcm(?:;rate=24000)?$/.test(b.mimeType??''))throw new Error('Unsupported Google Live audio format');
                  const id=ensureResponse(),r=responses.get(id)!;if(r.cancelled)continue;const pcm=googlePcmDecode(b.data);r.receivedMs+=pcm.length/24;if(r.receivedMs>120000)throw new Error('Google response audio exceeded 2-minute resource bound');if(!content.interrupted)opts.audio.enqueue(id,pcm);}
                else if(typeof part.text==='string'){const id=ensureResponse(),r=responses.get(id)!;if(!r.cancelled){r.text+=part.text;emit({type:'response.generated',at:now(),responseId:id,text:r.text,cumulative:true});}}
                else if(part.functionCall||part.executableCode)throw new Error('Unrequested Live tool/code output; no execution');
              }
              if(content.interrupted){const id=outputTurn??active;if(id){emit({type:'interruption.detected',at:now(),cause:'user-speech'});clearResponse(id,true);}outputTurn=null;emit({type:'user.speech-started',at:now()});}
              if(content.turnComplete)flushInput();   // s4 (0.3)
              if((content.generationComplete||content.turnComplete)&&outputTurn){const id=outputTurn,r=responses.get(id)!;
                if(!r.generatedDone&&!r.cancelled){r.generatedDone=true;emit({type:'response.completed',at:now(),responseId:id,audible:r.receivedMs>0});if(r.receivedMs>0)opts.audio.markComplete(id);}
                if(content.turnComplete)outputTurn=null;
              }
            }
            if(message.usageMetadata){if(++observations>200)throw new Error('Google usage observation bound reached');const u=googleUsageFacts(message.usageMetadata);
              emit({type:'provider.usage',at:now(),responseId:outputTurn??active,raw:u,estimatedUsd:p.tier==='paid'?geminiLiveUsageEstimate(u,model):null,
                provenance:'Actual Google usageMetadata observation; modality counts are provider-reported. Per-observation cost uses canonical paid rates; aggregate/session invoice semantics and Free entitlement unverified.'});}
          }).catch(err=>{finish(err instanceof Error?err:new Error('Invalid Live event'));fail('Google Live event could not be safely processed; session stopped.');});};
        });
      }catch(e){recordGeminiLiveValidation(p.id,p.revision,'failure');await stop('connect failed');throw e;}
    },
    async startCapture(){
      const c=ctx;if(!c||!setupAccepted||closing||c.signal.aborted)throw new Error('Google Live is not connected');
      emit({type:'permission.result',at:now(),microphone:'requested'});
      const result=await opts.audio.startCapture(pcm=>{if(c!==ctx||closing||c.signal.aborted||!setupAccepted||ws?.readyState!==1)return;send({realtimeInput:{audio:{data:googlePcmEncode(pcm),mimeType:'audio/pcm;rate=16000'}}});},{signal:c.signal,onPermission:()=>{if(c===ctx&&!closing&&!c.signal.aborted)emit({type:'permission.result',at:now(),microphone:'granted'});}});
      if(closing||c.signal.aborted){opts.audio.stopCapture();return;}
      emit({type:'permission.result',at:now(),microphone:result});if(result==='granted'){capture=true;emit({type:'mic.started',at:now()});}else fail(`Microphone ${result}; Google connection stopped.`);
    },
    async stopCapture(){opts.audio.stopCapture();if(capture)send({realtimeInput:{audioStreamEnd:true}});capture=false;emit({type:'mic.stopped',at:now(),reason:'stop'});},
    async sendText(turnId,text){if(!setupAccepted||closing||ctx?.signal.aborted)throw new Error('Start this Google Live profile first');if(text.length>16000)throw new Error('Typed Live turn exceeds bound');lastUserText=text;lastUserTurn=turnId??null;send({realtimeInput:{text}});},
    async interrupt(id){if(id)clearResponse(id,false);fail('Stop speaking ended the Google Live connection. Targeted remote cancellation/truncation is unsupported; deliberately Start or Resume again.');},
    stop,
    dispose(){opts.audio.dispose();if(!closing)void stop('disposed');if(!settled&&token&&!attempted)void settleGeminiLiveToken(token,p,observations,true);},
  };
}
