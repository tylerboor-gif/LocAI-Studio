import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {resolve,relative,isAbsolute,basename} from 'node:path';
/** New generated evidence is external and unique to this process/run. Historical qualification bytes never change. */
let runRoot:string|undefined;
export function qualificationArtifactPath(name:string):string {
 const configured=process.env.LOCAI_QUALIFICATION_ARTIFACT_DIR;
 if(basename(name)!==name||name==='.'||name==='..')throw new Error('Artifact name must be a single filename.');
 const root=runRoot??(runRoot=configured?resolve(configured):mkdtempSync(join(tmpdir(),'locai-qualification-fixture-')));
 if(configured){const rel=relative(process.cwd(),root);if(rel===''||(!rel.startsWith('..')&&!isAbsolute(rel)))throw new Error('Qualification artifact output must be outside the source checkout.');}
 mkdirSync(root,{recursive:true});return resolve(root,name);
}
