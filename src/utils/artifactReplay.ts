// ── artifactReplay.ts (v6.8.7.5 Gate 5) — "WATCH THIS CHECK" ─────────────────
//
// Replays one approved check in the OPEN viewer at human speed: the same steps the acceptance driver ran, one at a time,
// with the control it touches outlined and the step named above the page. It is a look, not a verdict: nothing it does
// changes a check's result. It drives the real page, so the page may save state or ask the host for a model as it would
// for you (a paid call still asks your permission in the stage).
//
// A small store carries the request from the conversation to the viewer of that artifact.

import type { AcceptanceStep } from './artifactAcceptance';
import { stepWords } from './hubProof';

export const REPLAY_STEP_MS = 900;
const REPLAY_PATIENCE_MS = 4000;

export interface ReplayRequest { artifactId: string; title: string; steps: AcceptanceStep[]; offset: number; token: string; nonce: number }
export interface ReplayProgress { step: number; total: number; text: string; state: 'running' | 'done' | 'stopped'; detail?: string }

let current: ReplayRequest | null = null;
let nonce = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(f => f());
export function subscribeReplay(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function currentReplay(): ReplayRequest | null { return current; }

/** Ask the open viewer of `artifactId` to replay these steps from the first one. */
export function requestReplay(artifactId: string, title: string, steps: readonly AcceptanceStep[]): ReplayRequest {
  current = { artifactId, title, steps: [...steps], offset: 0, token: `replay_${Date.now().toString(36)}_${(++nonce).toString(36)}`, nonce };
  emit();
  return current;
}
/** A reload step: the page is loaded again and the replay continues after it. */
export function continueReplay(token: string, offset: number): void {
  if (!current || current.token !== token || offset <= current.offset || offset > current.steps.length) return;
  current = { ...current, offset, nonce: ++nonce };
  emit();
}
export function stopReplay(): void { if (current) { current = null; emit(); } }

export function replayStepText(req: Pick<ReplayRequest, 'steps'>, index: number): string {
  const s = req.steps[index];
  return s ? stepWords(s) : '';
}

/** The page-side program: the acceptance driver's steps, slowed down and made visible. Appended to the viewer's document. */
export function replayProgram(req: Pick<ReplayRequest, 'steps' | 'offset' | 'token'>): string {
  return `<script data-locai-injected="replay">(function(){const steps=${JSON.stringify(req.steps).replace(/</g, '\\u003c')},start=${req.offset},token=${JSON.stringify(req.token)},pace=${REPLAY_STEP_MS},patience=${REPLAY_PATIENCE_MS};
 const say=(v)=>parent.postMessage(Object.assign({type:'locai-replay',token:token},v),'*');
 const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
 const norm=(t)=>String(t).replace(/\\s+/g,' ').trim();
 const visibleText=(el)=>{const c=el.cloneNode(true);c.querySelectorAll('script,style,noscript,template,[data-locai-injected],[data-locai-runtime]').forEach(n=>n.remove());return norm(c.textContent||'');};
 const mark=(el)=>{if(!el||!el.style)return function(){};const old=el.style.outline,off=el.style.outlineOffset;el.style.outline='3px solid #4f46e5';el.style.outlineOffset='2px';if(el.scrollIntoView)el.scrollIntoView({block:'nearest'});return function(){el.style.outline=old;el.style.outlineOffset=off;};};
 const find=async(sel)=>{const until=Date.now()+patience;for(;;){const el=document.querySelectorAll(sel)[0];if(el&&!el.disabled)return el;if(Date.now()>=until)return el||null;await sleep(50);}};
 addEventListener('load',function(){Promise.resolve(window.locai&&window.locai.ready).then(async function(){
  await sleep(pace);
  try{for(let i=start;i<steps.length;i++){const s=steps[i];say({state:'running',step:i});
   if(s.op==='reload'){await sleep(pace);say({state:'reload',next:i+1});return;}
   if(s.op==='wait'){await sleep(Math.max(s.ms,pace));continue;}
   const el=await find(s.selector);const unmark=mark(el);await sleep(pace);
   if(s.op==='click'){if(!el||el.disabled){unmark();say({state:'stopped',step:i,detail:el?'The control stayed disabled.':'That control is not on the page.'});return;}el.click();}
   if(s.op==='type'){if(!el){unmark();say({state:'stopped',step:i,detail:'That field is not on the page.'});return;}el.value=s.value;const E=document.defaultView.Event;el.dispatchEvent(new E('input',{bubbles:true}));el.dispatchEvent(new E('change',{bubbles:true}));}
   if(s.op==='assert'){const want=(s.property==='text'&&typeof s.expected==='string'?norm(s.expected):s.expected);const look=()=>{const ns=document.querySelectorAll(s.selector),e=ns[0];return s.property==='count'?ns.length:!e?undefined:s.property==='text'?visibleText(e):s.property==='attribute'?e.getAttribute(s.attribute):s.property==='checked'?!!e.checked:e.value;};
    let seen=look();const until=Date.now()+patience;while(seen!==want&&Date.now()<until){await sleep(50);seen=look();}
    if(seen!==want){unmark();say({state:'stopped',step:i,detail:'The page shows '+(seen===undefined?'nothing there':JSON.stringify(seen))+'.'});return;}}
   await sleep(pace/2);unmark();}
  say({state:'done',step:steps.length-1});}catch(e){say({state:'stopped',step:-1,detail:String(e&&e.message||e)});}
 });});})();</script>`;
}
