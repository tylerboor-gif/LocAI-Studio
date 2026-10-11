import {idbGetStrict,idbPutStrict} from './idb';
import {ProviderExecutionError} from './providerExecutionError';
import type {ProviderKey} from '../types';

interface ProvisionOperation {key:string;stage:string;state:'prepared'|'acknowledged'|'rejected'|'unknown';at:number;resourceId?:string;requestId?:string}
interface ProvisionJournal {schema:1;binding:string;operations:ProvisionOperation[];retiredAt?:number;reason?:string}
export async function retireProvisioning(key:string,reason:string):Promise<void>{
 const stored=await idbGetStrict(key);if(stored==null)return;
 if(typeof stored!=='string'||!stored)throw new Error('Setup journal is invalid; retirement refused.');
 await idbPutStrict(`${key}:retired:${Date.now()}`,stored);
 await idbPutStrict(key,JSON.stringify({schema:1,binding:'retired',operations:[],retiredAt:Date.now(),reason} satisfies ProvisionJournal));
}
/** Setup mutations share the existing runtime scope. An unknown side effect is
 * never guessed away or retried without an acknowledged resource identity. */
export async function provisioningJournal(a:{key:string;binding:string;provider:ProviderKey;environmentId:string;signal:AbortSignal}) {
 const blocked=(stage:string,message:string)=>new ProviderExecutionError({provider:a.provider,environmentId:a.environmentId,stage,failureClass:'waiting-authority',message,retryable:false});
 let journal:ProvisionJournal={schema:1,binding:a.binding,operations:[]};
 const saved=await idbGetStrict(a.key);
 if(saved!=null&&(typeof saved!=='string'||!saved))throw blocked('provisioning-recovery','Setup journal is invalid; automatic recreation is blocked.');
 if(typeof saved==='string'&&saved){
  let parsed:ProvisionJournal;try{parsed=JSON.parse(saved);}catch{throw blocked('provisioning-recovery','Setup journal is unreadable; automatic recreation is blocked.');}
  if(!parsed||parsed.schema!==1||!Array.isArray(parsed.operations))throw blocked('provisioning-recovery','Setup journal is invalid; automatic recreation is blocked.');
  if(!parsed.retiredAt){if(parsed.binding!==a.binding)throw blocked('provisioning-recovery','An earlier setup has different authority; inspect its retained identities before recreating it.');journal=parsed;}
 }
 const persist=()=>idbPutStrict(a.key,JSON.stringify(journal));
 const inspect=(key:string,stage:string)=>{
  const operation=journal.operations.find(o=>o.key===key);
  if(operation?.state==='acknowledged'&&operation.resourceId)return operation.resourceId;
  if(operation&&operation.state!=='rejected')throw blocked(stage,`The previous ${stage} may have completed, but no resource identity was durably acknowledged. Checkpoint and setup evidence retained; automatic recreation is blocked.`);
 };
 return {inspect,async run(key:string,stage:string,create:()=>Promise<{resourceId:string;requestId?:string}>):Promise<string>{
  a.signal.throwIfAborted();const known=inspect(key,stage);if(known)return known;
  let operation=journal.operations.find(o=>o.key===key);
  operation={key,stage,state:'prepared',at:Date.now()};const index=journal.operations.findIndex(o=>o.key===key);if(index>=0)journal.operations[index]=operation;else journal.operations.push(operation);
  await persist(); // Before any resource-creating request.
  let result:{resourceId:string;requestId?:string};
  try{result=await create();if(!result.resourceId)throw new Error('Provider returned no setup resource identity.');}
  catch(error){
   const predispatch=!!error&&typeof error==='object'&&(error as {requestSent?:boolean}).requestSent===false;
   const rejected=error instanceof ProviderExecutionError&&[400,401,403,404,422,429].includes(error.evidence.status??0);
   operation.state=predispatch||rejected?'rejected':'unknown';operation.requestId=error instanceof ProviderExecutionError?error.evidence.requestId:undefined;await persist();throw error;
  }
  operation.state='acknowledged';operation.resourceId=result.resourceId;operation.requestId=result.requestId;
  await persist(); // Failure here leaves the durable prepared record: no duplicate create.
  return result.resourceId;
 }};
}
