import {supportsTools,providerSupportsTools,toolsForRequest} from '../../src/utils/appTools';
import {toolsFor} from '../../src/utils/toolCapabilities';
import {hubModelContract} from '../../src/utils/hubModelContract';
import {AppToolsSection} from '../../src/components/ChatConfigPanel';
import {AlibabaProfileManager} from '../../src/components/AlibabaProfileManager';
import {ProviderImagePage} from '../../src/pages/ProviderImage';
import {ProviderVideoPage} from '../../src/pages/ProviderVideo';
import {DropdownChip} from '../../src/components/Chip';
import {DurationControl} from '../../src/components/DurationControl';
import {SourcePanel} from '../../src/components/SourcePanel';
import {listMemory} from '../../src/utils/memoryTool';
import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {alibabaContext,buildQwenImageSubmit,buildWanSubmit,runQwenImage,alibabaImageContract,buildQwenResponsesBody,qwenUsesResponses,ALIBABA_TOKYO_MEDIA_PRICING} from '../../src/utils/alibaba';
import {initializeAlibabaProfiles,activeAlibabaProfile,readAlibabaProfiles,saveAlibabaProfile,activateAlibabaProfile,readStoredConfigs,storedAuxiliaryCredentials,alibabaDeployment} from '../../src/utils/providerConnections';
import {ALIBABA_TEXT_CONTRACTS,ALIBABA_DISCOVERY_ONLY_IDS,setAlibabaPricingScope} from '../../src/data/alibabaContracts';
import {seedProviderProfiles,V642_ROSTERS,V642_PROFILES} from '../../src/utils/providerProfiles';
import {profileFor,modelAvailableInRegion} from '../../src/utils/modelProfile';
import {exactTextPrice} from '../../src/utils/exactPricing';
import {rateOrNull} from '../../src/utils/pricing';
import {recordRawCatalog,discoveries} from '../../src/utils/modelDiscovery';
import {ApiConsole} from '../../src/components/ApiConsole';
import {consoleRequest,nextConsolePage} from '../../src/utils/providerConsole';
import {providerApiPrice,ingestProviderApiPricing} from '../../src/utils/pricingRegistry';
import {sendChatMessage} from '../../src/utils/api';
import {proves,provesAsync,finishEvidenceSuite} from '../support/evidence';
const ctx=alibabaContext({apiKey:'fixture-only-key',config:{region:'ap-northeast-1',workspaceId:'llm-fixture'}});assert.ok(ctx.ok);if(!ctx.ok)throw new Error(ctx.error);
seedProviderProfiles();
proves({claim:['owner.24.27','owner.24.28','owner.24.29','owner.24.30'],id:'alibaba.active_profile_authority',evidence:'production-behavior',sourceRef:'providerConnections explicit migration/save/activate → config/credential selectors → alibabaDeployment'},()=>{
 localStorage.setItem('locai-provider-alibaba-config',JSON.stringify({region:'ap-northeast-1',workspaceId:'llm-old'}));localStorage.setItem('locai-provider-alibaba-key','old-sentinel-key');
 assert.equal(initializeAlibabaProfiles(),true);assert.equal(initializeAlibabaProfiles(),false);assert.equal(activeAlibabaProfile()!.keyRef,'locai-provider-alibaba-key');assert.equal(storedAuxiliaryCredentials().alibaba,'old-sentinel-key');
 const old=activeAlibabaProfile()!;const next=saveAlibabaProfile({profileId:'other',label:'Virginia',region:'us-east-1',workspaceId:'llm-other',active:false},'other-sentinel-key');
 assert.equal(readAlibabaProfiles().length,2);assert.equal(storedAuxiliaryCredentials().alibaba,'old-sentinel-key');activateAlibabaProfile(next.profileId);
 const config=JSON.parse(readStoredConfigs().alibaba!);assert.equal(config.profileId,'other');assert.equal(storedAuxiliaryCredentials().alibaba,'other-sentinel-key');assert.equal(alibabaDeployment(config)!.host,'llm-other.us-east-1.maas.aliyuncs.com');
 activateAlibabaProfile(old.profileId);saveAlibabaProfile({...old,label:'Tokyo retained'},undefined);assert.equal(localStorage.getItem(old.keyRef),'old-sentinel-key');
 assert.throws(()=>saveAlibabaProfile({...old,profileId:'bad',workspaceId:'../host'},'bad'));assert.equal(activeAlibabaProfile()!.apiHost,'llm-old.ap-northeast-1.maas.aliyuncs.com');
});
proves({claim:['owner.24.32','owner.24.33','owner.24.34','owner.24.35','owner.24.36'],id:'alibaba.curated_models_separate_from_catalog',evidence:'production-behavior',sourceRef:'seedProviderProfiles → V642_ROSTERS / recordRawCatalog lifecycle'},()=>{
 const text=V642_ROSTERS.alibaba.map(m=>m.id);assert.deepEqual([...text].sort(),Object.keys(ALIBABA_TEXT_CONTRACTS).sort());
 recordRawCatalog('alibaba',[...ALIBABA_DISCOVERY_ONLY_IDS,'deepseek-v4-pro','kimi-k2.7','glm-5.3','happyhorse','decision-model'],{account:'Tokyo fixture',endpoint:'/api/v1/models'});const discovered=discoveries({includeDismissed:true});
 for(const id of [...ALIBABA_DISCOVERY_ONLY_IDS,'deepseek-v4-pro','kimi-k2.7','glm-5.3','happyhorse','decision-model']){assert.ok(discovered.some(d=>d.model===id));assert.equal(profileFor('alibaba',id),null);assert.ok(!text.includes(id));}
 assert.equal(profileFor('alibaba','qwen3.8-omni-flash')!.tools.hostedWebSearch,true);assert.equal(profileFor('alibaba','qwen3.7-plus')!.tools.functionCalling,'unknown');assert.equal(modelAvailableInRegion('qwen3.8-max','us-east-1'),false);
});
proves({claim:['owner.24.37','owner.24.38','owner.24.39','owner.24.40','owner.24.41'],id:'alibaba.exact_tokyo_prices_each_model',evidence:'production-behavior',sourceRef:'alibabaExactTextRate → exactPricing / pricing rateOrNull, five exact IDs tested independently'},()=>{for(const [model,c] of Object.entries(ALIBABA_TEXT_CONTRACTS)){
 setAlibabaPricingScope('ap-northeast-1');const p=exactTextPrice('alibaba',model,{date:'2026-10-04'})!;assert.deepEqual([p.input,p.output],[c.input,c.output]);assert.deepEqual(rateOrNull('alibaba',model),[c.input,c.output]);setAlibabaPricingScope('us-east-1');assert.equal(exactTextPrice('alibaba',model),null);assert.equal(rateOrNull('alibaba',model),null);setAlibabaPricingScope('ap-northeast-1');
}});
proves({claim:'owner.24.42',id:'alibaba.no_sibling_price_borrowing',evidence:'production-behavior',sourceRef:'exactPricing scoped exact ID and date authority'},()=>{assert.equal(exactTextPrice('alibaba','qwen3.8-max-0902'),null);assert.equal(exactTextPrice('alibaba','qwen3.8-max',{date:'2026-09-24'}),null);assert.equal(rateOrNull('alibaba','qwen-imaginary'),null);});
await provesAsync({claim:['owner.24.31'],id:'alibaba.modern_responses_production_wire',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'sendChatMessage selects exact Qwen Responses → canonical serializer → mediated workspace endpoint'},async()=>{
 const original=globalThis.fetch;try{
  globalThis.fetch=async(input,init)=>{assert.equal(String(input),'/alibaba-api/ap-northeast-1/llm-fixture/compatible-mode/v1/responses');assert.equal(new Headers(init?.headers).get('authorization'),'Bearer fixture-only-key');const b=JSON.parse(String(init?.body));assert.equal(b.model,'qwen3.8-omni-flash');assert.ok(b.input);assert.ok(!('temperature' in b));assert.deepEqual(b.tools,[{type:'web_search'}]);return new Response('data: {"type":"response.output_text.delta","delta":"ok"}\n\ndata: {"type":"response.completed","response":{"id":"resp-fixture","output":[],"usage":{"input_tokens":1,"output_tokens":1}}}\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});};
  let out='';await sendChatMessage('fixture-only-key',[{role:'user',content:'Hello'}],{model:'qwen3.8-omni-flash',apiBase:'/alibaba-api/ap-northeast-1/llm-fixture/compatible-mode',webSearch:true,maxTokens:100,temperature:1} as never,d=>out+=d,()=>{},()=>{});assert.equal(out,'ok');
  assert.equal(qwenUsesResponses('qwen3.8-flash'),false);assert.equal(qwenUsesResponses('qwen3.7-plus'),true);assert.throws(()=>buildQwenResponsesBody({model:'qwen3.7-plus',input:'Hello',tools:[{type:'code_interpreter'}]}));assert.deepEqual(buildQwenResponsesBody({model:'qwen3.8-max',input:'Next',previous_response_id:'r1'}),{model:'qwen3.8-max',input:'Next',previous_response_id:'r1'});
 }finally{globalThis.fetch=original;}
});
await provesAsync({claim:['owner.24.43','owner.24.44','owner.24.53'],id:'alibaba.image_contracts_isolated_and_sync',evidence:['wire-request','production-behavior'],sourceRef:'buildQwenImageSubmit / runQwenImage transport-specific parser'},async()=>{
 const refs=Array.from({length:10},(_,i)=>`https://fixtures.invalid/${i}.png`);
 const p=buildQwenImageSubmit(ctx.ctx,{model:'qwen-image-2.1-pro',prompt:'Paint',images:refs,n:6,size:'2048x2048',seed:1,promptExtend:true,promptExtendMode:'direct',enableThinking:true,watermark:false});assert.match(p.url,/compatible-mode\/v1\/images\/generations$/);assert.equal(p.headers['X-DashScope-Async'],undefined);assert.equal(p.body.input,undefined);assert.deepEqual(p.body.image,refs);assert.equal(p.body.enable_thinking,true);
 assert.throws(()=>buildQwenImageSubmit(ctx.ctx,{model:'qwen-image-2.1-pro',prompt:'Paint',images:refs,promptExtendMode:'agent'}));assert.throws(()=>buildQwenImageSubmit(ctx.ctx,{model:'qwen-image-2.1-pro',prompt:'Paint',size:'200x200'}));
 for(const model of ['qwen-image-3.0','qwen-image-3.0-pro']){const old=buildQwenImageSubmit(ctx.ctx,{model,prompt:'Paint',images:refs.slice(0,3),n:6});assert.match(old.url,/multimodal-generation\/generation$/);assert.ok(old.body.input);assert.equal(alibabaImageContract(model).maxRefs,3);assert.throws(()=>buildQwenImageSubmit(ctx.ctx,{model,prompt:'Paint',images:refs.slice(0,4)}));}
 const original=globalThis.fetch;let calls=0;const memoriesBefore=await listMemory();try{globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify({data:[{b64_json:'aGVsbG8='}],usage:{output_images:1}}));};const out=await runQwenImage(ctx.ctx,{model:'qwen-image-2.1-pro',prompt:'Paint'});assert.equal(calls,1);assert.equal(out.urls[0],'data:image/png;base64,aGVsbG8=');assert.deepEqual(await listMemory(),memoriesBefore,'Image generation never creates conversational memory');}finally{globalThis.fetch=original;}
 assert.deepEqual(ALIBABA_TOKYO_MEDIA_PRICING.images['qwen-image-3.0-pro'].output,{'1K':.034380,'2K':.068761});
});
proves({claim:['owner.24.45','owner.24.46'],id:'alibaba.wan_exact_media_and_parameters',evidence:['wire-request','production-behavior'],sourceRef:'buildWanSubmit exact 2.7 profiles preserve 3.0 serializer and rates'},()=>{
 const make=(model:string,media?:Array<{type:string;url:string;reference_voice?:string}>,extra={})=>buildWanSubmit(ctx.ctx,{model,prompt:'Scene',media:media as never,resolution:'720P',...extra});
 const i=make('wan2.7-i2v',[{type:'first_frame',url:'https://fixtures.invalid/1.png'},{type:'driving_audio',url:'https://fixtures.invalid/a.mp3'}],{duration:15});assert.ok(!('error' in i));if(!('error'in i)){assert.equal(i.headers['X-DashScope-Async'],'enable');assert.match(i.url,/^\/alibaba-api\/ap-northeast-1\/llm-fixture\/api\/v1/);assert.equal((i.body.parameters as Record<string,unknown>).audio,undefined);}
 for(const media of [[{type:'first_clip',url:'https://fixtures.invalid/c.mp4'}],[{type:'first_clip',url:'https://fixtures.invalid/c.mp4'},{type:'last_frame',url:'https://fixtures.invalid/2.png'}]])assert.ok(!('error'in make('wan2.7-i2v',media,{duration:8})));
 assert.ok('error'in make('wan2.7-i2v',[{type:'reference_audio',url:'x'}]));assert.ok('error'in make('wan2.7-i2v',[{type:'first_frame',url:'x'}],{duration:-1}));
 assert.ok(!('error'in make('wan2.7-t2v',undefined,{duration:10,audioUrl:'https://fixtures.invalid/a.mp3'})));
 const r=make('wan2.7-r2v',[{type:'reference_image',url:'https://fixtures.invalid/a.png',reference_voice:'https://fixtures.invalid/a.mp3'}],{duration:15});assert.ok(!('error'in r));assert.ok('error'in make('wan2.7-r2v',[{type:'reference_video',url:'https://fixtures.invalid/a.mp4'}],{duration:15}));
 assert.ok(!('error'in make('wan2.7-videoedit',[{type:'video',url:'https://fixtures.invalid/a.mp4'}])));assert.ok('error'in make('wan2.7-videoedit',[{type:'video',url:'x'}],{duration:5}));
 for(const model of ['wan3.0-video','wan3.0-video-prime']){const old=make(model,undefined,{duration:-1,audio:true,resolution:'480P'});assert.ok(!('error'in old));if(!('error'in old))assert.deepEqual(old.body.parameters,{resolution:'480P',duration:-1,audio:true});}
 assert.deepEqual(ALIBABA_TOKYO_MEDIA_PRICING.videos['wan3.0-video'],{'480p':.041256,'720p':.082513,'1080p':.165025});assert.deepEqual(ALIBABA_TOKYO_MEDIA_PRICING.videos['wan2.7-i2v'],{'720p':.086012,'1080p':.143353});
 assert.equal(buildQwenImageSubmit(ctx.ctx,{model:'wan2.7-image',prompt:'Paint',images:['https://fixtures.invalid/i.png'],n:4,size:'2K'}).body.model,'wan2.7-image');assert.equal(V642_PROFILES.filter(p=>p.id==='wan2.7-i2v').length,1);
});
await provesAsync({claim:['owner.24.47','owner.24.48','owner.24.49'],id:'alibaba.console_full_raw_safe_paging_and_price_freshness',evidence:['production-mount','wire-request','production-behavior'],sourceRef:'ApiConsole mounted next-page/append/expand → consoleRequest; exact price API metadata'},async()=>{
 const original=globalThis.fetch;let renderer!:TestRenderer.ReactTestRenderer;const raw1=JSON.stringify({data:['x'.repeat(24000)],next_page_token:'page?2&safe'}),raw2=' RAW '+ 'y'.repeat(26000);const urls:string[]=[];
 try {globalThis.fetch=async(input,init)=>{urls.push(String(input));assert.equal(init?.method,'GET');assert.equal(new Headers(init?.headers).get('authorization'),'Bearer fixture-only-key');return new Response(urls.length===1?raw1:raw2);};await act(async()=>{renderer=TestRenderer.create(<ApiConsole provider="alibaba" apiKey="fixture-only-key" proxyPrefix={ctx.ctx.deployment.baseUrl}/>);});
 const btn=(name:string)=>renderer.root.findAll(n=>n.type==='button'&&n.children.includes(name))[0];await act(async()=>btn('Send').props.onClick());assert.equal(renderer.root.findByType('pre').children.join(''),raw1);await act(async()=>btn('Next page').props.onClick());assert.equal(urls[1],'/alibaba-api/ap-northeast-1/llm-fixture/api/v1/models?page_token=page%3F2%26safe');assert.equal(renderer.root.findByType('pre').children.join(''),raw1+'\n\n'+raw2);await act(async()=>btn('Expand').props.onClick());assert.match(renderer.root.findByType('pre').props.className,/expanded/);assert.throws(()=>consoleRequest('alibaba','/api/v1/models?key=bad','fixture',ctx.ctx.deployment.baseUrl));assert.throws(()=>consoleRequest('alibaba','/api/v1/models','fixture',ctx.ctx.deployment.baseUrl,{parameter:'api_key',value:'bad'}));assert.equal(nextConsolePage('alibaba','/api/v1/models',{next_page_token:'x',has_more:false}),undefined);
 assert.equal(ingestProviderApiPricing('alibaba','/api/v1/models',{data:[{id:'injected'}]}),0);assert.equal(profileFor('alibaba','injected'),null);
 const now=Date.UTC(2026,9,4);assert.equal(ingestProviderApiPricing('xai','/v1/language-models',{data:[{id:'price-fixture',prompt_text_token_price:15000,completion_text_token_price:40000}]},now),1);const price=providerApiPrice('xai','price-fixture')!;assert.equal(price.checkedAt,'2026-10-04');assert.equal(price.sourceEndpoint,'/v1/language-models');assert.equal(price.authority,'provider API');assert.deepEqual([price.input,price.output],[1.5,4]);
 }finally{if(renderer)await act(async()=>renderer.unmount());globalThis.fetch=original;}
});
await provesAsync({claim:['owner.24.28','owner.24.29','owner.24.30'],id:'alibaba.profile_catalog_ui_exact_profile',evidence:['production-mount','production-behavior','wire-request'],sourceRef:'AlibabaProfileManager selected profile read-only catalog → raw response pane and validation provenance; no registry injection'},async()=>{
 const original=globalThis.fetch;let r!:TestRenderer.ReactTestRenderer;const raw=JSON.stringify({data:[{id:'profile-catalog-unqualified'}],detail:'x'.repeat(18000)});const p=readAlibabaProfiles().find(p=>p.profileId==='other')!;const before=V642_ROSTERS.alibaba.map(m=>m.id);
 try{globalThis.fetch=async(input,init)=>{assert.equal(String(input),'/alibaba-api/us-east-1/llm-other/api/v1/models');assert.equal(init?.method,'GET');assert.equal(new Headers(init?.headers).get('authorization'),'Bearer other-sentinel-key');return new Response(raw);};await act(async()=>{r=TestRenderer.create(<AlibabaProfileManager/>);});const textOf=(n:TestRenderer.ReactTestInstance|string):string=>typeof n==='string'?n:n.children.map(textOf).join('');const row=r.root.findAll(n=>n.type==='div'&&n.props.className==='alibaba-profile-row').find(n=>textOf(n).includes(p.label))!;await act(async()=>row.findAll(n=>n.type==='button'&&n.children.includes('Inspect catalog'))[0].props.onClick());assert.equal(r.root.findByProps({'data-profile-catalog':true}).children.join(''),raw);assert.equal(activeAlibabaProfile()!.region,'ap-northeast-1');assert.deepEqual(V642_ROSTERS.alibaba.map(m=>m.id),before);const updated=readAlibabaProfiles().find(x=>x.profileId===p.profileId)!;assert.equal(updated.lastValidated!.resolved!.host,p.apiHost);assert.ok(updated.lastModelSweep);assert.equal(profileFor('alibaba','profile-catalog-unqualified'),null);await act(async()=>r.unmount());}finally{globalThis.fetch=original;}
});
await provesAsync({claim:['owner.24.43','owner.24.44','owner.24.45','owner.24.46'],id:'alibaba.native_pages_model_switch_controls',evidence:['production-mount','production-behavior'],sourceRef:'Actual existing ProviderImagePage / ProviderVideoPage → model-specific native controls; prior 3.0 modes retained in same page'},async()=>{
 let r!:TestRenderer.ReactTestRenderer;const connection={id:'alibaba',credentialPresent:true,configComplete:true,configValues:{region:'ap-northeast-1',workspaceId:'llm-fixture'}} as never;
 await act(async()=>{r=TestRenderer.create(<ProviderImagePage provider="alibaba" workflow="image-to-image" connection={connection} alibabaCtx={ctx.ctx} zaiKey="" onGenerated={()=>{}} onSpend={()=>{}} injectedImages={Array.from({length:10},(_,i)=>`https://fixtures.invalid/${i}.png`)}/>);});
 const select=(prefix:string)=>r.root.findAllByType(DropdownChip).find(n=>n.props.label.startsWith(prefix))!;
 await act(async()=>select('Model').props.onChange('qwen-image-2.1-pro'));assert.equal(select('Outputs').props.options.length,6);assert.ok(select('Size').props.options.some((o:any)=>o.value==='2048x2048'));assert.equal(select('Enhancement mode').props.options.find((o:any)=>o.value==='agent').disabled,true);assert.equal(r.root.findAllByType(SourcePanel).length,10);assert.ok(!JSON.stringify(r.toJSON()).includes('at most 3 references'));
 await act(async()=>select('Model').props.onChange('qwen-image-3.0-pro'));assert.equal(select('Outputs').props.options.length,6);assert.ok(select('Size').props.options.some((o:any)=>o.value.includes('*')));assert.equal(r.root.findAllByType(DropdownChip).filter(n=>n.props.label.startsWith('Enhancement mode')).length,0);await act(async()=>r.unmount());
 await act(async()=>{r=TestRenderer.create(<ProviderVideoPage provider="alibaba" connection={connection} alibabaCtx={ctx.ctx} zaiKey="" onGenerated={()=>{}} onSpend={()=>{}}/>);});
 await act(async()=>select('Model').props.onChange('wan2.7-i2v'));assert.deepEqual(select('Resolution').props.options.map((o:any)=>o.value),['720P','1080P']);assert.equal(r.root.findByType(DurationControl).props.max,15);assert.ok(!JSON.stringify(r.toJSON()).includes('Smart duration'));assert.equal(r.root.findAllByType(DropdownChip).filter(n=>n.props.label.startsWith('Ratio')).length,0);
 await act(async()=>select('Model').props.onChange('wan2.7-videoedit'));assert.equal(r.root.findAllByType(DurationControl).length,0);assert.equal(r.root.findAll(n=>n.type==='input'&&n.props.placeholder==='Seed · random').length,0);
 await act(async()=>select('Model').props.onChange('wan3.0-video-prime'));assert.deepEqual(select('Resolution').props.options.map((o:any)=>o.value),['480P','720P','1080P']);assert.equal(r.root.findByType(DurationControl).props.max,30);assert.ok(JSON.stringify(r.toJSON()).includes('Smart duration'));await act(async()=>r.unmount());
});
await provesAsync({claim:'corrective.11',id:'corrective.qwen.exact_tools_no_bleed',evidence:['production-behavior','production-mount','wire-request'],sourceRef:'Exact profiles → supportsTools + providerSupportsTools → AppToolsSection/shared request functions and Qwen Responses body'},async()=>{
 const base='/alibaba-api/ap-northeast-1/llm-fixture/compatible-mode';assert.equal(providerSupportsTools(base),true);
 for(const [model,contract] of Object.entries(ALIBABA_TEXT_CONTRACTS)) {
  const allowed=contract.functionCalling===true;
  assert.equal(supportsTools(model),allowed,model);assert.equal(hubModelContract('alibaba',model).functionCalling.value,allowed?'supported':'unknown');
  const tools=toolsForRequest(model,base);assert.equal(tools.length>0,allowed,model);
  const hosted=toolsFor('alibaba',model).map(t=>t.id);assert.deepEqual(hosted,contract.webSearch===true?['webSearch']:[],model+' has no sibling hosted tools');
  let r!:TestRenderer.ReactTestRenderer;await act(async()=>{r=TestRenderer.create(<AppToolsSection provider="alibaba" model={model} apiBase={base}/>);});assert.equal(r.toJSON()!=null,allowed,model+' shared rail capability');await act(async()=>r.unmount());
  if(qwenUsesResponses(model)&&allowed){const body=buildQwenResponsesBody({model,input:'Use custom function',tools:[{type:'function',name:'read_document',parameters:{type:'object'}}]});assert.equal((body.tools as any[])[0].name,'read_document');}
  for(const type of ['code_interpreter','image_generation','file_search','mcp'])assert.throws(()=>buildQwenResponsesBody({model,input:'Work',tools:[{type}]}),/not qualified/);
 }
 for(const model of ['qwen-image-2.1-pro','qwen-image-3.0','qwen-image-3.0-pro','wan2.7-i2v','wan3.0','wan3.0-prime']){assert.equal(supportsTools(model),false);assert.deepEqual(toolsForRequest(model,base),[]);assert.deepEqual(toolsFor('alibaba',model),[]);}
});

