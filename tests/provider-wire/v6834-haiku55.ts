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
let bodies:any[]=[];
let usage:any={input_tokens:100000,cache_read_input_tokens:0,cache_creation_input_tokens:0};let output:any=1000;
globalThis.fetch=(async (_url,init)=>{
 bodies.push(JSON.parse(String(init?.body)));
 const events=[{type:'message_start',message:{usage}},
  {type:'content_block_start',index:0,content_block:{type:'thinking'}},
  {type:'content_block_delta',index:0,delta:{type:'thinking_delta',thinking:'private'}},
  {type:'content_block_delta',index:0,delta:{type:'signature_delta',signature:'fixture-sig'}},
  {type:'content_block_stop',index:0},
  {type:'content_block_start',index:1,content_block:{type:'text',text:''}},
  {type:'content_block_delta',index:1,delta:{type:'text_delta',text:'Answer.'}},
  {type:'content_block_stop',index:1},
  {type:'message_delta',delta:{stop_reason:'end_turn'},usage:{output_tokens:output}},{type:'message_stop'}];
 return new Response(events.map(e=>`data: ${JSON.stringify(e)}\n\n`).join(''),{headers:{'content-type':'text/event-stream'}});
}) as typeof fetch;
const opts={model,systemPrompt:'Be brief.',maxTokens:128000,temperature:.7,effort:'medium' as const,trace:{surface:'v6834-haiku-fixture'}};
const messages=[{role:'user',content:'Hello.'}];
async function run(extra:any={},msgs:any=messages){let result:any;let text='';await sendClaudeMessage('fixture',msgs,{...opts,...extra},d=>text+=d,()=>{},r=>result=r);assert.equal(text,'Answer.');return result;}
try{
 await provesAsync({claim:'v6834.a.haiku_wire',id:'v6834.a.real_sender_and_factory_adaptive_default',evidence:['wire-request','production-callsite'],sourceRef:'sendClaudeMessage / makeClaudeSender'},async()=>{
  const r=await run();assert.equal(r.receipt.confidence,'derived');assert.equal(r.receipt.usd,.0105);assert.equal(r.receipt.pricingAsOf,'2026-10-12');
  assert.equal(r.receipt.billing.longContextTier,'standard');
  const b=bodies.at(-1);assert.equal(b.model,model);assert.equal(b.max_tokens,128000);
  for(const field of ['temperature','top_p','top_k','thinking','output_config','tools'])assert.equal(field in b,false,field);
  let done:any;await makeClaudeSender({runAppToolRef:{current:null}} as never)('fixture',messages,{model,maxTokens:1000,systemPrompt:'',temperature:.7,reasoningEffort:'medium'},()=>{},()=>{},r=>done=r);
  assert.equal(done.receipt.confidence,'derived');assert.equal('thinking' in bodies.at(-1),false,'real Interact factory must not invent a budget');
  await run({},[{role:'user',content:[{type:'text',text:'describe'},{type:'image_url',image_url:{url:'data:image/png;base64,AA=='}}]}]);
  assert.deepEqual(bodies.at(-1).messages[0].content[1],{type:'image',source:{type:'base64',media_type:'image/png',data:'AA=='}});
 });
 await provesAsync({claim:'v6834.a.haiku_wire',id:'v6834.a.unverified_controls_denied_before_dispatch',evidence:['wire-request','production-callsite'],sourceRef:'sendClaudeMessage exact default guard'},async()=>{
  for(const x of [{effort:'high'},{thinkingMode:'off'},{thinkingBudget:1024},{clientTools:[{name:'x'}]},{webSearch:true},{mcpServers:[{}]},{speed:'fast'},{maxTokens:128001}]){
   const n=bodies.length;await assert.rejects(run(x));assert.equal(bodies.length,n);
  }
  const n=bodies.length;await assert.rejects(run({},[{role:'user',content:'x'},{role:'assistant',content:'prefill'}]),/prefill/);assert.equal(bodies.length,n);
 });
 await provesAsync({claim:['v6834.a.haiku_receipt','LEDGER-PARITY'],id:'v6834.a.cached_threshold_and_unknown_usage_settle_truthfully',evidence:['wire-request','production-callsite'],sourceRef:'production SSE usage → settled request trace / immutable receipt'},async()=>{
  usage={input_tokens:10001,cache_read_input_tokens:60000,cache_creation_input_tokens:30000,cache_creation:{ephemeral_5m_input_tokens:20000,ephemeral_1h_input_tokens:10000}};
  const high=await run();assert.equal(high.receipt.inputTokens,100001);assert.equal(high.receipt.cacheWriteTokens,20000);assert.equal(high.receipt.cacheWrite1hTokens,10000);
  assert.ok(Math.abs(high.receipt.usd-(10001*.5+60000*.05+20000*.625+10000+1000*2.5)/1e6)<1e-12);
  assert.equal(high.receipt.billing.longContextTier,'long-context');
  const trace=getRequestTrace().filter(t=>t.surface==='v6834-haiku-fixture').at(-1)!;
  assert.equal(trace.usage?.pricingAsOf,'2026-10-12');assert.equal(trace.usage?.usd,high.receipt.usd);assert.equal(trace.usage?.economics?.rateAsOf,'2026-10-12');
  recordLedger({space:'interact',provider:'anthropic',model,usd:high.receipt.usd,...billingReceiptFields(trace.usage)});
  const saved=getLedger().find(r=>r.model===model)!;const snapshot=JSON.stringify(saved);
  assert.equal(saved.economics?.rateAsOf,'2026-10-12');assert.equal(saved.cacheWrite1hTokens,10000);assert.equal(saved.spendClassification,'derived');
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
