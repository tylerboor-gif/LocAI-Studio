/** Owner-frozen Tokyo evidence (2026-10-04), complemented only by the explicitly authorized exact request references. */
export const ALIBABA_EVIDENCE_DATE='2026-10-04';
export const ALIBABA_TEXT_CONTRACTS:Record<string,{label:string;input:number;output:number;transport:'responses'|'chat-completions';functionCalling:true|'unknown';webSearch:true|'unknown';omni?:boolean}>={
 'qwen3.8-max':{label:'Qwen3.8-Max',input:1.65,output:4.951,transport:'responses',functionCalling:true,webSearch:'unknown'},
 'qwen3.8-flash':{label:'Qwen3.8-Flash',input:.113,output:.382,transport:'chat-completions',functionCalling:true,webSearch:'unknown'},
 'qwen3.8-omni-flash':{label:'Qwen3.8-Omni-Flash',input:.113,output:.382,transport:'responses',functionCalling:true,webSearch:true,omni:true},
 'qwen3.7-plus':{label:'Qwen3.7-Plus',input:.276,output:1.101,transport:'responses',functionCalling:'unknown',webSearch:'unknown'},
 'qwen3.7-flash':{label:'Qwen3.7-Flash',input:.028,output:1.101,transport:'responses',functionCalling:'unknown',webSearch:'unknown'},
};
export const ALIBABA_DISCOVERY_ONLY_IDS=['qwen3.8-max-0902','qwen3.7-max','qwen3.7-flash-2026-07-15','qwen3.6-plus','qwen3.7-plus-2026-05-26','qwen3.7-max-2026-05-20','qwen3.6-flash','qwen3.6-flash-2026-04-16','qwen3.5-plus-2026-04-02','qwen-plus-character'] as const;
let priceRegion:string|null=null;
export function setAlibabaPricingScope(region:string|null){priceRegion=region;}
export function alibabaPricingScope(){return priceRegion;}
export function alibabaExactTextRate(model:string,region:string|null=priceRegion,date=ALIBABA_EVIDENCE_DATE){const c=ALIBABA_TEXT_CONTRACTS[model];return c&&region==='ap-northeast-1'&&date>=ALIBABA_EVIDENCE_DATE?{input:c.input,output:c.output,sourceTable:'data/alibabaContracts.ts · Tokyo provider console',note:`Tokyo · exact ${model} · verified ${ALIBABA_EVIDENCE_DATE}`} : null;}
