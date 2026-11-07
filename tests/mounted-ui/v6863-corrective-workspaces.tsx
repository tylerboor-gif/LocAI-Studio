import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiWorkspaceFrame, TaiBoard } from '../../src/components/TaiWorkspaceFrame';
import { ExportButton } from '../../src/components/ExportButton';
import { useTaiDock, __resetTaiDockForTests, type TaiDockMover } from '../../src/components/tai/useTaiDock';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis,{HTMLElement:domWindow.HTMLElement,Element:domWindow.Element,Node:domWindow.Node,innerWidth:1400,innerHeight:900});
const C={claim:'v6863.u_corrections',evidence:'production-mount' as const,sourceRef:'workspace frame, actual ExportButton, useTaiDock lifecycle'};
const settle=()=>new Promise(r=>setTimeout(r,20));
const mount=()=>{const host=document.createElement('div');document.body.append(host);return {host,root:createRoot(host)};};
const click=async(el:Element|null)=>{assert.ok(el);await act(async()=>{(el as HTMLElement).click();await settle();});};
await provesAsync({...C,id:'corrective.customize_save_cancel_reset_preserve_widget'},async()=>{
 let mounts=0;function Widget(){useEffect(()=>{mounts++;return()=>{mounts--;};},[]);return <button>Emergency control</button>;}
 const {host,root}=mount();try{await act(async()=>{root.render(<TaiWorkspaceFrame area="fixture"><Widget/></TaiWorkspaceFrame>);await settle();});
 const original=host.querySelector('.tai-workspace-content button');
 await click([...host.querySelectorAll('button')].find(b=>b.textContent==='Customize')!);
 assert.equal(host.querySelector('.tai-workspace-customize')!.hasAttribute('hidden'),false);
 await click([...host.querySelectorAll('button')].find(b=>b.textContent==='Save layout')!);
 assert.ok(localStorage.getItem('locai.tai.workspace.fixture.v1'));assert.equal(mounts,1);assert.equal(host.querySelector('.tai-workspace-content button'),original);
 await click([...host.querySelectorAll('button')].find(b=>b.textContent==='Customize')!);await click([...host.querySelectorAll('button')].find(b=>b.textContent==='Reset to default')!);await click([...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel')!);
 assert.equal(mounts,1);assert.equal(host.querySelector('.tai-workspace-content button'),original);
 }finally{await act(async()=>root.unmount());host.remove();}
});
await provesAsync({...C,id:'corrective.board_order_width_save_cancel_reset_preserve_live_widget'},async()=>{
 let mounts=0;function Instrument(){useEffect(()=>{mounts++;return()=>{mounts--;};},[]);return <input aria-label="Live instrument note" defaultValue="Keep this state"/>;}
 const {host,root}=mount();const buttons=()=>[...host.querySelectorAll('button')];const named=(s:string)=>buttons().find(b=>b.textContent===s)!;
 const render=()=> <TaiWorkspaceFrame area="board-fixture"><TaiBoard id="instruments" panels={[{id:'live',title:'Live instrument',span:8,content:<Instrument/>},{id:'tools',title:'Tools',span:4,content:<button>Existing governed action</button>}]}/></TaiWorkspaceFrame>;
 try{await act(async()=>root.render(render()));const input=host.querySelector('input');await click(named('Customize'));
 await click(host.querySelector('[aria-label="Move Live instrument later"]'));assert.equal(host.querySelector('[data-tai-panel]')!.getAttribute('data-tai-panel'),'tools');
 /* v6.8.6.4 Gate 5 rewrite: the panel width is the shared Select menu (a button that opens a listbox), not a native <select>. */
 await click(host.querySelector('[aria-label^="Live instrument panel width"]'));await click(host.querySelector('[role="listbox"] [data-value="12"]'));
 assert.equal(String(host.querySelector<HTMLElement>('[data-tai-panel="live"]')!.style.getPropertyValue('--tai-panel-span')),'12');assert.equal(host.querySelector('input'),input);assert.equal(mounts,1);
 await click(named('Cancel'));assert.equal(host.querySelector('[data-tai-panel]')!.getAttribute('data-tai-panel'),'live');assert.equal(host.querySelector('input'),input);
 await click(named('Customize'));await click(host.querySelector('[aria-label="Move Live instrument later"]'));await click(named('Save layout'));assert.deepEqual(JSON.parse(localStorage.getItem('locai.tai.workspace.board-fixture.v1')!).boards.instruments.order,['tools','live']);
 await click(named('Customize'));await click(named('Reset to default'));await click(named('Save layout'));assert.equal(host.querySelector('[data-tai-panel]')!.getAttribute('data-tai-panel'),'live');assert.equal(host.querySelector('input'),input);assert.equal(mounts,1);
 }finally{await act(async()=>root.unmount());host.remove();}
});
await provesAsync({...C,id:'corrective.export_menu_stays_in_dialog_escape_preserves_preview'},async()=>{
 const {host,root}=mount();try{await act(async()=>root.render(<div role="dialog" aria-label="Transcript preview"><ExportButton label="Export conversation" formats={['markdown','json']} onExport={()=>{}} /></div>));
 await click(host.querySelector('button'));const menu=document.querySelector('[role="menu"]') as HTMLElement;assert.ok(menu);assert.equal(menu.closest('[role="dialog"]')?.getAttribute('aria-label'),'Transcript preview');assert.equal(menu.style.zIndex,'1400');
 const props = (menu as unknown as Record<string, unknown>)[Object.keys(menu).find(k => k.startsWith('__reactProps'))!] as { onKeyDown: (e: unknown) => void };await act(async()=>props.onKeyDown({key:'Escape',preventDefault(){},stopPropagation(){}}));assert.equal(document.querySelector('[role="menu"]'),null);assert.ok(host.querySelector('[role="dialog"]'),'preview remains');
 }finally{await act(async()=>root.unmount());host.remove();}
});
await provesAsync({...C,id:'corrective.noop_remeasure_preserves_560ms_owner_warp'},async()=>{
 __resetTaiDockForTests();Object.defineProperty(window,'innerWidth',{value:1400,configurable:true});Object.defineProperty(window,'innerHeight',{value:900,configurable:true});
 let observer:()=>void=()=>{};const OldRO=globalThis.ResizeObserver;globalThis.ResizeObserver=class{constructor(cb:()=>void){observer=cb;}observe(){}unobserve(){}disconnect(){}} as never;
 let cancels=0;const animations:Animation[]=[];let mover:TaiDockMover|null=null;
 function Harness(){const ref=useRef<HTMLDivElement>(null),m=useRef<TaiDockMover|null>(null);useTaiDock(true,false,ref,m);useEffect(()=>{mover=m.current;});return <div className="tai-dock"><div ref={ref} className="tai-dock-orb" /></div>;}
 const {host,root}=mount();
 const proto=HTMLElement.prototype;const oldHeight=Object.getOwnPropertyDescriptor(proto,'offsetHeight'),oldWidth=Object.getOwnPropertyDescriptor(proto,'offsetWidth');Object.defineProperty(proto,'offsetHeight',{configurable:true,get(){return this.classList.contains('tai-dock')||this.classList.contains('tai-dock-orb')?164:0;}});Object.defineProperty(proto,'offsetWidth',{configurable:true,get(){return parseFloat(this.style.width)||0;}});
 const oldRect=proto.getBoundingClientRect,oldAnimate=proto.animate;
 proto.getBoundingClientRect=function(){const left=parseFloat(this.style.left)||0,top=parseFloat(this.style.top)||0,width=this.classList.contains('tai-dock')?parseFloat(this.style.width)||164:0;return {left,top,width,height:width,right:left+width,bottom:top+width,x:left,y:top,toJSON(){return {};}} as DOMRect;};
 proto.animate=function(_frames,options){assert.equal((options as KeyframeAnimationOptions).duration,560);const ev=new EventTarget();const animation={playState:'running',cancel(){cancels++;this.playState='idle';ev.dispatchEvent(new Event('cancel'));},addEventListener:ev.addEventListener.bind(ev),removeEventListener:ev.removeEventListener.bind(ev)} as unknown as Animation;animations.push(animation);return animation;};
 try{await act(async()=>{root.render(<Harness/>);await settle();});assert.ok(mover);assert.equal(mover!.placeAt(112,400),true);assert.equal(animations.length,1);
 const dock=host.querySelector<HTMLElement>('.tai-dock')!;dock.style.left=`${Number(parseFloat(String(dock.style.left)).toFixed(3))}px`;
 await act(async()=>{observer();await settle();});assert.equal(cancels,0,'observer no-op must not cancel in-flight warp');assert.equal(animations[0].playState,'running');
 }finally{await act(async()=>root.unmount());host.remove();proto.getBoundingClientRect=oldRect;proto.animate=oldAnimate;if(oldHeight)Object.defineProperty(proto,'offsetHeight',oldHeight);else delete (proto as never).offsetHeight;if(oldWidth)Object.defineProperty(proto,'offsetWidth',oldWidth);else delete (proto as never).offsetWidth;globalThis.ResizeObserver=OldRO;__resetTaiDockForTests();}
});
finishEvidenceSuite('Stage 3 corrective workspaces: preserved widget identity, dialog export, deterministic animation lifecycle.');
