// One production path for authenticated remote-lane routes, durable receipt and publication state.
import {enrollRemoteLane,buildSourceTransfer,ingestRemoteCheckpoint,recoverRemoteLane,remoteLaneStatus,recordRemotePublication,remoteReceiptFor} from './remote-lane.mjs';
const jobId=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(v)?v:null;
export function createRemoteCoordinator({resolveJob,publisher}={}) {
 const locks=new Set();
 return {async handle(input){const id=jobId(input?.jobId),ws=id&&resolveJob(id);if(!ws)throw new Error('A valid staged job is required.');if(locks.has(id))throw Object.assign(new Error('This job already has a remote operation pending.'),{code:'REMOTE_PENDING'});locks.add(id);
 try {
  if(input.action==='status')return remoteLaneStatus(ws);
  if(input.action==='enroll')return enrollRemoteLane(ws,{environmentId:input.environmentId,issue:input.issue});
  const auth=publisher.transferAuthorization(id); // native job grant, never ownerApproved from HTTP
  if(input.action==='transfer'){if(!Array.isArray(input.scripts)||JSON.stringify(input.scripts)!==JSON.stringify(auth.scripts))throw new Error('Remote checks must match the native approved grant.');return buildSourceTransfer(ws,{gate:input.gate,scripts:auth.scripts});}
  let receipt;
  if(input.action==='checkpoint')receipt=ingestRemoteCheckpoint(ws,{gate:input.gate,base64:input.base64,provenance:{...input.provenance,environmentId:auth.environmentId}},{authorization:auth});
  else if(input.action==='recover')receipt=recoverRemoteLane(ws,{authorization:auth});
  else if(input.action==='publish'){receipt=remoteReceiptFor(ws,input.gate);if(!receipt)throw new Error('No recoverable verified checkpoint exists for this gate.');receipt={ok:true,...receipt};}
  else throw new Error('Unknown remote operation.');
  if(!receipt?.gate)return receipt;
  let publication={state:receipt.wip?'wip-unpublished':receipt.passed?'verified-unpublished':'failed',code:null};
  if(receipt.applied&&(receipt.passed||receipt.wip)){
   recordRemotePublication(ws,receipt.gate,{state:'publication-pending'});
   try{const result=await publisher.afterRemoteCheckpoint(id,receipt.gate,receipt.wip===true);publication=result?{...result,state:result.state==='pushed'?'pushed':'publication-uncertain'}:{state:'verified-unpublished',code:'no-grant'};}
   catch(e){publication={state:e.code==='uncertain'?'publication-uncertain':'blocked',code:e.code??'offline',message:'Verified bytes retained. Retry publication of this same gate; do not rerun the provider.'};}
  }
  recordRemotePublication(ws,receipt.gate,publication);return {...receipt,ok:true,publication};
 }finally{locks.delete(id);}}
 };
}
