/** Bounded source timings only: no job ids, prompts, credentials or economic amounts. */
type Phase='jobReadDecode'|'walletReferences'|'walletHydration'|'economicProjection'|'ledgerFlush'|'readyPublication'|'firstUsefulFrame'|'atomicWrite'|'walletRead';
let enabled=false,started=0;
let timings:Partial<Record<Phase,{count:number;ms:number}>>={};
export function beginHubStartupMetrics(){enabled=true;started=performance.now();timings={};}
export function hubStartupSample(phase:Phase){const at=performance.now(),observe=enabled;return()=>{if(observe){const prior=timings[phase]??{count:0,ms:0};timings[phase]={count:prior.count+1,ms:prior.ms+performance.now()-at};}};}
export function hubFirstUsefulFrame(){if(started&&!timings.firstUsefulFrame)timings.firstUsefulFrame={count:1,ms:performance.now()-started};}
export function finishHubStartupMetrics(){enabled=false;}
export function getHubStartupMetrics(){return structuredClone(timings);}
