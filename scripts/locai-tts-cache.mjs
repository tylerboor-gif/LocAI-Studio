/** Read-only Hugging Face cache discovery. Does not require Python, MLX, network or cache mutation. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
export function discoverTtsCache(repos, envValue = k => process.env[k]) {
 const root=envValue('HF_HUB_CACHE') || envValue('HUGGINGFACE_HUB_CACHE') || join(envValue('HF_HOME') || join(envValue('XDG_CACHE_HOME') || join(homedir(),'.cache'),'huggingface'),'hub');
 return repos.map(repo=>{
  const base=join(root,'models--'+repo.replaceAll('/','--'));
  try {
   const snapshots=join(base,'snapshots');let names=readdirSync(snapshots);
   try {const main=readFileSync(join(base,'refs','main'),'utf8').trim();names=[main,...names.filter(n=>n!==main)];}catch{}
   for(const name of names){
    if(!/^[a-zA-Z0-9_-]+$/.test(name))continue;
    const dir=join(snapshots,name);let files=[];
    const walk=p=>{for(const f of readdirSync(p)){const path=join(p,f),s=statSync(path);if(s.isDirectory())walk(path);else files.push({path,size:s.size});}};
    try {
     walk(dir);JSON.parse(readFileSync(join(dir,'config.json'),'utf8'));
     const weights=files.filter(f=>/\.(safetensors|bin)$/.test(f.path)&&f.size>0);
     if(!weights.length)continue;
     for(const f of files.filter(f=>f.path.endsWith('.index.json'))){const index=JSON.parse(readFileSync(f.path,'utf8'));for(const shard of Object.values(index.weight_map??{})){if(typeof shard!=='string'||shard.includes('..')||!statSync(join(dir,shard)).size)throw new Error('Incomplete shards');}}
     return {repo,downloaded:true,bytes:files.reduce((n,f)=>n+f.size,0),sizeSource:'cache-snapshot',discovery:'verified',snapshot:name};
    }catch{/* broken links/incomplete snapshots are unavailable, never verified missing */}
   }
   return {repo,downloaded:null,bytes:null,sizeSource:'unknown',discovery:'unavailable'};
  }catch{let missing=false;try{statSync(base);}catch(e){missing=e.code==='ENOENT';}return {repo,downloaded:missing?false:null,bytes:null,sizeSource:'unknown',discovery:missing?'verified':'unavailable'};}
 });
}
