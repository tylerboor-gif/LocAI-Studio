import * as esbuild from '/home/claude/v11/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
const root='/home/claude/v11/';
const vite={name:'vite',setup(b){b.onResolve({filter:/\?(url|raw|worker)$/},a=>({path:a.path,namespace:'q'}));b.onLoad({filter:/.*/,namespace:'q'},()=>({contents:'export default ""',loader:'js'}));}};
const r=await esbuild.build({plugins:[vite],absWorkingDir:root,entryPoints:['src/utils/tai/host.ts'],bundle:true,platform:'node',format:'esm',write:false,metafile:true,outfile:'/tmp/tia-host.mjs',logLevel:'silent',loader:{'.svg':'text','.png':'dataurl','.wasm':'binary','.css':'empty'},define:{'import.meta.env.DEV':'false','import.meta.env':'{}'}}).catch(e=>e);
if(!r.metafile){console.log('BUILD FAILED',r.errors?.slice(0,8).map(e=>e.text+' '+(e.location?.file||'')));process.exit()}
fs.writeFileSync('/tmp/tia-host.mjs',r.outputFiles[0].contents);
const files=Object.keys(r.metafile.inputs).filter(f=>f.startsWith('src/'));
const strip=s=>s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/(^|[^:'"`\\])\/\/.*$/gm,'$1');
const pats={window:/\bwindow\./,document:/\bdocument\./,localStorage:/\blocalStorage\b/,sessionStorage:/\bsessionStorage\b/,idb:/from ['"]idb|indexedDB|openDB\(/,audio:/AudioContext|getUserMedia|HTMLAudio|new Audio\(/,canvas:/createElement\(['"]canvas|OffscreenCanvas|createImageBitmap/,relfetch:/fetch\(\s*[`'"]\//,react:/from ['"]react['"]/};
const hits={};const per={};
for(const f of files){const s=strip(fs.readFileSync(root+f,'utf8'));for(const [k,p] of Object.entries(pats)) if(p.test(s)){(hits[k]??=[]).push(f);(per[f]??=[]).push(k)}}
console.log('files in her mind (host.ts import graph):',files.length,'lines:',files.reduce((n,f)=>n+fs.readFileSync(root+f,'utf8').split('\n').length,0));
console.log('under src/utils/tai:',files.filter(f=>f.startsWith('src/utils/tai')).length,' components:',files.filter(f=>f.startsWith('src/components')).length);
for(const [k,v] of Object.entries(hits)) console.log(k,v.length);
console.log('files touching any browser feature (comments stripped):',Object.keys(per).length);
console.log(Object.entries(per).map(([f,k])=>f.replace('src/','')+' ['+k+']').join('\n'));
