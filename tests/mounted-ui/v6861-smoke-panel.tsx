import '../support/setup';
import {strict as assert} from 'node:assert';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {TaiSmokeV6861} from '../../src/components/TaiSmokeV6861';
import {ttsLauncher} from '../support/v6861-tts-launcher';
import {setNativeTransportForTests} from '../../src/utils/tai/nativeClient';
import {smokeReportProblems} from '../../src/utils/tai/v6861Smoke';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const L=await ttsLauncher(),realFetch=globalThis.fetch;globalThis.fetch=L.fetcher;setNativeTransportForTests(L.fetcher);const host=document.createElement('div');document.body.appendChild(host);const root=createRoot(host);
try{await L.listen();await provesAsync({claim:['v6861.smoke_panel'],id:'v6861.s.mounted_controls_report',evidence:['mounted-ui','production-behavior'],sourceRef:'temporary smoke panel Run all → checks, owner answer, Copy results'},async()=>{
 let copied='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text:string)=>{copied=text;}}});
 await act(async()=>root.render(<TaiSmokeV6861/>));const buttons=()=>Array.from(host.querySelectorAll('button'));assert.equal(host.querySelectorAll('.tai-v6861-checks > li').length,11);assert.ok(buttons().some(b=>b.textContent==='Save results'));
 await act(async()=>buttons().find(b=>b.textContent==='Run all checks')!.click());
 for(let i=0;i<300&&host.querySelectorAll('.tai-v6861-checks > li > details').length<11;i++)await act(async()=>{await new Promise(r=>setTimeout(r,20));});assert.equal(host.querySelectorAll('.tai-v6861-checks > li > details').length,11);
 const answer=host.querySelector('[aria-label="Owner answer 2"]')!;await act(async()=>Array.from(answer.querySelectorAll('button')).find(b=>b.textContent==='Pass')!.click());await act(async()=>buttons().find(b=>b.textContent==='Copy results')!.click());const report=JSON.parse(copied);assert.equal(report.results.find((r:any)=>r.id===2).facts.ownerAnswer,'Pass');assert.equal(report.acceptance,'pending-owner');assert.deepEqual(smokeReportProblems(report),[]);
 });}finally{await act(async()=>root.unmount());globalThis.fetch=realFetch;setNativeTransportForTests(null);await L.close();}
finishEvidenceSuite('v6861-smoke-panel-ui');
