// Offline regressions: no provider keys, real network, browser profile, or user archive.
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import { DOMParser } from 'linkedom';
const events = new EventTarget(), doc = new EventTarget();
Object.assign(globalThis, { indexedDB, IDBKeyRange, DOMParser, IS_REACT_ACT_ENVIRONMENT: true,
  window: Object.assign(events, { setTimeout, clearTimeout, location: { origin: 'http://test.invalid' } }),
  document: Object.assign(doc, { visibilityState: 'visible' }),
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
});
globalThis.fetch = async () => { throw new Error('Unexpected network request in offline test'); };
const pause = (n = 30) => new Promise(r => setTimeout(r,n));
let count = 0;
async function test(name: string, run: () => unknown) { await run(); count++; console.log(`PASS ${name}`); }
const { writeRecovery, readRecovery } = await import('../src/utils/sessionRecovery');
const { useChatSession } = await import('../src/hooks/useChatSession');
const { useRecoveredState, isRecoveryFiles } = await import('../src/hooks/useRecoveredState');
const defaults = { model:'grok-4.6', systemPrompt:'', temperature:0.7,maxTokens:1024 };
await test('reload restores draft, explicit model, interrupted transcript without resending', async () => {
 await writeRecovery('test-chat', { messages:[{id:'1',role:'assistant',content:'partial',isStreaming:true},null],input:'unsent',config:{model:'grok-4.5'} });
 let api: any, renderer: any;
 function Probe(){ api=useChatSession('test-chat', defaults as any); return null; }
 await act(async()=>{renderer=create(<Probe/>);}); await act(async()=>{await pause();});
 assert.equal(api.input,'unsent');assert.equal(api.config.model,'grok-4.5');assert.equal(api.messages.length,1);
 assert.equal(api.messages[0].isStreaming,false);assert.match(api.messages[0].content,/not automatically resent/);
 await act(async()=>{api.setInput('new draft');});await act(async()=>{await pause(550);});
 assert.equal((await readRecovery('test-chat')).input,'new draft');
 await act(async()=>{api.resetConversation();});await pause();assert.deepEqual((await readRecovery('test-chat')).messages,[]);
 await act(async()=>{renderer.unmount();});
});
await test('recovery edits beat an asynchronous read and attachment reset persists', async()=>{
 await writeRecovery('test-files:attachments',[{name:'old.txt',text:'old'}]);
 let state:any,renderer:any;
 function Probe(){state=useRecoveredState('test-files','attachments',[],isRecoveryFiles);return null;}
 await act(async()=>{renderer=create(<Probe/>);});
 await act(async()=>{state[1]([{name:'new.csv',text:'a,b\n1,2'}]);});await act(async()=>{await pause();});
 assert.equal(state[0][0].name,'new.csv');
 await act(async()=>{window.dispatchEvent(new CustomEvent('locai-session-reset',{detail:'test-files'}));});
 await pause();assert.deepEqual(await readRecovery('test-files:attachments'),[]);
 await act(async()=>{renderer.unmount();});
});
const {KeepAlive}=await import('../src/components/CrashGuard');
await test('KeepAlive mounts on first visit; hidden parent changes skip renders; local work and state survive',async()=>{
 let renders=0,set:any,renderer:any;
 function Child({value}:{value:number}){const [n,s]=React.useState(0);set=s;renders++;return <span>{value}:{n}</span>;}
 const view=(show:boolean,value:number)=><KeepAlive where="test" show={show}><Child value={value}/></KeepAlive>;
 await act(async()=>{renderer=create(view(false,1));});assert.equal(renders,0);
 await act(async()=>{renderer.update(view(true,1));set?.(7);});
 await act(async()=>{set(7);renderer.update(view(false,2));});const hiddenRenders=renders;
 await act(async()=>{renderer.update(view(false,3));});assert.equal(renders,hiddenRenders);
 await act(async()=>{set(8);});assert.ok(renders>hiddenRenders);
 await act(async()=>{renderer.update(view(true,4));});assert.equal(renderer.root.findByType('span').children.join(''),'4:8');
 await act(async()=>{renderer.unmount();});
});
const preview=await import('../src/utils/preview');
const {parseCsv,previewDocument}=await import('../src/utils/previewFormats');
await test('preview scope restores only its own target and closes independently',()=>{
 const f={kind:'file' as const,title:'a',name:'a.html',text:'<h1>A</h1>'};
 preview.setPreviewScope('projects:a');preview.openPreview(f);preview.setPreviewScope('hub:b');assert.equal(preview.getPreview().target,null);
 preview.openPreview({...f,title:'b'});preview.setPreviewScope('projects:a');assert.equal(preview.getPreview().target?.title,'a');
 preview.closePreview();preview.setPreviewScope('hub:b');assert.equal(preview.getPreview().target?.title,'b');
 preview.setPreviewScope('projects:a');assert.equal(preview.getPreview().target,null);
});
await test('CSV handles quoted newline/commas/escaped quotes and visible truncation',()=>{
 assert.deepEqual(parseCsv('a,b\r\n"one, two","three\nfour"\r\n"say ""yes""",x').rows,[['a','b'],['one, two','three\nfour'],['say "yes"','x']]);
 assert.throws(()=>parseCsv('"oops'),/Unclosed/);assert.equal(parseCsv('a\nb\nc',2).truncated,true);
 const html=previewDocument('<html><head><base href="https://example.com"><script>alert(1)</script></head><body><h1>Hi</h1><iframe src="https://example.com"></iframe></body></html>');
 assert.ok(!html.includes('<script'));assert.ok(!html.includes('<iframe'));assert.match(html,/script-src 'none'/);assert.match(html,/<h1>Hi<\/h1>/);
 for(const ext of ['html','svg','csv','json']) assert.equal(preview.previewKindFor(`a.${ext}`),ext);
});
const {defaultTextModel}=await import('../src/utils/modelDefaults');
const {effortFor,resolveTemperature}=await import('../src/utils/modelCapabilities');
await test('Grok unset default and exact-model controls stay distinct',()=>{
 assert.equal(defaultTextModel('xai',[{id:'grok-4.5'},{id:'grok-4.6'}]),'grok-4.6');
 assert.equal(defaultTextModel('openai',[{id:'first'},{id:'grok-4.6'}]),'first');
 assert.ok(effortFor('xai','grok-4.6').levels.includes('extra'));assert.ok(!effortFor('xai','grok-4.5').levels.includes('extra'));
 assert.equal(effortFor('xai','grok-4.20').levels.length,0);assert.equal(resolveTemperature('kimi','kimi-k3',0.7),1);
});
const {runSpendIntegritySelfTest}=await import('../src/utils/fakeProvider');
await test('all five budget/receipt/fanout integrity scenarios',async()=>{for(const c of await runSpendIntegritySelfTest())assert.ok(c.ok,`${c.id}: ${c.detail}`);});
const {makeOpenAiCompatSenderFactory,makeRunRoundtableSpeaker}=await import('../src/utils/senders');
function sse(data:unknown[]){return new Response(data.map(d=>`data: ${JSON.stringify(d)}\n\n`).join('')+'data: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});}
for(const surface of ['projects','roundtable']) for(const dialect of ['completions','responses']) await test(`${surface}: ${dialect} sends tools, answers parallel calls, continues once, meters both hops`,async()=>{
 let requests:any[]=[],outputs:string[]=[],text='',usage=0;
 globalThis.fetch=async(url,init)=>{
  const body=JSON.parse(String(init?.body));requests.push(body);
  assert.match(String(url),dialect==='responses'?/responses/:/chat\/completions/);
  if(requests.length===1){
   assert.equal(body.tools.length,1);
   const calls=[0,1].map(i=>({index:i,id:`call${i}`,type:'function',function:{name:'memory',arguments:JSON.stringify({command:'manifest',i})}}));
   return dialect==='completions'?sse([{choices:[{delta:{tool_calls:calls}}]},{usage:{prompt_tokens:100,completion_tokens:20}}]):sse([
    {type:'response.created',response:{id:'resp1'}},
    ...calls.map(c=>({type:'response.output_item.done',item:{type:'function_call',call_id:c.id,name:c.function.name,arguments:c.function.arguments}})),
    {type:'response.completed',response:{id:'resp1',usage:{input_tokens:100,output_tokens:20}}}
   ]);
  }
  assert.equal(requests.length,2);
  if(dialect==='completions')assert.equal(body.messages.filter((m:any)=>m.role==='tool').length,2);
  else {assert.equal(body.previous_response_id,'resp1');assert.equal(body.input.filter((x:any)=>x.type==='function_call_output').length,2);}
  return dialect==='completions'?sse([{choices:[{delta:{content:'Dart'}}]},{usage:{prompt_tokens:120,completion_tokens:10}}]):sse([{type:'response.output_text.delta',delta:'Dart'},{type:'response.completed',response:{id:'resp2',usage:{input_tokens:120,output_tokens:10}}}]);
 };
 const common:any={model:'grok-4.6',system:'Use memory then answer.',messages:[{role:'user',content:'Name a boat.'}],fileTools:[{type:'function',name:'memory',description:'memory',parameters:{type:'object',properties:{command:{type:'string'}}}}],onFileTool:async(name:string,args:any)=>{outputs.push(name+args.i);return 'No previous names.';},onChunk:(s:string)=>text+=s,signal:new AbortController().signal,toolRounds:1,maxToolRounds:1,maxTokens:100,actionId:`test-${surface}-${dialect}`};
 if(surface==='projects')await makeOpenAiCompatSenderFactory({mcpServers:[],pendingToolCalls:{current:[]}})('fake','')({...common,reasoningEffort:dialect==='responses'?'low':undefined,onUsage:()=>usage++});
 else await makeRunRoundtableSpeaker({apiKey:'fake',openaiKey:'',geminiKey:'',kimiKey:'',claudeKey:'',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>[2,6]})({...common,speaker:'xai',effort:dialect==='responses'?'low':undefined,onCost:()=>usage++});
 assert.equal(requests.length,2);assert.deepEqual(outputs,['memory0','memory1']);assert.equal(text,'Dart');assert.equal(usage,2);
});
const {localScribe,ollamaStatus}=await import('../src/utils/ollama');
await test('offline Ollama status makes no daemon requests; bounded Scribe never falls back',async()=>{
 let urls:string[]=[];
 globalThis.fetch=async(url)=>{urls.push(String(url));return Response.json({ollama:false});};
 assert.equal((await ollamaStatus()).online,false);assert.deepEqual(urls,['/launcher/status']);
 await assert.rejects(localScribe('test','x'.repeat(12001),new AbortController().signal,'scribe'),/Nothing was sent/);assert.equal(urls.length,1);
 let running=0,peak=0;
 globalThis.fetch=async(url,init)=>{
  urls.push(String(url));if(url==='/launcher/status')return Response.json({ollama:true});if(url==='/ollama/api/version')return Response.json({version:'test'});if(url==='/ollama/api/tags')return Response.json({models:[{name:'local-test'}]});
  assert.equal(url,'/ollama/api/chat');const body=JSON.parse(String(init?.body));assert.equal(body.keep_alive,0);assert.equal(body.tools,undefined);assert.equal(body.options.num_predict,1024);
  running++;peak=Math.max(peak,running);await pause();running--;return Response.json({model:'local-test',message:{content:'draft'},prompt_eval_count:50,eval_count:10});
 };
 await Promise.all([localScribe('local-test','first',new AbortController().signal,'one'),localScribe('local-test','second',new AbortController().signal,'two')]);assert.equal(peak,1);
 const ac=new AbortController();ac.abort();const before=urls.length;await assert.rejects(localScribe('local-test','cancelled',ac.signal,'three'));assert.equal(urls.length,before);
 await assert.rejects(localScribe('not-installed','draft',new AbortController().signal,'four'),/not installed/);
 assert.ok(urls.every(u=>u.startsWith('/launcher/')||u.startsWith('/ollama/')));
});
console.log(`Completed ${count} offline regression groups.`);
process.exit(0);
