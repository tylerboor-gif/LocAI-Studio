/** GPT-6 standard Responses only. Append effort changes without rewriting the base prefix. */
interface History { base: string; first: number; users: number; changes: Array<{ user: number; effort: string }> }
const histories = new Map<string,History>();
const hash = (s:string) => { let h=2166136261; for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0; };
export function cachePreservingReasoning(model:string,identity:string|undefined,input:Array<Record<string,unknown>>,effort:string,continuing=false): { input:Array<Record<string,unknown>>; effort:string } {
  if (!identity || !/^gpt-6-(sol|astra|luna)(?:-|$)/.test(model) || continuing) return {input,effort};
  const users=input.filter(i=>i.role==='user'); if(!users.length)return {input,effort};
  const key=`${model}:${identity}`, first=hash(JSON.stringify(users[0]));
  let history=histories.get(key);
  if(!history){try{history=JSON.parse(localStorage.getItem(`locai:reasoning:${key}`) ?? 'null') as History|undefined;}catch{history=undefined;}}
  if(!history || typeof history.base !== 'string' || !Number.isFinite(history.users) || history.first!==first || users.length<history.users || !Array.isArray(history.changes) || history.changes.some(c=>!c || !Number.isInteger(c.user) || c.user<1 || typeof c.effort!=='string'))history={base:effort,first,users:users.length,changes:[]};
  const previous=history.changes.at(-1)?.effort ?? history.base;
  if(previous!==effort){history.changes=history.changes.filter(c=>c.user<users.length);history.changes.push({user:users.length,effort});}
  history.users=users.length;histories.set(key,history);
  try{localStorage.setItem(`locai:reasoning:${key}`,JSON.stringify(history));}catch{ /* cache accelerator only */ }
  let ordinal=0;
  const next=input.flatMap(item=>{if(item.role!=='user')return[item];ordinal++;const update=history!.changes.find(c=>c.user===ordinal);return update?[{type:'configuration_update',reasoning:{effort:update.effort}},item]:[item];});
  return {input:next,effort:history.base};
}
