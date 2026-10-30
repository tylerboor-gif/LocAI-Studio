/** Read-only cached-snapshot contract; mirrored by cached_snapshot in locai-tts-worker.py.
 * refs/main first (optional), then sorted snapshots. Verify config, every file/link,
 * indexed and numbered weight shards. Never query/repair the Hub or accept caller paths.
 */
import { readdirSync, readFileSync, statSync, lstatSync, realpathSync } from 'node:fs';
import { join, relative, isAbsolute, resolve, dirname } from 'node:path';
import { homedir } from 'node:os';
export function discoverTtsCache(repos, envValue = k => process.env[k]) {
 const root=resolve(envValue('HF_HUB_CACHE') || envValue('HUGGINGFACE_HUB_CACHE') || join(envValue('HF_HOME') || join(envValue('XDG_CACHE_HOME') || join(homedir(),'.cache'),'huggingface'),'hub'));
 const diagnostic=e=>`${e.code??e.name}: ${e.message}`.replaceAll(root,'<hf-cache>').replaceAll(homedir(),'~').replace(/https?:\/\/\S+/g,'[url]').replace(/(?:hf_[a-z0-9]+|bearer\s+\S+|(?:token|password|secret)\s*[=:]\s*\S+)/gi,'[redacted]').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,500);
 return repos.map(repo=>{
  const unavailable=e=>({repo,downloaded:null,weightsPresent:null,snapshotResolvable:false,bytes:null,sizeSource:'unknown',discovery:'unavailable',error:{code:'cache-resolution',message:diagnostic(e)}});
  if(!/^mlx-community\/Qwen3-TTS-[a-zA-Z0-9_.-]+$/.test(repo))return unavailable(new Error('Unsupported repository'));
  try {if(!statSync(root).isDirectory())throw new Error('Configured cache root is not a directory');}catch(e){return unavailable(e);}
  const base=join(root,'models--'+repo.replaceAll('/','--'));
  try {lstatSync(base);}catch(e){if(e.code==='ENOENT')return {repo,downloaded:false,weightsPresent:false,snapshotResolvable:false,bytes:null,sizeSource:'unknown',discovery:'verified',error:{code:'not-downloaded',message:'Model repository is absent from the configured cache.'}};return unavailable(e);}
  try {
   const snapshots=join(base,'snapshots');let names=readdirSync(snapshots).sort();
   try {const main=readFileSync(join(base,'refs','main'),'utf8').trim();if(names.includes(main))names=[main,...names.filter(n=>n!==main)];}catch(e){if(e.code!=='ENOENT')throw e;}
   let lastError=new Error('No valid cached snapshot');
   for(const name of names){
    if(!/^[a-zA-Z0-9_-]+$/.test(name))continue;
    const dir=join(snapshots,name);const files=[];
    try {
     if([base,snapshots,dir].some(p=>lstatSync(p).isSymbolicLink()))throw new Error('Repository/snapshot directories must not be symlinks');
     const canonicalBase=realpathSync(base);
     const walk=p=>{for(const f of readdirSync(p).sort()){const path=join(p,f),s=statSync(path),rel=relative(canonicalBase,realpathSync(path));if(rel.startsWith('..')||isAbsolute(rel))throw new Error('Snapshot link escapes selected repository');if(s.isDirectory()){if(lstatSync(path).isSymbolicLink())throw new Error('Snapshot directory link is unsupported');walk(path);}else if(s.isFile())files.push({path,size:s.size});else throw new Error('Snapshot entry is not a regular file');}};
     walk(dir);const config=JSON.parse(readFileSync(join(dir,'config.json'),'utf8'));if(!config||typeof config!=='object'||Array.isArray(config))throw new Error('Invalid model configuration');
     const weights=files.filter(f=>/\.(safetensors|bin)$/.test(f.path)&&f.size>0);
     if(!weights.some(f=>dirname(f.path)===dir))throw new Error('Snapshot has no complete model weights');
     for(const f of files.filter(f=>f.path.endsWith('.index.json'))){const index=JSON.parse(readFileSync(f.path,'utf8'));for(const shard of Object.values(index.weight_map??{})){if(typeof shard!=='string'||shard.includes('..')||isAbsolute(shard)||!files.some(entry=>entry.path===join(dirname(f.path),shard)&&entry.size>0))throw new Error('Incomplete or unsafe weight shard');}}
     for(const f of weights){const m=f.path.match(/(.+)-(\d+)-of-(\d+)(\.(?:safetensors|bin))$/);if(m){const [,prefix,part,total,suffix]=m;if(!(Number(total)>0&&Number(total)<=10000&&Number(part)>0&&Number(part)<=Number(total)))throw new Error('Invalid shard count');for(let i=1;i<=Number(total);i++)if(!weights.some(f=>f.path===`${prefix}-${String(i).padStart(part.length,'0')}-of-${total}${suffix}`))throw new Error('Incomplete weight shards');}}
     return {repo,downloaded:true,weightsPresent:true,snapshotResolvable:true,bytes:files.reduce((n,f)=>n+f.size,0),sizeSource:'cache-snapshot',discovery:'verified',snapshot:name};
    }catch(e){lastError=e;}
   }
   return unavailable(lastError);
  }catch(e){return unavailable(e);}
 });
}

/** Positive evidence survives an inconclusive resolver; provenance is never flattened. */
export function mergeTtsModelFacts(repo, node, worker, previous) {
 const current=[node,worker].filter(Boolean);
 const present=current.find(f=>f.downloaded===true);
 const absent=current.length>0&&current.every(f=>f.downloaded===false);
 const retained=!present&&!absent&&previous?.downloaded===true;
 const selected=present??(retained?previous:current.find(f=>f.downloaded===false)??{});
 return {...selected,repo,downloaded:present||retained?true:absent?false:null,
  weightsPresent:present||retained?true:absent?false:null,
  snapshotResolvable:present?present.snapshotResolvable??null:absent?false:null,
  discovery:present||absent?'verified':'unavailable',stale:!!retained,
  sources:{node:node??null,worker:worker??null,previous:retained?{downloaded:true,snapshot:previous.snapshot??null,bytes:previous.bytes??null}:null},
  cacheError:node?.error??null,workerError:worker?.error??null};
}
