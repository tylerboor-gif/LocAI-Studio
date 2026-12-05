import {composeSrcdoc,ARTIFACT_SANDBOX} from './interactiveArtifact';
import {RUNTIME_GUEST_SHIM} from './artifactRuntimeGuest';
import {openRuntimeSession,endRuntimeSession,type RuntimeDeps,type RuntimeSession,runtimeReceipts,type RuntimeReceipt,RUNTIME_DEFAULT_TIMEOUT_MS} from './artifactRuntimeHost';
import {settleCheckCalls} from './acceptanceSettle';
import {connectRuntimePort} from './runtimeDeps';
import {validateRuntimeManifest} from './runtimeAuthority';
import {safeDiagnostic} from './runtimeContract';
import {parseStructuredObject,StructuredProtocolError} from './hubStructuredProtocol';
import {judgeCriterion} from './hubProof';

export type AcceptanceStatus='PASS'|'FAIL'|'BLOCKED'|'NOT EXERCISED'|'INVALID'|'UNVERIFIED';
export type AcceptanceStep =
 | {op:'click';selector:string}
 | {op:'type';selector:string;value:string}
 | {op:'assert';selector:string;property:'text'|'value'|'count'|'checked'|'attribute';expected:string|number|boolean;attribute?:string;
   /** v6.8.3.2 — bounded condition wait: re-observe until the expectation holds or `withinMs` elapses (≤ 1500, counted in
    *  the script's wait budget). Replaces fixed sleeps that race asynchronous host work; a mismatch still FAILS. */
   withinMs?:number}
 | {op:'wait';ms:number}
 | {op:'reload'};
export interface AcceptanceCriterion {
 id:string;statement:string;evidenceKind:'structural'|'behavioral'|'persistence'|'runtime'|'network'|'content'|'quality'|'other';
 verification:string;required:boolean;mechanism:'host-script'|'reviewer'|'owner';
 script?:AcceptanceStep[];ownerDisclosure?:string;ownerAcknowledged?:boolean;
 machineUnavailable?:string;
 observability?:'dom-state'|'file-contract'|'visual-behavior';
}
export interface AcceptanceContract {
 schema:1;goal:string;criteria:AcceptanceCriterion[];
 generatedBy:{provider:string;model:string;at:number;artifactSeen:boolean};
 scriptProvenance?:{provider:string;model:string;at:number;artifactSeen:false;
  /** v6.8 — the frozen order contract the scripts were bound against. */
  verifierOrder?:{count:number;fingerprint:string}};
 approvedAt?:number;approvedRevision?:number;
}
export interface AcceptanceResult {criterionId:string;status:AcceptanceStatus;detail:string;
 /** v6.8.7.5 Gate 5 — how a host-script pass was earned: on the stand-in host at $0 (rehearsed), against your real accounts
  *  (proven live), or not at all because a live model it depends on was not called (not proven; never a PASS). hubProof.ts. */
 proof?:'rehearsed'|'proven-live'|'not-proven';
 /** v6.8.2.1 — the OWNER's explicit judgment on an INCONCLUSIVE (BLOCKED / NOT EXERCISED) criterion. The status is never
  *  rewritten to PASS; readiness treats it as a recorded owner override instead of an automated verdict. Never for FAIL. */
 ownerJudgment?:{decision:'accept-unverified';at:number;note:string};observations?:Array<{step:number;observed?:unknown}>;at:number;artifactFingerprint:string;contractFingerprint?:string;boundary:string;runtimeReceipts?:Array<Pick<RuntimeReceipt,'requestId'|'sessionId'|'capability'|'target'|'authority'|'dispatched'|'states'|'spendUsd'|'schemaStatus'|'error'|'delivered'>>;artifactRevisions?:Array<{id:string;revision:number;contentHash?:string}>;/** v6.8.8.5 session 4 (Gate T): the seat that read the change for this verdict and how much of the diff it was sent. */reader?:{provider:string;model:string;contentChars:number;diffChars?:number;diffSentChars?:number};sourceEvidence?:{authority:'contained-copy';fingerprint:string;files:Array<{path:string;sha256:string}>;changes:Array<{path:string;kind:string;beforeHash:string|null;afterHash:string|null}>}}
