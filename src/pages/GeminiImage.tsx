import {creativeMeta,type CreativeSpendCallback} from '../utils/creativeSpend';
import { selectableModels } from '../utils/hubRoster';
import { effortFor, resolveGeminiGeneration, EFFORT_COPY } from '../utils/modelCapabilities';
import { localVideoDataUri } from '../utils/videoSource';
import { geminiImageCapabilities, geminiImageEstimate } from '../utils/generativeCapabilities';
import { searchSuggestionsOf } from '../utils/geminiInteractionsEngine';
import { runGeminiInteraction } from '../utils/geminiInteractions';
import { ResultStage } from '../components/ResultStage';
import type { UsageReceipt } from '../utils/requestTrace';
import { useState, useEffect, useRef } from 'react';
import type { HistoryEntry } from '../types';
import { SourcePanel } from '../components/SourcePanel';
import { ReferencePicker } from '../components/ReferencePicker';
import { prepareGeminiFile } from '../utils/geminiFiles';
import { GptTips } from '../components/GptTips';
import { CloudStudio, cloudPill } from '../components/CloudStudio';
import { geminiImage, translateGeminiError, type GeminiModel } from '../utils/gemini';

interface Props {
  variant: 'generate' | 'edit';
  apiKey: string;
  models: GeminiModel[];
  onGenerated: (entry: HistoryEntry) => void;
  onSpend: CreativeSpendCallback;
  injectedPrompt?: string;
  onPromptConsumed?: () => void;
  injectedImageUri?: string;
  onImageConsumed?: () => void;
  onSavePrompt?: (text: string) => void;
}

const ASPECTS = [
  { value: '1:1', label: '1:1 · square' },
  { value: '16:9', label: '16:9 · wide' },
  { value: '9:16', label: '9:16 · tall' },
  { value: '4:3', label: '4:3' },
  { value: '3:2', label: '3:2' },
];


// ── v3.9.4 ───────────────────────────────────────────────────────────────────
// Uniform width, aspect-reactive height. Collection picker ABOVE the drop zone,
// because pulling from the archive is the faster path and should come first.
const EDIT_SLOT_W = 152;

function EditSlot({ label, value, onPick, onClear }: {
  label: string; value: string; onPick: (uri: string) => void; onClear: () => void;
}) {
  const [ratio, setRatio] = useState(1);
  useEffect(() => {
    if (!value) { setRatio(1); return; }
    const img = new Image();
    img.onload = () => { if (img.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight); };
    img.src = value;
  }, [value]);

  return (
    <div style={{ width: EDIT_SLOT_W }}>
      <div style={{ marginBottom: 5 }}>
        <ReferencePicker compact label="From collection" onPick={onPick} />
      </div>
      <SourcePanel
        label={label}
        previewUrl={value || undefined}
        height={Math.round(EDIT_SLOT_W / Math.max(0.5, Math.min(2, ratio)))}
        onFile={(file) => {
          const r = new FileReader();
          r.onload = () => onPick(String(r.result));
          r.readAsDataURL(file);
        }}
        onDataUri={onPick}
        onClear={onClear}
      />
    </div>
  );
}

