import '../support/setup';
import {strict as assert} from 'node:assert';
import {sendClaudeMessage} from '../../src/utils/anthropic';
import {makeClaudeSender} from '../../src/utils/senders';
import {getRequestTrace} from '../../src/utils/requestTrace';
import {billingReceiptFields} from '../../src/utils/billingReceipt';
import {recordLedger,getLedger} from '../../src/utils/ledger';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';

const model='claude-haiku-5-5';
const original=globalThis.fetch;
let bodies:any[]=[];let replayFixture=false;let hostedBlocks:any[]=[];
let usage:any={input_tokens:100000,cache_read_input_tokens:0,cache_creation_input_tokens:0};let output:any=1000;
globalThis.fetch=(async (_url,init)=>{
 bodies.push(JSON.parse(String(init?.body)));
 const firstReplay=replayFixture;replayFixture=false;
 const extra=hostedBlocks.flatMap((b:any,i:number)=>[{type:'content_block_start',index:i+2,content_block:b},{type:'content_block_stop',index:i+2}]);
 const events=[{type:'message_start',message:{usage}},
  {type:'content_block_start',index:0,content_block:{type:'thinking'}},
  {type:'content_block_delta',index:0,delta:{type:'thinking_delta',thinking:'private'}},
  {type:'content_block_delta',index:0,delta:{type:'signature_delta',signature:'fixture-sig'}},
  {type:'content_block_stop',index:0},
  {type:'content_block_start',index:1,content_block:{type:'text',text:''}},
  {type:'content_block_delta',index:1,delta:{type:'text_delta',text:'Answer.'}},
  {type:'content_block_stop',index:1},
  ...extra,...(firstReplay?[{type:'content_block_start',index:8,content_block:{type:'tool_use',id:'call',name:'fixture_read'}},{type:'content_block_delta',index:8,delta:{type:'input_json_delta',partial_json:'{}'}},{type:'content_block_stop',index:8}]:[]),{type:'message_delta',delta:{stop_reason:firstReplay?'tool_use':'end_turn'},usage:{output_tokens:output}},{type:'message_stop'}];
 return new Response(events.map(e=>`data: ${JSON.stringify(e)}\n\n`).join(''),{headers:{'content-type':'text/event-stream'}});
}) as typeof fetch;
const opts={model,systemPrompt:'Be brief.',maxTokens:128000,temperature:.7,effort:'medium' as const,trace:{surface:'v6834-haiku-fixture'}};
const messages=[{role:'user',content:'Hello.'}];
async function run(extra:any={},msgs:any=messages){let result:any;let text='';await sendClaudeMessage('fixture',msgs,{...opts,...extra},d=>text+=d,()=>{},r=>result=r);assert.equal(text,'Answer.');return result;}
try{
 await provesAsync({claim:'v6834.a.haiku_wire',id:'v6834.a.real_sender_and_factory_adaptive_default',evidence:['wire-request','production-callsite'],sourceRef:'sendClaudeMessage / makeClaudeSender'},async()=>{
  const r=await run();assert.equal(r.receipt.confidence,'derived');assert.equal(r.receipt.usd,.0105);assert.equal(r.receipt.pricingAsOf,'2026-10-13');
  assert.equal(r.receipt.billing.longContextTier,'standard');
  const b=bodies.at(-1);assert.equal(b.model,model);assert.equal(b.max_tokens,128000);
  for(const field of ['temperature','top_p','top_k','output_config','tools'])assert.equal(field in b,false,field);
  let done:any;await makeClaudeSender({runAppToolRef:{current:null}} as never)('fixture',messages,{model,maxTokens:1000,systemPrompt:'',temperature:.7,reasoningEffort:'medium'},()=>{},()=>{},r=>done=r);
  assert.equal(done.receipt.confidence,'derived');assert.equal(bodies.at(-1).thinking?.type,'adaptive','real Interact factory must not invent a budget');
  await run({},[{role:'user',content:[{type:'text',text:'describe'},{type:'image_url',image_url:{url:'data:image/png;base64,AA=='}}]}]);
  assert.deepEqual(bodies.at(-1).messages[0].content[1],{type:'image',source:{type:'base64',media_type:'image/png',data:'AA=='}});
 });
 await provesAsync({claim:'v6834.a.haiku_wire',id:'v6834.a.unverified_controls_denied_before_dispatch',evidence:['wire-request','production-callsite'],sourceRef:'sendClaudeMessage exact default guard'},async()=>{
  for(const x of [{effort:'extra',thinkingMode:'off'},{effort:'max',thinkingMode:'off'},{thinkingBudget:1024},{thinkingMode:'budget'},{mcpServers:[{}]},{maxTokens:128001}]){
   const n=bodies.length;await assert.rejects(run(x));assert.equal(bodies.length,n);
  }
  // v6.8.8.12 s2A: Haiku 5.5 has no fast mode (utils/fastMode.ts), so an asked-for speed is dropped: nothing fast reaches the wire or the bill.
  const std=await run({speed:'fast'});assert.equal('speed' in bodies.at(-1),false);assert.equal(std.receipt.serviceTier,undefined);assert.equal(std.receipt.usd,.0105);
  for(const effort of ['low','medium','high','extra','max']){await run({effort});assert.equal(bodies.at(-1).output_config?.effort,effort==='medium'?undefined:effort==='extra'?'xhigh':effort);}
  for(const effort of ['low','medium','high']){await run({effort,thinkingMode:'off'});assert.equal(bodies.at(-1).thinking.type,'disabled');for(const field of ['temperature','top_p','top_k'])assert.equal(field in bodies.at(-1),false);}
  await run({clientTools:[{name:'fixture_read',description:'Read approved fixture',parameters:{type:'object',properties:{}}}]});assert.ok(bodies.at(-1).tools.some((t:any)=>t.name==='fixture_read'));
  const n=bodies.length;await assert.rejects(run({},[{role:'user',content:'x'},{role:'assistant',content:'prefill'}]),/prefill/);assert.equal(bodies.length,n);
 });
 await provesAsync({claim:'v6834.a.haiku_wire',id:'v6834.corrective.tools_replay_and_fee_truth',evidence:['wire-request','production-callsite'],sourceRef:'actual Haiku sender → versioned tools → canonical admission and settlement'},async()=>{
  usage={input_tokens:100000,cache_read_input_tokens:0,cache_creation_input_tokens:0,server_tool_use:{web_search_requests:1}};
  hostedBlocks=[{type:'server_tool_use',id:'search',name:'web_search',input:{query:'fixture'}},{type:'web_search_tool_result',tool_use_id:'search',content:[{type:'web_search_result',url:'https://fixture.invalid',title:'fixture',encrypted_content:'fixture'}]}];
  let r=await run({webSearch:true});assert.equal(bodies.at(-1).tools[0].type,'web_search_20260318');assert.ok(Math.abs(r.receipt.usd-.0205)<1e-12);assert.equal(r.receipt.billing.toolUsd,.01);
  delete usage.server_tool_use; r=await run({webSearch:true});assert.equal(r.receipt.confidence,'unknown');assert.equal(r.receipt.usd,undefined);assert.equal(r.receipt.billing.modelUsd,.0105);
  usage.server_tool_use={web_search_requests:-1};r=await run({webSearch:true});assert.equal(r.receipt.confidence,'unknown');
  hostedBlocks=[];usage.server_tool_use={web_search_requests:0};r=await run({codeInterpreter:true});assert.equal(r.receipt.confidence,'unknown');assert.equal(r.receipt.usd,undefined);
  r=await run({codeInterpreter:true,urlContext:true});assert.equal(r.receipt.billing.runtimeUsd,0);assert.equal(r.receipt.confidence,'derived');
  for(const x of [{computerUse:true},{browserUse:true}]){const n=bodies.length;await assert.rejects(run(x),/not qualified/);assert.equal(bodies.length,n);}
  hostedBlocks=[{type:'server_tool_use',id:'lookup',name:'tool_search_tool_regex',input:{pattern:'fixture'}},{type:'tool_search_tool_result',tool_use_id:'lookup',content:{type:'tool_search_tool_search_result',tool_references:[{type:'tool_reference',tool_name:'fixture_read'}]}}];replayFixture=true;
  let done:any;await sendClaudeMessage('fixture',messages,{...opts,toolSearch:true,clientTools:[{name:'fixture_read',description:'Read fixture',parameters:{type:'object',properties:{}}}],onClientTool:async()=> 'fixture' },()=>{},()=>{},r=>done=r);
  assert.equal(done.receipt.confidence,'derived');const continuation=bodies.at(-1).messages.find((m:any)=>m.role==='assistant').content;
  for(const block of hostedBlocks)assert.deepEqual(continuation.find((b:any)=>b.type===block.type),block,'server tool replay unchanged');
  hostedBlocks=[];usage={input_tokens:100000,cache_read_input_tokens:0,cache_creation_input_tokens:0};
 });
 await provesAsync({claim:'v6834.a.haiku_wire',id:'v6834.corrective.capped_signed_prefix_and_execution_bound',evidence:['wire-request','production-callsite'],sourceRef:'sendClaudeMessage final round → immutable tool prefix / local execution limit'},async()=>{
  const savedFetch=globalThis.fetch;
  try {
   for(const maxToolRounds of [1,2,3]) for(const toolSearch of [false,true]) {
    const calls:any[]=[];const events:any[]=[];let executed=0;let text='';let done:any;
    globalThis.fetch=(async(_url,init)=>{
     const body=JSON.parse(String(init?.body));const n=calls.length;calls.push(body);
     if(n){
      assert.deepEqual(body.system,calls[0].system,'signed system prefix stays unchanged');
      assert.deepEqual(body.tools,calls[0].tools,'all tool definitions/cache markers retained on capped round');
      assert.deepEqual(body.messages.slice(0,calls[n-1].messages.length),calls[n-1].messages,'conversation is append-only');
      const prior=body.messages.at(-2).content;
      assert.ok(prior.some((b:any)=>b.type==='thinking'&&b.signature===`signed-${n-1}`),'signed thinking preserved');
      assert.ok(prior.some((b:any)=>b.type==='tool_use'),'prior tool call preserved');
      assert.equal(body.messages.at(-1).content[0].type,'tool_result');
     }
     const stream=[{type:'message_start',message:{usage:{input_tokens:20,cache_read_input_tokens:0,cache_creation_input_tokens:0}}},
      {type:'content_block_start',index:0,content_block:{type:'thinking'}},
      {type:'content_block_delta',index:0,delta:{type:'thinking_delta',thinking:'private'}},
      {type:'content_block_delta',index:0,delta:{type:'signature_delta',signature:`signed-${n}`}},
      {type:'content_block_stop',index:0},
      {type:'content_block_start',index:1,content_block:{type:'tool_use',id:`cap-${n}`,name:'fixture_read'}},
      {type:'content_block_delta',index:1,delta:{type:'input_json_delta',partial_json:'{}'}},
      {type:'content_block_stop',index:1},
      {type:'message_delta',delta:{stop_reason:'tool_use'},usage:{output_tokens:3}},{type:'message_stop'}];
     return new Response(stream.map(e=>`data: ${JSON.stringify(e)}\n\n`).join(''),{headers:{'content-type':'text/event-stream'}});
    }) as typeof fetch;
    await sendClaudeMessage('fixture',messages,{...opts,maxToolRounds,toolSearch,clientTools:[{name:'fixture_read',description:'Approved fixture read',parameters:{type:'object',properties:{}}}],onClientTool:async()=>{executed++;return 'approved result';},onToolEvent:e=>events.push(e)},d=>text+=d,()=>{},r=>done=r);
    assert.equal(calls.length,maxToolRounds,'no follow-up provider request beyond cap');
    assert.equal(executed,maxToolRounds-1,'original last-round client execution ceiling retained');
    assert.ok(calls.every(b=>b.tools.some((t:any)=>t.name==='fixture_read')));
    assert.deepEqual(events.map(e=>e.status),[...Array(maxToolRounds-1).fill('executed'),'failed']);
    assert.match(events.at(-1).output,/No further client tools were executed/);
    assert.match(text,/Tool-round limit reached/);assert.doesNotMatch(text,/No answer came back|budget on thinking/);
    assert.equal(done.inputTokens,20*maxToolRounds,'all billed rounds accounted, including refusal');
    assert.equal(done.outputTokens,3*maxToolRounds);
    assert.equal(done.receipt.confidence,'derived');
    assert.ok(Math.abs(done.receipt.usd-(20*.1+3*.5)*maxToolRounds/1e6)<1e-12);
   }
  } finally {globalThis.fetch=savedFetch;}
 });
 await provesAsync({claim:['v6834.a.haiku_receipt','LEDGER-PARITY'],id:'v6834.a.cached_threshold_and_unknown_usage_settle_truthfully',evidence:['wire-request','production-callsite'],sourceRef:'production SSE usage → settled request trace / immutable receipt'},async()=>{
  usage={input_tokens:10001,cache_read_input_tokens:60000,cache_creation_input_tokens:30000,cache_creation:{ephemeral_5m_input_tokens:20000,ephemeral_1h_input_tokens:10000}};
  const high=await run();assert.equal(high.receipt.inputTokens,100001);assert.equal(high.receipt.cacheWriteTokens,20000);assert.equal(high.receipt.cacheWrite1hTokens,10000);
  assert.ok(Math.abs(high.receipt.usd-(10001*.5+60000*.05+20000*.625+10000+1000*2.5)/1e6)<1e-12);
  assert.equal(high.receipt.billing.longContextTier,'long-context');
  const trace=getRequestTrace().filter(t=>t.surface==='v6834-haiku-fixture').at(-1)!;
  assert.equal(trace.usage?.pricingAsOf,'2026-10-13');assert.equal(trace.usage?.usd,high.receipt.usd);assert.equal(trace.usage?.economics?.rateAsOf,'2026-10-13');
  recordLedger({space:'interact',provider:'anthropic',model,usd:high.receipt.usd,...billingReceiptFields(trace.usage)});
  const saved=getLedger().find(r=>r.model===model)!;const snapshot=JSON.stringify(saved);
  assert.equal(saved.economics?.rateAsOf,'2026-10-13');assert.equal(saved.cacheWrite1hTokens,10000);assert.equal(saved.spendClassification,'derived');
  for(const u of [{},{input_tokens:null},{input_tokens:-1},{input_tokens:1.5},{input_tokens:20,cache_read_input_tokens:null},{input_tokens:20,cache_creation_input_tokens:5},{input_tokens:20,cache_creation_input_tokens:5,cache_creation:{ephemeral_5m_input_tokens:4,ephemeral_1h_input_tokens:0}}]){
   usage=u;const r=await run();assert.equal(r.receipt.confidence,'unknown');assert.equal(r.receipt.usd,undefined);assert.equal(r.missing,true);
   assert.equal(r.receipt.economics?.savingsConfidence,'unknown');
   assert.equal(r.receipt.cacheSavedUsd,undefined);assert.equal(r.receipt.cacheHitPercent,undefined);
  }
  usage={input_tokens:20};output=null;assert.equal((await run()).receipt.confidence,'unknown');
  assert.equal(high.receipt.usd,trace.usage?.usd,'later unknown receipts cannot rewrite prior priced evidence');
  assert.equal(JSON.stringify(saved),snapshot,'append-only Ledger projection remains unchanged');
 });
}finally{globalThis.fetch=original;}
finishEvidenceSuite('v6.8.3.4 Haiku production wire / factory / receipts · deterministic · $0');
