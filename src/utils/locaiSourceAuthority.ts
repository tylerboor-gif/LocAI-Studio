import { locaiSourceGate, repoTransport, sourceRefsOf, type LocaiSourceMode } from './repoIntel';
import type { MemorySourceRef } from './memorySourceRefs';
export const SOURCE_TOOL_NAMES = new Set(['locai_source_search','locai_source_list','locai_source_read']);
export const SOURCE_PRECEDENCE = 'Current live LocAI Source is authoritative for current code/product state. Memory is historical/contextual and may be stale; it must never substitute for current source. Use locai_source_search/list/read iteratively to inspect current implementation. This authority is read only.';
export const SOURCE_UNAVAILABLE = 'LocAI Source was requested but current repo retrieval failed. Do not treat Memory as current source evidence.';
const descriptions:Record<string,string>={locai_source_search:'Search the current LocAI source index. Inspect hits, then read files and search again as needed.',locai_source_list:'List indexed current LocAI source paths beneath a directory. Not Project/Hub files.',locai_source_read:'Read a bounded current LocAI source range. No write or execution authority.'};
export function createLocaiSourceAuthority(prompt:string,mode:LocaiSourceMode,onEvidence?:(receipt:string,refs:MemorySourceRef[])=>void) {
  const enabled=locaiSourceGate(prompt,mode).eligible;
  let calls=0;
  const tools=enabled?[...SOURCE_TOOL_NAMES].map(name=>({type:'function',name,description:descriptions[name]+' '+SOURCE_PRECEDENCE,parameters:{type:'object',properties:name.endsWith('search')?{query:{type:'string'},scope:{type:'string'}}:name.endsWith('list')?{path:{type:'string'}}:{path:{type:'string'},start:{type:'integer',minimum:1},end:{type:'integer',minimum:1}},required:name.endsWith('search')?['query']:name.endsWith('read')?['path']:[],additionalProperties:false}})):[];
  const run=async(name:string,args:Record<string,unknown>):Promise<string>=>{
    if(!enabled || !SOURCE_TOOL_NAMES.has(name))return 'LocAI Source is not authorized for this turn.';
    if(++calls>24)return 'LocAI Source read allowance reached; answer with available evidence or ask for another turn.';
    try {
      const path=String(args.path??args.scope??'');
      if(path && (path.startsWith('/') || path.includes('..') || path.includes('\\')))throw new Error('Only indexed relative source paths are permitted');
      let result:unknown,refs:MemorySourceRef[]=[];let snapshot='';
      if(name==='locai_source_search') {const r=await repoTransport().search(String(args.query??'').slice(0,500),{k:6,lineBudget:320,scope:path});const scoped=path?r.hits.filter(h=>h.path===path||h.path.startsWith(path.replace(/\/$/,'')+'/')):r.hits;result={...r,hits:scoped};snapshot=r.snapshot;refs=sourceRefsOf({...r,hits:scoped});}
      else if(name==='locai_source_list') {const r=await repoTransport().list?.(path);if(!r)throw new Error('Source listing unavailable');result=r;snapshot=r.snapshot;}
      else {const start=Math.max(1,Math.floor(Number(args.start)||1)),end=Math.min(start+119,Math.max(start,Math.floor(Number(args.end)||start+79)));const r=await repoTransport().read(path,start,end);result=r;snapshot=r.snapshot;refs=[{kind:'repository',repositorySnapshot:r.snapshot,path:r.path,sourceHash:r.hash,lineStart:r.startLine,lineEnd:r.endLine,retrievedAt:Date.now()}];}
      const receipt=`LocAI Source · read only · current tree · snapshot ${snapshot} · ${name.replace('locai_source_','')}`;
      onEvidence?.(receipt,refs);
      return JSON.stringify({sourceRoot:'LocAI launcher read-only source index',currentTree:true,snapshot,receipt,authority:SOURCE_PRECEDENCE,result});
    }catch(e){const receipt=`LocAI Source · unavailable · ${String((e as Error).message??e)}`;onEvidence?.(receipt,[]);return JSON.stringify({currentTree:false,unavailable:true,error:receipt,instruction:SOURCE_UNAVAILABLE});}
  };
  return{enabled,tools,run};
}
export type LocaiSourceAuthority=ReturnType<typeof createLocaiSourceAuthority>;
