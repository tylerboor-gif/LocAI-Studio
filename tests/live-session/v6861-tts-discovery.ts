import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync,mkdirSync,writeFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mergeTtsModelFacts } from '../../scripts/locai-tts-cache.mjs';
import { createTtsService,TTS_MODELS,wavFromPcm16 } from '../../scripts/locai-tts-service.mjs';
import { provesAsync,finishEvidenceSuite } from '../support/evidence';
await provesAsync({claim:['v6861.tts_host'],id:'v6861.discovery.monotonic_provenance',evidence:'production-behavior',sourceRef:'production merge used by modelFacts, resolver disagreement and retained positives'},async()=>{
 const repo=TTS_MODELS[0].repo,yes={repo,downloaded:true,bytes:99,snapshot:'abc',snapshotResolvable:true},unknown={repo,downloaded:null,error:{code:'cache-resolution',message:'PermissionError: cache inaccessible'}},no={repo,downloaded:false};
 for(const [node,worker] of [[unknown,yes],[yes,unknown],[no,yes],[yes,no]]){
  const result=mergeTtsModelFacts(repo,node,worker,null);assert.equal(result.downloaded,true);assert.equal(result.bytes,99);assert.deepEqual(result.sources.node,node);assert.deepEqual(result.sources.worker,worker);
 }
 const saved=mergeTtsModelFacts(repo,unknown,unknown,yes);assert.equal(saved.downloaded,true);assert.equal(saved.stale,true);assert.equal(saved.snapshotResolvable,null);assert.ok(saved.cacheError&&saved.workerError);
 assert.equal(mergeTtsModelFacts(repo,no,unknown,yes).downloaded,true);
 assert.equal(mergeTtsModelFacts(repo,no,no,yes).downloaded,false,'both verified absent may clear an old positive');
});
await provesAsync({claim:['v6861.tts_host'],id:'v6861.discovery.roster_and_installed_persistence',evidence:'production-behavior',sourceRef:'real service filesystem discovery and voices handler across failed cache refresh'},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'locai-roster-')),cache=join(dir,'cache');mkdirSync(cache);
 const snap=join(cache,'models--'+TTS_MODELS[0].repo.replaceAll('/','--'),'snapshots','abc');mkdirSync(snap,{recursive:true});writeFileSync(join(snap,'config.json'),'{}');writeFileSync(join(snap,'model.safetensors'),'fixture');
 let inaccessible=false;
 const env=(key:string)=>key==='HF_HUB_CACHE'?(inaccessible?join(dir,'unavailable'):cache):key==='LOCAI_TTS_PYTHON'?join(dir,'missing-python'):undefined;
 const service=createTtsService({selfRoot:process.cwd(),envValue:env,voicesDir:join(dir,'voices')});
 try{
  const saved=service.voices.save({name:'Saved TAI',origin:'imported',refText:'These exact words belong to this saved voice.',audio:wavFromPcm16(Buffer.alloc(48000))});assert.ok(saved.voice,saved.error);
  let initial:any,initialCode=0;
  await service.handle(new URL('http://localhost/tai/tts/voices'),{method:'GET'},(c:number,b:any)=>{initialCode=c;initial=b;},null,null,()=>({ok:true}));
  assert.equal(initialCode,200);assert.equal(initial.saved[0].name,'Saved TAI');assert.ok(initial.presets.every((p:any)=>p.downloaded===null));assert.equal(initial.baseReady,null,'roster does not wait for or start model discovery');
  assert.equal((await service.models(true))[0].downloaded,true);
  inaccessible=true;
  const models=await service.models(true);assert.equal(models[0].downloaded,true);assert.equal(models[0].stale,true);assert.equal(models[0].snapshotResolvable,null);assert.equal(models[0].cacheError.code,'cache-resolution');
  let reply:any,code=0;
  await service.handle(new URL('http://localhost/tai/tts/voices'),{method:'GET'},(c:number,b:any)=>{code=c;reply=b;},null,null,()=>({ok:true}));
  assert.equal(code,200);assert.equal(reply.saved[0].name,'Saved TAI');assert.ok(reply.presets.some((p:any)=>p.name==='Ryan'));assert.ok(reply.presets.every((p:any)=>p.downloaded===null));assert.equal(reply.baseReady,true);assert.equal(reply.discoveryError.code,'cache-resolution');
  assert.equal((await service.status()).runtime.installed,false,'Linux does not claim Mac runtime acceptance');
 }finally{service.shutdown();rmSync(dir,{recursive:true,force:true});}
});
finishEvidenceSuite('v6861-tts-discovery');
