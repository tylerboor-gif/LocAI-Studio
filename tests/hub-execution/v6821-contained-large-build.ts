import '../support/setup';
import {strict as assert} from 'node:assert';
import {mkdirSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {rehearse,drive} from '../support/v6821-workflow';
import {ownerAccept,isJobBusy,flushJobs,__reloadJobsForTests,outputSettledIn} from '../../src/utils/hub';
import {saveLedger,loadLedger,__resetLedgersForTests,reclaimStaleLeases,resumableTasks,LEASE_STALE_MS} from '../../src/utils/buildLedger';
import {until} from '../support/fixtures';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const parent=resolve('.locai/corrective-rehearsals');mkdirSync(parent,{recursive:true});
function actualFiles(path:string):number {let n=0;for(const f of readdirSync(path,{withFileTypes:true})){if(f.isDirectory())n+=actualFiles(join(path,f.name));else if(f.isFile())n++;}return n;}
const dependencyFiles=actualFiles(resolve('node_modules'));
assert.ok(dependencyFiles>1000,'real installed npm tree crosses observed provider quota scale');
console.log(`Actual locally resolved dependency tree: ${dependencyFiles} files. This proves local build access only, never Hosted Shell quota exemption.`);
await provesAsync({claim:'v6821.hub.hosted_shell.large_build_contract',id:'v6821.large_build.permissioned_contained_vite_alternative',evidence:['production-callsite','wire-request','production-behavior','artifact'],sourceRef:'Hub scheduler → staged contained source → approved offline profile → REAL Vite/Three build using installed npm dependencies → candidate ZIP; provider responses replayed'},async()=>{
 const index='<!doctype html><html><head><title>Contained build</title></head><body><div id="app"></div><script type="module" src="/main.js"></script></body></html>';
 const main="import * as THREE from 'three';document.querySelector('#app').textContent='Scene '+new THREE.Vector3(1,2,3).length();\n";
 const pkg=JSON.stringify({name:'locai-contained-build-contract',version:'6.8.2.1',type:'module',dependencies:{three:JSON.parse(readFileSync('node_modules/three/package.json','utf8')).version},devDependencies:{vite:JSON.parse(readFileSync('node_modules/vite/package.json','utf8')).version},scripts:{build:'vite build',test:'node check.cjs'}});
 const plan='# Frozen same-version corrective plan\nImprove scene label; preserve source identity.\n';
 const r=await rehearse({name:'Contained npm/Vite alternative',label:'Approved contained copy · real toolchain',workspaceParent:parent,required:['build','test'],maxRepairs:0,targetVersion:'6.8.2.1',goal:'Change Scene to Qualified scene in main.js, run the approved build and test profile and deliver a candidate. Keep version 6.8.2.1 and frozen source untouched.',files:{'package.json':pkg,'index.html':index,'main.js':main,'docs/BUILD_PLAN.md':plan},test:"const fs=require('node:fs'),a=require('node:assert');a.match(fs.readFileSync('main.js','utf8'),/Qualified scene/);a.ok(fs.existsSync('dist/index.html'));a.ok(fs.readdirSync('dist/assets').some(x=>x.endsWith('.js')));\n",edits:[[{path:'main.js',old_text:main,new_text:main.replace('Scene ','Qualified scene ')}]]});
 try{
  await drive(r);const change=r.J().codeJob!.change!;assert.ok(change.checks.some(c=>c.script==='build'&&c.ok),JSON.stringify(change.checks));assert.ok(change.checks.some(c=>c.script==='test'&&c.ok));assert.ok(change.candidate);
  assert.equal(r.original('main.js'),main);assert.equal(r.original('package.json'),pkg);assert.equal(r.original('docs/BUILD_PLAN.md'),plan);assert.ok(r.kinds.includes('export'));
  // No runtime switch: this is a NEW explicitly staged/profile-approved local job, execution envelope remains off.
  assert.equal(r.J().settings.execution,undefined);assert.equal(r.kinds.filter(k=>k==='plan').length,1);if(r.J().status!=='done')assert.ok(ownerAccept(r.j.id).ok);assert.equal(r.J().status,'done');
 }finally{r.cleanup();}
});
for(const workflow of ['integration','self-build'] as const)await provesAsync({claim:'v6821.hub.integration_and_self_build',id:`v6821.${workflow}.ten_diversified_fresh_workspaces`,evidence:['production-callsite','wire-request','production-behavior','artifact'],sourceRef:'10 diversified contained production Hub runs per workflow; native provider edges replayed; real required profile, immutable source, packaging, reload and owner acceptance'},async()=>{
 let completed=0;for(let i=0;i<10;i++){
  const version='6.8.2.1';const initial=workflow==='integration'?JSON.stringify({model:`fixture-${i}`,input:1,output:2,pricingSource:'dated fixture 2026-10-08',capability:'supported',wire:'native fixture'}):`# Release notes\n\n${i} corrections pending\n`;
  const path=workflow==='integration'?'src/model.json':'RELEASES.md';const next=workflow==='integration'?initial.replace('"output":2',`"output":${i+3}`):initial+`\nCorrection ${i} complete; version ${version} unchanged.\n`;
  const targetTest=workflow==='integration'?`a.equal(JSON.parse(fs.readFileSync('${path}','utf8')).output,${i+3});a.match(JSON.parse(fs.readFileSync('${path}','utf8')).pricingSource,/2026-10-08/);`:`a.match(fs.readFileSync('${path}','utf8'),/Correction ${i} complete/);a.equal(require('./package.json').version,'${version}');`;
  const broken=workflow==='integration'?next.replace('2026-10-08','undated'):next.replace(`Correction ${i} complete`,`Correction ${i} pending`);
  const r=await rehearse({name:`${workflow} ${i}`,label:'Fresh contained fixture',workspaceParent:parent,maxRepairs:i===2?1:0,targetVersion:workflow==='self-build'?version:undefined,goal:`Implement correction ${i} in ${path}; retain version and frozen plan, qualify exact price/capability/wire fixture fields before packaging.`,files:{'package.json':JSON.stringify({name:workflow,version,scripts:{test:'node check.cjs'}}),[path]:initial,'docs/PLAN.md':`# Frozen ${workflow} plan ${i}\n`},test:`const a=require('node:assert'),fs=require('node:fs');${targetTest}\n`,edits:i===2?[[{path,old_text:initial,new_text:broken}],[{path,old_text:broken,new_text:next}]]:[[{path,old_text:initial,new_text:next}]]});
  try{await drive(r);await until(()=>!isJobBusy(r.j.id)&&r.J().tasks.every(t=>t.status==='done'||t.status==='review'),'diversified completion',20000);assert.ok(r.J().codeJob!.change!.checks.some(c=>c.script==='test'&&c.ok));assert.ok(r.J().codeJob!.change!.candidate);assert.equal(r.original(path),initial);assert.equal(r.kinds.filter(k=>k==='plan').length,1);
   if(i===4||i===8){await flushJobs();await saveLedger(r.j.id);__resetLedgersForTests();await __reloadJobsForTests();await loadLedger(r.j.id);reclaimStaleLeases(r.j.id,Date.now()+LEASE_STALE_MS+60000,outputSettledIn(r.J()));assert.deepEqual(resumableTasks(r.j.id),[]);}
   if(r.J().status!=='done')assert.ok(ownerAccept(r.j.id).ok);assert.equal(r.J().status,'done');completed++;
  }finally{r.cleanup();}
 }assert.equal(completed,10);console.log(`${workflow}: ${completed}/10 completed with fresh workspaces. Regression robustness only; no real-world probability estimate.`);
});
rmSync(parent,{recursive:true,force:true});
finishEvidenceSuite('v6.8.2.1 corrective · real contained npm build and 20 diversified Hub workflow rehearsals · $0');
