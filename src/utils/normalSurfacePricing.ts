import {canonicalTextRates,exactCreativePrice} from './exactPricing';
import {alibabaExactTextRate} from '../data/alibabaContracts';
/** Normal remote surfaces require prices. Hub execution's durable Unknown
 * approval is a different, preserved authority and never flows through here. */
export function normalSurfacePriceGate(provider:string,model:string,kind:'text'|'image'|'video'='text',region?:string) {
 const p=provider==='gpt'?'openai':provider==='claude'?'anthropic':provider;
 if(p==='ollama'||p==='local')return {ok:true,detail:'Local inference · not provider-metered'};
 if(p==='alibaba'&&region!=='ap-northeast-1')return {ok:false,detail:'Exact pricing is not qualified for this active Alibaba region.'};
 const ok=kind==='text'?!!(p==='alibaba'?alibabaExactTextRate(model,region):canonicalTextRates(p,model)):exactCreativePrice(p,model).status==='exact';
 return {ok,detail:ok?'Exact published pricing available':'Exact price is not qualified for this model. Select a priced model; discovery alone does not establish support.'};
}
