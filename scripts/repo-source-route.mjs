import {REPO_INTEL_OPERATIONS,searchRepo,listRepo,readRepo} from './repo-intel.mjs';
/** Indexed LocAI source only; never falls through to the editable root bridge. */
export function repoSourceRequest(path,method,body,index) {
 const op=path.split('/').at(-1);
 if(!REPO_INTEL_OPERATIONS.includes(op))return {status:404,body:{error:'Unknown read-only source operation'}};
 if(method!==(op==='status'?'GET':'POST'))return {status:405,body:{error:'Invalid source request method'}};
 if(op==='status')return {status:200,body:{snapshot:index.snapshot,indexedAt:index.indexedAt,files:index.files.size,readOnly:true,operations:REPO_INTEL_OPERATIONS}};
 if(!body||typeof body!=='object')return {status:400,body:{error:'Invalid source request body'}};
 if(op==='search'&&(typeof body.query!=='string'||!body.query.trim()))return {status:400,body:{error:'Source query required'}};
 const result=op==='search'?searchRepo(index,body.query.slice(0,500),{scope:String(body.scope??''),k:Math.max(1,Math.min(8,Number(body.k)||6)),lineBudget:Math.max(1,Math.min(400,Number(body.lineBudget)||320))}):op==='list'?listRepo(index,String(body.path??'')):readRepo(index,body.path,Number(body.start)||1,Number(body.end)||120);
 return {status:result.error?404:200,body:result};
}