/** v6.8.7.5 Gate 4 — the driver's vocabulary and limits, stated once. The validator below enforces them and the capability
 * sheet (hubCapabilitySheet.ts) tells the check-writing turn the same values. */
export const ACCEPTANCE_STEP_OPS=['click','type','assert','wait','reload'] as const;
export const ACCEPTANCE_ASSERT_PROPERTIES=['text','value','count','checked','attribute'] as const;
export const ACCEPTANCE_LIMITS={maxSteps:40,maxWaitMs:1500,totalWaitMs:5000,maxReloads:2,
 /** v6.8.7.5 Gate 5 — how long the driver itself waits, like a person would: for the page to settle after a load, for a
  *  control to exist and be enabled, and for an assertion to hold. Not charged to the script's own wait budget. */
 patienceMs:1500,
 /** While the page is waiting on the host (a model call in flight), the driver keeps waiting, as a person watching a
  *  spinner would: a live model can take many seconds. Still finite. v6.8.7.5 Gate 6a: the SAME number as the host's own
  *  limit for one call (artifactRuntimeHost.RUNTIME_DEFAULT_TIMEOUT_MS), so the two never disagree. */
 hostWaitMs:RUNTIME_DEFAULT_TIMEOUT_MS,
 /** The backstop for one loaded frame. Every wait inside it is shorter. */
 frameMs:75000} as const;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const kinds=['structural','behavioral','persistence','runtime','network','content','quality','other'];
/** v6.8 §4.1 — verifier/reviewer replies cross the ONE Hub structured boundary.
 * Fenced, prose-wrapped and raw payloads normalize identically; anything that
 * is not exactly one JSON object is a classified protocol failure. */
