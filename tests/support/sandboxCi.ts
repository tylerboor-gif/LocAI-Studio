// v6.8.8.4 session 5 (G2): a sandbox-ci run as GitHub shows it. The probe stage prints its receipt to the job's log between two
// marker lines (.github/workflows/sandbox-ci.yml); the publisher trusts only that. Shared by the CI-lane tests so no test
// hand-writes a log. The nine results are those of run 46470632142 (7 passed, 2 not run), the real shape of a green run.
import {buildReceipt,payloadHash} from '../../scripts/probe/receipt.mjs';
import {SANDBOX_RECEIPT_BEGIN,SANDBOX_RECEIPT_END} from '../../scripts/github/service.mjs';

export type ProbeResult={id:string;status:'pass'|'fail'|'not-run'|'not-applicable';code:string;durationMs:number;metrics?:Record<string,number|boolean>};
export const RUN_46470632142:ProbeResult[]=[
 {id:'kit-self-check',status:'pass',code:'OK',durationMs:1,metrics:{nodeMajor:24,dirty:false}},
 {id:'ci-typecheck',status:'pass',code:'OK',durationMs:26353,metrics:{errors:0,filesWithErrors:0,ms:26352}},
 {id:'ci-build',status:'pass',code:'OK',durationMs:83291,metrics:{ms:83289}},
 {id:'native-apps-build',status:'pass',code:'OK',durationMs:203,metrics:{adHocSigned:true,voiceBuilt:true}},
 {id:'browser-sim-mac',status:'pass',code:'OK',durationMs:11781,metrics:{simSteps:32,simPassed:32,simFailed:0}},
 {id:'evals-package-build',status:'not-run',code:'NEEDS_FULL_XCODE',durationMs:33,metrics:{ms:10,xcodeUsed:false}},
 {id:'ci-swift-tests',status:'pass',code:'OK',durationMs:111436,metrics:{files:15,passed:15,failed:0,timedOut:0}},
 {id:'ci-quick-lane',status:'not-run',code:'ESCALATED',durationMs:1082475,metrics:{files:385,passed:385,failed:0,escalations:1}},
 {id:'design-lint',status:'pass',code:'OK',durationMs:207,metrics:{}},
];
const MAC={macos:'27.2',build:'26B123',chip:'unknown',locaiVersion:'6.8.8.3',platform:'darwin'};
/** A sandbox-ci receipt for `sha`, built by the real `buildReceipt`. `over` changes the identity or the stage. */
export function sandboxReceipt(sha:string,results:ProbeResult[]=RUN_46470632142,over:{stage?:string;dirty?:boolean;expectedCommit?:string}={}){
 return buildReceipt({identity:{commit:sha,expectedCommit:over.expectedCommit??sha,tree:'d'.repeat(40),dirty:!!over.dirty,head:sha},stage:over.stage??'sandbox-ci',probeListSha256:'5'.repeat(64),mac:MAC,results,startedAt:'2026-11-30T17:12:37.185Z',finishedAt:'2026-11-30T17:34:33.035Z'}) as Record<string,any>;
}
export {payloadHash};
const stampAt=(n:number)=>`2026-11-30T17:34:${String(10+n%40).padStart(2,'0')}.${String(1234567+n).slice(0,7)}Z `;
/** A job log as GitHub writes it: every line stamped; the step's own script echoed first (its quoted markers must not count),
 *  then the receipt between the two whole-line markers, then the step's end. `body` replaces the receipt JSON (a string). */
export function sandboxLogOf(receiptJson:string|null):string{
 let n=0;const L=(s:string)=>stampAt(n++)+s;
 const lines=[L('##[group]Run node scripts/probe/run-stage.mjs sandbox-ci'),L(`  echo '${SANDBOX_RECEIPT_BEGIN}'`),L(`  echo '${SANDBOX_RECEIPT_END}'`),L('##[endgroup]'),L('stage sandbox-ci: running 9 checks')];
 if(receiptJson!==null)lines.push(L(SANDBOX_RECEIPT_BEGIN),...receiptJson.split('\n').map(l=>L(l)),L(SANDBOX_RECEIPT_END));
 lines.push(L('Post job cleanup.'));
 return lines.join('\n')+'\n';
}
/** The log of a green sandbox-ci job for `sha` (default: the run-46470632142 results, a valid receipt for that commit). */
export const sandboxLog=(sha:string,results:ProbeResult[]=RUN_46470632142)=>sandboxLogOf(JSON.stringify(sandboxReceipt(sha,results)));
/** The same, as the publisher's `ci-run` returns it for a green run with a trusted receipt (for launcher stand-ins). */
export function ciReceiptFields(results:ProbeResult[]=RUN_46470632142){
 const RES:Record<string,string>={pass:'passed',fail:'failed','not-run':'not run','not-applicable':'not applicable'};
 return {evidence:'receipt' as const,checks:results.map(r=>({id:r.id,result:RES[r.status] as 'passed'|'failed'|'not run'|'not applicable',code:r.code}))};
}
/** Put one finished run for `sha` into a publisher fixture's stand-in GitHub, with its sandbox-ci job and that job's log. */
export function stageSandboxRun(f:{actions:{runs:any[];jobs:Record<string,any[]>;logs:Record<string,string>}},{id,sha,conclusion='success',jobId=id*10+1,log,steps}:{id:number;sha:string;conclusion?:string;jobId?:number;log?:string|null;steps?:any[]}){
 f.actions.runs.length=0;f.actions.runs.push({id,head_sha:sha,status:'completed',conclusion,created_at:'2026-11-30T10:00:00Z'});
 f.actions.jobs[String(id)]=[{id:jobId,name:'sandbox-ci',conclusion,steps:steps??[{name:'Run sandbox stage',conclusion}]}];
 if(log===null)delete f.actions.logs[String(jobId)];else f.actions.logs[String(jobId)]=log??sandboxLog(sha);
 return jobId;
}