export function GeminiImagePage({
  variant, apiKey, models, onGenerated, onSpend,
  injectedPrompt, onPromptConsumed, injectedImageUri, onImageConsumed, onSavePrompt,
}: Props) {
  const imageModels = selectableModels('gemini', models.filter(m => m.kind === 'image'), 'generate');
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState(imageModels[0]?.id || '');
  useEffect(() => { if (!imageModels.some(m => m.id === model)) setModel(imageModels[0]?.id ?? ''); }, [model, imageModels.map(m => m.id).join('|')]);
  const [aspect, setAspect] = useState('1:1');
  const [thinkingLevel,setThinkingLevel]=useState('');   // v6.7 — per-model: only a model with a verified ladder shows or sends this
  const [sources, setSources] = useState<{ uri: string; name: string }[]>(
    variant === 'edit' ? [{ uri: '', name: '' }] : [],
  );
  const [results, setResults] = useState<string[]>([]); const result = results[0] ?? '';
  const [imageSize,setImageSize]=useState('1K');
  const [webSearch,setWebSearch]=useState(false),[imageSearch,setImageSearch]=useState(false);
  const [videoFile,setVideoFile]=useState<File|null>(null);
  const [grounding,setGrounding]=useState<any[]>([]);
  const [resultMeta,setResultMeta]=useState<Record<string,string|number>>({});
  const caps=geminiImageCapabilities(model);
  const thinkLadder=effortFor('gemini',model);
  const imageEstimate=geminiImageEstimate(model,imageSize);
  useEffect(()=>{if(!caps.sizes.includes(imageSize))setImageSize('1K'); if(!caps.webSearch)setWebSearch(false);if(!caps.imageSearch)setImageSearch(false);},[model,imageSize]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const consumedRef = useRef('');
  const consumedImgRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);

  const selected = imageModels.find(m => m.id === model);
  const maxRefs = caps.maxRefs;
  const isEdit = variant === 'edit';

  useEffect(() => {
    if (!imageModels.find(m => m.id === model) && imageModels[0]) setModel(imageModels[0].id);
  }, [imageModels, model]);

  useEffect(() => {
    if (!injectedPrompt) { consumedRef.current = ''; return; }
    if (consumedRef.current === injectedPrompt) return;
    consumedRef.current = injectedPrompt;
    setPrompt(injectedPrompt);
    onPromptConsumed?.();
  }, [injectedPrompt, onPromptConsumed]);

  useEffect(() => {
    if (!injectedImageUri || !isEdit) { consumedImgRef.current = ''; return; }
    if (consumedImgRef.current === injectedImageUri) return;
    consumedImgRef.current = injectedImageUri;
    setSources(prev => {
      const next = [...prev];
      if (next.length === 0) next.push({ uri: injectedImageUri, name: 'from-history.png' });
      else next[0] = { uri: injectedImageUri, name: 'from-history.png' };
      return next;
    });
    onImageConsumed?.();
  }, [injectedImageUri, onImageConsumed, isEdit]);


  async function generate() {
    if (!apiKey) { setError('Add your Gemini key in Account'); return; }
    if (!prompt.trim()) { setError('Enter a prompt'); return; }
    if (!model) { setError('No image model selected — open Account → Test connection'); return; }
    if (isEdit && !sources.some(s => s.uri)) { setError('Add at least one source image'); return; }

    setLoading(true);
    setError('');
    setResults([]);
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      const blobs: Blob[] = [];
      const srcList = isEdit ? sources : sources.filter(s => s.uri);
      for (const s of srcList) {
        if (!s.uri) continue;
        const r = await fetch(s.uri);
        blobs.push(await r.blob());
      }
      if(blobs.length>maxRefs)throw new Error(`This model accepts up to ${caps.references.object} object references${caps.references.character?` and ${caps.references.character} character references`:''}. LocAI sends every reference as an object reference, so remove sources above ${maxRefs}.`);
      if(videoFile&&!caps.video)throw new Error('Video-to-image requires Gemini 3.1 Flash Image or Flash Lite Image. Remove the video or switch model.');
      let receipt:UsageReceipt={confidence:'unknown',source:'Waiting for provider usage'};
      let uris:string[]=[];let searchSteps:any[]=[];const sourceVideoUri=videoFile?await localVideoDataUri(videoFile):undefined;
      if(webSearch||imageSearch||videoFile){
        const input:any[]=sources.filter(s=>s.uri).map(s=>({type:'image',data:s.uri.split(',')[1],mime_type:s.uri.match(/^data:([^;]+)/)?.[1]??'image/png'}));
        if(videoFile)input.push((await prepareGeminiFile(apiKey,videoFile,{feature:'Image video reference',signal:ac.signal})).part);
        input.push({type:'text',text:prompt.trim()});
        const gen=resolveGeminiGeneration(model,{effort:(thinkingLevel||undefined) as never});
        const body={model,input,response_format:{type:'image',aspect_ratio:aspect,image_size:imageSize==='0.5K'?'512':imageSize},...(gen.thinkingLevel?{generation_config:{thinking_level:gen.thinkingLevel}}:{}),...((webSearch||imageSearch)?{tools:[{type:'google_search',search_types:[...(webSearch?['web_search']:[]),...(imageSearch?['image_search']:[])]}]}:{})};
        const out=await runGeminiInteraction(apiKey,body,{surface:isEdit?'Gemini Image Edit':'Gemini Image',signal:ac.signal,estimate:(webSearch||imageSearch)?null:imageEstimate,onReceipt:r=>{receipt=r;}});
        uris=out.media.filter(u=>u.startsWith('data:image/'));
        const scan=(v:any)=>{if(!v||typeof v!=='object')return;if(v.type==='google_search_result')searchSteps.push(v);else Object.values(v).forEach(x=>Array.isArray(x)?x.forEach(scan):scan(x));};scan(out.data);
      }else{
        const outs=await geminiImage({key:apiKey,model,prompt:prompt.trim(),sources:blobs.length?blobs:undefined,aspectRatio:aspect,imageSize,thinkingLevel:(thinkingLevel||undefined) as never,signal:ac.signal,estimatedUsd:imageEstimate??undefined,onReceipt:r=>{receipt=r;}});
        uris=await Promise.all(outs.map(out=>new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(out.blob);})));
      }
      if(!uris.length)throw new Error('No image returned.');
      setResults(uris);setGrounding(searchSteps);
      const group=crypto.randomUUID(),timestamp=Date.now();
      const settings=JSON.stringify({imageSize,webSearch,imageSearch,googleFilesEgress:!!videoFile,inputCount:blobs.length,receipt,grounding:searchSteps});
      setResultMeta({prompt:prompt.trim(),model,imageResolution:imageSize,aspectRatio:aspect,timestamp,resultSetId:group,settings});
      uris.forEach((uri,index)=>onGenerated({id:crypto.randomUUID(),provider:'gemini',inputVideoUrl:sourceVideoUri,mode:isEdit?'image-to-image':'text-to-image',prompt:prompt.trim(),inputImageUrl:sources[0]?.uri||'',inputImageUrls:sources.filter(s=>s.uri).map(s=>s.uri),outputUrl:uri,thumbnailUrl:'',model,timestamp,estimatedCost:(receipt.usd??receipt.estimatedUsd)==null?undefined:(receipt.usd??receipt.estimatedUsd)!/uris.length,aspectRatio:aspect,imageResolution:imageSize,settings,count:uris.length,resultSetId:group,resultSetIndex:index,resultSetCount:uris.length}));
      const charge=receipt.usd??(receipt.confidence==='estimated'?receipt.estimatedUsd:undefined);onSpend(charge??0,creativeMeta(model,isEdit?'gemini-image-edit':'gemini-image',receipt,'image',uris.length,'tokens'));
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      setError(translateGeminiError(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <CloudStudio
      headerLabel={isEdit ? 'Gemini · Image Edit' : 'Gemini · Text → Image'}
      loading={loading}
      loadingMessage={isEdit ? 'Gemini is editing your image…' : 'Gemini is generating…'}
      estimatedWait="~20s"
      onCancel={() => abortRef.current?.abort()}
      prompt={prompt}
      onPromptChange={setPrompt}
      promptPlaceholder={isEdit ? 'Describe how to change the source image…' : 'Describe the image to generate…'}
      onSavePrompt={onSavePrompt}
      generateLabel={loading ? 'Generating…' : '+ Generate'}
      onGenerate={generate}
      generateDisabled={loading}
      error={error}
      hasResult={!!result}
      sources={
        <>
          {isEdit && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' }}>
              {/* v3.9.4: panes auto-extend. Filling the last one reveals the next,
                  up to maxRefs, and clearing one COLLAPSES the gap rather than
                  leaving a hole — the xAI Multi-Image Edit behaviour. The old
                  "+ Add source" button is gone: it was a second way to do the
                  thing that now happens on its own. */}
              {[...sources, ...(sources.length < maxRefs ? [{ uri: '', name: '' }] : [])].map((src, i) => (
                <EditSlot
                  key={i}
                  label={`Source ${i + 1}`}
                  value={src.uri}
                  onPick={(uri) => setSources(prev => {
                    const next = [...prev];
                    next[i] = { uri, name: `source-${i + 1}.png` };
                    return next;
                  })}
                  onClear={() => setSources(prev => prev.filter((_, j) => j !== i))}
                />
              ))}
              <div style={{ fontSize: 11, color: 'var(--text-dimmer)', alignSelf: 'center' }}>
                <span title={`${caps.references.object} object references${caps.references.character?` + ${caps.references.character} character references (not selectable yet — LocAI sends references as objects)`:''} for ${model}`}>{sources.length}/{maxRefs} object refs</span>
              </div>
            </div>
          )}
          {!isEdit && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <ReferencePicker
                label="Reference from collection"
                onPick={(uri) => setSources([{ uri, name: 'from-collection.png' }])}
              />
              {sources[0]?.uri && (
                <>
                  <img src={sources[0].uri} alt="" style={{ width: 36, height: 36, borderRadius: 6, objectFit: 'cover' }} />
                  <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setSources([])}>Clear ref</button>
                </>
              )}
              <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>Optional — attaches as an input image</span>
            </div>
          )}
        </>
      }
      tips={
        <GptTips
          title={isEdit ? 'How Gemini Image Edit works' : 'How Gemini Text → Image works'}
          items={isEdit ? [
            <>Drop a source and describe the change in plain language — "make the sky stormy", "put the jacket in red".</>,
            <>Add <strong>more sources</strong> and Gemini blends them: a subject from one, a setting from another. A new pane appears as you fill the last, up to {maxRefs}.</>,
            <>Pull sources straight from a <strong>collection</strong> — your archive is the fastest place to find the image you mean.</>,
            <>Results land in the shared Gallery with a G badge and the settings that made them.</>,
          ] : [
            <>Describe subject, style and mood plainly — specific beats long. "A lighthouse in fog, oil painting, warm dusk light".</>,
            <>An optional <strong>reference</strong> nudges composition or style without making this an edit.</>,
            <>Pick the aspect before generating; changing it afterwards means a new render, not a crop.</>,
          ]}
        />
      }
      options={
        <>
          <select value={imageSize} onChange={e=>setImageSize(e.target.value)} style={cloudPill}>{caps.sizes.map(size=><option key={size}>{size}</option>)}</select>
          {caps.webSearch&&<button type="button" aria-pressed={webSearch} className={`btn ${webSearch?'btn-primary':'btn-ghost'}`} style={{fontSize:11,borderRadius:999}} onClick={()=>setWebSearch(v=>!v)}>Web search</button>}
          {caps.imageSearch&&<button type="button" aria-pressed={imageSearch} className={`btn ${imageSearch?'btn-primary':'btn-ghost'}`} style={{fontSize:11,borderRadius:999}} onClick={()=>setImageSearch(v=>!v)}>Image search</button>}
          {caps.video&&<label className="btn btn-ghost" style={{ fontSize: 11, borderRadius: 999, cursor: 'pointer' }} title="Add a video reference to this image request">▶ Add video reference<input type="file" accept="video/*" style={{display:'none'}} onChange={e=>{setVideoFile(e.target.files?.[0]??null);e.currentTarget.value='';}}/></label>}
          {videoFile&&<button type="button" className="btn btn-ghost" style={{ fontSize: 11, borderRadius: 999, cursor: 'pointer' }} onClick={()=>setVideoFile(null)}>✕ Remove video: {videoFile.name}</button>}
          <select value={model} onChange={e => setModel(e.target.value)} style={cloudPill} title={selected?.id}>
            {imageModels.map(m => (
              <option key={m.id} value={m.id}>{m.label}{m.badge ? ` · ${m.badge}` : ''}</option>
            ))}
            {imageModels.length === 0 && <option value="">No models — Account → Test</option>}
          </select>
          <select value={aspect} onChange={e => setAspect(e.target.value)} style={cloudPill}>
            {ASPECTS.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
          {/* v6.7 — Thinking exists ONLY where Google publishes a ladder for this exact model (modelCapabilities). Every other
              image model has no control at all: an unverified control is never shown, and never sent. */}
          {thinkLadder.levels.length>0&&<select value={thinkLadder.levels.includes(thinkingLevel as never)?thinkingLevel:''} onChange={e=>setThinkingLevel(e.target.value)} style={cloudPill} title={`Thinking level for ${model}. Google’s default is ${thinkLadder.providerDefault==='off'?'off':thinkLadder.providerDefault}. Thinking tokens are billed as output.`} aria-label="Thinking level">
            <option value="">Thinking · default</option>
            {thinkLadder.levels.map(l=><option key={l} value={l}>{`Thinking · ${EFFORT_COPY[l].label}`}</option>)}
          </select>}
        </>
      }
      caption={
        (selected ? `${selected.id}${selected.role ? ` — ${selected.role}` : ''}` : '')
        + (imageEstimate!=null?` · Estimated ${imageEstimate.toFixed(4)} output; inputs extra`:' · Unknown price — Google publishes no rate for this exact model id') + ((webSearch||imageSearch)?' · Search: $0.014/request after provider allowance; total usage may remain Unknown':'')
      }
    >
      {result&&<ResultStage resultId={String(resultMeta.resultSetId??'')} urls={results} prompt={String(resultMeta.prompt??'')} baseName="gemini-image" metadata={resultMeta}/>}
      {grounding.map((g,i)=><div key={i}>{searchSuggestionsOf(g).map((html,k)=><iframe key={k} title="Google Search suggestions" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={html} style={{width:'100%',border:0,minHeight:140}}/>)}<details><summary>Search attribution</summary><pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(g,null,2)}</pre></details></div>)}
    </CloudStudio>
  );
}