export function parseAcceptanceReply(text:string,accept?:(value:Record<string,unknown>)=>boolean):Record<string,unknown> {
 if(text.length>100000)throw new StructuredProtocolError('normalize','Verifier reply exceeds the bounded JSON envelope.');
 return parseStructuredObject(text,accept).value;
}
export function validateAcceptanceCriteria(raw:unknown):AcceptanceCriterion[]{
 if(!Array.isArray(raw)||!raw.length||raw.length>24)throw new Error('Acceptance must contain 1–24 concrete criteria (normally 3–8).');
 const ids=new Set<string>();
 return raw.map((v,i)=>{
  if(!object(v)||typeof v.id!=='string'||!/^[A-Za-z0-9_.-]{1,80}$/.test(v.id)||ids.has(v.id))throw new Error(`Invalid or duplicate acceptance ID at criterion ${i+1}.`);
  ids.add(v.id);
  for(const field of ['statement','verification'] as const)if(typeof v[field]!=='string'||!v[field].trim()||v[field].length>2000)throw new Error(`${v.id}: ${field} must describe the approved outcome/check.`);
  if(!kinds.includes(String(v.evidenceKind))||typeof v.required!=='boolean'||!['host-script','reviewer','owner'].includes(String(v.mechanism)))throw new Error(`${v.id}: invalid acceptance mechanism or evidence kind.`);
  if(v.mechanism==='owner'&&(typeof v.ownerDisclosure!=='string'||!v.ownerDisclosure.trim()||v.ownerDisclosure.length>2000))throw new Error(`${v.id}: owner judgment needs an explicit disclosure.`);
  if(v.observability!==undefined&&!['dom-state','file-contract','visual-behavior'].includes(String(v.observability)))throw new Error(`${v.id}: unsupported observability.`);
  return {...(v.observability?{observability:v.observability as AcceptanceCriterion['observability']}:{ }),id:v.id,statement:v.statement as string,verification:v.verification as string,required:v.required,evidenceKind:v.evidenceKind as AcceptanceCriterion['evidenceKind'],mechanism:v.mechanism as AcceptanceCriterion['mechanism'],...(v.ownerDisclosure?{ownerDisclosure:String(v.ownerDisclosure)}:{})};
 });
}
export function validateAcceptanceScript(raw:unknown,id:string):AcceptanceStep[]{
 if(!Array.isArray(raw)||!raw.length||raw.length>ACCEPTANCE_LIMITS.maxSteps)throw new Error(`${id}: host script must have 1–${ACCEPTANCE_LIMITS.maxSteps} bounded steps.`);
 let assertions=0,wait=0;
 const steps=raw.map(v=>{
  if(!object(v)||!(ACCEPTANCE_STEP_OPS as readonly string[]).includes(String(v.op)))throw new Error(`${id}: unsupported verifier operation.`);
  if(['click','type','assert'].includes(String(v.op))&&(typeof v.selector!=='string'||!v.selector.trim()||v.selector.length>300))throw new Error(`${id}: DOM operation requires a bounded selector.`);
  if(v.op==='type'&&(typeof v.value!=='string'||v.value.length>4000))throw new Error(`${id}: type needs a bounded value.`);
  if(v.op==='wait'){if(typeof v.ms!=='number'||!Number.isFinite(v.ms)||v.ms<0||v.ms>ACCEPTANCE_LIMITS.maxWaitMs)throw new Error(`${id}: wait exceeds its bound.`);wait+=v.ms;}
  if(v.op==='assert'){
   assertions++;
   if(v.withinMs!==undefined){if(typeof v.withinMs!=='number'||!Number.isFinite(v.withinMs)||v.withinMs<0||v.withinMs>ACCEPTANCE_LIMITS.maxWaitMs)throw new Error(`${id}: assertion wait exceeds its bound.`);wait+=v.withinMs;}
   if(!(ACCEPTANCE_ASSERT_PROPERTIES as readonly string[]).includes(String(v.property))||String(v.expected).length>4000)throw new Error(`${id}: invalid observable assertion.`);
   if(v.property==='count'&&(typeof v.expected!=='number'||!Number.isSafeInteger(v.expected)||v.expected<0))throw new Error(`${id}: count expects a finite nonnegative integer, never a quoted string.`);
   if(v.property==='checked'&&typeof v.expected!=='boolean')throw new Error(`${id}: checked expects a boolean.`);
   if(['text','value','attribute'].includes(String(v.property))&&typeof v.expected!=='string')throw new Error(`${id}: ${v.property} expects a string.`);
   if(v.property==='attribute'&&(typeof v.attribute!=='string'||!v.attribute.trim()||v.attribute.length>120))throw new Error(`${id}: attribute assertion needs its attribute name.`);
   // The preview inlines local assets. A positive test for their former tags
   // is a file contract, not an assertion about the assembled runtime DOM.
   if(v.property==='count'&&typeof v.expected==='number'&&v.expected>0&&/\b(?:link\s*\[[^\]]*(?:href|rel)|script\s*\[[^\]]*src)/i.test(String(v.selector)))throw new Error(`${id}: local link/script tags are inlined in the assembled preview; use file-contract checks or data-locai-inline DOM selectors.`);
  }
  return v as unknown as AcceptanceStep;
 });
 if(!assertions||wait>ACCEPTANCE_LIMITS.totalWaitMs||steps.filter(s=>s.op==='reload').length>ACCEPTANCE_LIMITS.maxReloads)throw new Error(`${id}: script must assert host-observed state within finite wait/reload limits.`);
 return steps;
}
/** v6.8 §4.5 — the criteria the source-blind verifier writes scripts for, in host order.
 * Reviewer and owner criteria are never sent to it. */
export function hostScriptCriteria(contract:Pick<AcceptanceContract,'criteria'>):AcceptanceCriterion[]{
 return contract.criteria.filter(c=>c.mechanism==='host-script');
}
/** v6.8 §4.5 — THE FROZEN VERIFIER ORDER CONTRACT.
 *
 * Positional binding is only safe if the array that built the verifier prompt is
 * the SAME ordered array that binds the reply. This contract is derived ONCE from
 * that array, travels from prompt construction to binding, and is re-checked
 * against the contract being bound. A host-side re-sort, filter or edit between
 * the two steps fails closed as a host invariant — it is never repaired and never
 * blamed on the model. */
export interface VerifierOrderContract { count:number; ids:string[]; fingerprint:string }
function fnv1a64(text:string):string{
 let h=0xcbf29ce484222325n;const p=0x100000001b3n;const m=(1n<<64n)-1n;
 for(let i=0;i<text.length;i++){h^=BigInt(text.charCodeAt(i));h=(h*p)&m;}
 return h.toString(16).padStart(16,'0');
}
export function verifierOrderContract(hostCriteria:readonly AcceptanceCriterion[]):VerifierOrderContract{
 const ids=hostCriteria.map(c=>c.id);
 return {count:ids.length,ids,fingerprint:fnv1a64(JSON.stringify(hostCriteria.map(c=>[c.id,c.statement,c.verification,c.evidenceKind,c.mechanism])))};
}
/** Host invariant, not a protocol failure: a plain Error so the bounded repair never spends on it. */
export class VerifierOrderError extends Error{constructor(message:string){super(message);this.name='VerifierOrderError';}}

