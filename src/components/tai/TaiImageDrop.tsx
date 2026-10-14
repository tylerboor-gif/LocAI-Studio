import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RadialSendTo, type RadialContext, type RadialSource, type RehearsalReceipt } from '../RadialSendTo';
import { createPortal } from 'react-dom';
import { readTaiLocalImage } from '../../utils/tai/localImage';
import { taiImageDestinations } from '../../utils/tai/imageDraft';

export interface TaiImageDropProps {
  enabled:boolean; context:RadialContext; children:ReactNode;
  onOpenDraft:(receipt:RehearsalReceipt,source:RadialSource)=>void|Promise<void>;
  /** Deterministic file/resource seam; the production path validates and decodes locally. */
  readImage?:typeof readTaiLocalImage;
}
function TaiImageRadialCard({children}:{children:ReactNode}) { return <div data-radial-host-stage>{children}</div>; }
export function TaiImageDrop({enabled,context,children,onOpenDraft,readImage=readTaiLocalImage}:TaiImageDropProps){
  const [source,setSource]=useState<RadialSource|null>(null),[error,setError]=useState(''),[reading,setReading]=useState(false),[drag,setDrag]=useState(false);
  const area=useRef<HTMLDivElement>(null),[room,setRoom]=useState(660),[width,setWidth]=useState(720),[compactBottom,setCompactBottom]=useState(12);
  useEffect(()=>{
    const el=area.current;if(!el||typeof ResizeObserver==='undefined')return;
    const measure=()=>{const rect=el.getBoundingClientRect();if(rect.height>0)setRoom(rect.height);if(rect.width>0)setWidth(rect.width);
      const composer=el.closest('.taui-center')?.querySelector('.taui-conversation')?.getBoundingClientRect();
      setCompactBottom(composer&&composer.top>64&&composer.top<window.innerHeight?Math.max(12,window.innerHeight-composer.top+8):12);};
    measure();const observer=new ResizeObserver(measure);observer.observe(el);window.addEventListener('resize',measure);window.addEventListener('scroll',measure,true);
    return()=>{observer.disconnect();window.removeEventListener('resize',measure);window.removeEventListener('scroll',measure,true);};
  },[]);
  const chooser=useRef<HTMLButtonElement>(null),picker=useRef<HTMLInputElement>(null),epoch=useRef(0),controller=useRef<AbortController|null>(null);
  const cancel=(focus=false)=>{epoch.current++;controller.current?.abort();controller.current=null;setSource(null);setError('');setReading(false);setDrag(false);if(focus)chooser.current?.focus({preventScroll:true});};
  useEffect(()=>{if(!enabled)cancel();return()=>{epoch.current++;controller.current?.abort();};},[enabled]);
  const take=async(file?:File)=>{
    if(!enabled||!file)return;
    cancel();const token=epoch.current,abort=new AbortController();controller.current=abort;setReading(true);
    try{const next=await readImage(file,abort.signal);if(token===epoch.current)setSource(next);}
    catch(e){if(token===epoch.current&&!abort.signal.aborted)setError(e instanceof Error?e.message:'The image could not be read.');}
    finally{if(token===epoch.current){setReading(false);controller.current=null;}}
  };
  const sourceEpoch=epoch.current;
  const menu=enabled&&source?<div className={`tai-image-routes${width<360?' is-compact':''}`} style={{bottom:width<360?compactBottom:undefined}} data-tai-image-routes onPointerDownCapture={e=>{
    // In the shared list, focusing another provider collapses the previous group.
    // Keep that reflow until click, so the button cannot move between down and up.
    if((e.target as HTMLElement).closest?.('.radial-list [data-radial-provider]'))e.preventDefault();
  }}><figure className="tai-image-compact-source"><img src={source.uri} alt={source.name}/><figcaption>{source.name} · unsent image</figcaption><button type="button" className="tai-pill" onClick={()=>cancel(true)}>Cancel image</button></figure><RadialSendTo key={sourceEpoch} context={context} destinations={taiImageDestinations} host={{
      source,availableHeight:Math.max(0,room-100),center:<img src={source.uri} alt={source.name}/>,boundary:'Choose a destination · image draft only · nothing sent',
      card:TaiImageRadialCard,
      onOpenDraft:receipt=>{return Promise.resolve().then(()=>{if(sourceEpoch!==epoch.current)throw new Error('Image selection changed; choose the destination again.');return onOpenDraft(receipt,source);});},
    }}/></div>:null;
  return <div className={`tai-image-drop${drag?' is-dragging':''}`} ref={area} data-tai-image-drop={enabled?'ready':'inactive'}
    onDragOver={e=>{if(enabled&&Array.from(e.dataTransfer.types).includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy';setDrag(true);}}}
    onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setDrag(false);}}
    onDrop={e=>{if(!enabled)return;e.preventDefault();setDrag(false);void take(e.dataTransfer.files[0]);}}
    onKeyDown={e=>{if(e.key==='Escape'&&(source||reading||drag)){e.preventDefault();e.stopPropagation();cancel(true);}}}>
    {children}
    {enabled&&<div className="tai-image-actions"><input ref={picker} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Choose an image for TAI Send To" hidden onChange={e=>{void take(e.target.files?.[0]);e.target.value='';}}/>
      <button className="tai-pill" type="button" ref={chooser} onClick={()=>picker.current?.click()}>Choose image</button>
      <span>{reading?'Reading image locally…':drag?'Drop image to choose a destination':'Drop an image onto TAI'}</span>
      {(source||reading)&&<button type="button" className="tai-pill" onClick={()=>cancel(true)}>Cancel image</button>}
    </div>}
    {drag&&<div className="tai-image-target" aria-hidden>Drop image onto TAI<span>PNG · JPEG · WebP · up to 32 MB</span></div>}
    {error&&<p className="tai-image-error" role="alert">{error}</p>}
    {menu && (width<360?createPortal(menu,document.body):menu)}
  </div>;
}
