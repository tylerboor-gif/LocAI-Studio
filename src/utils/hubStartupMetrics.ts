/** Bounded source timings only: no job ids, prompts, credentials or economic amounts. */
type Phase='jobReadDecode'|'walletReferences'|'walletHydration'|'economicProjection'|'ledgerFlush'|'readyPublication'|'firstUsefulFrame'|'atomicWrite'|'walletRead';
let enabled=false,started=0,generation=0;
let timings:Partial<Record<Phase,{count:number;ms:number}>>={};
export function beginHubStartupMetrics(){enabled=true;started=performance.now();timings={};return ++generation;}
export function hubStartupSample(phase:Phase){const at=performance.now(),observe=enabled,epoch=generation;return()=>{if(observe&&epoch===generation){const prior=timings[phase]??{count:0,ms:0};timings[phase]={count:prior.count+1,ms:prior.ms+performance.now()-at};}};}
export function hubFirstUsefulFrame(){if(started&&timings.readyPublication&&!timings.firstUsefulFrame)timings.firstUsefulFrame={count:1,ms:performance.now()-started};}
export function finishHubStartupMetrics(epoch:number){if(epoch===generation)enabled=false;}
export function getHubStartupMetrics(){return structuredClone(timings);}
