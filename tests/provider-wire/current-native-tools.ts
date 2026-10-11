import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendChatMessage } from '../../src/utils/api';
import { sendClaudeMessage } from '../../src/utils/anthropic';
import { runInteractions } from '../../src/utils/geminiInteractionsEngine';
import { toolAllowedOnModel, toolsFor } from '../../src/utils/toolCapabilities';
import { billingReceiptFields } from '../../src/utils/billingReceipt';
import type { UsageReceipt } from '../../src/utils/requestTrace';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';
const original=globalThis.fetch;
const bodies:Array<Record<string,any>>=[];const json=(r:unknown)=>new Response(JSON.stringify(r),{headers:{'content-type':'application/json'}});
const responses=(usage:Record<string,unknown>)=>new Response(`data: ${JSON.stringify({type:'response.completed',response:{usage}})}\n\ndata: [DONE]\n\n`);
await provesAsync({claim:'tools.current_native_wires',id:'v672.tools.xai_file_wires_and_actual_money',evidence:['wire-request','production-behavior'],sourceRef:'sendChatMessage → Responses input_file vs Collections; provider total wins and native units reach Ledger'},async()=>{
 bodies.length=0;let receipt:UsageReceipt|undefined;
 globalThis.fetch=async(_url,init)=>{bodies.push(JSON.parse(String(init?.body)));return responses({input_tokens:10,output_tokens:2,cost_in_usd_ticks:1230000000,server_side_tool_usage_details:{x_search_calls:1,x_posts_fetched:3,x_users_fetched:1,attachment_search_calls:1,file_search_calls:1,view_image_calls:2}});};
 try{await sendChatMessage('fixture',[{role:'user',content:'Search authorized data'}],{model:'grok-4.7',systemPrompt:'',temperature:1,maxTokens:100,attachmentSearch:true,attachmentFileIds:'file_one',fileSearch:true,vectorStoreIds:'collection_one',codeInterpreter:true,nativeMaxTurns:3},()=>{},()=>{},u=>{receipt=u.receipt;});
 assert.deepEqual(bodies[0].tools.find((t:any)=>t.type==='file_search'),{type:'file_search',vector_store_ids:['collection_one'],max_num_results:10});assert.ok(bodies[0].input.at(-1).content.some((c:any)=>c.type==='input_file'&&c.file_id==='file_one'));assert.equal(bodies[0].max_turns,3);assert.equal(receipt!.usd,.123);assert.equal(receipt!.confidence,'actual');assert.equal(receipt!.serviceUnits!.x_posts_fetched,3);assert.equal(billingReceiptFields(receipt).providerUsage!.view_image_calls,2);
 let calls=0;globalThis.fetch=async()=>{calls++;throw new Error('No request');};await assert.rejects(()=>sendChatMessage('fixture',[{role:'user',content:'Search'}],{model:'grok-4.7',systemPrompt:'',temperature:1,fileSearch:true},()=>{},()=>{},()=>{}),/store IDs/);assert.equal(calls,0);
 }finally{globalThis.fetch=original;}
});
await provesAsync({claim:'tools.current_native_wires',id:'v672.tools.claude_current_search_fetch_discovery',evidence:'wire-request',sourceRef:'sendClaudeMessage current native tools, MCP toolset and deferred client schema'},async()=>{
 bodies.length=0;globalThis.fetch=async(_url,init)=>{bodies.push(JSON.parse(String(init?.body)));return new Response('event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":10}}}\n\nevent: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":2}}\n\nevent: message_stop\ndata: {"type":"message_stop"}\n\n');};
 try{await sendClaudeMessage('fixture',[{role:'user',content:'Find'}],{model:'claude-sonnet-5-5',systemPrompt:'',maxTokens:100,temperature:1,webSearch:true,urlContext:true,codeInterpreter:true,toolSearch:true,clientTools:[{name:'scoped_function',description:'Scoped',parameters:{type:'object'}}],mcpServers:[{name:'scoped_mcp',type:'url',url:'https://example.invalid/mcp',allowed_tools:['read']}]} as never,()=>{},()=>{},()=>{});
 const tools=bodies[0].tools;for(const type of ['web_search_20260318','web_fetch_20260318','code_execution_20260521','tool_search_tool_regex_20251119','mcp_toolset'])assert.ok(tools.some((t:any)=>t.type===type));assert.equal(tools.find((t:any)=>t.name==='scoped_function').defer_loading,true);const mcp=tools.find((t:any)=>t.type==='mcp_toolset');assert.equal(mcp.default_config.enabled,false);assert.equal(mcp.configs.read.enabled,true);assert.equal(bodies[0].mcp_servers[0].allowed_tools,undefined);
 }finally{globalThis.fetch=original;}
});
await provesAsync({claim:'gemini.interactions.builtin_tools',id:'v672.tools.gemini_maps_computer_exact_wire',evidence:'wire-request',sourceRef:'runInteractions exact tool gate → v1beta Maps/Computer native wire'},async()=>{
 bodies.length=0;globalThis.fetch=async(_url,init)=>{bodies.push(JSON.parse(String(init?.body)));return json({id:'maps-fixture',status:'completed',model:'gemini-3.8-flash',steps:[{type:'model_output',content:[{type:'text',text:'Done'}]}],usage:{total_input_tokens:10,total_output_tokens:2}});};
 try{const out=await runInteractions({key:'fixture',model:'gemini-3.8-flash',history:[{role:'user',content:'Use Maps'}],tools:{mapsGrounding:true,computerUse:true},generation:{maxOutputTokens:100}});assert.ok(bodies[0].tools.some((t:any)=>t.type==='google_maps'));assert.ok(bodies[0].tools.some((t:any)=>t.type==='computer_use'));assert.equal(out.usageReceipt!.confidence,'unknown','unreported Maps query count cannot become zero');
 }finally{globalThis.fetch=original;}
});
proves({claim:'parity.exact_contracts',id:'v672.tools.no_family_permission',evidence:'production-behavior',sourceRef:'toolAllowedOnModel exact additions'},()=>{
 for(const model of ['claude-sonnet-5-5','claude-opus-5-5']) { const ids=toolsFor('anthropic',model).map(t=>t.id);for(const id of ['webSearch','urlContext','codeInterpreter','toolSearch','computerUse','browserUse'])assert.ok(ids.includes(id as never),`exact Claude contract must retain ${id}`); }
 const grokIds=toolsFor('xai','grok-4.7').map(t=>t.id);for(const id of ['webSearch','xSearch','imageGeneration','codeInterpreter','attachmentSearch','fileSearch'])assert.ok(grokIds.includes(id as never),`exact Grok contract must retain ${id}`);
 assert.equal(toolAllowedOnModel('xai','grok-4.7','attachmentSearch'),true);assert.equal(toolAllowedOnModel('xai','grok-4-fiction','attachmentSearch'),false);assert.equal(toolAllowedOnModel('anthropic','claude-sonnet-5-5','toolSearch'),true);assert.equal(toolAllowedOnModel('anthropic','claude-sonnet-5-fiction','toolSearch'),false);assert.equal(toolAllowedOnModel('gemini','gemini-3.8-flash','computerUse'),true);assert.equal(toolAllowedOnModel('gemini','gemini-3.6-flash','computerUse'),false);assert.deepEqual(toolsFor('deepseek','deepseek-v4-pro'),[],'direct DeepSeek never offers ignored hosted builtins');
});
finishEvidenceSuite('Current native tool wires and money dimensions · $0');
