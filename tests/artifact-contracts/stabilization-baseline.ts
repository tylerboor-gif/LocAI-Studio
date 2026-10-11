import '../support/setup';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {validateAcceptanceScript,acceptanceApprovalProblems,type AcceptanceContract} from '../../src/utils/artifactAcceptance';
import {artifactReviewReadiness} from '../../src/utils/hubLifecycle';
import {jobAttentionActive,newJob} from '../../src/utils/hub';
const by={provider:'captured',model:'owner-export',at:1,artifactSeen:false as const};
const c:AcceptanceContract={schema:1,goal:'Native offline artifact',generatedBy:by,scriptProvenance:by,criteria:[{id:'css',statement:'Uses local CSS',verification:'Check local stylesheet',evidenceKind:'structural',required:true,mechanism:'host-script',script:[{op:'assert',selector:"link[rel=stylesheet][href='style.css']",property:'count',expected:1}]}]};
let failures=0;
function check(id:string,boundary:string,fn:()=>void){try{fn();console.log('PASS',id,boundary);}catch(e){failures++;console.log('FAIL',id,boundary,String(e));}}
check('VV-T1','production validation',()=>assert.throws(()=>validateAcceptanceScript([{op:'assert',selector:'#counts',property:'count',expected:'1'}],'count')));
check('VV-T2','production approval / assembled contract',()=>assert.ok(acceptanceApprovalProblems(c).some(p=>/inline|assembled|file.contract/i.test(p))));
check('HU-T4','production artifact readiness',()=>{const j=newJob('Blocked artifact','','native',{output:'job'} as never);j.status='stopped';j.tasks=[{id:'root',title:'Build',roleId:'worker',status:'blocked',verification:'failed',failureClass:'verification',note:'Repair ceiling reached',dependsOn:[],createdBy:'you',order:0,spendUsd:0,artifactExpectation:'interactive-web',checkResults:[{kind:'interactive-web',passed:true,detail:'Native valid'},{kind:'acceptance',passed:false,detail:'Invalid legacy assertion'}]}];const r=artifactReviewReadiness(j,{id:'artifact',taskId:'root',revision:1,contentHash:'captured',kind:'interactive-web',verification:'fail',acceptance:'candidate'} as never);assert.equal((r as any).canAcceptWithExceptions,true);});
check('HU-T2','production active-attention predicate',()=>assert.equal(jobAttentionActive({status:'running',tasks:[{id:'repair',status:'doing',repairOf:'root'}]} as never),false));
check('RT-T1','source-confirmed presentation lifecycle; mounted proof at Gate D',()=>{const src=readFileSync('src/components/RoundtableWorkspace.tsx','utf8');assert.match(src,/useEffect\([^;]*setLiveBudget\(null\)[\s\S]{0,150}setSpendNotice\(''\)[\s\S]{0,100}activeProjectId/);});
check('NM-T1','source-confirmed handoff; mounted proof at Gate F',()=>{const src=readFileSync('src/App.tsx','utf8');const route=src.slice(src.indexOf('function routeQualificationPacket'),src.indexOf('async function routeLabCommand'));assert.doesNotMatch(route,/navigator\.clipboard/);assert.match(route,/qualificationDraft|QualificationDraft/);});
console.log(JSON.stringify({baselineExpectedFailures:6,observedFailures:failures,boundaries:'four production helper seams + two explicitly source-static seams; no browser/live claims',paidCalls:0}));
process.exitCode=failures?1:0;
