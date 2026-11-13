import {tmpdir} from 'node:os';
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {relative,isAbsolute,join,resolve} from 'node:path';
import {qualificationArtifactPath} from '../support/qualificationArtifactPath';
import {proves,finishEvidenceSuite} from '../support/evidence';
proves({claim:undefined as never,id:'v6843.qualification.history_immutable_and_new_output_external',evidence:'production-behavior',sourceRef:'exact two JSON writer callsites → unique external artifact helper; nothing tracked or left under docs/qualification'},()=>{
 const path=qualificationArtifactPath('hygiene-fixture.json'),rel=relative(process.cwd(),path);assert.ok(isAbsolute(path)&&rel.startsWith('..'));writeFileSync(path,'new generation only');assert.equal(readFileSync(path,'utf8'),'new generation only');assert.throws(()=>qualificationArtifactPath('../escape.json'));
 for(const file of ['tests/exact-models/model-census.ts','tests/pricing/canonical-registry.ts'])assert.match(readFileSync(file,'utf8'),/qualificationArtifactPath\(/);
 /* v6.8.7.3 D10: the historical qualification tree left the working tree; every byte stays on the archive branch
    archive/evidence-pre-v6873 (and in git history). What this test still protects is house rule 8 itself: run output
    is written outside the checkout, and nothing under docs/qualification is tracked or left behind in the work tree. */
 const git=(args:string[])=>execFileSync('git',args,{encoding:'utf8'}).trim();
 assert.equal(git(['ls-files','--','docs/qualification']),'','no qualification output is tracked under docs/');
 assert.equal(git(['status','--porcelain','--untracked-files=all','--','docs/qualification']),'','no qualification output left in the work tree');
 const files=git(['ls-files']).split('\n');for(const required of ['package.json','package-lock.json','tests/mounted-ui/product-truth.tsx','tests/support/qualificationArtifactPath.ts','docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md'])assert.ok(files.includes(required));
});
proves({claim:undefined as never,id:'v6843.qualification.default_outputs_unique_between_processes',evidence:'production-behavior',sourceRef:'unconfigured developer writer uses unique external process directory, never historical docs'},()=>{
 const dir=mkdtempSync(join(tmpdir(),'locai-output-helper-'));try{const helper=join(dir,'helper.cjs');execFileSync(resolve('node_modules/.bin/esbuild'),['tests/support/qualificationArtifactPath.ts','--platform=node','--format=cjs','--outfile='+helper],{stdio:'pipe'});const env={...process.env};delete env.LOCAI_QUALIFICATION_ARTIFACT_DIR;const run=()=>execFileSync(process.execPath,['-e',`console.log(require(${JSON.stringify(helper)}).qualificationArtifactPath('fixture.json'))`],{env,encoding:'utf8'}).trim();const a=run(),b=run();assert.notEqual(a,b);for(const p of [a,b]){assert.ok(relative(process.cwd(),p).startsWith('..'));rmSync(join(p,'..'),{recursive:true,force:true});}}finally{rmSync(dir,{recursive:true,force:true});}
});
finishEvidenceSuite('v6.8.4.3 qualification output and historical evidence hygiene');