/** v6.8 §4.5/4.6 — HOST-OWNED CRITERION IDENTITY.
 *
 * The verifier returns `{scripts:[{steps}, …]}` in the order of the frozen
 * `VerifierOrderContract` it was prompted with. LocAI binds `order.ids[i] ← scripts[i]`.
 * The model supplies interactions, waits and assertions; it never supplies
 * criterion IDs, ownership or mechanism. Any `criterionId` a model still echoes
 * is ignored rather than trusted — a mismatched echo used to be a fatal
 * "unknown, duplicate or non-script criterion" planning failure.
 * `order` defaults to the contract's own host criteria for direct callers. */
export function bindBlindScripts(contract:AcceptanceContract,raw:unknown,by:NonNullable<AcceptanceContract['scriptProvenance']>,order:VerifierOrderContract=verifierOrderContract(hostScriptCriteria(contract))):AcceptanceContract {
 if(contract.approvedAt)throw new Error('Approved verifier scripts are immutable; revise the plan first.');
 const current=verifierOrderContract(hostScriptCriteria(contract));
 if(current.count!==order.count||current.fingerprint!==order.fingerprint||current.ids.some((id,i)=>id!==order.ids[i]))
  throw new VerifierOrderError(`Host criterion order changed between the verifier prompt (${order.count} · ${order.fingerprint}) and binding (${current.count} · ${current.fingerprint}). Nothing was bound.`);
 if(!object(raw)||!Array.isArray(raw.scripts))throw new StructuredProtocolError('schema','Verifier reply must include a scripts array.');
 if(raw.scripts.length!==order.count)throw new StructuredProtocolError('binding',`Verifier returned ${raw.scripts.length} script${raw.scripts.length===1?'':'s'} for ${order.count} host-script criteri${order.count===1?'on':'a'}; the count must match exactly, in the order sent.`);
 const scripts=new Map<string,AcceptanceStep[]>();
 raw.scripts.forEach((v,i)=>{
  const id=order.ids[i];
  const steps=object(v)?v.steps:Array.isArray(v)?v:undefined;
  try{scripts.set(id,validateAcceptanceScript(steps,id));}
  catch(e){throw new StructuredProtocolError('binding',`script ${i+1} (${id}): ${e instanceof Error?e.message.replace(`${id}: `,''):String(e)}`);}
 });
 const criteria=contract.criteria.map(c=>c.mechanism==='host-script'?{...c,script:scripts.get(c.id),...(acceptanceObservabilityLimit(c)?{machineUnavailable:acceptanceObservabilityLimit(c)}:{})}:c);
 if(criteria.some(c=>c.mechanism==='host-script'&&!c.script))throw new StructuredProtocolError('binding','Every host criterion needs its blind script before approval.');
 return {...contract,criteria,scriptProvenance:{...by,verifierOrder:{count:order.count,fingerprint:order.fingerprint}}};
}
export function acceptanceApprovalProblems(contract:AcceptanceContract):string[]{
 const problems:string[]=[];
 for(const c of contract.criteria){
  if(c.mechanism==='host-script'&&(!c.script?.length||!contract.scriptProvenance))problems.push(`${c.id}: independent source-blind interaction script is missing.`);
  if(acceptanceObservabilityLimit(c)&&!c.ownerAcknowledged&&!c.machineUnavailable)problems.push(`${c.id}: acknowledge the host observability limit before approval: ${acceptanceObservabilityLimit(c)}`);
  if(c.mechanism==='host-script'&&c.script?.length)try{validateAcceptanceScript(c.script,c.id);}catch(e){problems.push(String(e instanceof Error?e.message:e));}
  if((c.mechanism==='owner'||c.machineUnavailable)&&!c.ownerAcknowledged)problems.push(`${c.id}: acknowledge the disclosed owner judgment before approval${c.machineUnavailable?`: ${c.machineUnavailable}`:'.'}`);
 }
 return problems;
}
/** The host observes DOM values, not canvas pixels or physical motion. This
 * limit is recorded on the criterion; it never changes the approved goal. */
