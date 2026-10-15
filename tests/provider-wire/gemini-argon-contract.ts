import '../support/setup';
import {strict as assert} from 'node:assert';
import {GEMINI_ARGON} from '../../src/data/geminiArgonContract';
import {resolveGeminiTransport} from '../../src/utils/geminiTransport';
import {effortFor,temperatureFor} from '../../src/utils/modelCapabilities';
import {runInteractions,buildInteractionsBody,type InteractionsRequest} from '../../src/utils/geminiInteractionsEngine';
import {geminiTurn} from '../../src/utils/geminiTurn';
import {geminiGenerate,geminiImage,veoGenerate,FALLBACK_CHAT,fetchGeminiCatalog} from '../../src/utils/gemini';
import {saveGeminiLiveFreeCredential} from '../../src/utils/tai/geminiLiveProfiles';
import {getPendingApprovals,settleApproval,cancelAllApprovals} from '../../src/utils/toolApproval';
import {getRequestTrace} from '../../src/utils/requestTrace';
import {proves,provesAsync,finishEvidenceSuite} from '../support/evidence';
const M=GEMINI_ARGON.id,req:InteractionsRequest={key:'paid-fixture',model:M,history:[{role:'user',content:'Explain this fixture'}]};
proves({claim:['gemini.transport.interactions_default','gemini.transport.api_version','gemini.interactions.builtin_tools','v6841.argon_contract'],id:'argon.exact_contract_and_negative_transport',evidence:'production-behavior',sourceRef:'Exact model intake → existing transport/capability authorities'},()=>{
  const d=resolveGeminiTransport({model:M,needs:['text','thinking','streaming']});assert.equal(d.apiVersion,'v1beta');assert.equal(d.family,'interactions');assert.equal(d.model,M);assert.equal(d.state.store,false);
  assert.deepEqual(effortFor('gemini',M).levels,['low','medium','high']);assert.equal(temperatureFor('gemini',M).supported,false);
  assert.equal(FALLBACK_CHAT[0].id,'gemini-3.8-flash','new expensive model never replaces default');
  for(const need of ['live','explicit-cache','image-generation','omni-video','batch','image-search'] as const)assert.equal(resolveGeminiTransport({model:M,needs:[need]}).supported,false,need);
  const b=buildInteractionsBody(req,d,[{type:'user_input',content:[{type:'text',text:'Fixture'}]}],4);assert.deepEqual(b.generation_config,{thinking_level:'medium',max_output_tokens:65536});assert.equal(b.model,M);
});
await provesAsync({claim:['gemini.interactions.builtin_tools','gemini.transport.generatecontent_fallback','pricing.single_authority','v6841.argon_economics','v6841.argon_contract'],id:'argon.unsupported_configuration_and_free_key_refused_before_dispatch',evidence:'production-behavior',sourceRef:'Real Interactions guard and facade before any file upload or provider dispatch'},async()=>{
  let sent=0;const old=globalThis.fetch;globalThis.fetch=async()=>{sent++;throw Error('No provider request allowed');};
  try{
    const bad:Partial<InteractionsRequest>[]=[{generation:{temperature:.7}},{generation:{topP:.9}},{generation:{topK:20}},{generation:{thinkingLevel:'minimal'}},{generation:{maxOutputTokens:65537}},{generation:{maxOutputTokens:0}},{generation:{maxOutputTokens:3.5}},{background:true},{explicitCache:'cachedContents/fixture'},{credentialTier:'free'},{tools:{imageSearch:true}},{tools:{functions:[{name:'unauthorized',description:'',parameters:{}}]}}];
    for(const config of bad)await assert.rejects(runInteractions({...req,...config}),/Argon|authorized/);
    saveGeminiLiveFreeCredential('known-free-fixture','Free fixture');await assert.rejects(runInteractions({...req,key:'known-free-fixture'}),/Free credential/);
    await assert.rejects(geminiTurn({key:'known-free-fixture',model:M,contents:[{role:'user',parts:[{inlineData:{mimeType:'image/png',data:'AAAA'}}]}]}),/Free credential/);
    await assert.rejects(geminiGenerate({key:'paid-fixture',model:M,contents:[]}),/Interactions/);
    await assert.rejects(runInteractions({...req,key:''}),/credential/);
    await assert.rejects(runInteractions({...req,model:' '+M+' '}),/exact|whitespace/);
    await assert.rejects(geminiImage({key:'paid-fixture',model:M,prompt:'No image generation'}),/text only/);
    await assert.rejects(veoGenerate({key:'paid-fixture',model:M,prompt:'No video generation'}),/text only/);assert.equal(sent,0);
    await assert.rejects(runInteractions({...req,generation:{maxOutputTokens:65536},trace:{surface:'argon-budget-fixture',budget:{id:'argon-too-small',ceilingUsd:0.000001}}}));assert.equal(sent,0,'insufficient financial authority refuses before HTTP');
  }finally{globalThis.fetch=old;}
});
await provesAsync({claim:['gemini.usage.interactions','gemini.surface.projects','v6841.argon_contract'],id:'argon.shared_facade_exact_wire_effective_config_receipt',evidence:['production-behavior','wire-request'],sourceRef:'geminiTurn → real Interactions → canonical trace and usage receipt'},async()=>{
  const old=globalThis.fetch,sent:any[]=[];
  globalThis.fetch=async(u,init)=>{sent.push({url:String(u),body:JSON.parse(String(init?.body))});return Response.json({id:'argon-fixture',status:'completed',model:M,steps:[{type:'model_output',content:[{type:'text',text:'Deterministic Argon fixture'}]}],usage:{total_input_tokens:20,total_output_tokens:5,total_thought_tokens:3}});};
  try{
    const r=await geminiTurn({key:'paid-fixture',model:M,temperature:.7,thinkingLevel:'high',maxOutputTokens:512,contents:[{role:'user',parts:[{text:'Fixture'}]}],identity:{singleShot:true},trace:{actionId:'argon-exact-lineage',surface:'projects'}});
    assert.equal(sent.length,1);assert.equal(sent[0].url,'/gemini/v1beta/interactions');assert.deepEqual(sent[0].body.generation_config,{thinking_level:'high',max_output_tokens:512});assert.equal(sent[0].body.store,false);
    assert.equal(r.text,'Deterministic Argon fixture');assert.equal(r.servedBy,undefined);assert.equal(r.transport.model,M);assert.ok(r.usageReceipt!.usd!>0);assert.equal(r.usageReceipt!.outputTokens,8);
    const trace=getRequestTrace('argon-exact-lineage');assert.ok(JSON.stringify(trace).includes(M));assert.ok(JSON.stringify(trace).includes('sampling control inactive'));
  }finally{globalThis.fetch=old;}
});
await provesAsync({claim:['gemini.interactions.builtin_tools','gemini.interactions.function_ids','gemini.interactions.local_continuation_envelope','v6841.argon_contract'],id:'argon.native_tools_signed_function_loop_approval_and_maps_receipt',evidence:['wire-request','production-behavior'],sourceRef:'Existing Interactions tool definitions → signed replay → actual approval broker / screenshot result → canonical tool receipt'},async()=>{
  const old=globalThis.fetch;const sent:any[]=[];
  const done=(steps:any[],usage:any={total_input_tokens:20,total_output_tokens:5})=>({id:'argon-tools-'+sent.length,status:steps.some(s=>s.type==='function_call')?'requires_action':'completed',model:M,steps,usage});
  const thought={type:'thought',signature:'argon-thought-replay',summary:[]};let local=0;
  try{
    for(const [name,tools,type] of [['search',{googleSearch:true},'google_search'],['code',{codeExecution:true},'code_execution'],['url',{urlContext:true},'url_context'],['file',{fileSearchStore:'fileSearchStores/fixture'},'file_search'],['maps',{mapsGrounding:true},'google_maps'],['computer',{computerUse:true},'computer_use']] as const){
      const d=resolveGeminiTransport({model:M,needs:['text']});const b=buildInteractionsBody({...req,tools},{...d},[],4);assert.equal(b.tools[0].type,type,name);
    }
    globalThis.fetch=async(_u,init)=>{const b=JSON.parse(String(init?.body));sent.push(b);return Response.json(sent.length===1?done([thought,{type:'function_call',id:'argon-read',name:'fixture_read',arguments:{path:'approved.txt'}}]):done([{type:'model_output',content:[{type:'text',text:'Function fixture complete'}]}]));};
    const r=await runInteractions({...req,generation:{maxOutputTokens:512},tools:{functions:[{name:'fixture_read',description:'Approved local fixture only',parameters:{type:'object',properties:{}}}]},onFunctionCall:async(name,args,id)=>{local++;assert.equal(name,'fixture_read');assert.equal(id,'argon-read');return'Approved fixture output';}});
    assert.equal(local,1);assert.equal(sent.length,2);assert.deepEqual(sent[1].input.find((s:any)=>s.type==='thought'),thought);assert.ok(sent[1].input.some((s:any)=>s.type==='function_result'&&s.call_id==='argon-read'));assert.match(r.text,/complete/);
    for(const choice of ['blocked','declined','screenshot'] as const){
      sent.length=0;globalThis.fetch=async(_u,init)=>{const b=JSON.parse(String(init?.body));sent.push(b);return Response.json(sent.length===1?done([{type:'function_call',id:'argon-computer',name:'open_web_browser',arguments:{url:'https://fixture.invalid',...(choice==='blocked'?{safety_decision:{decision:'blocked'}}:{})}}]):done([{type:'model_output',content:[{type:'text',text:'Computer fixture complete'}]}]));};
      const pending=runInteractions({...req,generation:{maxOutputTokens:512},tools:{computerUse:true}});
      if(choice!=='blocked'){
        for(let i=0;i<100&&!getPendingApprovals().length;i++)await new Promise(r=>setTimeout(r,2));const approval=getPendingApprovals()[0];assert.ok(approval);assert.equal(approval.provider,'gemini');assert.equal(approval.name,'computer');assert.equal(sent.length,1,'model waits for existing owner approval');settleApproval(approval.id,{approved:choice==='screenshot',args:{...approval.args,screenshot:'data:image/png;base64,AAAA'}});
      }
      await pending;assert.equal(getPendingApprovals().length,0);const result=sent[1].input.find((s:any)=>s.type==='function_result');assert.equal(result.call_id,'argon-computer');assert.match(JSON.stringify(result),choice==='blocked'?/safety decision blocked/:choice==='declined'?/declined|skipped/i:/safety_acknowledgement.*image/);
    }
    for(const quantity of [undefined,3]){
      globalThis.fetch=async()=>Response.json(done([{type:'model_output',content:[{type:'text',text:'Maps fixture'}]}],{total_input_tokens:20,total_output_tokens:5,...(quantity===undefined?{}:{google_maps_queries:quantity})}));
      const maps=await runInteractions({...req,generation:{maxOutputTokens:512},tools:{mapsGrounding:true}});if(quantity===undefined){assert.equal(maps.costUsd,null);assert.equal(maps.usageReceipt!.confidence,'unknown');}else{assert.equal(maps.usageReceipt!.billing!.toolUsd,.042);}
    }
    globalThis.fetch=async()=>Response.json({models:[{name:'models/'+M,displayName:'Gemini 4 Argon',supportedGenerationMethods:[]}]});const catalog=await fetchGeminiCatalog('paid-fixture');assert.ok(catalog.chat.some(m=>m.id===M),'advertised exact Interactions model is not discarded by the legacy generateContent method filter');
    globalThis.fetch=async()=>Response.json({...done([{type:'model_output',content:[{type:'text',text:'Served variant fixture'}]}]),model:'gemini-4-argon-unpriced-variant'});const unknown=await runInteractions({...req,generation:{maxOutputTokens:512}});assert.equal(unknown.costUsd,null);assert.equal(unknown.servedBy,'gemini-4-argon-unpriced-variant','unpriced resolved identity is not billed as the requested model');
  }finally{cancelAllApprovals();globalThis.fetch=old;}
});
await provesAsync({claim:'v6841.argon_contract',id:'argon.multimodal_input_stays_text_output_through_shared_facade',evidence:['wire-request','production-behavior'],sourceRef:'Existing geminiTurn content normalization → exact Interactions multimodal input, not native generation'},async()=>{
  const old=globalThis.fetch;let body:any;
  globalThis.fetch=async(_u,init)=>{body=JSON.parse(String(init?.body));return Response.json({id:'argon-multimodal-fixture',status:'completed',model:M,steps:[{type:'model_output',content:[{type:'text',text:'Multimodal fixture summary'}]}],usage:{total_input_tokens:40,total_output_tokens:4,total_thought_tokens:2}});};
  try{
    const r=await geminiTurn({key:'paid-fixture',model:M,maxOutputTokens:512,identity:{singleShot:true},contents:[{role:'user',parts:[{text:'Read these fixture inputs'},...['image/png','audio/wav','video/mp4','application/pdf'].map(mimeType=>({inlineData:{mimeType,data:'AAAA'}}))]}]});
    const content=body.input.find((s:any)=>s.type==='user_input').content;assert.deepEqual(content.map((b:any)=>b.type),['text','image','audio','video','document']);assert.deepEqual(content.slice(1).map((b:any)=>b.mime_type),['image/png','audio/wav','video/mp4','application/pdf']);assert.equal(body.response_format,undefined);assert.equal(r.text,'Multimodal fixture summary');assert.equal(r.usageReceipt!.outputTokens,6);
  }finally{globalThis.fetch=old;}
});
finishEvidenceSuite('Argon deterministic exact-wire compatibility only; no provider-live or account entitlement claim; long decode explicitly gated');
