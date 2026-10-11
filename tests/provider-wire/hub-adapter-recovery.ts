import '../support/setup';
import {strict as assert} from 'node:assert';
import {runInteractions} from '../../src/utils/geminiInteractionsEngine';
import {markGeminiOverloaded} from '../../src/utils/gemini';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';

await provesAsync({claim:'hub.recovery.bounded_attempts',id:'resume.interactions_hub_no_hidden_retries',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'runInteractions actual native Hub transport → one raw 503; adapter retry/fallback cannot multiply scheduler allowance'},async()=>{
 const calls:Array<{url:string;model:string}>=[];const oldFetch=globalThis.fetch;
 globalThis.fetch=async(input,init)=>{calls.push({url:String(input),model:JSON.parse(String(init?.body)).model});return new Response('{"error":{"message":"Temporary overload"}}',{status:503,headers:{'content-type':'application/json'}});};
 markGeminiOverloaded('gemini-3.8-flash');
 try{await assert.rejects(runInteractions({key:'fixture',model:'gemini-3.8-flash',history:[{role:'user',content:'Return a result'}],generation:{maxOutputTokens:1000},stream:false,trace:{actionId:'hub-owned-native-503',surface:'hub'}}),/Temporary overload/);assert.equal(calls.length,1);assert.equal(calls[0].model,'gemini-3.8-flash','exact approved model retained despite earlier overload mark');}finally{globalThis.fetch=oldFetch;}
});
finishEvidenceSuite('Hub adapter retry ownership — raw fixture HTTP, no network');
