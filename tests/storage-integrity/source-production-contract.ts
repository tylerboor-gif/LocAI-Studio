import '../support/setup';
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
const serialized=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',"import {buildRepoIndex} from './scripts/repo-intel.mjs';const i=buildRepoIndex(process.cwd());console.log(JSON.stringify({...i,files:[...i.files],importedBy:[...i.importedBy]}));"],{encoding:'utf8',maxBuffer:32*1024*1024}));
const currentIndex={...serialized,files:new Map(serialized.files),importedBy:new Map(serialized.importedBy)};
import {repoSourceRequest} from '../../scripts/repo-source-route.mjs';
import {launcherRepoTransport} from '../../src/utils/repoIntel';
import {createLocaiSourceAuthority} from '../../src/utils/locaiSourceAuthority';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await provesAsync({claim:['source.production_contract','owner.04.02','owner.04.03','owner.04.06'],id:'source.live_index_namespace_no_edit_root',evidence:['production-callsite','production-behavior','wire-request'],sourceRef:'launcherRepoTransport → actual repoSourceRequest route → buildRepoIndex current tree'},async()=>{
 const index=currentIndex;let seen=0;
 globalThis.fetch=async(url,init)=>{seen++;const path=String(url).replace('/launcher','');assert.ok(path.startsWith('/source/'));const body=init?.body?JSON.parse(String(init.body)):{};assert.equal(body.root,undefined);const reply=repoSourceRequest(path,init?.method??'GET',body,index);return new Response(JSON.stringify(reply.body),{status:reply.status});};
 const result=await launcherRepoTransport.search('boundedTextRequestUsd');assert.ok(result.hits.some(h=>h.path==='src/utils/billingEnvelope.ts'));assert.equal(result.snapshot,index.snapshot);const h=result.hits[0];const read=await launcherRepoTransport.read(h.path,h.startLine,h.endLine);assert.equal(read.snapshot,index.snapshot);assert.ok(read.text);const again=await launcherRepoTransport.search('canonicalTextRates');assert.ok(again.hits.length);assert.ok((await launcherRepoTransport.list!('src/utils')).paths.length);assert.ok(seen>=4);
 assert.equal(repoSourceRequest('/source/read','POST',{path:'../secret'},index).status,404);assert.equal(repoSourceRequest('/source/write','POST',{},index).status,404);
 globalThis.fetch=async()=>new Response('{}',{status:400});const a=createLocaiSourceAuthority('LocAI current code','auto');const fail=JSON.parse(await a.run('locai_source_search',{query:'code'}));assert.equal(fail.currentTree,false);assert.match(fail.instruction,/Do not treat Memory/);
});
finishEvidenceSuite('Production read-only source contract');
