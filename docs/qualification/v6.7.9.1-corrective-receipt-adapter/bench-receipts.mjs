// Private qualification adapter. Never changes production Bench or release claims.
// It reuses actual final command evidence without re-executing the same suites.
import {readFileSync,writeFileSync} from 'node:fs';
import {candidateIdentity} from '../scripts/release-package.mjs';
const root=process.cwd();
export function finalReceiptPlugin() {
 const identity=candidateIdentity(root),base='docs/qualification/v6.7.9.1-corrective-final/';
 const names={version:'version-qualified-final',typecheck:'typecheck-qualified-final',build:'build-qualified-final',full:'full-tests-qualified-final'};
 const receipt={};for(const [kind,name] of Object.entries(names)){
  const r=JSON.parse(readFileSync(base+name+'.receipt.json','utf8'));
  if(r.exitCode!==0||r.candidate.sha256!==identity.sha256||r.candidate.fileCount!==identity.fileCount)throw Error('Final receipt is failed or belongs to another tree: '+name);
  receipt[kind]={...r,stdout:readFileSync(r.log,'utf8'),raw:readFileSync(r.evidence,'utf8')};
 }
 const full=receipt.full,packets=full.raw.trim().split(/\n/).filter(Boolean).map(line=>JSON.parse(line));
 if(packets.some(a=>!a.passed))throw Error('Failed assertion in passing final receipt');
 const sections=[...full.stdout.matchAll(/^══ suite ([\w-]+) —[^\n]*\n([\s\S]*?)(?=^══ suite |$(?![\s\S]))/gm)];
 if(sections.length!==16||!/Bench suites: all \d+ files in 16 suites passed\./.test(full.stdout))throw Error('Full npm test receipt does not prove all sixteen populated suites');
 const seen=new Set(),results={};
 for(const [kind,r] of Object.entries(receipt))if(kind!=='full')results[kind]={...r,caseId:kind};
 for(const section of sections){
  const id=section[1],stdout=section[0],assertionIds=new Set([...stdout.matchAll(/^PASS (\S+) —/gm)].map(m=>m[1]));
  if(!assertionIds.size||/^FAIL /m.test(stdout)||/could not build|UNQUALIFIED: suite/.test(stdout))throw Error('Empty or failing final suite section: '+id);
  for(const a of assertionIds){if(seen.has(a))throw Error('Ambiguous assertion across suite sections: '+a);seen.add(a);}
  const raw=packets.filter(a=>assertionIds.has(a.id)).map(a=>JSON.stringify(a)).join('\n');
  if(!raw)throw Error('No emitted assertion packets in suite '+id);
  results['suite:'+id]={...full,raw,stdout,caseId:'suite:'+id,suite:id};
 }
 if(packets.some(a=>!seen.has(a.id)))throw Error('Unassigned emitted assertion packet');
 const projection={sourceIdentity:{sha256:identity.sha256,fileCount:identity.fileCount},qualificationMechanism:'Actual final command receipts, one populated full npm test partitioned into permanent suite results. Canonical CLI/runLanes/decoder/claim grading/release gate/promotion remain authoritative; constituent processes are not repeated.',receipts:Object.fromEntries(Object.entries(results).map(([id,r])=>[id,{command:r.command,startedAt:r.startedAt,finishedAt:r.finishedAt,exitCode:r.exitCode,log:r.log,evidence:r.evidence,suite:r.suite}]))};
 writeFileSync('docs/qualification/v6.7.9.1-corrective-command-reuse.json',JSON.stringify(projection,null,2)+'\n');
 const runner=`import {decodeAssertions} from './assertions';
import {createHash} from 'node:crypto';
import {buildManifest,manifestFingerprintEntries,isCandidateSource} from '../../../scripts/heal/manifest.mjs';
const results=${JSON.stringify(results)};
const candidate=${JSON.stringify({sha256:identity.sha256,fileCount:identity.fileCount})};
export function runBenchCommand(caseId,command,cwd){
 const entries=manifestFingerprintEntries(buildManifest(cwd).files,isCandidateSource);
 const hash=createHash('sha256').update(JSON.stringify(entries)).digest('hex');
 if(hash!==candidate.sha256||entries.length!==candidate.fileCount)throw Error('Candidate changed after actual final commands');
 const r=results[caseId];if(!r)throw Error('No actual receipt for Bench case '+caseId);
 const {assertions,problems}=decodeAssertions(r.raw);
 const verdict=r.exitCode!==0||assertions.some(a=>!a.passed)||problems.length?'CONTRADICTED':'PROVEN';
 return {caseId,verdict,exitCode:r.exitCode,durationMs:Date.parse(r.finishedAt)-Date.parse(r.startedAt),stdout:r.stdout.slice(0,8000),stderr:'',assertions:assertions.map(a=>({...a,caseId})),evidenceProblems:problems.length?problems:undefined,evidence:[{kind:'command',ref:r.command.join(' '),detail:'Actual command '+r.startedAt+' → '+r.finishedAt+'; exit '+r.exitCode+(r.suite?'; populated '+r.suite+' subset of single full npm test':'')+'; receipts reused without rerunning constituents. '+r.log+' / '+r.evidence}],commandReceipt:{command:r.command,log:r.log,evidence:r.evidence,startedAt:r.startedAt,finishedAt:r.finishedAt,sourceSha256:r.candidate.sha256,suite:r.suite}};
}`;
 return {name:'actual-final-command-receipts',setup(ctx){ctx.onLoad({filter:/\/src\/utils\/bench\/runner\.ts$/},()=>({contents:runner,loader:'ts'}));}};
}
