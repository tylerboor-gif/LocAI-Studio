/** Private, explicit, integrity-checked runtime acquisition. Never owns the Hugging Face cache. */
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, rmSync, lstatSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import pinnedManifest from './tts-runtime/manifest.json' with { type: 'json' };
export const TTS_RUNTIME_MANIFEST=pinnedManifest;
const sha=b=>createHash('sha256').update(b).digest('hex');
export function createTtsRuntime({envValue=()=>'',platform=process.platform,arch=process.arch,selfRoot=process.cwd(),root=join(homedir(),'Library','Application Support','LocAI','tts'),manifest=TTS_RUNTIME_MANIFEST,fetchImpl=fetch,execute,lock=readFileSync(join(selfRoot,'scripts/tts-runtime/requirements.lock'))}={}) {
 const supported=platform==='darwin'&&(arch==='arm64'||(()=>{try{return execFileSync('/usr/sbin/sysctl',['-n','hw.optional.arm64'],{encoding:'utf8',timeout:2000}).trim()==='1';}catch{return false;}})());
 const target=join(root,manifest.id),python=join(target,'python','bin','python3'),stage=join(root,manifest.id+'.partial'),stateFile=join(root,'setup.json');
 let state={phase:'idle',progress:'',error:null},job=null,stopped=false,downloadAbort=null,validationError='';
 try {state=JSON.parse(readFileSync(stateFile,'utf8'));if(state.phase==='installing')state={phase:'interrupted',progress:'Setup was interrupted. Retry to finish.',error:null};}catch{}
 const children=new Set();
 const persist=patch=>{state={...state,...patch};mkdirSync(root,{recursive:true,mode:0o700});const temp=stateFile+'.tmp';writeFileSync(temp,JSON.stringify(state));renameSync(temp,stateFile);};
 const run=execute??((cmd,args,opts={})=>new Promise((resolve,reject)=>{
  const child=spawn(cmd,args,{stdio:['ignore','pipe','pipe'],env:{PATH:process.env.PATH,HOME:process.env.HOME,PIP_CONFIG_FILE:'/dev/null',PIP_DISABLE_PIP_VERSION_CHECK:'1',PYTHONNOUSERSITE:'1',...opts.env}});
  children.add(child);
  let out='';const take=b=>{out=(out+b).slice(-6000);if(opts.progress)persist({progress:out.slice(-1000)});};child.stdout.on('data',take);child.stderr.on('data',take);
  let hardTimer;const timer=setTimeout(()=>{child.kill('SIGTERM');hardTimer=setTimeout(()=>child.kill('SIGKILL'),3000);},opts.timeout??900000);
  child.on('error',e=>{clearTimeout(timer);clearTimeout(hardTimer);children.delete(child);reject(e);});child.on('exit',code=>{clearTimeout(timer);clearTimeout(hardTimer);children.delete(child);code===0?resolve(out):reject(new Error(out||`Setup process exited ${code}`));});
 }));
 async function valid(path){if(!existsSync(path))return false;try{await run(path,['-c','import platform,importlib.metadata; import mlx.core; from mlx_audio.tts.utils import load_model; from mlx_audio.tts.models.qwen3_tts import Model; assert platform.system()=="Darwin" and platform.machine()=="arm64"; assert importlib.metadata.version("mlx-audio")=="0.5.9"'],{env:{HF_HUB_OFFLINE:'1'},timeout:30000});validationError='';return true;}catch(e){validationError=String(e.message).slice(-2000);return false;}}
 async function discover(){if(!supported)return null;for(const path of [envValue('LOCAI_TTS_PYTHON'),python,join(homedir(),'locai-tts','.venv','bin','python'),join(homedir(),'tts-test','.venv','bin','python')].filter(Boolean)){if(await valid(path))return path;}return null;}
 const status=()=>({...state,installing:!!job,supported,manifestId:manifest.id,destination:target,networkBytes:manifest.networkBytes,estimatedStorageBytes:1024**3,pythonVersion:manifest.python.version,mlxAudioVersion:'0.5.9',packages:manifest.packages.map(p=>({name:p.name,version:p.version}))});
 async function install(consent){
  if(consent?.manifestId!==manifest.id||consent?.destination!==target||consent?.networkBytes!==manifest.networkBytes)throw new Error('Explicit consent for this runtime, destination and download size is required.');
  if(!supported)throw new Error('Voice runtime setup requires an Apple Silicon Mac.');
  if(job)return job;
  job=(async()=>{try{
   const existing=await discover();if(stopped)throw new Error('Setup interrupted by launcher shutdown.');if(existing){persist({phase:'ready',progress:'Existing compatible voice engine found.',error:null});return existing;}
   if(sha(lock)!==manifest.lockSha256)throw new Error('Dependency lock integrity verification failed.');
   if(existsSync(root)&&lstatSync(root).isSymbolicLink())throw new Error('Managed runtime directory must not be a symbolic link.');
   persist({phase:'installing',progress:'Downloading verified private Python runtime…',error:null});
   rmSync(stage,{recursive:true,force:true});mkdirSync(stage,{recursive:true,mode:0o700});
   downloadAbort=new AbortController();
   const response=await fetchImpl(manifest.python.url,{signal:AbortSignal.any([AbortSignal.timeout(180000),downloadAbort.signal])});if(!response.ok)throw new Error(`Runtime download failed (${response.status}).`);
   const chunks=[];let received=0;const reader=response.body.getReader();for(;;){const part=await reader.read();if(part.done)break;received+=part.value.length;if(received>manifest.python.bytes){await reader.cancel();throw new Error('Runtime archive exceeded its pinned size.');}chunks.push(Buffer.from(part.value));}const bytes=Buffer.concat(chunks);if(bytes.length!==manifest.python.bytes||sha(bytes)!==manifest.python.sha256)throw new Error('Python runtime integrity verification failed. Nothing was executed.');
   if(stopped)throw new Error('Setup interrupted by launcher shutdown.');
   const archive=join(stage,'python.tar.gz');writeFileSync(archive,bytes);
   persist({progress:'Unpacking verified Python runtime…'});await run('/usr/bin/tar',['-xzf',archive,'-C',stage]);rmSync(archive);
   const stagedPython=join(stage,'python','bin','python3'),requirements=join(stage,'requirements.lock');writeFileSync(requirements,lock);
   await run(stagedPython,['-c','import sys,platform; assert platform.machine()=="arm64"; assert sys.version_info[:3]==(3,11,13)']);
   if(stopped)throw new Error('Setup interrupted by launcher shutdown.');
   persist({progress:'Installing the pinned, hash-verified voice dependencies…'});
   await run(stagedPython,['-m','pip','--isolated','install','--no-cache-dir','--no-index','--no-deps','--only-binary=:all:','--require-hashes','-r',requirements],{progress:true});
   await run(stagedPython,['-m','pip','check']);if(!await valid(stagedPython))throw new Error('Voice runtime validation failed: '+validationError);
   // Only LocAI's versioned managed runtime is replaced; no system/Qwen/model-cache paths are touched.
   if(stopped)throw new Error('Setup interrupted by launcher shutdown.');
   writeFileSync(join(stage,'.locai-runtime.json'),JSON.stringify({manifestId:manifest.id}));
   if(existsSync(target)){let owned=false;try{owned=JSON.parse(readFileSync(join(target,'.locai-runtime.json'),'utf8')).manifestId===manifest.id;}catch{}if(!owned)throw new Error('Unrecognized managed directory was preserved.');renameSync(target,target+'.failed-'+Date.now());}
   renameSync(stage,target);if(!await valid(python))throw new Error('Installed runtime could not be validated after relocation: '+validationError);
   persist({phase:'ready',progress:'Voice engine ready. Existing models have been preserved.',error:null});return python;
  }catch(e){persist({phase:'failed',error:String(e.message).slice(-3000),progress:'Setup failed. Retry is available; model weights were preserved.'});throw e;}})().finally(()=>{job=null;});return job;
 }
 return {status,discover,install,shutdown(){stopped=true;downloadAbort?.abort();for(const child of children){child.kill('SIGTERM');const t=setTimeout(()=>child.kill('SIGKILL'),3000);t.unref?.();}}};
}
