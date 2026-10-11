import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendChatMessage } from '../../src/utils/api';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const original=globalThis.fetch;
await provesAsync({claim:'tools.kimi_native_search',id:'v672.tools.kimi_builtin_echo_and_mixed_calls',evidence:['wire-request','production-behavior'],sourceRef:'sendChatMessage standalone Search Basic real result + scoped client function continuation'},async()=>{
 const bodies:Array<Record<string,any>>=[];let executions=0;const receipts:any[]=[];
 const rawArgs=' { "text_query" : "current" } ';
 globalThis.fetch=async(_url,init)=>{if(String(_url).endsWith('/tools/search'))return Response.json({search_results:[{title:'Actual result',url:'https://example.com'}]});bodies.push(JSON.parse(String(init?.body)));const index=bodies.length;const calls=index===1?[{index:0,id:'search',type:'function',function:{name:'moonshot_search',arguments:rawArgs}},{index:1,id:'file',type:'function',function:{name:'read_file',arguments:'{"name":"authorized.txt"}'}}]:[];
 return new Response(`data: ${JSON.stringify({choices:[{delta:calls.length?{tool_calls:calls}:{content:'Answer'},finish_reason:calls.length?'tool_calls':'stop'}]})}\n\ndata: ${JSON.stringify({choices:[],usage:{prompt_tokens:10,completion_tokens:2}})}\n\ndata: [DONE]\n\n`);};
 try{await sendChatMessage('fixture',[{role:'user',content:'Find and read'}],{model:'kimi-k3',apiBase:'/kimi',systemPrompt:'',temperature:1,maxTokens:100,webSearch:true,appTools:[{type:'function',name:'read_file',description:'Read scoped file',parameters:{type:'object'}}] as never,onClientTool:async()=>{executions++;return 'Authorized file';},maxToolRounds:3},()=>{},()=>{},u=>receipts.push(u.receipt));
 assert.equal(bodies.length,2);assert.equal(executions,1,'standalone search is never sent to the local tool handler');assert.ok(bodies[1].tools.some((t:any)=>t.type==='function'&&t.function.name==='moonshot_search'));assert.match(bodies[1].messages.find((m:any)=>m.role==='tool'&&m.tool_call_id==='search').content,/Actual result/);assert.equal(bodies[1].messages.find((m:any)=>m.role==='tool'&&m.tool_call_id==='file').content,'Authorized file');assert.equal(receipts[1].confidence,'derived');assert.equal(receipts[1].usd,.002);
 }finally{globalThis.fetch=original;}
});
await provesAsync({claim:'tools.kimi_native_search',id:'v672.tools.kimi_exhaustion_keeps_protocol',evidence:'wire-request',sourceRef:'standalone search terminal request advertises no executable tools at zero rounds'},async()=>{
 let body:any;globalThis.fetch=async(_url,init)=>{body=JSON.parse(String(init?.body));return new Response('data: {"choices":[{"delta":{"content":"Answer"},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":2}}\n\ndata: [DONE]\n\n');};
 try{await sendChatMessage('fixture',[{role:'user',content:'Finish'}],{model:'kimi-k3',apiBase:'/kimi',systemPrompt:'',temperature:1,maxTokens:100,webSearch:true,maxToolRounds:0},()=>{},()=>{},()=>{});assert.equal(body.tools,undefined);
 }finally{globalThis.fetch=original;}
});
finishEvidenceSuite('Kimi native search protocol · $0');
