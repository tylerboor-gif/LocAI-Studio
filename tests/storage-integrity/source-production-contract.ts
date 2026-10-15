import '../support/setup';
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,statSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// Full index evidence exceeds stdout's former 32 MiB cap as historical receipts grow.
// Transfer the real index through an owned temporary file, with an explicit 64 MiB bound.
const indexEvidenceDir=mkdtempSync(join(tmpdir(),'locai-source-contract-'));
const indexEvidencePath=join(indexEvidenceDir,'index.json');
const maxIndexBytes=64*1024*1024;
let serialized;
try {
 const receipt=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',
  "import {buildRepoIndex} from './scripts/repo-intel.mjs';import {writeFileSync} from 'node:fs';const i=buildRepoIndex(process.cwd());const json=JSON.stringify({...i,files:[...i.files],importedBy:[...i.importedBy]});const bytes=Buffer.byteLength(json);if(bytes>64*1024*1024)throw new Error('Repository index evidence exceeds 64 MiB bound');writeFileSync(process.argv[1],json,{flag:'wx'});console.log(JSON.stringify({bytes}));",indexEvidencePath],
  {encoding:'utf8',maxBuffer:64*1024,timeout:60000}));
 const bytes=statSync(indexEvidencePath).size;
 assert.ok(bytes>0 && bytes<=maxIndexBytes,'repository-index evidence has a finite size bound');
 assert.equal(receipt.bytes,bytes,'child receipt matches the complete index file');
 serialized=JSON.parse(readFileSync(indexEvidencePath,'utf8'));
 console.log(`Real repository-index evidence transported: ${bytes} bytes`);
} finally { rmSync(indexEvidenceDir,{recursive:true,force:true}); }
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
