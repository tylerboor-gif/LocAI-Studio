import {mkdirSync} from 'node:fs';
import {resolve,relative,isAbsolute} from 'node:path';
/** Qualification setup selects external output; normal developer generation keeps its historical default.
 * This does not change runner selection, assertions, fingerprints or the clean-tree guard. */
export function qualificationArtifactPath(name:string):string {
 const configured=process.env.LOCAI_QUALIFICATION_ARTIFACT_DIR;
 const root=resolve(configured??'docs/qualification');
 if(configured){const rel=relative(process.cwd(),root);if(rel===''||(!rel.startsWith('..')&&!isAbsolute(rel)))throw new Error('Qualification artifact output must be outside the source checkout.');}
 mkdirSync(root,{recursive:true});return resolve(root,name);
}
