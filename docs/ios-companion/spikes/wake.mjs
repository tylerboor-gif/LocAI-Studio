const store=new Map(); globalThis.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>void store.set(k,String(v)),removeItem:k=>void store.delete(k),key:i=>[...store.keys()][i]??null,get length(){return store.size},clear:()=>store.clear()};
const used=new Set(); const shim=n=>{ if(process.env.SHIM) return; };
const asked=[]; const enc=new TextEncoder();
globalThis.fetch=async(u,o={})=>{ const url=String(u?.url??u); asked.push((o.method||'GET')+' '+url.slice(0,90)); 
  if(/generate|chat|complete|respond|stream/.test(url)&&o.method==='POST'){ globalThis.__body=String(o.body).slice(0,400); }
  return new Response(JSON.stringify({ok:true}),{status:200,headers:{'content-type':'application/json'}}); };
process.on('unhandledRejection',e=>console.log('unhandled:',String(e?.message??e).slice(0,160)));
let m; const t0=performance.now(); try{ m=await import('/tmp/tia-host.mjs'); }catch(e){ console.log('IMPORT FAILED:',e.message.slice(0,300), (e.stack||'').split('\n')[1]); process.exit(); }
console.log('imported in',Math.round(performance.now()-t0),'ms; memory',Math.round(process.memoryUsage().rss/1e6),'MB');
const c=m.createTaiController({}); console.log('controller made; state:',c.getSnapshot().state);
for(const mode of ['fixture','qwen-text','apple-intelligence']){ asked.length=0; try{ const r=await Promise.race([c.start(mode,{}),new Promise(r=>setTimeout(()=>r('still starting'),2500))]); const s=c.getSnapshot(); console.log('\n'+mode,'→ start:',r===undefined?'ok':JSON.stringify(r)?.slice(0,120),'| state',s.state,'| error',s.error?.message??s.error??null);
  const out=await Promise.race([c.submitTyped('Hello TIA'),new Promise(r=>setTimeout(()=>r('waiting'),2500))]); await new Promise(r=>setTimeout(r,1800)); const s2=c.getSnapshot(); console.log('  typed turn:',JSON.stringify(out)?.slice(0,140),'| turns',s2.turns.map(t=>t.role+':'+(t.text??t.generatedText??'').slice(0,60))); console.log('  asked the launcher for:',[...new Set(asked)].slice(0,14).join('\n     ')); await c.stop?.(); }catch(e){ console.log(mode,'threw:',e.message.slice(0,200),(e.stack||'').split('\n')[1]); } }
process.exit();
