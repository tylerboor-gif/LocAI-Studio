import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { launcherSpeechBridge, type HelperEvent } from '../../src/utils/tai/appleSpeechAdapter';
export const until = async (f: () => boolean, label: string, ms=8000) => { const end=Date.now()+ms; while(!f()) { if(Date.now()>end) throw new Error(`Timed out: ${label}`); await new Promise(r=>setTimeout(r,10)); } };
export async function ttsLauncher(behave='all-downloaded', extra: Record<string,string>={}) {
  const realFetch=globalThis.fetch;
  const dir=mkdtempSync(join(tmpdir(),'locai-tts-test-'));
  const env:Record<string,string>={LOCAI_TAI_SPEECH_FIXTURE:'1',LOCAI_TAI_VOICE_PATH:'broker',LOCAI_TAI_NATIVE_FIXTURE:'1',LOCAI_TTS_FIXTURE:'1',LOCAI_TTS_FIXTURE_BEHAVE:behave,LOCAI_TAI_VOICES_DIR:dir,/* v6.8.6.4 Owner Stop B: Qwen3-TTS is retired; these tests exercise its kept rollback path */LOCAI_QWEN_ROLLBACK:'1',...extra};
  const services=createLocalServices({selfRoot:process.cwd(),envValue:(k:string)=>env[k]});
  const server=createServer(async(req,res)=>{const json=(code:number,body:unknown)=>{res.statusCode=code;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(body));};if(!await services.handle(new URL(req.url??'/','http://127.0.0.1'),req,json,res))json(404,{});});
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
  const fetcher=((input:RequestInfo|URL,init?:RequestInit)=>realFetch(String(input).replace(/^\/launcher/,base),init)) as typeof fetch;
  const bridge=launcherSpeechBridge(fetcher), events:HelperEvent[]=[], ac=new AbortController();
  const request=async(path:string,body?:unknown)=>realFetch(base+'/tai/tts/'+path,{method:body===undefined?'GET':'POST',headers:{'X-LocAI-Client':'locai-app','Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {bridge,events,fetcher,request,services,async listen(){await bridge.post('/tai/speech/launch');void bridge.events(e=>events.push(e),ac.signal).catch(()=>undefined);await bridge.post('/tai/speech/command',{cmd:'hello'});await until(()=>events.some(e=>e.type==='ready'),'helper ready');},async close(){ac.abort();await bridge.post('/tai/speech/stop').catch(()=>undefined);await services.tai?.native.shutdown();services.shutdown();server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));rmSync(dir,{recursive:true,force:true});}};
}
