import {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {buildEvidenceScene,boundedEvidenceCamera,DEFAULT_EVIDENCE_CAMERA,evidenceCoordinates,evidenceRenderPolicy} from '../utils/leaderboardScene';
import {LeaderboardScatter,LEADERBOARD_AXES,LEADERBOARD_SIZES,type LeaderboardAxes,type LeaderboardSize} from './LedgerCharts';
import type {LeaderboardRow} from '../utils/recommendations';
import {PROVIDER_TINT} from '../providerTints';
export type EvidenceRenderBoundary=Pick<THREE.WebGLRenderer,'setPixelRatio'|'setSize'|'render'|'dispose'>;
export function LeaderboardEvidenceConstellation({rows,axes,selected,onSelect,size='standard',reducedEffects=false,onExpand,createRenderer}:{rows:LeaderboardRow[];axes:LeaderboardAxes;selected?:string;onSelect:(key:string|undefined)=>void;size?:LeaderboardSize;reducedEffects?:boolean;onExpand?:(expanded:boolean)=>void;createRenderer?:(canvas:HTMLCanvasElement)=>EvidenceRenderBoundary}) {
 const host=useRef<HTMLDivElement>(null),reset=useRef<()=>void>(()=>{});const [fallback,setFallback]=useState(true),[expanded,setExpanded]=useState(false),[hover,setHover]=useState<string>(),[cameraReset,setCameraReset]=useState(0);
 const height=expanded?650:LEADERBOARD_SIZES[size].plotH,data=evidenceCoordinates(rows,axes);
 useEffect(()=>{
  const el=host.current;if(!el)return;const media=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  setFallback(true);
  if(evidenceRenderPolicy(reducedEffects,!!media?.matches,typeof WebGLRenderingContext!=='undefined')==='2d')return;
  let renderer:EvidenceRenderBoundary|undefined,observer:ResizeObserver|undefined;const graph=buildEvidenceScene(rows,axes,selected);const canvas=document.createElement('canvas');let state={...DEFAULT_EVIDENCE_CAMERA};const pointers=new Map<number,{x:number;y:number}>();let moved=false,pinch=0;let stopped=false;
  const draw=()=>{if(stopped||!renderer)return;graph.setCamera(state);renderer.render(graph.scene,graph.camera);};
  const measure=()=>{if(!renderer)return;const width=Math.max(300,el.clientWidth);renderer.setSize(width,height,false);graph.camera.aspect=width/height;graph.camera.updateProjectionMatrix();draw();};
  const hit=(e:PointerEvent)=>{const rect=canvas.getBoundingClientRect();const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),graph.camera);return ray.intersectObjects(graph.marks)[0]?.object.userData.key as string|undefined;};
  const down=(e:PointerEvent)=>{moved=false;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);if(pointers.size===2){const p=[...pointers.values()];pinch=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);}};
  const move=(e:PointerEvent)=>{const prev=pointers.get(e.pointerId);if(!prev){setHover(hit(e));return;}const dx=e.clientX-prev.x,dy=e.clientY-prev.y;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(Math.abs(dx)+Math.abs(dy)>2)moved=true;if(pointers.size===2){const p=[...pointers.values()],next=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);if(pinch>0)state=boundedEvidenceCamera(state.azimuth,state.elevation,state.distance*pinch/Math.max(1,next));pinch=next;}else state=boundedEvidenceCamera(state.azimuth-dx*.004,state.elevation+dy*.004,state.distance);draw();};
  const up=(e:PointerEvent)=>{if(!moved)onSelect(hit(e));pointers.delete(e.pointerId);pinch=0;};
  const wheel=(e:WheelEvent)=>{e.preventDefault();state=boundedEvidenceCamera(state.azimuth,state.elevation,state.distance+e.deltaY*.003);draw();};
  const lost=(e:Event)=>{e.preventDefault();stopped=true;setFallback(true);};
  const motion=()=>{if(media?.matches){stopped=true;setFallback(true);}};
  try{renderer=createRenderer?createRenderer(canvas):new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});renderer.setPixelRatio(Math.min(1.5,window.devicePixelRatio||1));el.append(canvas);canvas.setAttribute('aria-hidden','true');canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('webglcontextlost',lost);media?.addEventListener('change',motion);reset.current=()=>{state={...DEFAULT_EVIDENCE_CAMERA};draw();};if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(measure);observer.observe(el);}measure();setFallback(false);}catch{renderer?.dispose();graph.dispose();canvas.remove();return;}
  return()=>{stopped=true;observer?.disconnect();media?.removeEventListener('change',motion);renderer?.dispose();graph.dispose();canvas.remove();reset.current=()=>{};};
 },[rows,axes,selected,height,reducedEffects,onSelect,createRenderer]);
 const picked=rows.find(r=>r.key===(hover??selected));
 return <section className={`evidence-constellation ${expanded?'is-expanded':''}`} data-evidence-constellation data-evidence-axes={axes} data-evidence-rows={rows.map(r=>r.key).join("|")} data-evidence-height={height} data-camera-reset={cameraReset} data-evidence-mode={fallback?'2d':'3d'}>
 <div className="evidence-controls"><span>{LEADERBOARD_AXES[axes].x} / {LEADERBOARD_AXES[axes].y} / {data.zLabel}</span><button className="btn btn-ghost" type="button" onClick={()=>{reset.current();setCameraReset(v=>v+1);}}>Reset camera</button><button className="btn btn-ghost" type="button" aria-expanded={expanded} onClick={()=>{setExpanded(v=>!v);onExpand?.(!expanded);}}>{expanded?'Return to selected size':'Expand evidence workspace'}</button></div>
 <div ref={host} className="evidence-webgl" style={{height:fallback?0:height}}/>
 {fallback?<LeaderboardScatter rows={rows} axes={axes} selected={selected} onSelect={onSelect} size={expanded?'expanded':size}/>:<><div className="lc-legend" aria-label="Plotted models">{data.plotted.map(p=><button key={p.row.key} type="button" aria-pressed={p.row.key===selected} onFocus={()=>setHover(p.row.key)} onBlur={()=>setHover(undefined)} onClick={()=>onSelect(p.row.key===selected?undefined:p.row.key)}><i style={{background:PROVIDER_TINT[p.row.provider as keyof typeof PROVIDER_TINT]}}/><span>{p.row.model}</span><small>{p.row.tasks} tasks · {p.row.strength}</small></button>)}</div><p className="hub-fine">Drag to orbit; scroll or pinch to zoom. Provider color, sample scale, confidence halo. Same filtered evidence as the table.{data.missing.length>0&&<> Not plotted (Unknown): <span data-chart-missing>{data.missing.map(r=>r.model).join(', ')}</span></>}</p></>}
 {picked&&<p className="evidence-focus" role="status">{picked.model} · {picked.provider} · {picked.tasks} tasks · confidence {picked.confidence.toFixed(2)} · performance {picked.performance??'Unknown'}{picked.eligibility?.eligible===false?' · Ineligible for selected need':''}</p>}
 </section>;
}
