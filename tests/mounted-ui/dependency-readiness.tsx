import '../support/setup';
import {strict as assert} from 'node:assert';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {codeWorkspace,stage,preflightDependencies,status} from '../../scripts/heal/session.mjs';
import {CodeWorkspacePanel} from '../../src/components/HubCodeJobUI';
import {ensureJobsLoaded,newJob,setJobs,getJobs} from '../../src/utils/hub';
import {setHealTransport,healDependencyReadiness} from '../../src/utils/healClient';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';

const dir=mkdtempSync(join(tmpdir(),'locai-readiness-'));
const source=join(dir,'source'),cacheDir=join(dir,'cache');mkdirSync(source);
const name='locai-readiness-missing-fixture',bytes=Buffer.from('exact offline fixture bytes');
const digest=createHash('sha512').update(bytes).digest(),hex=digest.toString('hex');
const cached=join(cacheDir,'_cacache','content-v2','sha512',hex.slice(0,2),hex.slice(2,4),hex.slice(4));
const pkg={name:'readiness-fixture',version:'1.0.0',scripts:{test:'node -e "process.exit(0)"'},dependencies:{[name]:'1.0.0'}};
const locked={name,version:'1.0.0',resolved:`https://registry.npmjs.org/${name}/-/${name}-1.0.0.tgz`,integrity:`sha512-${digest.toString('base64')}`};
const lock={lockfileVersion:3,packages:{'':pkg,[`node_modules/${name}`]:locked}};
writeFileSync(join(source,'package.json'),JSON.stringify(pkg));writeFileSync(join(source,'package-lock.json'),JSON.stringify(lock));
const ws=codeWorkspace(dir,'readiness-job')!;
assert.equal(stage(ws,{kind:'root',path:source,rootId:'fixture',label:'Fixture'}).ok,true);
const originalLock=readFileSync(join(ws.repo,'package-lock.json'),'utf8');
try {
 await provesAsync({claim:['self_build.dependency_readiness','hub.self_build.dependency_readiness'],id:'resume.readiness.real_contained_preflight',evidence:['production-callsite','production-behavior'],sourceRef:'heal.session.preflightDependencies → runner.dependencyReadiness exact contained source/cache bytes'},async()=>{
  assert.equal(preflightDependencies(codeWorkspace(dir,'unstaged')!,{cacheDir}).state,'Blocked');
  const missing=preflightDependencies(ws,{cacheDir});assert.equal(missing.state,'Needs bounded dependency acquisition');assert.deepEqual(missing.requirements,[{name,version:'1.0.0'}]);assert.equal(missing.network,false);
  mkdirSync(dirname(cached),{recursive:true});writeFileSync(cached,bytes);
  assert.equal(preflightDependencies(ws,{cacheDir}).state,'Ready offline');
  writeFileSync(cached,'corrupt bytes');assert.equal(preflightDependencies(ws,{cacheDir}).state,'Needs bounded dependency acquisition');
  writeFileSync(join(ws.repo,'package-lock.json'),JSON.stringify({...lock,packages:{'':pkg}}));assert.equal(preflightDependencies(ws,{cacheDir}).state,'Blocked','missing exact lock record is not an empty ready tree');
  writeFileSync(join(ws.repo,'package-lock.json'),JSON.stringify({...lock,packages:{...lock.packages,[`node_modules/${name}`]:{...locked,resolved:'git+https://example.invalid/repo'}}}));assert.equal(preflightDependencies(ws,{cacheDir}).state,'Blocked');
  writeFileSync(join(ws.repo,'package-lock.json'),originalLock);writeFileSync(cached,bytes);
  assert.equal(readFileSync(join(ws.repo,'package-lock.json'),'utf8'),originalLock,'preflight never installs or changes the source');
 });
 await provesAsync({claim:['self_build.dependency_readiness','hub.self_build.dependency_readiness'],id:'resume.readiness.actual_owner_control',evidence:['production-mount','production-callsite','production-behavior'],sourceRef:'CodeWorkspacePanel native click → healDependencyReadiness → actual contained Node preflight (HTTP edge substituted, no server/Self-Build)'},async()=>{
  await ensureJobsLoaded();const job=newJob('Readiness','','Check fixed source',{output:'job'});job.codeJob={mode:'fix',source:{kind:'root',rootId:'fixture'}};setJobs([job]);
  let checks=0;const oldFetch=globalThis.fetch;
  globalThis.fetch=async(input)=>{assert.ok(String(input).includes('/launcher/repo'));return new Response(JSON.stringify({ok:true,roots:[{id:'fixture',label:'Fixture'}]}));};
  setHealTransport(async(path)=>{
   if(path.startsWith('dependency-readiness?')){checks++;return {ok:true,body:preflightDependencies(ws,{cacheDir})};}
   assert.ok(path.startsWith('status?'));return {ok:true,body:status(ws)};
  });
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try {
   await act(async()=>{root.render(<CodeWorkspacePanel job={getJobs()[0]} readOnly={false}/>);await new Promise(r=>setTimeout(r,30));});
   assert.match(host.textContent!,/Dependency readiness: Not checked/);assert.equal(checks,0,'read-only check is explicit');
   const button=[...host.querySelectorAll('button')].find(b=>b.textContent==='Check dependency readiness')!;assert.ok(button);
   await act(async()=>button.click());assert.equal(checks,1);assert.match(host.textContent!,/Dependency readiness: Ready offline/);
   writeFileSync(cached,'corrupt cache');await act(async()=>button.click());assert.equal(checks,2);assert.match(host.textContent!,/Dependency readiness: Needs bounded dependency acquisition/);assert.match(host.textContent!,/no network authority granted/);
   setHealTransport(async()=>({ok:false,body:{error:'Launcher unavailable'}}));
   const unavailable=await healDependencyReadiness(job.id);assert.equal(unavailable.state,'Blocked');assert.equal(unavailable.network,false);assert.match(unavailable.detail,/Launcher unavailable/);
  } finally {await act(async()=>root.unmount());host.remove();setHealTransport(null);globalThis.fetch=oldFetch;}
 });
} finally {rmSync(dir,{recursive:true,force:true});}
finishEvidenceSuite('Contained source dependency readiness — read-only, no installs, no network, no Self-Build');