export function acceptanceObservabilityLimit(c:AcceptanceCriterion):string|undefined {
 if(c.mechanism!=='host-script')return undefined;
 if(c.observability==='file-contract')return 'File contracts need native manifest/reference checks; the DOM observer cannot inspect original file tags.';
 if(c.observability==='visual-behavior'||/\b(?:rotat(?:e|es|ed|ing|ion)|pixels?|animation|motion|frozen|orientation)\b/i.test(c.statement+' '+c.verification))return 'Canvas movement/pixels/orientation are UNVERIFIED by the DOM-state observer. Labels and element counts cannot prove them; owner behavioral review is required.';
 return undefined;
}
export function acceptanceSatisfied(contract:AcceptanceContract,results:AcceptanceResult[],fingerprint:string):boolean {
 return contract.criteria.filter(c=>c.required).every(c=>[...results].reverse().find(r=>r.criterionId===c.id&&r.artifactFingerprint===fingerprint)?.status==='PASS');
}

/** Host-authored driver observes DOM state. No locaiSelfTest result, subject
 * oracle, guest 'passed' flag, eval or arbitrary generated JavaScript is used. */
function observerProgram(steps:AcceptanceStep[],start:number,token:string):string {
 return `<script data-locai-injected="acceptance-observer">(function(){const steps=${JSON.stringify(steps).replace(/</g,'\\u003c')},start=${start},token=${JSON.stringify(token)};const observations=[];
 const send=(value)=>parent.postMessage({type:'locai-acceptance-observed',token,...value},'*');
 /* v6.8.2.1 Lane B §verifier_dom_assertions — the user-visible TEXT of the element: never the source of LocAI's own injected
    runtime/observer scripts (this observer is appended after the artifact, so the parser places it inside <body> and
    body.textContent counted it), nor any non-rendered script/style/template/noscript code. Whitespace is compared as the
    browser renders it (collapsed). The artifact's bytes are untouched; a real text mismatch still FAILS. */
 const norm=(t)=>String(t).replace(/\\s+/g,' ').trim();
 const visibleText=(el)=>{const c=el.cloneNode(true);c.querySelectorAll('script,style,noscript,template,[data-locai-injected],[data-locai-runtime]').forEach(n=>n.remove());return norm(c.textContent||'');};
 /* v6.8.7.5 Gate 5 (5.6, C4) — THE DRIVER WAITS LIKE A PERSON. It used to start the moment window.locai.ready resolved and
    assert with no wait, so a page that reads its saved state on start-up lost the first clicks and failed its first
    assertion on "Reading saved state…". Now: after a load (and after each reload) steps begin only when the page has
    settled (no host call in flight and the DOM quiet for a moment); a click or a type waits for its control to exist and
    be enabled; an assertion is retried until it holds or the limit passes (the script's own withinMs still wins). Every
    wait is finite. */
 const patience=${ACCEPTANCE_LIMITS.patienceMs},hostWait=${ACCEPTANCE_LIMITS.hostWaitMs},quiet=120,sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
 const settled=async()=>{const until=Date.now()+patience;let last=Date.now();const mo=typeof MutationObserver==='function'?new MutationObserver(function(){last=Date.now();}):null;
  if(mo)mo.observe(document.documentElement,{subtree:true,childList:true,attributes:true,characterData:true});
  try{while(Date.now()<until){const busy=window.locai&&typeof window.locai.pending==='function'&&window.locai.pending()>0;if(!busy&&Date.now()-last>=quiet)break;await sleep(20);}}finally{if(mo)mo.disconnect();}};
 const usable=(el)=>!el.disabled&&el.getAttribute('aria-disabled')!=='true';
 const hostBusy=()=>!!(window.locai&&typeof window.locai.pending==='function'&&window.locai.pending()>0);
 /* Wait for ok(): give up after \`limit\` ms of the host being idle, or after hostWait ms in all. A call in flight (a live
    model thinking) keeps the wait open; when it lands the page gets \`limit\` ms more to show the result. */
 const waitFor=async(ok,limit,extend)=>{const t0=Date.now();let idleAt=t0;for(;;){if(ok())return true;const now=Date.now();if(extend&&hostBusy())idleAt=now;
  if(now-t0>=hostWait||(now-idleAt>=limit&&now-t0>=limit))return false;await sleep(15);}};
 const control=async(s,i)=>{let el;const ok=await waitFor(function(){el=document.querySelectorAll(s.selector)[0];return !!el&&usable(el);},patience,true);if(ok)return el;
  throw new Error(el?'step '+i+': control stayed disabled ('+s.selector+')':'step '+i+': expected element '+s.selector+' is missing');};
 addEventListener('load',function(){Promise.resolve(window.locai&&window.locai.ready).then(async function(){
 try{await settled();for(let i=start;i<steps.length;i++){const s=steps[i];
 if(s.op==='reload'){send({reload:i+1,observations});return;}
 if(s.op==='wait'){await sleep(s.ms);continue;}
 try{document.querySelectorAll(s.selector);}catch(e){send({status:'INVALID',detail:'Invalid approved CSS selector at step '+i,observations});return;}
 if(s.op==='click'){const el=await control(s,i);el.click();await sleep(0);}
 if(s.op==='type'){const el=await control(s,i);el.value=s.value;const E=document.defaultView.Event;el.dispatchEvent(new E('input',{bubbles:true}));el.dispatchEvent(new E('change',{bubbles:true}));await sleep(0);}
 if(s.op==='assert'){const want=(s.property==='text'&&typeof s.expected==='string'?norm(s.expected):s.expected);const look=()=>{const ns=document.querySelectorAll(s.selector),e=ns[0];return s.property==='count'?ns.length:!e?undefined:s.property==='text'?visibleText(e):s.property==='attribute'?e.getAttribute(s.attribute):s.property==='checked'?!!e.checked:e.value;};
 let observed=look();const own=typeof s.withinMs==='number';await waitFor(function(){observed=look();return observed===want;},own?s.withinMs:patience,!own);
 observations.push({step:i,observed});
 if(s.property!=='count'&&!document.querySelector(s.selector)){send({status:'FAIL',detail:'step '+i+': expected element '+s.selector+' is missing',observations});return;}
 if(observed!==want){send({status:'FAIL',detail:'step '+i+': observed state differs from approved expectation',observations});return;}}
 }send({status:'PASS',detail:'Independent host driver observed every approved assertion',observations});}
 catch(e){send({status:'FAIL',detail:String(e&&e.message||e),observations});}
 });});})();</script>`;
}
export async function observeArtifactCriterion(a:{files:Array<{name:string;text:string}>;entry:string;criterion:AcceptanceCriterion;session:RuntimeSession;deps:RuntimeDeps;signal?:AbortSignal}):Promise<Pick<AcceptanceResult,'status'|'detail'|'observations'>>{
 let script:AcceptanceStep[];
 try{script=validateAcceptanceScript(a.criterion.script,a.criterion.id);}catch(e){return {status:'INVALID',detail:safeDiagnostic(e)};}
 const limit=acceptanceObservabilityLimit(a.criterion);
 if(limit)return {status:'UNVERIFIED',detail:limit};
 let offset=0;const observations:NonNullable<AcceptanceResult['observations']>=[];
 while(offset<script.length){
  if(a.signal?.aborted)return {status:'BLOCKED',detail:'Verification stopped by the owner.',observations};
  const result=await new Promise<{status?:AcceptanceStatus;detail?:string;reload?:number;observations?:NonNullable<AcceptanceResult['observations']>}>(resolve=>{
   if(typeof document==='undefined'){resolve({status:'BLOCKED',detail:'Independent DOM runner unavailable.'});return;}
   const token=crypto.randomUUID(),frame=document.createElement('iframe');frame.setAttribute('sandbox',ARTIFACT_SANDBOX);frame.style.cssText='position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px';
   frame.srcdoc=composeSrcdoc(a.files,a.entry).replace(/<head[^>]*>/i,m=>m+RUNTIME_GUEST_SHIM)+observerProgram(script,offset,token);
   let done=false;const channels:MessageChannel[]=[];
   const finish=(r:Parameters<typeof resolve>[0])=>{if(done)return;done=true;clearTimeout(timer);window.removeEventListener('message',receive);a.signal?.removeEventListener('abort',abort);for(const c of channels){c.port1.close();c.port2.close();}frame.remove();resolve(r);};
   const abort=()=>finish({status:'BLOCKED',detail:'Verification stopped by the owner.'});
   const receive=(e:MessageEvent)=>{if(e.source!==frame.contentWindow||e.data?.type!=='locai-acceptance-observed'||e.data.token!==token)return;finish(e.data);};
   const timer=setTimeout(()=>finish({status:'BLOCKED',detail:'Independent interaction verification timed out.'}),ACCEPTANCE_LIMITS.frameMs);
   window.addEventListener('message',receive);a.signal?.addEventListener('abort',abort,{once:true});
   frame.addEventListener('load',()=>{const channel=new MessageChannel();channels.push(channel);connectRuntimePort(a.session,channel.port1,a.deps,(msg,ports)=>frame.contentWindow?.postMessage(msg,'*',ports),channel.port2);},{once:true});
   document.body.appendChild(frame);
  });
  observations.push(...result.observations??[]);
  if(result.reload!==undefined){if(result.reload<=offset||result.reload>script.length)return {status:'BLOCKED',detail:'Invalid observer reload boundary.',observations};offset=result.reload;continue;}
  return {status:result.status??'BLOCKED',detail:safeDiagnostic(result.detail),observations};
 }
 return {status:'BLOCKED',detail:'No observable assertion followed the reload.',observations};
}
export async function verifyArtifactAcceptance(a:{contract:AcceptanceContract;files:Array<{name:string;text:string}>;entry:string;artifactFingerprint:string;contractFingerprint?:string;previousResults?:AcceptanceResult[];deps:RuntimeDeps;signal?:AbortSignal;blocked?:string;review?:(criterion:AcceptanceCriterion)=>Promise<{status:AcceptanceStatus;detail:string}>;
 /** v6.8.7.5 Gate 6a — every reviewer criterion this run will judge, in ONE turn (hubReviewer.ts). Preferred over `review`. */
 reviewBatch?:(criteria:AcceptanceCriterion[])=>Promise<Map<string,{status:AcceptanceStatus;detail:string}>>;
 /** v6.8.7.5 Gate 5 — models the plan names that could not be called here: not selectable on your accounts, or you chose to go without live proof. */
 live?:{unavailable:string[];declined:string[]}}):Promise<AcceptanceResult[]>{
 const manifestFile=a.files.find(f=>f.name==='locai.runtime.json');const manifest=manifestFile?validateRuntimeManifest(manifestFile.text):undefined;
 /* v6.8.7.5 Gate 6a — EACH CHECK OWNS ITS HOST SESSION. One session used to serve every criterion, so a call the last click
    of one check started was still running when the next check began: its receipt landed in the next check's slice and the
    next check's identical first request was refused as a silent re-send. Now each check opens its own session, does not end
    while a call it started is in flight (settleCheckCalls: wait, then cancel and record), and the next one starts clean. */
 const openCheckSession=()=>openRuntimeSession({artifactId:`acceptance:${a.artifactFingerprint}`,revision:0,title:'Approved artifact acceptance',request:manifest?.ok?manifest.manifest:undefined,stateCapabilities:manifest?.manifest?.capabilities??[]});
 const results:AcceptanceResult[]=[];
 const invalidOf=(c:AcceptanceCriterion)=>{if(c.mechanism!=='host-script')return undefined;try{validateAcceptanceScript(c.script,c.id);return undefined;}catch(e){return safeDiagnostic(e);}};
 const previousOf=(c:AcceptanceCriterion)=>!invalidOf(c)&&!acceptanceObservabilityLimit(c)&&a.contractFingerprint&&!a.signal?.aborted&&!a.blocked?[...(a.previousResults??[])].reverse().find(r=>r.criterionId===c.id&&r.contractFingerprint===a.contractFingerprint&&r.artifactFingerprint===a.artifactFingerprint&&(r.status==='PASS'||r.status==='FAIL')):undefined;
 /* The reviewer criteria this run will judge, asked together the first time one is reached. */
 const toReview=a.contract.criteria.filter(c=>c.mechanism==='reviewer'&&!c.machineUnavailable&&!acceptanceObservabilityLimit(c)&&!previousOf(c));
 let reviewed:Promise<Map<string,{status:AcceptanceStatus;detail:string}>>|undefined;
 for(const c of a.contract.criteria){
  const session=openCheckSession();
  try{
  const invalid=invalidOf(c);
  const limit=acceptanceObservabilityLimit(c);
  const previous=previousOf(c);
  if(previous){results.push(previous);continue;}
  const receiptStart=runtimeReceipts(session.artifactId,session.revision).length;
  let r:Pick<AcceptanceResult,'status'|'detail'|'observations'|'proof'>;
  if(a.signal?.aborted)r={status:'BLOCKED',detail:'Verification stopped by the owner.'};
  else if(invalid)r={status:'INVALID',detail:`Test contract defect: ${invalid}. Revise and reconcile the plan; artifact bytes were not judged.`};
  else if(limit)r={status:'UNVERIFIED',detail:limit};
  else if(c.mechanism==='owner'||c.machineUnavailable)r={status:'NOT EXERCISED',detail:c.machineUnavailable??c.ownerDisclosure??'Owner judgment required.'};
  else if(a.blocked)r={status:'BLOCKED',detail:a.blocked};
  else if(c.mechanism==='reviewer'&&a.reviewBatch){reviewed??=a.reviewBatch(toReview);r=(await reviewed).get(c.id)??{status:'BLOCKED',detail:'The reviewer returned no verdict for this criterion.'};}
  else if(c.mechanism==='reviewer')r=a.review?await a.review(c):{status:'BLOCKED',detail:'Budgeted criterion reviewer unavailable.'};
  else try{r=await observeArtifactCriterion({files:a.files,entry:a.entry,criterion:c,session,deps:a.deps,signal:a.signal});}catch(e){r={status:'BLOCKED',detail:safeDiagnostic(e)};}
  /* v6.7.9.1 §0B.6, v6.8.7.5 Gate 6a — never judge or close a check while a host call it started is in flight, whatever
     the page showed: wait for its receipt (bounded by the host's own limit), else cancel it and record that. */
  const settled=await settleCheckCalls(session.id,a.signal);
  if(settled.cancelled)r={...r,detail:`${r.detail} A host call this check started was still running after ${Math.round(settled.waitedMs/1000)} s; it was cancelled and is recorded below.`};
  const observedReceipts=runtimeReceipts(session.artifactId,session.revision).slice(receiptStart).filter(r=>r.sessionId===session.id).map(({requestId,sessionId,capability,target,authority,dispatched,states,spendUsd,schemaStatus,error,delivered})=>({requestId,sessionId,capability,target,authority,dispatched,states,spendUsd,schemaStatus,error,delivered}));
  /* v6.7.9.1 §0B.5/§0B.6 — provider truth and artifact truth are separate.
     A failed observation while a model/tool call of this criterion failed on
     the provider side is BLOCKED with that typed class (repair would be
     blind); a failure after every runtime call completed is the artifact's. */
  if(r.status==='FAIL'&&c.mechanism==='host-script'){
   const providerSide=observedReceipts.filter(x=>(x.capability==='model.invoke'||x.capability==='tool.invoke')&&x.error&&x.error.code!=='cancelled');
   const runtimeCalls=observedReceipts.filter(x=>x.capability==='model.invoke'||x.capability==='tool.invoke');
   if(providerSide.length){const e=providerSide.at(-1)!.error!;r={...r,status:'BLOCKED',detail:`Runtime provider call failed (${e.failureClass??e.code}${e.failureClass&&e.failureClass!==e.code?` · ${e.code}`:''}); artifact behavior was not judged. ${r.detail}`};}
   else if(runtimeCalls.length)r={...r,detail:`Provider call(s) completed (${runtimeCalls.length}); artifact behavior failed: ${r.detail}`};
  }
  /* v6.8.7.5 Gate 5 — judged from what the HOST recorded while this criterion ran (hubProof.ts): a call the manifest does
     not list fails it in plain words; a live-dependent criterion is not passed on rehearsal alone; a pass says whether it
     was rehearsed or proven live. */
  r={...r,...judgeCriterion(c,r,observedReceipts,a.live)};
  results.push({...r,runtimeReceipts:observedReceipts,criterionId:c.id,at:Date.now(),artifactFingerprint:a.artifactFingerprint,contractFingerprint:a.contractFingerprint,boundary:(globalThis as {__LOCAI_EMULATED_BROWSER__?:boolean}).__LOCAI_EMULATED_BROWSER__?'production observer · emulated DOM':'production isolated iframe observer'});
  }finally{endRuntimeSession(session.id,'closed');}
 }
 return results;
}
