import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { RadialSendTo, radialLayout, type RadialContext, type RadialSource, type RehearsalReceipt } from '../RadialSendTo';
import { createPortal } from 'react-dom';
import { readTaiLocalImage } from '../../utils/tai/localImage';
import { taiImageDestinations } from '../../utils/tai/imageDraft';
import { registerTaiAttach } from './taiAttach';
import { Button, Field } from '../ui';

/** Geometry is bounded by actual stage, composer and viewport, around the actual neural centre. */
export function taiImageRadialPlacement(frame:DOMRect,neural:DOMRect,viewport:{width:number;height:number},providers:number,composerTop=viewport.height){
  const x=neural.left+neural.width/2,y=neural.top+neural.height/2;
  const clearance=Math.min(x-Math.max(8,frame.left),Math.min(viewport.width-8,frame.right)-x,y-Math.max(8,frame.top),Math.min(viewport.height-8,frame.bottom,composerTop-8)-y);
  const side=Math.max(0,Math.floor(Math.min(560,clearance*2)));
  const compact=!radialLayout({width:side,height:side,providers,active:0,routes:0}).fits;
  const width=Math.max(0,Math.min(320,viewport.width-16));
  let bottom=composerTop>64&&composerTop<viewport.height?Math.max(12,viewport.height-composerTop+8):12;
  if(viewport.height-bottom-64<132)bottom=12; // a compact popup needs room for accessible controls
  const maxHeight=Math.max(0,Math.min(viewport.height*.55,viewport.height-bottom-64));
  return {x,y,side,compact,width,left:Math.max(8,Math.min(x-width/2,viewport.width-width-8)),bottom,maxHeight};
}
/** v6.8.8.9 s3 (D4.1): the host's document attach (documents/inPlay.ts): this view calls no launcher itself. */
export interface TaiDocumentAttach { types:readonly string[]; isDocument:(name:string)=>boolean; attach:(file:File)=>Promise<{error:string;code:string}|{name:string}>; attached:()=>{name:string}|null; subscribe:(f:()=>void)=>()=>void; clear:()=>void }
const NO_DOCS:TaiDocumentAttach={types:[],isDocument:()=>false,attach:async()=>({error:'Documents are not available here.',code:'unavailable'}),attached:()=>null,subscribe:()=>()=>{},clear:()=>{}};
export interface TaiImageDropProps {
  enabled:boolean; context:RadialContext; children:ReactNode;
  /** v6.8.8.9 s3 (D4.1) */ documents?:TaiDocumentAttach;
  onOpenDraft:(receipt:RehearsalReceipt,source:RadialSource)=>void|Promise<void>;
  /** Deterministic file/resource seam; the production path validates and decodes locally. */
  readImage?:typeof readTaiLocalImage;
  /** v6.8.5 M6 — the host's text recognition on this Mac (LocAI Senses Vision). Absent: the action is not shown. */
  onReadText?:(dataUri:string,signal:AbortSignal)=>Promise<{text:string;lines:number}>;
  /** v6.8.5 M6 — hand the recognised text to TIA as the owner's next message. */
  onAskTai?:(text:string)=>void;
  /** v6.8.8.2 R2 — ask TIA about the picture itself: it goes to her as a look (same slot, hash and retention), with the
   *  question typed here or, when empty, his next turn (typed or spoken). Absent: the option is not shown. */
  onAskImage?:(uri:string,name:string,question:string)=>Promise<void>;
}
function TaiImageRadialCard({children}:{children:ReactNode}) { return <div data-radial-host-stage>{children}</div>; }
export function TaiImageDrop({enabled,context,children,onOpenDraft,readImage=readTaiLocalImage,onReadText,onAskTai,onAskImage,documents=NO_DOCS}:TaiImageDropProps){
  const [source,setSource]=useState<RadialSource|null>(null),[error,setError]=useState(''),[reading,setReading]=useState(false),[drag,setDrag]=useState(false);
  const [ocr,setOcr]=useState<{state:'reading'|'done'|'failed';text:string;lines:number}|null>(null);
  const [ask,setAsk]=useState(''),[asking,setAsking]=useState<'idle'|'sending'|'failed'>('idle'),[askError,setAskError]=useState('');
  const area=useRef<HTMLDivElement>(null);
  const [placement,setPlacement]=useState<ReturnType<typeof taiImageRadialPlacement>|null>(null);
  const measure=useCallback(()=>{
    const el=area.current,neural=el?.querySelector<HTMLElement>('.tai-host');if(!el||!neural)return;
    const composer=el.closest('.taui-center')?.querySelector('.taui-conversation')?.getBoundingClientRect();
    const next=taiImageRadialPlacement(el.getBoundingClientRect(),neural.getBoundingClientRect(),{width:window.innerWidth,height:window.innerHeight},taiImageDestinations(context).length,composer?.top);
    setPlacement(old=>old&&JSON.stringify(old)===JSON.stringify(next)?old:next);
  },[context]);
  useLayoutEffect(()=>{measure();},[measure,source,enabled]);
  useEffect(()=>{
    const el=area.current;if(!el)return;const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);observer?.observe(el);
    window.addEventListener('resize',measure);window.addEventListener('scroll',measure,true);
    return()=>{observer?.disconnect();window.removeEventListener('resize',measure);window.removeEventListener('scroll',measure,true);};
  },[measure]);
  useEffect(()=>{if(!source)return;let raf=0;const follow=()=>{measure();if(area.current?.querySelector('.tai-host')?.getAnimations?.().some(a=>a.playState==='running'))raf=requestAnimationFrame(follow);};follow();return()=>cancelAnimationFrame(raf);},[source,measure]);
  const picker=useRef<HTMLInputElement>(null),epoch=useRef(0),controller=useRef<AbortController|null>(null);
  const cancel=(focus=false)=>{epoch.current++;controller.current?.abort();controller.current=null;setSource(null);setError('');setReading(false);setDrag(false);setOcr(null);setAsk('');setAsking('idle');setAskError('');if(focus)document.querySelector<HTMLButtonElement>('[data-composer-attach]')?.focus({preventScroll:true});};
  const readText=async()=>{
    if(!source||!onReadText)return;
    const token=epoch.current,abort=new AbortController();controller.current=abort;setOcr({state:'reading',text:'',lines:0});
    try{const r=await onReadText(source.uri,abort.signal);if(token===epoch.current)setOcr({state:'done',text:r.text,lines:r.lines});}
    catch(e){if(token===epoch.current&&!abort.signal.aborted)setOcr({state:'failed',text:e instanceof Error?e.message:'Text could not be read.',lines:0});}
  };
  // v6.8.8.2 R2: the picture and his question as one turn, through the look's own bound path.
  const askImage=async()=>{
    if(!source||!onAskImage||asking==='sending')return;
    const token=epoch.current;setAsking('sending');setAskError('');
    try{await onAskImage(source.uri,source.name,ask.trim());if(token===epoch.current)cancel(true);}
    catch(e){if(token===epoch.current){setAsking('failed');setAskError(e instanceof Error?e.message:'The picture could not be given to TIA.');}}
  };
  useEffect(()=>{if(!enabled)cancel();return()=>{epoch.current++;controller.current?.abort();};},[enabled]);
  // v6.8.5.3 Gate P: the composer's attachment "+" opens this same picker (same validation, same radial hand-off).
  useEffect(()=>enabled?registerTaiAttach(()=>picker.current?.click()):undefined,[enabled]);
  /* v6.8.8.9 s3 (D4.1): "+" also takes a Word, PowerPoint, Excel, Markdown, text or PDF file: LocAI keeps a working copy
     (never his original) and it is the document in play for his next message (documents/inPlay.ts). */
  const doc=useSyncExternalStore(documents.subscribe,documents.attached,documents.attached),[docError,setDocError]=useState('');
  const takeDocument=async(file:File)=>{setDocError('');const r=await documents.attach(file);if('error' in r)setDocError(r.code==='TOO_LARGE'?'That file is too large.':r.error);};
  const take=async(file?:File)=>{
    if(!enabled||!file)return;
    if(documents.isDocument(file.name)){cancel();await takeDocument(file);return;}
    cancel();const token=epoch.current,abort=new AbortController();controller.current=abort;setReading(true);
    try{const next=await readImage(file,abort.signal);if(token===epoch.current)setSource(next);}
    catch(e){if(token===epoch.current&&!abort.signal.aborted)setError(e instanceof Error?e.message:'The image could not be read.');}
    finally{if(token===epoch.current){setReading(false);controller.current=null;}}
  };
  const sourceEpoch=epoch.current;
  const compact=placement?.compact??true;
  const position=compact?{left:placement?.left??8,bottom:placement?.bottom??12,width:placement?.width??320,maxHeight:placement?.maxHeight}:{left:placement!.x,top:placement!.y,width:placement!.side,height:placement!.side};
  const menu=enabled&&source?<div className={`tai-image-routes${compact?' is-compact':' is-wheel'}`} style={position} data-tai-image-routes onPointerDownCapture={e=>{
    // In the shared list, focusing another provider collapses the previous group.
    // Keep that reflow until click, so the button cannot move between down and up.
    if((e.target as HTMLElement).closest?.('.radial-list [data-radial-provider]'))e.preventDefault();
  }}><figure className="tai-image-compact-source"><img src={source.uri} alt={source.name}/><figcaption>{source.name} · unsent image</figcaption><button type="button" className="tai-pill" onClick={()=>cancel(true)}>Cancel image</button>
    {onAskImage&&<form className="tai-image-ask" data-tai-ask-image onSubmit={e=>{e.preventDefault();void askImage();}}>
      <Field width="full" value={ask} onChange={e=>setAsk(e.target.value)} placeholder="Ask TIA about this picture (or just say it)" aria-label="Your question about this picture" disabled={asking==='sending'}/>
      <Button type="submit" variant="primary" size="sm" disabled={asking==='sending'}>{asking==='sending'?'Giving it to TIA…':'Ask TIA'}</Button>
      {askError&&<p className="tai-image-error" role="alert">{askError}</p>}
    </form>}
    {onReadText&&<button type="button" className="tai-pill" data-tai-read-text disabled={ocr?.state==='reading'} onClick={()=>void readText()}>{ocr?.state==='reading'?'Reading text on this Mac…':'Read text on this Mac'}</button>}</figure>
    {ocr&&ocr.state!=='reading'&&<div className="tai-image-ocr" data-tai-image-ocr={ocr.state} role="status">
      {ocr.state==='failed'?<p className="tai-image-error">{ocr.text}</p>:ocr.lines===0?<p>No text found in this image.</p>:<><p>{ocr.lines} line{ocr.lines===1?'':'s'} read on this Mac · nothing kept</p><pre>{ocr.text}</pre>
        {onAskTai&&<button type="button" className="tai-pill" onClick={()=>{onAskTai(ocr.text);cancel(true);}}>Ask TIA about this text</button>}</>}
    </div>}<RadialSendTo key={sourceEpoch} context={context} destinations={taiImageDestinations} host={{
      source,availableHeight:compact?0:placement!.side,center:<img src={source.uri} alt={source.name}/>,boundary:'',
      card:TaiImageRadialCard,
      onOpenDraft:receipt=>{return Promise.resolve().then(()=>{if(sourceEpoch!==epoch.current)throw new Error('Image selection changed; choose the destination again.');return onOpenDraft(receipt,source);});},
    }}/></div>:null;
  return <div className={`tai-image-drop${drag?' is-dragging':''}`} ref={area} data-tai-image-drop={enabled?'ready':'inactive'}
    onDragOver={e=>{if(enabled&&Array.from(e.dataTransfer.types).includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy';setDrag(true);}}}
    onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setDrag(false);}}
    onDrop={e=>{if(!enabled)return;e.preventDefault();setDrag(false);void take(e.dataTransfer.files[0]);}}
    onKeyDown={e=>{if(e.key==='Escape'&&(source||reading||drag)){e.preventDefault();e.stopPropagation();cancel(true);}}}>
    {children}
    {/* v6.8.5.3 Gate P: nothing floats between TAI and the composer. The picker is reached from the composer's "+";
        the only text is transient (while dragging or reading). */}
    {enabled&&<input ref={picker} type="file" accept={['image/png','image/jpeg','image/webp',...documents.types].join(',')} aria-label="Choose an image or a document for TIA" hidden onChange={e=>{void take(e.target.files?.[0]);e.target.value='';}}/>}
    {enabled&&(drag||reading)&&!source&&<div className="tai-image-actions" role="status"><span>{reading?'Reading image locally…':'Drop image to choose a destination'}</span>
      {reading&&<button type="button" className="tai-pill" onClick={()=>cancel(true)}>Cancel image</button>}</div>}
    {drag&&<div className="tai-image-target" aria-hidden>Drop image onto TIA<span>PNG · JPEG · WebP · up to 32 MB</span></div>}
    {error&&<p className="tai-image-error" role="alert">{error}</p>}
    {enabled&&doc&&<div className="tai-image-actions" role="status" data-tai-document-attached><span>{doc.name} goes with your next message</span><button type="button" className="tai-pill" onClick={documents.clear}>Remove</button></div>}
    {docError&&<p className="tai-image-error" role="alert">{docError}</p>}
    {menu && (area.current?createPortal(menu,document.body):menu)}
  </div>;
}
