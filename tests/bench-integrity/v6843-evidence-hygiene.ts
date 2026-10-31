import {retiredEntry} from '../../scripts/historical-evidence.mjs';
import {tmpdir} from 'node:os';
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {relative,isAbsolute,join,resolve} from 'node:path';
import {qualificationArtifactPath} from '../support/qualificationArtifactPath';
import {proves,finishEvidenceSuite} from '../support/evidence';
proves({claim:undefined as never,id:'v6843.qualification.history_immutable_and_new_output_external',evidence:'production-behavior',sourceRef:'exact two JSON writer callsites → unique external artifact helper; complete historical tree byte identity'},()=>{
 const path=qualificationArtifactPath('hygiene-fixture.json'),rel=relative(process.cwd(),path);assert.ok(isAbsolute(path)&&rel.startsWith('..'));writeFileSync(path,'new generation only');assert.equal(readFileSync(path,'utf8'),'new generation only');assert.throws(()=>qualificationArtifactPath('../escape.json'));
 for(const file of ['tests/exact-models/model-census.ts','tests/pricing/canonical-registry.ts'])assert.match(readFileSync(file,'utf8'),/qualificationArtifactPath\(/);
 const git=(args:string[])=>execFileSync('git',args,{encoding:'utf8'}).trim();const historicalTree=execFileSync('git',['ls-tree','-rz','--full-tree','3eabef2ffdb08d1f19dcefb2d210961e829a6ead','docs/qualification'],{encoding:'utf8'});const historicalEntries=historicalTree.split('\0').filter(Boolean).map(entry=>{const [metadata,path]=entry.split('\t');const [,type,blob]=metadata.split(' ');return{path, type, blob};});assert.ok(historicalEntries.length>0,'historical qualification tree is present');const pinnedTree=execFileSync('git',['ls-tree','-rz','--full-tree','9b9152cf9db157c0ece2f2b65c2d00f630976d09','docs/qualification'],{encoding:'utf8'});
 const pinned=new Map(pinnedTree.split('\0').filter(Boolean).map(row=>{const [meta,path]=row.split('\t');return[path,meta.split(' ')[2]];}));
 const live=historicalEntries.filter(entry=>existsSync(entry.path));
 for(const entry of historicalEntries){
  assert.equal(entry.type,'blob',entry.path);
  assert.equal(pinned.get(entry.path),entry.blob,'original historical blob retained in pinned baseline '+entry.path);
  if(!existsSync(entry.path))retiredEntry(entry.path,entry.blob);
  assert.ok(!entry.path.includes('\n'),'safe batch path');
 }
 // Verify all original Git objects exist in one batch; retain live-byte immutability
 // for copies still present. Missing live copies require the exact restore-backed ledger.
 const objects=execFileSync('git',['cat-file','--batch-check'],{input:historicalEntries.map(e=>e.blob).join('\n')+'\n',encoding:'utf8',maxBuffer:8*1024*1024}).trim().split('\n');
 assert.equal(objects.length,historicalEntries.length);
 for(let i=0;i<objects.length;i++)assert.ok(objects[i].startsWith(historicalEntries[i].blob+' blob '),'original historical object available');
 if(live.length){
  const hashes=execFileSync('git',['hash-object','--stdin-paths'],{input:live.map(e=>e.path).join('\n')+'\n',encoding:'utf8',maxBuffer:8*1024*1024}).trim().split('\n');
  assert.equal(hashes.length,live.length);
  for(let i=0;i<live.length;i++)assert.equal(hashes[i],live[i].blob,'retained historical bytes unchanged '+live[i].path);
 }
 assert.equal(git(['status','--porcelain','--','docs/qualification']),'','working historical evidence clean');
 const files=git(['ls-files']).split('\n');for(const required of ['package.json','package-lock.json','tests/mounted-ui/product-truth.tsx','tests/support/qualificationArtifactPath.ts','docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md'])assert.ok(files.includes(required));
});
proves({claim:undefined as never,id:'v6843.qualification.default_outputs_unique_between_processes',evidence:'production-behavior',sourceRef:'unconfigured developer writer uses unique external process directory, never historical docs'},()=>{
 const dir=mkdtempSync(join(tmpdir(),'locai-output-helper-'));try{const helper=join(dir,'helper.cjs');execFileSync(resolve('node_modules/.bin/esbuild'),['tests/support/qualificationArtifactPath.ts','--platform=node','--format=cjs','--outfile='+helper],{stdio:'pipe'});const env={...process.env};delete env.LOCAI_QUALIFICATION_ARTIFACT_DIR;const run=()=>execFileSync(process.execPath,['-e',`console.log(require(${JSON.stringify(helper)}).qualificationArtifactPath('fixture.json'))`],{env,encoding:'utf8'}).trim();const a=run(),b=run();assert.notEqual(a,b);for(const p of [a,b]){assert.ok(relative(process.cwd(),p).startsWith('..'));rmSync(join(p,'..'),{recursive:true,force:true});}}finally{rmSync(dir,{recursive:true,force:true});}
});
finishEvidenceSuite('v6.8.4.3 qualification output and historical evidence hygiene');
