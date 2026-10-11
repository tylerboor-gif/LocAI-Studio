/** Read-only account facts. No connection/discovery/key mutation authority. */
export interface ProviderBalance { source:string; fetchedAt?:number; available?:boolean; entries:Array<{currency:string;total:number;granted?:number;toppedUp?:number}>; error?:string }
export function balanceAmount(value:unknown):number|undefined {
  if((typeof value!=='number'&&typeof value!=='string')||String(value).trim()==='')return undefined;
  const n=Number(value);return Number.isFinite(n)?n:undefined;
}
export async function fetchDeepSeekBalance(key:string,signal?:AbortSignal):Promise<ProviderBalance> {
  const base={source:'DeepSeek Platform',entries:[]};
  if(!key)return{...base,error:'Existing inference credential is missing'};
  try{
    const response=await fetch('/deepseek/user/balance',{headers:{Authorization:`Bearer ${key}`},signal:signal??AbortSignal.timeout(30000)});
    if(!response.ok)throw new Error(`Balance request failed (${response.status})`);
    const raw=await response.json();
    if(typeof raw?.is_available!=='boolean'||!Array.isArray(raw.balance_infos)||!raw.balance_infos.length)throw new Error('Malformed provider balance payload');
    const entries=raw.balance_infos.map((entry:Record<string,unknown>)=>{
      const total=balanceAmount(entry.total_balance),granted=balanceAmount(entry.granted_balance),toppedUp=balanceAmount(entry.topped_up_balance);
      if(!['USD','CNY'].includes(String(entry.currency))||total==null||granted==null||toppedUp==null)throw new Error('Malformed provider balance amounts/currency');
      return{currency:String(entry.currency),total,granted,toppedUp};
    });
    return{source:base.source,available:raw.is_available,entries,fetchedAt:Date.now()};
  }catch(error){return{...base,error:error instanceof Error?error.message:String(error)};}
}
