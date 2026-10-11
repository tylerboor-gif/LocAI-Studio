import '../support/setup';
import {APP_VERSION} from '../../src/types';
import {strict as assert} from 'node:assert';
import {existsSync,mkdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {codeWorkspace,stage,approveProfile,verify,diff,status} from '../../scripts/heal/session.mjs';
import {profileExecutables,validateProfile} from '../../scripts/heal/profile.mjs';
import {candidateIdentity} from '../../scripts/release-package.mjs';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await provesAsync({claim:'v6821.hub.hosted_shell.large_build_contract',id:'v6821.large_build.full_locai_offline_contained_profile',evidence:['production-callsite','production-behavior','artifact'],sourceRef:'exact corrected LocAI source → production immutable staging → approved required build → real tsc/Vite/app-env wrapper with installed ancestor npm tree; original identity preserved'},async()=>{
 const pkg={scripts:{build:'node scripts/check-version.mjs && tsc -b && node scripts/with-app-env.mjs vite build',other:'node scripts/custom.mjs vite build',unsafe:'node scripts/with-app-env.mjs curl https://example.com'}};
 assert.ok(profileExecutables(pkg,{required:['build']}).includes('vite'));
 assert.ok(!profileExecutables(pkg,{required:['other']}).includes('vite'),'arbitrary Node sources do not widen the approved family');
 assert.equal(validateProfile(pkg,{required:['unsafe']}).ok,false,'network tools remain refused');
 const root=resolve('.'),before=candidateIdentity(root);const parent=join(root,'.locai');mkdirSync(parent,{recursive:true});const ws=codeWorkspace(parent,'v6821-full-contained-source')!;
 try{
  const intake=stage(ws,{kind:'root',path:root,rootId:'self',label:'LocAI (This Repo) · same-version corrective copy'});assert.ok(intake.ok,JSON.stringify(intake));assert.equal(intake.source.packageVersion,APP_VERSION);
  assert.ok(approveProfile(ws,{required:['build'],advisory:[],networkPolicy:'offline'}).ok);assert.equal(status(ws).dependencies.status,'ready');
  const result=await verify(ws);for(const r of result.results)console.log(r.output);assert.equal(result.passed,true,JSON.stringify(result));assert.ok(existsSync(join(ws.repo,'dist','index.html')));assert.equal(diff(ws).totals.files,0,'build cannot alter staged candidate source');assert.equal(candidateIdentity(root).sha256,before.sha256,'build cannot alter original source');
  console.log(JSON.stringify({sourceFingerprint:before.sha256,stagedFiles:intake.files,profile:'build',passed:true,originalSourceUnchanged:true,networkPolicy:'offline',providerCompatibility:'UNKNOWN',version:APP_VERSION}));
 }finally{rmSync(ws.dir,{recursive:true,force:true});}
});
finishEvidenceSuite('v6.8.2.1 corrective · full LocAI contained source build, literal wrapper authority and immutable original · $0');