await provesAsync({claim:'corrective.11',id:'corrective.qwen.functions_reach_exact_wire',evidence:['production-callsite','production-behavior','wire-request'],sourceRef:'toolsForRequest canonical capability gate → actual sendChatMessage function schema on exact Chat/Responses adapter'},async()=>{
 const original=globalThis.fetch;try{for(const model of ['qwen3.8-flash','qwen3.8-max','qwen3.8-omni-flash']) {
  const base='/alibaba-api/ap-northeast-1/llm-fixture/compatible-mode';const definition=toolsForRequest(model,base)[0];assert.ok(definition);let calls=0;
  globalThis.fetch=async(input,init)=>{calls++;const b=JSON.parse(String(init?.body));assert.equal(b.model,model);const functionTool=b.tools.find((t:any)=>t.type==='function');assert.ok(functionTool);const name=functionTool.name??functionTool.function?.name;assert.equal(name,definition.name);assert.equal(b.tools.some((t:any)=>['web_search','code_interpreter','file_search','image_generation','mcp'].includes(t.type)),false);
   if(qwenUsesResponses(model)){assert.match(String(input),/compatible-mode\/v1\/responses$/);return new Response('data: {"type":"response.output_text.delta","delta":"function available"}\n\ndata: {"type":"response.completed","response":{"id":"tool-fixture","output":[],"usage":{"input_tokens":1,"output_tokens":1}}}\n\n',{headers:{'content-type':'text/event-stream'}});}
   assert.match(String(input),/compatible-mode\/v1\/chat\/completions$/);return new Response('data: {"choices":[{"delta":{"content":"function available"},"finish_reason":"stop"}],"usage":{"prompt_tokens":1,"completion_tokens":1}}\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
  };let text='';await sendChatMessage('fixture-only-key',[{role:'user',content:'Use the permitted function'}],{model,apiBase:base,appTools:[definition],onClientTool:async()=> 'fixture result',maxTokens:20},d=>text+=d,()=>{},()=>{});assert.equal(calls,1);assert.equal(text,'function available');
 }}finally{globalThis.fetch=original;}
});
finishEvidenceSuite('Alibaba exact request, regional, lifecycle and operator contracts · $0');
