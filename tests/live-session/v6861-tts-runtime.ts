import '../support/setup';
import {strict as assert} from 'node:assert';
import {mkdtempSync,mkdirSync,writeFileSync,symlinkSync,statSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {discoverTtsCache} from '../../scripts/locai-tts-cache.mjs';
import {createTtsService,TTS_MODELS} from '../../scripts/locai-tts-service.mjs';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const dir=mkdtempSync(join(tmpdir(),'tts-existing-cache-'));
try{await provesAsync({claim:['v6861.tts_host'],id:'v6861.runtime.cache_without_python',evidence:'production-behavior',sourceRef:'read-only cache discovery and missing-interpreter service'},async()=>{
 const repo=TTS_MODELS[0].repo,base=join(dir,'models--'+repo.replaceAll('/','--')),snapshot=join(base,'snapshots','abc');mkdirSync(snapshot,{recursive:true});mkdirSync(join(base,'blobs'));mkdirSync(join(base,'refs'));writeFileSync(join(base,'refs','main'),'abc');writeFileSync(join(snapshot,'config.json'),'{}');const weight=join(base,'blobs','weight');writeFileSync(weight,'existing fake weights');symlinkSync('../../blobs/weight',join(snapshot,'model.safetensors'));const before=statSync(weight);
 const env=(k:string)=>k==='HF_HUB_CACHE'?dir:k==='LOCAI_TTS_PYTHON'?join(dir,'missing-python'):undefined;
 const facts=discoverTtsCache([repo],env);assert.equal(facts[0].downloaded,true);assert.ok(facts[0].bytes>0);
 const service=createTtsService({selfRoot:process.cwd(),envValue:env,voicesDir:join(dir,'voices')});try{const models=await service.models();assert.equal(models[0].downloaded,true);assert.equal((await service.status()).runtime.installed,false);await assert.rejects(service.synthesize({voiceId:'qwen:preset:Ryan',text:'Fixed test sentence.'},()=>{}));}finally{service.shutdown();}
 assert.equal(statSync(weight).mtimeMs,before.mtimeMs);assert.equal(statSync(weight).size,before.size);
 const broken=TTS_MODELS[1].repo,bpath=join(dir,'models--'+broken.replaceAll('/','--'),'snapshots','abc');mkdirSync(bpath,{recursive:true});writeFileSync(join(bpath,'config.json'),'{}');symlinkSync('../../blobs/missing',join(bpath,'model.safetensors'));assert.equal(discoverTtsCache([broken],env)[0].downloaded,null);assert.equal(discoverTtsCache(['mlx-community/Qwen3-TTS-absent'],env)[0].downloaded,false);
});}finally{rmSync(dir,{recursive:true,force:true});}
finishEvidenceSuite('v6861-tts-runtime');
