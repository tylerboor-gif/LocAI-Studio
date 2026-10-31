// Pure lifecycle rules; missing I/O can never satisfy the intended negative.
export class LifecycleError extends Error {
  constructor(code) { super(code); this.code=code; }
}
const need=(ok,code)=>{if(!ok)throw new LifecycleError(code);};
export function lifecycle(top) {
  const status=top.match(/^\*\*([^*]+)\*\*/m)?.[1]??top;
  const matches=[...status.matchAll(/QUALIFICATION (IN PROGRESS|BLOCKED|PASS|FAILED)/gi)].map(m=>m[1].toUpperCase());
  need(matches.length===1,'AMBIGUOUS_STATUS');
  return matches[0];
}
export function assertLifecycle(top,report,{version,summary,expectedCount,expectedSource}={}) {
  const state=lifecycle(top);
  need(typeof version==='string' && top.includes(version),'VERSION');
  need(/NOT RELEASED/i.test(top) && !/(?<!NOT )\bRELEASED\b/i.test(top),'RELEASE_CLAIM');
  if(state==='PASS' || state==='FAILED') {
    need(summary && typeof summary==='object','SUMMARY_REQUIRED');
    need(summary.complete===true && summary.dirty===false,'INCOMPLETE_OR_DIRTY');
    need(/^[a-f0-9]{40}$/.test(expectedSource??'') && summary.source===expectedSource,'SOURCE_IDENTITY');
    const c=summary.counts;
    need(c && Number.isInteger(expectedCount) && expectedCount>0,'EXPECTED_INVENTORY');
    if(state==='PASS') {
      need(/Decision:\*\* PASS/.test(report),'REPORT_DISAGREES');
      need(c.EXECUTED===expectedCount && c.PASSED===expectedCount && ['FAILED','REUSED','SKIPPED','UNKNOWN','NOT_RUN'].every(k=>c[k]===0),'COUNTS');
    } else {
      need(/Decision:\*\* FAIL/.test(report) && c.FAILED>0,'REPORT_DISAGREES');
    }
  }
  return state;
}
