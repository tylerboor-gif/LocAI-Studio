// v6.8.8.4 Gate C (rule 19): this file pinned the OLD stage-from-working-folder copy of the WHOLE LocAI tree (a 146 s full
// build, in KNOWN_FAILING because on the sandbox Mac the working folder holds files its commit does not). The copy of a
// repository job is now its commit and the job is latched so that nothing model-written runs on the Mac (heal/session.mjs
// stage {repository:true}); the whole-tree build is covered by v6821-contained-large-build.ts and the CI Mac. What this file
// keeps, on a small temporary git repository (never the LocAI tree): the approved-profile authority rules, and the promise that
// a contained verify run leaves the staged copy and the original folder exactly as they were, on both stage paths.
import '../support/setup';
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {codeWorkspace,stage,approveProfile,verify,diff} from '../../scripts/heal/session.mjs';
import {remoteLaneOf} from '../../scripts/heal/remote-lane.mjs';
import {profileExecutables,validateProfile} from '../../scripts/heal/profile.mjs';
import {candidateIdentity} from '../../scripts/release-package.mjs';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const made:string[]=[];
function repo(){
 const dir=mkdtempSync(join(tmpdir(),'locai-contained-'));made.push(dir);const root=join(dir,'folder');mkdirSync(root);
 const git=(...a:string[])=>execFileSync('git',['-c','core.hooksPath=/dev/null',...a],{cwd:root,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
 git('init','-b','main');git('config','user.email','t@localhost');git('config','user.name','T');
 writeFileSync(join(root,'package.json'),JSON.stringify({name:'contained',version:'1.0.0',scripts:{check:'node --check index.js'}}));writeFileSync(join(root,'index.js'),'console.log("base");\n');writeFileSync(join(root,'.gitignore'),'*.log\n');
 git('add','.');git('commit','-m','base');
 return {dir,root,git};
}
try{
await provesAsync({claim:'v6821.hub.hosted_shell.large_build_contract',id:'v6884.c2.contained_profile_authority_and_an_unchanged_copy_on_both_stage_paths',evidence:['production-callsite','production-behavior'],sourceRef:'heal/profile.mjs validateProfile; heal/session.mjs stage / approveProfile / verify; a small temporary git repository'},async()=>{
 const pkg={scripts:{build:'node scripts/check-version.mjs && tsc -b && node scripts/with-app-env.mjs vite build',other:'node scripts/custom.mjs vite build',unsafe:'node scripts/with-app-env.mjs curl https://example.com'}};
 assert.ok(profileExecutables(pkg,{required:['build']}).includes('vite'));
 assert.ok(!profileExecutables(pkg,{required:['other']}).includes('vite'),'arbitrary Node sources do not widen the approved family');
 assert.equal(validateProfile(pkg,{required:['unsafe']}).ok,false,'network tools remain refused');
 // The old path (a page job, a ZIP-like folder copy): a verify run builds and leaves the copy and the original unchanged.
 {const r=repo(),ws=codeWorkspace(join(r.dir,'ws'),'contained-old')!;const before=candidateIdentity(r.root);
  const intake=stage(ws,{kind:'root',path:r.root,rootId:'self',label:'folder copy'});assert.ok(intake.ok,JSON.stringify(intake));assert.equal(remoteLaneOf(ws.dir),null,'not a repository job: not latched');
  assert.ok(approveProfile(ws,{required:['check'],advisory:[],networkPolicy:'offline'}).ok);
  const result=await verify(ws);assert.equal(result.passed,true,JSON.stringify(result));assert.equal(diff(ws).totals.files,0,'a verify run cannot alter the staged copy');assert.equal(candidateIdentity(r.root).sha256,before.sha256,'a verify run cannot alter the original folder');}
 // The repository path: the copy is the commit (even with the folder dirty), the job is latched, a local verify is refused, and nothing changes.
 {const r=repo(),ws=codeWorkspace(join(r.dir,'ws'),'contained-commit')!;const committed=candidateIdentity(r.root);
  writeFileSync(join(r.root,'index.js'),'console.log("edited, not committed");\n');writeFileSync(join(r.root,'untracked.txt'),'x');writeFileSync(join(r.root,'noise.log'),'x');const dirtyBefore=candidateIdentity(r.root);
  assert.notEqual(dirtyBefore.sha256,committed.sha256);
  const intake=stage(ws,{kind:'root',path:r.root,rootId:'self',label:'repository job'},{repository:true});assert.ok(intake.ok,JSON.stringify(intake));
  assert.equal(candidateIdentity(ws.base).sha256,committed.sha256,'the staged copy is the commit, not the dirty folder');assert.equal(candidateIdentity(ws.repo).sha256,committed.sha256);
  assert.ok(remoteLaneOf(ws.dir),'latched at staging');
  assert.ok(approveProfile(ws,{required:['check'],advisory:[],networkPolicy:'offline'}).ok);
  const result=await verify(ws);assert.equal(result.passed,false);assert.equal(result.refused,true);assert.deepEqual(result.results,[],'nothing model-written ran on this Mac');assert.equal(existsSync(join(ws.repo,'dist')),false);
  assert.equal(diff(ws).totals.files,0);assert.equal(candidateIdentity(ws.repo).sha256,committed.sha256);assert.equal(candidateIdentity(r.root).sha256,dirtyBefore.sha256,'the original folder is exactly as Ty left it');}
});
}finally{for(const d of made)rmSync(d,{recursive:true,force:true});}
finishEvidenceSuite('v6.8.8.4 Gate C · contained profile authority and an unchanged copy, on a small temporary repository · $0');
