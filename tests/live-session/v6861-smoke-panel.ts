import '../support/setup';
import {strict as assert} from 'node:assert';
import {ttsLauncher} from '../support/v6861-tts-launcher';
import {setNativeTransportForTests} from '../../src/utils/tai/nativeClient';
import {runV6861Smoke,SMOKE_CHECKS,smokeReportProblems} from '../../src/utils/tai/v6861Smoke';
import {createTranscript,readTaiLibraryIndex,expireSmokeTranscript} from '../../src/utils/tai/library/taiLibrary';
import {provesAsync,proves,finishEvidenceSuite} from '../support/evidence';
const L=await ttsLauncher();const realFetch=globalThis.fetch;globalThis.fetch=L.fetcher;setNativeTransportForTests(L.fetcher);
try{await L.listen();await provesAsync({claim:['v6861.smoke_panel'],id:'v6861.s.all_checks_fixture',evidence:['production-callsite','production-behavior'],sourceRef:'temporary smoke checks → production adapters/storage and fixture launcher'},async()=>{
 assert.equal(SMOKE_CHECKS.length,11);const results=[];
 for(let id=1;id<=11;id++)results.push(await runV6861Smoke(id));assert.equal(results.length,11);assert.equal(results[0].status,'Unknown');assert.equal(results[6].status,'Unknown');assert.equal(results[4].status,'Pass');assert.ok(results.filter(r=>[2,3,4,6,9,10].includes(r.id)).every(r=>r.status==='Needs owner look'));assert.equal(results[7].status,'Unknown','fixture fallback is never acceptance');assert.equal(results[10].status,'Pass','nothing captured, playing or in flight');assert.ok(Array.isArray((results[9].facts as {visualTrace?:unknown}).visualTrace));
 assert.deepEqual(smokeReportProblems(results),[]);const serialized=JSON.stringify(results);assert.ok(!serialized.includes('Fixed retention smoke sentence.'));assert.ok(!serialized.includes('refAudioPath'));assert.ok(!serialized.includes('audioBase64'));
 });
 await provesAsync({claim:['v6861.smoke_panel'],id:'v6861.s.retention_scoped_clock',evidence:'production-behavior',sourceRef:'expireSmokeTranscript isolated record clock'},async()=>{await createTranscript({id:'owner-must-stay',title:'Private words never exported',startedAt:1,mic:null});await assert.rejects(expireSmokeTranscript('owner-must-stay',Date.now()));assert.equal((await runV6861Smoke(5)).status,'Pass');assert.ok((await readTaiLibraryIndex()).entries.some(e=>e.id==='owner-must-stay'));});
}finally{globalThis.fetch=realFetch;setNativeTransportForTests(null);await L.close();}
proves({claim:['v6861.smoke_panel'],id:'v6861.s.privacy_negative_controls',evidence:'production-behavior',sourceRef:'smokeReportProblems fixed labels and forbidden free-text/audio keys'},()=>{assert.deepEqual(smokeReportProblems({status:'Pass',facts:{minutesLinkLabel:'Transcript removed under retention policy after 30 days.'}}),[]);assert.ok(smokeReportProblems({status:'pretend-pass'}).length>0);assert.ok(smokeReportProblems({status:'Pass',facts:{text:'secret transcript'}}).length>0);assert.ok(smokeReportProblems({status:'Pass',facts:{audioBase64:'private'}}).length>0);});
finishEvidenceSuite('v6861-smoke-panel');
