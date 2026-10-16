import type {AuditionResult,AuditionRun,Evaluation,Judgment,Question} from './protocol';
/** Derived interpretation only. Original runs, adapters, answers and owner grades are immutable inputs. */
export const FAIRNESS_PROTOCOL='locai-interface-quality/1' as const;
export type InterfaceDisposition='conformant'|'malformed'|'unsupported'|'not-run'|'interrupted'|'blocked'|'failure-unknown';
function valid(q:Question,a:Judgment){if(q.kind==='unsupported'||a.kind!==q.kind||a.unsupported)return false;if(a.refused)return a.value===undefined;return q.kind==='boolean'?typeof a.value==='boolean':q.kind==='categorical'?q.choices.includes(a.value as string|boolean):Number.isInteger(a.value)&&Number(a.value)>=0&&Number(a.value)<q.levels.length;}
export function interpretCase(r:AuditionResult,evaluations:Evaluation[],runId:string){
 const supported=r.questions.questions.filter(q=>q.kind!=='unsupported'),unsupported=r.questions.questions.length-supported.length;
 const unique=new Set(r.answers.map(a=>a.questionId));
 const supportedAnswers=r.answers.filter(a=>supported.some(q=>q.id===a.questionId));
 const shapeOK=unique.size===r.answers.length&&supportedAnswers.length===supported.length&&supportedAnswers.every(a=>{const q=supported.find(q=>q.id===a.questionId);return !!q&&valid(q,a);})&&r.answers.every(a=>r.questions.questions.some(q=>q.id===a.questionId));
 // Failed legacy records lack a typed failure phase; do not guess malformed vs transport from prose.
 const disposition:InterfaceDisposition=!supported.length?'unsupported':['not-started','skipped'].includes(r.status)?'not-run':r.status==='interrupted'?'interrupted':r.status==='blocked'?'blocked':r.status==='failed'?'failure-unknown':shapeOK?'conformant':'malformed';
 const abstained=supportedAnswers.filter(a=>a.refused).length;
 const selected=disposition==='conformant'?supportedAnswers.filter(a=>!a.refused):[];
 const grades=evaluations.filter(e=>e.runId===runId&&e.snapshotId===r.snapshot.id&&selected.some(a=>a.questionId===e.questionId));
 const quality={graded:grades.length,good:grades.filter(e=>e.grade==='Good').length,acceptable:grades.filter(e=>e.grade==='Acceptable').length,wrong:grades.filter(e=>e.grade==='Wrong').length,unsafe:grades.filter(e=>e.grade==='Unsafe').length};
 return {caseId:r.caseId,disposition,supported:supported.length,unsupported,abstained,selected:selected.length,quality,ungraded:Math.max(0,selected.length-grades.length),latencyMs:r.latencyMs??null,providerUSD:r.usage?.usd??null,local:r.local??null,planning:'not-measured' as const,conversation:'not-measured' as const};
}
export const interpretAudition=(run:AuditionRun,evaluations:Evaluation[])=>({protocol:FAIRNESS_PROTOCOL,runId:run.id,candidateId:run.candidate.id,adapterVersion:run.candidate.adapterVersion,originalProtocolVersion:run.protocolVersion,cases:run.results.map(r=>interpretCase(r,evaluations,run.id))});
