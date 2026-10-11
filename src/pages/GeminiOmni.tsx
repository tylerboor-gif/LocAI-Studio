import { useState, useRef, useEffect } from 'react';
import type { HistoryEntry } from '../types';
import { CloudStudio, cloudPill } from '../components/CloudStudio';
import { SourcePanel } from '../components/SourcePanel';
import { ResultAction } from '../components/ResultAction';
import { GptTips } from '../components/GptTips';
import { buildOmniRequest, OMNI_DEFAULT_MODEL, OMNI_RESOLUTIONS, omniLineage, omniPricingRow, type OmniResolution } from '../utils/generativeCapabilities';
import { runGeminiInteraction } from '../utils/geminiInteractions';
import { prepareGeminiFile, type EgressReceipt } from '../utils/geminiFiles';
import { captureVideoFrame } from '../utils/videoFrame';
import { localVideoDataUri } from '../utils/videoSource';
export function GeminiOmniPage({apiKey,onGenerated,onSpend,onSavePrompt,injectedPrompt,onPromptConsumed}:{apiKey:string;onGenerated:(e:HistoryEntry)=>void;onSpend:(usd:number)=>void;onSavePrompt:(p:string)=>void;injectedPrompt?:string;onPromptConsumed?:()=>void}) {
  const [prompt,setPrompt]=useState(''),[model,setModel]=useState(OMNI_DEFAULT_MODEL),[resolution,setResolution]=useState<OmniResolution>('720p');
  const [file,setFile]=useState<File|null>(null),[source,setSource]=useState('');
  const [previousId,setPreviousId]=useState(''),[parentId,setParentId]=useState('');
  const [result,setResult]=useState(''),[resultId,setResultId]=useState(''),[interactionId,setInteractionId]=useState('');
  const [sessionId]=useState(()=>crypto.randomUUID()),[ordinal,setOrdinal]=useState(0);
  const [loading,setLoading]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState('');
  const abort=useRef<AbortController|null>(null);
  useEffect(()=>{if(injectedPrompt){setPrompt(injectedPrompt);onPromptConsumed?.();}},[injectedPrompt,onPromptConsumed]);
  async function generate(){
    const controller=new AbortController();abort.current=controller;setLoading(true);setError('');
    try{
      setStatus(file?'Uploading source to Google Files…':'Generating with Gemini Omni…');
      let egress: EgressReceipt|undefined;
      const prepared=file?await prepareGeminiFile(apiKey,file,{feature:'Omni video edit',signal:controller.signal,requireRemote:true,localSourceId:source?`gallery:${parentId||file.name}`:file.name}):undefined;
      egress=prepared?.receipt;const videoUri=prepared?.part.uri;
      const body=buildOmniRequest(prompt,previousId||undefined,videoUri,model,resolution);
      setStatus(previousId?'Editing previous interaction…':'Generating video…');
      const out=await runGeminiInteraction(apiKey,body,{signal:controller.signal,surface:'Gemini Omni',keepOnGoogle:true,onReceipt:r=>{if(r.usd!=null)onSpend(r.usd);}});
      const video=out.media.find(uri=>uri.startsWith('data:video/'));if(!video)throw new Error('Omni returned no video.');
      const id=crypto.randomUUID();setResult(video);setResultId(id);setInteractionId(out.data.id??'');setOrdinal(n=>n+1);
      onGenerated({id,provider:'gemini',originSurface:'gemini-omni',mode:previousId||file?'video-edit':'text-to-video',prompt,model,inputImageUrl:'',inputVideoUrl:source||undefined,outputUrl:video,thumbnailUrl:await captureVideoFrame(video,480,0.8).catch(()=>''),timestamp:Date.now(),estimatedCost:out.receipt.usd,resolution,editSessionId:sessionId,editParentId:parentId||undefined,editSequence:ordinal+1,settings:JSON.stringify({providerInteractionId:out.data.id,previous_interaction_id:previousId||undefined,remoteFilesEgress:!!file,receipt:out.receipt,providerUsage:out.data.usage,lineage:omniLineage({parentGalleryId:parentId||undefined,providerInteractionId:out.data.id,previousInteractionId:previousId||undefined,model,resolution,file:file?{name:file.name,size:file.size,type:file.type}:undefined,egress,receipt:out.receipt,storeTrue:body.store===true})})});
    }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setLoading(false);abort.current=null;}
  }
  return <CloudStudio headerIcon="◇▶" headerLabel="Gemini · Omni" prompt={prompt} onPromptChange={setPrompt} onSavePrompt={onSavePrompt} onGenerate={()=>void generate()} generateDisabled={!apiKey||!prompt.trim()||loading} generateLabel={previousId||file?'Edit video':'Generate video'} loading={loading} loadingMessage={status} estimatedWait="Video jobs can take several minutes" onCancel={()=>abort.current?.abort()} error={error} hasResult={!!result}
    caption={resolution==='720p'?'Preflight Unknown — clip length is provider-decided. Settles from returned usage.':'Preflight Unknown — no official conversion at this resolution. Settles from returned usage.'}
    options={<><select value={model} onChange={e=>{setModel(e.target.value);setPreviousId('');}} style={cloudPill}><option value="gemini-omni-1.1-flash">Omni 1.1 Flash</option></select><select aria-label="Resolution" value={resolution} onChange={e=>setResolution(e.target.value as OmniResolution)} style={cloudPill} title="Omni 1.1 output resolution. Google publishes a seconds→tokens conversion only for 720p, so other resolutions have no preflight price; actual cost always settles from the tokens Google returns.">{OMNI_RESOLUTIONS.map(r=><option key={r} value={r}>{r}</option>)}</select>{previousId&&<ResultAction onClick={()=>{setPreviousId('');setParentId('');}}>New interaction</ResultAction>}</>}
    sources={<SourcePanel label="Optional uploaded video · sent to Google Files" previewUrl={source} previewType="video" accept="video/*" onFile={f=>{setFile(f);setPreviousId('');void localVideoDataUri(f).then(setSource,e=>setError(String(e)));}} onClear={()=>{setFile(null);setSource('');}} height={160} placeholder="Drop a video to edit · Google Files egress; availability varies by region" />}
    tips={<GptTips title="Omni conversational video" items={[<>Use Omni to create a video and ask for follow-up edits in the same conversation. Use Veo for a shot with a chosen duration and specific reference options. Gallery bytes and local lineage remain authoritative.</>,<>Omni generates and edits video conversationally with stateful follow-ups. Veo uses separate long-running jobs with duration and reference constraints. Uploaded video may travel through Google Files for this API; standard uploads expire after 48 hours. Local/Gallery bytes remain canonical. Ordinary text and image inputs use the shared routing policy, not mandatory uploads.</>,<>Omni 1.1 token rates: ${omniPricingRow(model)?.inputPerM}/M input, ${omniPricingRow(model)?.textOutputPerM}/M text output, ${omniPricingRow(model)?.videoOutputPerM}/M video output. At 720p Google publishes 5,792 output tokens/sec (about $0.10/sec). Other resolutions have no official conversion here, so preflight is Unknown and actual cost settles from returned tokens. There is no duration setting; the result length is whatever Google returns.</>]} />}>
    {result&&<><video src={result} controls playsInline style={{width:'100%',maxHeight:'65vh'}}/><ResultAction disabled={!interactionId} onClick={()=>{setPreviousId(interactionId);setParentId(resultId);setFile(null);setSource('');setPrompt('');}}>Edit this result</ResultAction><a href={result} download="locai-omni.mp4">Save video</a></>}
  </CloudStudio>;
}
