import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { wavFromPcm16 } from '../../scripts/locai-tts-service.mjs';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { provesAsync, provesRan, finishEvidenceSuite } from '../support/evidence';
const worker=spawnSync('python3',['tests/support/tts-worker-http.py'],{encoding:'utf8',timeout:15000});
provesRan({claim:['v6861.tts_host'],id:'v6861.e.worker_http',evidence:'production-behavior',sourceRef:'production Python HTTP worker with runtime_factory fake'},!worker.error,worker.error?.message,()=>{assert.equal(worker.status,0,worker.stderr+worker.stdout);assert.match(worker.stdout,/HTTP: PASS/);});
const L=await ttsLauncher('all-downloaded',{LOCAI_TTS_IDLE_UNLOAD_MS:'80'});
try {
 await provesAsync({claim:['v6861.tts_host'],id:'v6861.e.models_consent_download',evidence:['production-callsite','production-behavior'],sourceRef:'launcher /tai/tts models/download/delete (fixture backend)'},async()=>{
  assert.equal((await L.request('setup',{})).status,403,'runtime installation requires explicit consent');
  const models=(await (await L.request('models')).json()).models; assert.equal(models.length,7); assert.ok(models.every((m:any)=>m.fixture&&m.bytes>0&&m.sizeSource==='disk'));
  const model=models[0];assert.equal((await L.request('download',{model:model.id})).status,403);
  assert.equal((await L.request('download',{model:model.id,consent:{model:model.id,bytes:1}})).status,409);
  assert.equal((await L.request('delete',{model:model.id})).status,200);
  const r=await L.request('download',{model:model.id,consent:{model:model.id,bytes:model.bytes}});const rows=(await r.text()).trim().split('\n').map(x=>JSON.parse(x));assert.ok(rows.some(x=>x.type==='progress'));assert.equal(rows.at(-1).type,'done');
 });
 await provesAsync({claim:['v6861.tts_host'],id:'v6861.e.voices_design_preview_idle',evidence:['production-callsite','production-behavior'],sourceRef:'launcher design → save → clone preview, voice store guards, metrics + idle unload'},async()=>{
  const text='This is a new test sentence for the voice.';
  const design=await (await L.request('design',{instruct:'Warm calm voice',text})).json();assert.ok(design.audioBase64);assert.ok(design.metrics.ttfaMs>=0);
  assert.equal((await L.request('voices',{name:'TAI',origin:'imported',refText:'',audioBase64:design.audioBase64})).status,422);
  const malformed=wavFromPcm16(Buffer.alloc(48000));malformed.writeUInt32LE(99999999,40);
  assert.equal((await L.request('voices',{name:'bad',origin:'imported',refText:text,audioBase64:malformed.toString('base64')})).status,422);
  const saved=await(await L.request('voices',{name:'TAI',origin:'designed',refText:text,audioBase64:design.audioBase64})).json();const id=saved.voice.id;assert.match(id,/qwen:voice:/);
  assert.equal((await L.request('voices/rename',{id,name:'Locked TAI'})).status,200);
  const roster=await(await L.request('voices')).json();assert.equal(roster.saved[0].name,'Locked TAI');assert.ok(roster.presets.length>0);
  const preview=await(await L.request('preview',{voiceId:id,text:'Different words in the same voice.'})).json();assert.equal(Buffer.from(preview.audioBase64,'base64').toString('ascii',0,4),'RIFF');
  assert.equal((await L.request('preview',{voiceId:id,text:'x'.repeat(401)})).status,502);
  assert.equal((await L.request('voices/delete',{id,activeVoiceId:id})).status,409);
  await new Promise(r=>setTimeout(r,120)); const status=await(await L.request('status')).json();assert.equal(status.worker.loaded,null);assert.ok(status.metrics.length>=2);assert.ok(status.lastMetrics.rtf>=0);
  assert.equal((await L.request('voices/delete',{id})).status,200);assert.equal((await(await L.request('voices')).json()).saved.length,0);
 });
} finally {await L.close();}
finishEvidenceSuite('v6861-tts-host');
