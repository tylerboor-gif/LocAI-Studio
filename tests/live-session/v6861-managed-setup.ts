import '../support/setup';
import {strict as assert} from 'node:assert';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {join} from 'node:path';import {tmpdir} from 'node:os';import {createHash} from 'node:crypto';
import {createTtsRuntime,TTS_RUNTIME_MANIFEST} from '../../scripts/locai-tts-runtime.mjs';
import {nativePreflight} from '../../scripts/native-preflight.mjs';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const dir=mkdtempSync(join(tmpdir(),'locai-managed-test-')),hash=(s:any)=>createHash('sha256').update(s).digest('hex');
const lock=Buffer.from('test lock'),archive=Buffer.from('verified runtime');const manifest={id:'test-runtime',python:{version:'3.11.13',url:'https://github.com/fixture',sha256:hash(archive),bytes:archive.length},packages:[],lockSha256:hash(lock),networkBytes:archive.length};
try{
 await provesAsync({claim:['v6861.tts_host'],id:'v6861.setup.consent_integrity_retry_persistence',evidence:'production-behavior',sourceRef:'production managed installer with fake download/process runner; no Mac execution'},async()=>{
  const root=join(dir,'managed');writeFileSync(join(dir,'weights'),'keep weights');let calls:string[][]=[],fail=true;
  const execute=async(cmd:string,args:string[])=>{calls.push([cmd,...args]);if(cmd==='/usr/bin/tar'){const stage=args.at(-1)!;mkdirSync(join(stage,'python/bin'),{recursive:true});writeFileSync(join(stage,'python/bin/python3'),'fake');}if(args.includes('install')&&fail){fail=false;throw new Error('interrupted download');}return '';};
  const options={root,manifest,lock,platform:'darwin',arch:'arm64',execute,fetchImpl:async()=>new Response(archive)};
  const runtime=createTtsRuntime(options);const info=runtime.status(),consent={manifestId:info.manifestId,destination:info.destination,networkBytes:info.networkBytes};
  await assert.rejects(runtime.install({}),/consent/);assert.equal(existsSync(root),false);assert.equal(calls.length,0);
  await assert.rejects(runtime.install(consent),/interrupted/);assert.equal(runtime.status().phase,'failed');await runtime.install(consent);assert.equal(runtime.status().phase,'ready');assert.ok(calls.some(c=>c.includes('--require-hashes')&&c.includes('--no-index')&&c.includes('--only-binary=:all:')));
  const restarted=createTtsRuntime(options);assert.ok((await restarted.discover())?.startsWith(root));assert.equal(readFileSync(join(dir,'weights'),'utf8'),'keep weights');
  const bad=createTtsRuntime({...options,root:join(dir,'bad'),fetchImpl:async()=>new Response('tampered')});const b=bad.status();const before=calls.length;await assert.rejects(bad.install({manifestId:b.manifestId,destination:b.destination,networkBytes:b.networkBytes}),/integrity/);assert.equal(calls.length,before,'unverified archive is never executed');
  const interrupted=join(dir,'interrupted');mkdirSync(interrupted);writeFileSync(join(interrupted,'setup.json'),JSON.stringify({phase:'installing'}));assert.equal(createTtsRuntime({...options,root:interrupted}).status().phase,'interrupted');
 });
 await provesAsync({claim:['v6861.tts_host'],id:'v6861.setup.pinned_manifest_and_native_orchestration',evidence:'production-behavior',sourceRef:'nativePreflight delegates to unchanged hash/platform build; managed manifest pins'},async()=>{
  assert.equal(TTS_RUNTIME_MANIFEST.packages.find((p:any)=>p.name==='mlx-audio').version,'0.5.9');assert.ok(TTS_RUNTIME_MANIFEST.packages.some((p:any)=>p.name==='mlx-metal'));assert.ok(TTS_RUNTIME_MANIFEST.packages.every((p:any)=>p.url.startsWith('https://files.pythonhosted.org/')&&/^[a-f0-9]{64}$/.test(p.sha256)));
  let builds=0;const build=async()=>{builds++;return{ok:true,apps:{voice:{skipped:true},senses:{skipped:true}}};};assert.equal((await nativePreflight({selfRoot:dir,platform:'linux',build,log:()=>{}})).executed,false);assert.equal(builds,0);assert.equal((await nativePreflight({selfRoot:dir,platform:'darwin',build,log:()=>{}})).report.apps.voice.skipped,true);assert.equal(builds,1);await assert.rejects(nativePreflight({selfRoot:dir,platform:'darwin',build:async()=>({ok:false,reason:'compiler failure'}),log:()=>{}}),/compiler failure/);
 });
}finally{rmSync(dir,{recursive:true,force:true});}
finishEvidenceSuite('v6861-managed-setup');
